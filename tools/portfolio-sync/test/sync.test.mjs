import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'

import { byImportance, readableFiles, visualFiles } from '../lib/files.mjs'
import { deployState, headSha, openRepo } from '../lib/git.mjs'
import { readCaseStudies } from '../lib/portfolio.mjs'
import { perspective } from '../lib/shots.mjs'
import { acceptFeatures } from '../lib/writer.mjs'

test('only visual changes call for new pictures', () => {
  assert.deepEqual(
    visualFiles(['app/page.jsx', 'src/content/news.js', 'app/api/contact/route.js', 'README.md', 'package-lock.json', 'src/a.test.tsx']),
    ['app/page.jsx', 'src/content/news.js'],
  )
})

test('environment files are never read', () => {
  assert.deepEqual(readableFiles(['.env', '.env.example.js', 'env.example', 'src/a.ts', 'public/x.png']), ['src/a.ts'])
  assert.deepEqual(byImportance(['src/lib/x.ts', 'app/page.tsx', 'README.md']), ['README.md', 'app/page.tsx', 'src/lib/x.ts'])
})

test('perspective maps the corners exactly', () => {
  const corners = [[99, 115], [946, 80], [988, 571], [132, 646]]
  const m = perspective(1440, 900, corners)
  const at = (x, y) => {
    const w = m[3] * x + m[7] * y + 1
    return [(m[0] * x + m[4] * y + m[12]) / w, (m[1] * x + m[5] * y + m[13]) / w].map((n) => Math.round(n * 1000) / 1000)
  }
  assert.deepEqual([at(0, 0), at(1440, 0), at(1440, 900), at(0, 900)], corners)
})

test('features need evidence, a new name and a safe route', () => {
  const reply = {
    added: [
      { title: 'Partner pages', description: 'd', evidenceFile: 'app/p.jsx', route: '/partners' },
      { title: 'Made up', description: 'd', evidenceFile: 'nope.js', route: null },
      { title: 'Known one', description: 'd', evidenceFile: 'app/p.jsx', route: null },
      { title: 'News', description: 'd', evidenceFile: 'app/p.jsx', route: '//evil.example' },
    ],
    removedIds: ['known-one', 'unknown'],
  }
  const result = acceptFeatures(reply, { existing: [{ id: 'known-one' }], sources: ['app/p.jsx'], limit: 3 })
  assert.deepEqual(result.added.map((f) => [f.id, f.route]), [['partner-pages', '/partners'], ['news', null]])
  assert.deepEqual(result.removedIds, ['known-one'])
})

test('waits for the deployment of the pushed commit', async () => {
  const api = (state) => async (url) => ({
    ok: true,
    json: async () => (url.includes('/statuses') ? [{ state }] : [{ id: 1, environment: 'Production' }]),
  })
  const project = { repo: 'a/b' }
  assert.equal(await deployState(project, 's', 0, Date.now(), api('success')), 'ready')
  assert.equal(await deployState(project, 's', 0, Date.now(), api('pending')), 'waiting')
  assert.equal(await deployState(project, 's', 0, Date.now(), api('failure')), 'failed')
  const none = async () => ({ ok: false })
  assert.equal(await deployState(project, 's', Date.now(), Date.now(), none), 'waiting')
  assert.equal(await deployState(project, 's', 0, Date.now(), none), 'ready')
})

test('reads what changed, and spots rewritten history', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'sync-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const git = (...a) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8' }).trim()
  git('init', '-q', '-b', 'main')
  writeFileSync(join(dir, 'page.tsx'), 'one')
  git('add', '.'); git('commit', '-qm', 'one')
  const first = git('rev-parse', 'HEAD')
  writeFileSync(join(dir, 'odd [name].tsx'), 'two')
  git('add', '.'); git('commit', '-qm', 'two')
  const project = { remote: dir, branch: 'main' }
  const head = await headSha(project)
  const repo = await openRepo(project)
  t.after(() => repo.close())
  assert.deepEqual(await repo.changed(first, head), ['odd [name].tsx'])
  assert.match(await repo.diff(first, head, ['odd [name].tsx']), /\+two/)
  assert.equal(await repo.changed('0'.repeat(40), head), null)
  assert.equal(await repo.changed(undefined, head), null)
})

test('every configured project exists in the portfolio', async () => {
  const root = resolve(import.meta.dirname, '../../..')
  const studies = await readCaseStudies(root)
  const { default: config } = await import('../config.json', { with: { type: 'json' } })
  for (const project of config.projects) {
    const gallery = studies[project.id].gallery.map((g) => g.image)
    for (const shot of project.shots) assert.ok(gallery.includes(shot.file), shot.file)
  }
})
