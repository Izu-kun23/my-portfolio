#!/usr/bin/env node
// Keeps the portfolio's case studies in step with the products they describe. See README.md.
import { appendFile, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

import { byImportance, readableFiles, visualFiles } from './lib/files.mjs'
import { deployState, headSha, openRepo } from './lib/git.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const MAX_CODE = 240_000
const RETRY_WINDOW = 2 * 60 * 60_000

const { values: args } = parseArgs({
  options: {
    root: { type: 'string', default: resolve(HERE, '../..') },
    check: { type: 'boolean', default: false }, // only report whether there is work
    force: { type: 'boolean', default: false }, // look again even if nothing was pushed
    preview: { type: 'boolean', default: false }, // pictures only: no text, no record of the run
    project: { type: 'string' },
    site: { type: 'string', multiple: true, default: [] }, // id=url, for local testing
    remote: { type: 'string', multiple: true, default: [] }, // id=path, for local testing
  },
})

const root = resolve(args.root)
const statePath = join(root, 'src/data/work.auto.json')
const config = JSON.parse(await readFile(join(HERE, 'config.json'), 'utf8'))
const state = JSON.parse(await readFile(statePath, 'utf8'))
const summary = []
let textFailed = false

const note = (line) => {
  summary.push(line)
  console.log(line)
}
const warn = (line) => {
  summary.push(`⚠️ ${line}`)
  console.log(`::warning::${line}`)
}

const overrides = (list) => Object.fromEntries(list.map((item) => [item.slice(0, item.indexOf('=')), item.slice(item.indexOf('=') + 1)]))
const sites = overrides(args.site)
const remotes = overrides(args.remote)
const projects = config.projects
  .filter((p) => !args.project || p.id === args.project)
  .map((p) => ({ ...p, site: sites[p.id] ?? p.site, remote: remotes[p.id] }))
if (args.project && !projects.length) throw new Error(`No project called ${args.project} in config.json`)

const canWrite = Boolean(process.env.ANTHROPIC_API_KEY) && !args.preview

/** Works out what a project needs, or null when it is up to date. The caller closes `repo`. */
async function plan(project) {
  const record = state.projects[project.id] ?? {}
  const hasPictures = Boolean(project.shots.length || project.cover)
  const head = await headSha(project)
  const picturesDue = hasPictures && (args.force || args.preview || record.picturesAt !== head)
  const textDue = canWrite && (args.force || record.textAt !== head)
  if (!picturesDue && !textDue) return null

  const repo = await openRepo(project)
  let keep = false
  try {
    const since = async (sha) => (args.force || args.preview ? null : repo.changed(sha, head))
    const pictureFiles = picturesDue ? await since(record.picturesAt) : []
    const textFiles = textDue ? await since(record.textAt) : []
    const job = {
      repo,
      head,
      record,
      committedAt: await repo.committedAt(head),
      pictures: picturesDue && (pictureFiles === null || visualFiles(pictureFiles).length > 0),
      text: textDue && (textFiles === null || readableFiles(textFiles).length > 0),
      textFiles, // null means "read the whole project"
    }
    if (!job.pictures && !job.text) return null
    const deployed = args.force || args.preview ? 'ready' : await deployState(project, head, job.committedAt)
    if (deployed === 'waiting') return void note(`${project.id}: waiting for the new version to go live`)
    if (deployed === 'failed') return void warn(`${project.id}: its latest deployment failed, so the portfolio keeps the last good version`)
    keep = true
    return job
  } finally {
    if (!keep) await repo.close()
  }
}

async function gatherCode({ repo, head, record, textFiles }, id) {
  const sources = []
  let code = ''
  const candidates = byImportance(readableFiles(textFiles ?? (await repo.files(head))))
  for (const file of candidates) {
    const text = textFiles ? await repo.diff(record.textAt, head, [file]) : await repo.read(head, file)
    const entry = `<file path=${JSON.stringify(file)}>\n${text}\n</file>\n`
    if (code.length + entry.length > MAX_CODE) continue
    code += entry
    sources.push(file)
  }
  if (sources.length < candidates.length)
    warn(`${id}: read the ${sources.length} most relevant of ${candidates.length} files; the rest did not fit`)
  return { code, sources }
}

async function updatePictures(project, job, study, browser) {
  const { capture, composeCover, save } = await import('./lib/shots.mjs')
  const changed = []
  let failures = 0
  for (const shot of project.shots) {
    try {
      const png = await capture(browser, project.site, shot)
      if (await save(root, shot.file, png)) changed.push({ file: shot.file, png })
    } catch (error) {
      failures++
      warn(`${project.id}: kept the old ${shot.file.split('/').pop()} (${error.message.split('\n')[0]})`)
    }
  }
  if (project.cover) {
    try {
      if (await save(root, project.cover.file, await composeCover(browser, root, project.site, project.cover)))
        note(`${project.id}: new cover picture`)
    } catch (error) {
      failures++
      warn(`${project.id}: kept the old cover (${error.message.split('\n')[0]})`)
    }
  }
  if (changed.length) note(`${project.id}: ${changed.length} new screenshot(s)`)

  if (changed.length && canWrite) {
    const { createClient, refreshCaptions } = await import('./lib/writer.mjs')
    const shots = changed.map(({ file, png }) => ({
      file,
      png,
      ...study.gallery.find((g) => g.image === file),
      ...job.record.captions?.[file],
    }))
    try {
      job.record.captions ??= {}
      for (const { file, alt, caption } of await refreshCaptions(createClient(), { model: config.model, title: study.title, shots }))
        job.record.captions[file] = { alt, caption }
    } catch (error) {
      textFailed = true
      warn(`${project.id}: pictures updated but captions were not (${error.message})`)
    }
  }
  // A site that is briefly down gets more chances; a page that is gone does not hold things up forever.
  if (!failures || Date.now() - job.committedAt > RETRY_WINDOW) job.record.picturesAt = job.head
}

async function updateText(project, job, study, browser) {
  const { createClient, findFeatures, UnusableReply } = await import('./lib/writer.mjs')
  const existing = job.record.features ?? []
  const { image, ...words } = study
  const { code, sources } = await gatherCode(job, project.id)
  let result
  try {
    result = await findFeatures(createClient(), {
      model: config.model,
      caseStudy: JSON.stringify({ ...words, gallery: study.gallery.map((g) => job.record.captions?.[g.image]?.caption ?? g.caption) }),
      existing: existing.map(({ id, title, description }) => ({ id, title, description })),
      code,
      sources,
      limit: config.maxFeaturesPerPush,
      firstRun: job.textFiles === null,
    })
  } catch (error) {
    textFailed = true
    warn(`${project.id}: feature text not updated (${error.message})`)
    if (error instanceof UnusableReply) job.record.textAt = job.head
    return
  }

  for (const feature of result.added) {
    if (feature.route && project.newPageShots && browser) {
      const { capture, save } = await import('./lib/shots.mjs')
      const file = `src/assets/work/auto/${project.id}/${feature.id}.jpg`
      try {
        await save(root, file, await capture(browser, project.site, { path: feature.route }))
        feature.image = file
      } catch (error) {
        warn(`${project.id}: no picture for "${feature.title}" (${error.message.split('\n')[0]})`)
      }
    }
    delete feature.route
    note(`${project.id}: added "${feature.title}"`)
  }
  const all = [...existing.filter((f) => !result.removedIds.includes(f.id)), ...result.added]
  const kept = all.slice(-config.maxFeaturesPerProject)
  for (const gone of existing.filter((f) => !kept.includes(f))) {
    if (gone.image) await rm(join(root, gone.image), { force: true })
    note(`${project.id}: removed "${gone.title}"`)
  }
  job.record.features = kept
  job.record.textAt = job.head
}

const due = []
let studies
let browser
try {
  for (const project of projects) {
    let job
    try {
      job = await plan(project)
    } catch (error) {
      // git's message can include the address, never the token.
      warn(`${project.id}: could not read ${project.repo}. Check that PORTFOLIO_SYNC_TOKEN can read it (${String(error.stderr || error.message).trim().split('\n').pop()})`)
      if (args.project) process.exitCode = 1
      continue
    }
    if (!job) continue
    due.push(project.id)
    try {
      if (args.check) continue
      studies ??= await (await import('./lib/portfolio.mjs')).readCaseStudies(root)
      const study = studies[project.id]
      if (!study) throw new Error(`${project.id} is in config.json but not in src/data/work.ts`)
      if (project.site && !browser) browser = await (await import('./lib/shots.mjs')).launch()
      if (job.pictures) await updatePictures(project, job, study, browser)
      if (job.text) await updateText(project, job, study, browser)
      state.projects[project.id] = job.record
    } finally {
      await job.repo.close()
    }
  }
} finally {
  await browser?.close()
}

if (args.check) {
  console.log(due.length ? `Work to do: ${due.join(', ')}` : 'Everything is up to date.')
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `needed=${due.length > 0}\n`)
} else {
  if (!args.preview) await writeFile(statePath, `${JSON.stringify(state, null, 2)}\n`)
  if (!canWrite && !args.preview) warn('ANTHROPIC_API_KEY is not set, so only pictures were updated')
  if (process.env.GITHUB_STEP_SUMMARY)
    await appendFile(process.env.GITHUB_STEP_SUMMARY, `### Portfolio sync\n${(summary.length ? summary : ['Nothing to update.']).map((s) => `- ${s}`).join('\n')}\n`)
  // Someone who pressed "Run workflow" is watching, so tell them plainly.
  if (textFailed && process.env.GITHUB_EVENT_NAME === 'workflow_dispatch') await writeFile(join(HERE, '.failed'), '')
}
