import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

import { authorizeHeaders, authorizePeer, createApiCore } from '../lib/index.js'
import { createCvEditor, diffResume, readAsset, rewriteIndex, SHIM_SOURCE } from '../lib/app/cv-editor.js'
import { createWaEditor } from '../lib/app/wa-editor.js'
import {
  createWorkbench,
  isInside,
  normalizeConfig,
  parseResumeSource,
  summarizeCv,
  summarizeWa,
  summarizeTracker,
} from '../lib/app/workbench.js'

const FIXTURE = fileURLToPath(new URL('../fixtures/project', import.meta.url))

// 写入链路测试需要项目自己的 server.py（纯代码，不含任何个人材料）。
const SERVER_PY_SOURCE = process.env.DSH_RESUME_SERVER_PY
  || join(FIXTURE, 'manuscript', 'resumes', 'internship-html', 'server.py')
const hasServerPy = existsSync(SERVER_PY_SOURCE)

function parseSource(text) {
  return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
}

function caller(overrides = {}) {
  const headers = {
    host: '127.0.0.1:59338',
    'sec-fetch-site': 'same-origin',
    ...(overrides.headers || {}),
  }
  return {
    method: overrides.method || 'GET',
    pathname: overrides.pathname || '/resume-workbench/api/status',
    searchParams: new URLSearchParams(overrides.query || ''),
    getHeader: (name) => headers[name],
    body: overrides.body ?? null,
  }
}

test('isInside 拦截 ../ 逃逸，并接受根内路径', () => {
  const root = 'D:\\work\\proj'
  assert.equal(isInside(root, join(root, 'a', 'b')), true)
  assert.equal(isInside(root, root), true)
  assert.equal(isInside(root, join(root, '..', 'outside')), false)
  assert.equal(isInside(root, 'D:\\work\\other'), false)
})

test('parseResumeSource 只按 JSON 解析，不执行脚本', () => {
  const data = parseResumeSource('window.resumeData = {"a":[1,2]};')
  assert.deepEqual(data.a, [1, 2])
  assert.throws(() => parseResumeSource('not javascript'), /找不到对象字面量/)
})

test('summarizeCv 给出计数而不含正文', () => {
  const summary = summarizeCv(FIXTURE)
  assert.equal(summary.present, true)
  assert.equal(summary.parseError, null)
  assert.deepEqual(
    summary.arrays.map((item) => [item.key, item.count]),
    [['education', 2], ['highlights', 4], ['industryExperience', 1], ['researchExperience', 3],
      ['publications', 1], ['honors', 2], ['skills', 1], ['software', 0]],
  )
  const serialized = JSON.stringify(summary)
  assert.ok(!serialized.includes('示例姓名'), '状态快照不得包含履历正文')
  assert.ok(!serialized.includes('fixture@example.invalid'))
})

test('summarizeWa 识别过期来源与迁移计数', () => {
  const wa = summarizeWa(FIXTURE)
  assert.equal(wa.present, true)
  assert.equal(wa.stale, true, '夹具故意写入不一致哈希')
  assert.equal(wa.companies, 2)
  assert.equal(wa.attachments, 3)
  assert.equal(wa.lastSynced, '2026-01-01')
})

