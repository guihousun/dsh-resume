/**
 * P2：投递进度的导入 / 合并 / 导出。
 *
 * 旧页面的记录存在浏览器 localStorage（sgh-career-tracker-v1），插件读不到别的
 * origin 的存储，所以只支持「本人导出 JSON → 预览合并 → 确认写入 → 再导出」。
 * 合并规则固定且可审查：同 id 且内容不同时，只有时间戳更新的一方才覆盖。
 */
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const STORAGE_DIR = join(homedir(), '.dsh', 'plugin-data', 'dsh-resume')
// 测试可指向临时文件，避免污染真实进度存储。
const STORAGE_FILE = process.env.DSH_RESUME_TRACKER_FILE || join(STORAGE_DIR, 'tracker.json')

function emptyDocument() {
  return { schema: 1, savedAt: null, records: [], importedAt: null }
}

function stampOf(record) {
  const value = record && (record.updatedAt || record.savedAt || record.updated)
  if (typeof value === 'number') return value
  if (typeof value === 'string') {
    const parsed = Date.parse(value)
    return Number.isNaN(parsed) ? 0 : parsed
  }
  return 0
}

function summaryOf(record) {
  if (!record || typeof record !== 'object') return { id: null }
  return {
    id: record.id ?? null,
    company: record.company ?? record.name ?? '',
    role: record.position ?? record.role ?? '',
    status: record.status ?? '',
    updatedAt: record.updatedAt ?? record.savedAt ?? null,
  }
}

export function readDocument() {
  if (!existsSync(STORAGE_FILE)) return emptyDocument()
  try {
    const parsed = JSON.parse(readFileSync(STORAGE_FILE, 'utf8'))
    if (!parsed || !Array.isArray(parsed.records)) return emptyDocument()
    return parsed
  } catch {
    return emptyDocument()
  }
}

function writeDocument(document) {
  mkdirSync(STORAGE_DIR, { recursive: true })
  const temporary = STORAGE_FILE + '.tmp'
  writeFileSync(temporary, JSON.stringify(document, null, 2) + '\n', 'utf8')
  renameSync(temporary, STORAGE_FILE)
}

/** 解析旧页面导出的 JSON；结构不对就整体拒绝，不做部分导入。 */
export function parseExport(text) {
  let parsed
  try {
    parsed = JSON.parse(String(text || '').trim())
  } catch {
    return { ok: false, error: '不是有效的 JSON' }
  }
  if (!parsed || typeof parsed !== 'object') return { ok: false, error: 'JSON 根必须是对象' }
  if (parsed.schema !== 1) return { ok: false, error: 'schema 必须为 1（这是旧进度页的导出格式）' }
  if (!Array.isArray(parsed.records)) return { ok: false, error: '缺少 records 数组' }
  const invalid = parsed.records.find((record) => !record || typeof record !== 'object' || record.id == null)
  if (invalid) return { ok: false, error: '存在缺少 id 的记录，拒绝导入' }
  return { ok: true, document: parsed }
}

export function createTracker() {
  const pending = new Map()

  function state() {
    const document = readDocument()
    return {
      ok: true,
      savedAt: document.savedAt,
      importedAt: document.importedAt,
      count: document.records.length,
      records: document.records.map((record) => ({ ...record })),
      storage: STORAGE_FILE.replace(homedir(), '~'),
    }
  }

  /** 只生成合并计划，不写盘；返回一次性 token 供 commit 使用。 */
  function previewImport(text) {
    const parsed = parseExport(text)
    if (!parsed.ok) return parsed
    const current = readDocument()
    const byId = new Map(current.records.map((record) => [record.id, record]))
    const added = []
    const updated = []
    const kept = []
    const unchanged = []
    for (const incoming of parsed.document.records) {
      const existing = byId.get(incoming.id)
      if (!existing) {
        added.push(summaryOf(incoming))
        continue
      }
      if (JSON.stringify(existing) === JSON.stringify(incoming)) {
        unchanged.push(summaryOf(incoming))
        continue
      }
      if (stampOf(incoming) > stampOf(existing)) updated.push(summaryOf(incoming))
      else kept.push(summaryOf(existing))
    }
    const token = randomUUID()
    pending.set(token, {
      createdAt: Date.now(),
      document: parsed.document,
      incoming: parsed.document.records,
    })
    while (pending.size > 5) pending.delete(pending.keys().next().value)
    return {
      ok: true,
      token,
      exportedAt: parsed.document.savedAt ?? null,
      incoming: parsed.document.records.length,
      current: current.records.length,
      added,
      updated,
      kept,
      unchanged,
    }
  }

  function commitImport(token) {
    const entry = pending.get(token)
    if (!entry) return { ok: false, code: 'PREVIEW_NOT_FOUND', error: '合并预览已失效，请重新导入' }
    if (Date.now() - entry.createdAt > 10 * 60 * 1000) {
      pending.delete(token)
      return { ok: false, code: 'PREVIEW_EXPIRED', error: '合并预览已过期' }
    }
    pending.delete(token)
    const current = readDocument()
    const byId = new Map(current.records.map((record) => [record.id, record]))
    for (const incoming of entry.incoming) {
      const existing = byId.get(incoming.id)
      if (!existing) {
        byId.set(incoming.id, incoming)
        continue
      }
      if (JSON.stringify(existing) === JSON.stringify(incoming)) continue
      if (stampOf(incoming) > stampOf(existing)) byId.set(incoming.id, incoming)
    }
    const next = {
      schema: 1,
      savedAt: entry.document.savedAt ?? current.savedAt,
      importedAt: new Date().toISOString(),
      records: [...byId.values()],
    }
    writeDocument(next)
    const digest = createHash('sha256').update(JSON.stringify(next.records)).digest('hex')
    return { ok: true, count: next.records.length, revision: digest.slice(0, 12) }
  }

  /** 直接在某条记录上增改（面板里编辑时用），不经过导入合并。 */
  function upsertRecord(record) {
    if (!record || typeof record !== 'object') return { ok: false, error: '记录必须是对象' }
    const company = String(record.company || '').trim()
    if (!company) return { ok: false, error: '公司不能为空' }
    const document = readDocument()
    const id = record.id || ('r-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6))
    const next = {
      ...record,
      id,
      company,
      updatedAt: Date.now(),
    }
    const index = document.records.findIndex((item) => item.id === id)
    const records = document.records.slice()
    if (index >= 0) records[index] = { ...records[index], ...next }
    else records.push(next)
    writeDocument({ ...document, schema: 1, savedAt: document.savedAt, records })
    return { ok: true, id, count: records.length }
  }

  function deleteRecord(id) {
    if (!id) return { ok: false, error: '缺少记录 id' }
    const document = readDocument()
    const records = document.records.filter((item) => item.id !== id)
    if (records.length === document.records.length) return { ok: false, error: '未找到该记录' }
    writeDocument({ ...document, schema: 1, records })
    return { ok: true, count: records.length }
  }

  function exportDocument() {
    const document = readDocument()
    return {
      ok: true,
      filename: 'tracker-export-' + new Date().toISOString().slice(0, 10) + '.json',
      document: {
        schema: 1,
        savedAt: document.savedAt ?? new Date().toISOString().slice(0, 10),
        records: document.records,
      },
    }
  }

  return { state, previewImport, commitImport, exportDocument, upsertRecord, deleteRecord }
}
