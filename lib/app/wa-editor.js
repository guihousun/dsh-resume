/**
 * P2：网申材料（活动稿）的读取、字段提交与附件解析。
 * 全部转调项目自己的 sync / editor_server，插件不重写校验、字数限制或派生逻辑。
 */
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { WA_DIR, resolvePython } from './workbench.js'

const BRIDGE = fileURLToPath(new URL('../bridge/wa_bridge.py', import.meta.url))

function runBridge(command, input, { cwd, timeoutMs }) {
  return new Promise((resolvePromise) => {
    const child = spawn(command, [BRIDGE], {
      cwd,
      windowsHide: true,
      env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' },
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      try { child.kill() } catch {}
    }, timeoutMs)
    child.stdout.on('data', (chunk) => { if (stdout.length < 4_000_000) stdout += String(chunk) })
    child.stderr.on('data', (chunk) => { if (stderr.length < 20_000) stderr += String(chunk) })
    child.on('error', (error) => {
      clearTimeout(timer)
      resolvePromise({ ok: false, stdout, stderr: stderr + String(error), timedOut })
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      resolvePromise({ ok: code === 0 && !timedOut, stdout, stderr, timedOut })
    })
    child.stdin.end(JSON.stringify(input), 'utf8')
  })
}

function parseJson(text) {
  try {
    return JSON.parse(String(text || '').trim())
  } catch {
    return null
  }
}


/** 从活动稿的 \`### 标题\` + \`<!-- field:id -->\` 提取中文标签与栏目。 */
export function parseLabels(markdown) {
  const labels = {}
  const sections = []
  let section = ''
  let heading = ''
  for (const raw of String(markdown || '').split(/\r?\n/)) {
    const line = raw.trim()
    const h2 = /^##\s+(.+)$/.exec(line)
    if (h2) {
      section = h2[1].trim()
      if (section && !sections.includes(section)) sections.push(section)
      continue
    }
    const h3 = /^###\s+(.+)$/.exec(line)
    if (h3) {
      heading = h3[1].trim()
      continue
    }
    const field = /^<!--\s*field:([\w.-]+)\s*-->$/.exec(line)
    if (field && heading) {
      labels[field[1]] = { label: heading, section }
      heading = ''
    }
  }
  return { labels, sections }
}

/** 读取 companies/*.json：每个公司的栏目、中文字段名与字段来源。 */
export function readCompanies(dir) {
  if (!existsSync(dir)) return []
  const companies = []
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.json')).sort()) {
    let json
    try {
      json = JSON.parse(readFileSync(dir + '\\' + file, 'utf8'))
    } catch {
      continue
    }
    const fields = []
    for (const section of json.sections || []) {
      for (const field of section.fields || []) {
        fields.push({
          label: field.label || field.ref || field.attachment || '',
          section: section.title || '',
          ref: field.ref || null,
          literal: field.literal != null ? String(field.literal) : null,
          attachment: field.attachment || null,
          derived: Boolean(field.format || field.append),
          required: Boolean(field.required),
          max: typeof field.max === 'number' ? field.max : null,
        })
      }
    }
    companies.push({ id: file.replace(/\.json$/, ''), name: json.company || file.replace(/\.json$/, ''), output: json.output || null, fields })
  }
  return companies.sort((a, b) => a.name.localeCompare(b.name, 'zh'))
}

export function createWaEditor(config) {
  const waDir = () => `${config.workRoot}\\${WA_DIR.replace(/\//g, '\\')}`

  async function call(input, timeoutMs = config.timeoutMs) {
    if (!existsSync(waDir())) return { ok: false, error: '未找到网申活动稿目录' }
    if (!existsSync(`${waDir()}\\sync.py`)) return { ok: false, error: '未找到 sync.py' }
    const python = await resolvePython(config)
    if (!python) return { ok: false, error: '未找到可用的 Python 解释器' }
    const result = await runBridge(python.path, input, { cwd: waDir(), timeoutMs })
    const parsed = parseJson(result.stdout)
    if (!parsed) {
      return { ok: false, error: result.stderr.slice(0, 400) || (result.timedOut ? '桥接超时' : '网申桥执行失败') }
    }
    return parsed
  }

  async function read() {
    const result = await call({ mode: 'read' })
    if (!result.ok) return result
    const fields = result.fields && typeof result.fields === 'object' ? result.fields : {}
    let meta = { labels: {}, sections: [] }
    try {
      meta = parseLabels(readFileSync(waDir() + '\\活动稿.md', 'utf8'))
    } catch {}
    return {
      ok: true,
      revision: result.revision,
      count: Object.keys(fields).length,
      fields,
      labels: meta.labels,
      sections: meta.sections,
      companies: readCompanies(waDir() + '\\companies'),
    }
  }

  async function write(revision, changes) {
    if (!revision || typeof revision !== 'string') return { ok: false, code: 'INVALID', error: '缺少 revision' }
    if (!changes || typeof changes !== 'object' || Object.keys(changes).length === 0) {
      return { ok: false, code: 'INVALID', error: '没有要保存的字段' }
    }
    const result = await call({ mode: 'write', revision, changes }, Math.max(config.timeoutMs, 120_000))
    if (!result.ok) return result
    return {
      ok: true,
      revision: result.result && result.result.revision,
      backup: result.result && result.result.backup,
      updated: (result.result && result.result.updated) || [],
    }
  }

  async function attachments() {
    const result = await call({ mode: 'attachments' })
    if (!result.ok) return result
    // path 只留在服务端，响应里剥掉。
    return {
      ok: true,
      items: (result.items || []).map(({ path, ...rest }) => rest),
    }
  }

  async function attachmentPath(id) {
    if (typeof id !== 'string' || !id) return null
    const result = await call({ mode: 'attachment', id })
    if (!result.ok || !result.item || !result.item.exists || !result.item.path) return null
    return { path: result.item.path, name: result.item.name, mime: result.item.mime, size: result.item.size }
  }

  return { read, write, attachments, attachmentPath, waDir }
}