test('sync 哈希一致时 stale 为 false', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-resume-'))
  try {
    const { mkdir, cp } = await import('node:fs/promises')
    const root = join(dir, 'project')
    await mkdir(root, { recursive: true })
    await cp(FIXTURE, root, { recursive: true })
    const sourceFile = join(root, 'manuscript', 'resumes', 'internship-html', 'resume-data.js')
    const { createHash } = await import('node:crypto')
    const hash = createHash('sha256').update(await readFile(sourceFile)).digest('hex')
    const priorityFile = join(root, 'manuscript', 'resumes', 'web-application', 'source-priority.json')
    const priority = JSON.parse(await readFile(priorityFile, 'utf8'))
    priority.synced_resume_sha256 = hash
    await writeFile(priorityFile, JSON.stringify(priority))
    assert.equal(summarizeWa(root).stale, false)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('summarizeTracker 只报告文件事实', () => {
  const tracker = summarizeTracker(FIXTURE)
  assert.equal(tracker.present, true)
  assert.equal(tracker.records, null)
})

test('工作根不存在时不抛错', async () => {
  const workbench = createWorkbench(normalizeConfig({ workRoot: join(FIXTURE, 'no-such-dir') }))
  const status = await workbench.status()
  assert.equal(status.ok, true)
  assert.equal(status.rootExists, false)
  assert.equal(status.modules.cv.present, false)
})

test('authorizePeer 只接受 owner', () => {
  assert.equal(authorizePeer({ principal: { kind: 'owner' } }), true)
  assert.equal(authorizePeer(undefined), false)
  assert.equal(authorizePeer({}), false)
  assert.equal(authorizePeer({ principal: { kind: 'guess' } }), false)
})

test('authorizeHeaders：同源放行、跨站拒绝、loopback 放行', () => {
  const make = (headers) => (name) => headers[name]
  assert.equal(authorizeHeaders(make({ 'sec-fetch-site': 'same-origin' })), true)
  assert.equal(authorizeHeaders(make({ 'sec-fetch-site': 'cross-site' })), false)
  assert.equal(authorizeHeaders(make({ host: '127.0.0.1:59338' })), true)
  assert.equal(authorizeHeaders(make({ host: 'localhost:9' })), true)
  assert.equal(authorizeHeaders(make({ host: 'example.com' })), false)
})

test('API 核心：鉴权、方法、未知端点', async () => {
  const core = createApiCore(normalizeConfig({ workRoot: FIXTURE }))

  const crossSite = await core(caller({ headers: { 'sec-fetch-site': 'cross-site' } }))
  assert.equal(crossSite.status, 403)

  const wrongMethod = await core(caller({ method: 'POST' }))
  assert.equal(wrongMethod.status, 405)

  const missing = await core(caller({ pathname: '/resume-workbench/api/nope' }))
  assert.equal(missing.status, 404)

  const ok = await core(caller())
  assert.equal(ok.status, 200)
  assert.equal(ok.body.phase, 'P2-local')
  assert.equal(ok.body.writeMode, 'off')
})

test('写端点拒绝越界与过期预览', async () => {
  const core = createApiCore(normalizeConfig({ workRoot: FIXTURE }))
  const noBody = await core(caller({
    method: 'POST',
    pathname: '/resume-workbench/api/cv/commit',
    body: null,
  }))
  assert.equal(noBody.status, 400)

  const unknown = await core(caller({
    method: 'POST',
    pathname: '/resume-workbench/api/cv/commit',
    body: { previewId: 'missing' },
  }))
  assert.equal(unknown.status, 409)
  assert.equal(unknown.body.code, 'PREVIEW_NOT_FOUND')

  const download = await core(caller({
    pathname: '/resume-workbench/api/cv/download',
    query: 'id=nope',
  }))
  assert.equal(download.status, 404)
})

test('rewriteIndex 去掉 CDN 并注入 shim', () => {
  const html = '<html><head><script src="https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js" defer></script></head><body></body></html>'
  const out = rewriteIndex(html)
  assert.ok(!out.includes('cdn.jsdelivr.net'), 'CDN 脚本必须被移除')
  assert.ok(out.includes('resume-shim.js'), '必须注入 shim')
  assert.ok(SHIM_SOURCE.includes('/resume-workbench/api/cv'))
  assert.ok(SHIM_SOURCE.includes('/preview'))
  assert.ok(SHIM_SOURCE.includes("source: 'dsh-resume'"))
})

test('readAsset 拒绝逃逸与未知扩展名', () => {
  const cvDir = join(FIXTURE, 'manuscript', 'resumes', 'internship-html')
  assert.equal(readAsset(cvDir, 'resume-data.js')?.type, 'text/javascript; charset=utf-8')
  assert.equal(readAsset(cvDir, '../web-application/活动稿.md'), null)
  assert.equal(readAsset(cvDir, '..%2f..%2fAGENTS.md'), null)
  assert.equal(readAsset(cvDir, 'resume-data.js/../../../package.json'), null)
  assert.equal(readAsset(cvDir, 'nope.js'), null)
})

test('diffResume 只报真正变化的叶子字段', () => {
  const before = { basics: { name: 'A', email: 'x' }, education: [{ school: 'S1' }] }
  const after = { basics: { name: 'A', email: 'y' }, education: [{ school: 'S2' }] }
  const changes = diffResume(before, after)
  assert.deepEqual(changes.map((item) => item.path).sort(), ['basics.email', 'education[0].school'])
})

test('写入链路：预览 → 提交 → 备份，全部落在临时工作区', { skip: !hasServerPy && '缺少项目 server.py' }, async () => {
  const { mkdir, cp } = await import('node:fs/promises')
  const root = await mkdtemp(join(tmpdir(), 'dsh-resume-write-'))
  try {
    const cvDir = join(root, 'manuscript', 'resumes', 'internship-html')
    await mkdir(cvDir, { recursive: true })
    await cp(join(FIXTURE, 'manuscript', 'resumes', 'internship-html', 'resume-data.js'), join(cvDir, 'resume-data.js'))
    await cp(SERVER_PY_SOURCE, join(cvDir, 'server.py'))

    const editor = createCvEditor(normalizeConfig({ workRoot: root }))
    const original = parseSource(await readFile(join(cvDir, 'resume-data.js'), 'utf8'))

    const changed = structuredClone(original)
    changed.basics.intent = '示例岗位（已改）'

    const preview = await editor.preview(changed)
    assert.equal(preview.ok, true, JSON.stringify(preview))
    assert.ok(preview.changes.some((item) => item.path === 'basics.intent'))

    const committed = await editor.commit(preview.previewId)
    assert.equal(committed.ok, true, JSON.stringify(committed))
    assert.ok(committed.backup.includes('备份/dsh/'), committed.backup)

    const written = await readFile(join(cvDir, 'resume-data.js'), 'utf8')
    assert.ok(written.includes('示例岗位（已改）'))
    const backupText = await readFile(join(cvDir, committed.backup), 'utf8')
    assert.ok(backupText.includes('示例岗位'), '备份必须是写入前的内容')

    const replay = await editor.commit(preview.previewId)
    assert.equal(replay.ok, false)
    assert.equal(replay.code, 'PREVIEW_USED')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('网申模板：读取中文标签、提交一次修改、旧 revision 被拒', async () => {
  const { mkdir, cp } = await import('node:fs/promises')
  const root = await mkdtemp(join(tmpdir(), 'dsh-resume-wa-'))
  try {
    const target = join(root, 'project')
    await mkdir(target, { recursive: true })
    await cp(FIXTURE, target, { recursive: true })

    const editor = createWaEditor(normalizeConfig({ workRoot: target }))
    const master = await editor.read()
    assert.equal(master.ok, true, JSON.stringify(master))
    assert.equal(master.fields['basic.name'], '示例姓名')
    assert.equal(master.labels['basic.name'].label, '名称')
    assert.ok(master.companies.some((company) => company.name === '示例公司甲'))

    const written = await editor.write(master.revision, { 'basic.intent': '示例岗位（已改）' })
    assert.equal(written.ok, true, JSON.stringify(written))
    assert.ok(written.revision)

    const after = await editor.read()
    assert.equal(after.fields['basic.intent'], '示例岗位（已改）')

    const conflict = await editor.write(master.revision, { 'basic.intent': '另一个值' })
    assert.equal(conflict.ok, false)
    assert.equal(conflict.code, 'CONFLICT')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('正式源被改动后拒绝提交', { skip: !hasServerPy && '缺少项目 server.py' }, async () => {
  const { mkdir, cp } = await import('node:fs/promises')
  const root = await mkdtemp(join(tmpdir(), 'dsh-resume-conflict-'))
  try {
    const cvDir = join(root, 'manuscript', 'resumes', 'internship-html')
    await mkdir(cvDir, { recursive: true })
    await cp(join(FIXTURE, 'manuscript', 'resumes', 'internship-html', 'resume-data.js'), join(cvDir, 'resume-data.js'))
    await cp(SERVER_PY_SOURCE, join(cvDir, 'server.py'))

    const editor = createCvEditor(normalizeConfig({ workRoot: root }))
    const data = parseSource(await readFile(join(cvDir, 'resume-data.js'), 'utf8'))
    const preview = await editor.preview({ ...data, basics: { ...data.basics, intent: '并发改动' } })
    assert.equal(preview.ok, true)

    await writeFile(join(cvDir, 'resume-data.js'), 'window.resumeData = {"basics":{},"education":[],"highlights":[],"industryExperience":[],"researchExperience":[],"publications":[],"honors":[],"skills":[],"software":[]};\n')

    const conflict = await editor.commit(preview.previewId)
    assert.equal(conflict.ok, false)
    assert.equal(conflict.code, 'SOURCE_CHANGED')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
