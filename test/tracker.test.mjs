import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

// 必须在导入前设置，模块读取环境决定存储位置。
const dir = await mkdtemp(join(tmpdir(), 'dsh-resume-tracker-'))
process.env.DSH_RESUME_TRACKER_FILE = join(dir, 'tracker.json')

const { createTracker, parseExport } = await import('../lib/app/tracker.js')

const exported = (records) => JSON.stringify({ schema: 1, savedAt: '2026-11-30', records })

test('parseExport 拒绝错误结构', () => {
  assert.equal(parseExport('not json').ok, false)
  assert.equal(parseExport('{"schema":2,"records":[]}').ok, false)
  assert.equal(parseExport('{"schema":1}').ok, false)
  assert.equal(parseExport('{"schema":1,"records":[{"company":"x"}]}').ok, false, '缺 id 必须整体拒绝')
  assert.equal(parseExport(exported([])).ok, true)
})

test('首次导入：空库全量新增', () => {
  const tracker = createTracker()
  const preview = tracker.previewImport(exported([
    { id: 'a', company: '示例甲', status: '已投递', updatedAt: 100 },
    { id: 'b', company: '示例乙', status: '待确认', updatedAt: 100 },
  ]))
  assert.equal(preview.ok, true)
  assert.equal(preview.added.length, 2)
  assert.equal(preview.kept.length, 0)

  const committed = tracker.commitImport(preview.token)
  assert.equal(committed.ok, true)
  assert.equal(committed.count, 2)

  const state = tracker.state()
  assert.equal(state.count, 2)
  assert.equal(state.records[0].company, '示例甲')
})

test('合并规则：新时间戳覆盖、旧时间戳保留、相同跳过', () => {
  const tracker = createTracker()
  const preview = tracker.previewImport(exported([
    { id: 'a', company: '示例甲', status: '已约面', updatedAt: 200 },   // 更新 → 覆盖
    { id: 'b', company: '示例乙', status: '待确认', updatedAt: 50 },    // 更旧 → 保留本地
    { id: 'c', company: '示例丙', status: '已投递', updatedAt: 100 },   // 新增
  ]))
  assert.equal(preview.ok, true)
  assert.equal(preview.updated.length, 1)
  assert.equal(preview.kept.length, 1)
  assert.equal(preview.added.length, 1)

  tracker.commitImport(preview.token)
  const byId = Object.fromEntries(tracker.state().records.map((record) => [record.id, record]))
  assert.equal(byId.a.status, '已约面', '更新的记录应覆盖')
  assert.equal(byId.b.status, '待确认', '更旧的记录不得回退本地状态')
  assert.equal(byId.c.status, '已投递')
})

test('相同内容不重复写入，且预览不能重放', () => {
  const tracker = createTracker()
  const before = tracker.state().count
  const preview = tracker.previewImport(exported([
    { id: 'a', company: '示例甲', status: '已约面', updatedAt: 200 },
  ]))
  assert.equal(preview.unchanged.length, 1)
  assert.equal(preview.added.length, 0)
  tracker.commitImport(preview.token)
  assert.equal(tracker.state().count, before)

  const replay = tracker.commitImport(preview.token)
  assert.equal(replay.ok, false)
  assert.equal(replay.code, 'PREVIEW_NOT_FOUND')
})

test('导出结构可用于旧页面回填', () => {
  const tracker = createTracker()
  const exportedDoc = tracker.exportDocument()
  assert.equal(exportedDoc.document.schema, 1)
  assert.ok(Array.isArray(exportedDoc.document.records))
  assert.match(exportedDoc.filename, /^tracker-export-\d{4}-\d{2}-\d{2}\.json$/)
})

test.after(async () => {
  await rm(dir, { recursive: true, force: true })
})
