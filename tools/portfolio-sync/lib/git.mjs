// Reads project repositories. Never runs any code from them.
import { execFile } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)

function gitEnv(remote) {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0' }
  const token = process.env.PORTFOLIO_SYNC_TOKEN
  if (token && remote.startsWith('https://github.com/')) {
    // Passed through the environment so the token never appears in a command line or log.
    env.GIT_CONFIG_COUNT = '1'
    env.GIT_CONFIG_KEY_0 = 'http.https://github.com/.extraheader'
    env.GIT_CONFIG_VALUE_0 = `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}`
  }
  return env
}

export const remoteFor = (project) => project.remote ?? `https://github.com/${project.repo}.git`

export async function headSha(project) {
  const remote = remoteFor(project)
  const { stdout } = await run('git', ['ls-remote', remote, `refs/heads/${project.branch}`], {
    env: gitEnv(remote),
    timeout: 60_000,
  })
  const sha = stdout.split('\t')[0]
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error(`branch ${project.branch} not found`)
  return sha
}

/** Opens a history-only copy of the repository; file contents are fetched when read. */
export async function openRepo(project) {
  const remote = remoteFor(project)
  const dir = await mkdtemp(join(tmpdir(), 'portfolio-sync-'))
  const env = gitEnv(remote)
  const git = async (...args) => {
    const { stdout } = await run('git', ['-C', dir, ...args], { env, maxBuffer: 256 * 1024 * 1024, timeout: 300_000 })
    return stdout
  }
  try {
    await run(
      'git',
      ['clone', '-q', '--filter=blob:none', '--no-checkout', '--single-branch', '-b', project.branch, remote, dir],
      { env, timeout: 300_000 },
    )
  } catch (error) {
    await rm(dir, { recursive: true, force: true })
    throw error
  }
  const lines = (text) => text.split('\0').filter(Boolean)
  return {
    close: () => rm(dir, { recursive: true, force: true }),
    committedAt: async (sha) => Number(await git('show', '-s', '--format=%ct', sha)) * 1000,
    files: async (sha) => lines(await git('ls-tree', '-r', '-z', '--name-only', sha)),
    /** Files changed since `base`, or null when `base` is missing (first run, or history was rewritten). */
    changed: async (base, head) => {
      if (!base) return null
      try {
        await git('merge-base', '--is-ancestor', base, head)
      } catch {
        return null
      }
      return lines(await git('diff', '-z', '--name-only', base, head))
    },
    diff: (base, head, files) => git('diff', '--no-color', '-U4', base, head, '--', ...files.map((f) => `:(literal)${f}`)),
    read: (sha, file) => git('show', `${sha}:${file}`),
  }
}

/**
 * Has this commit reached the live site? Vercel reports deployments to GitHub.
 * Without a report, wait long enough for a normal deployment to finish.
 */
export async function deployState(project, sha, committedAt, now = Date.now(), fetchImpl = fetch) {
  const settled = now - committedAt > 15 * 60_000 ? 'ready' : 'waiting'
  if (project.remote) return 'ready'
  const token = process.env.PORTFOLIO_SYNC_TOKEN || process.env.GITHUB_TOKEN
  const get = async (path) => {
    const response = await fetchImpl(`https://api.github.com/repos/${project.repo}/${path}`, {
      headers: { accept: 'application/vnd.github+json', ...(token && { authorization: `Bearer ${token}` }) },
    })
    return response.ok ? response.json() : []
  }
  const deployments = (await get(`deployments?sha=${sha}&per_page=20`)).filter((d) => /^production/i.test(d.environment))
  if (!deployments.length) return settled
  const [latest] = await get(`deployments/${deployments[0].id}/statuses?per_page=1`)
  if (!latest) return settled
  if (latest.state === 'success' || latest.state === 'inactive') return 'ready'
  if (latest.state === 'failure' || latest.state === 'error') return 'failed'
  return 'waiting'
}
