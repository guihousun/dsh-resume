/**
 * dsh-resume 应用层：只读快照与诊断。
 *
 * 这一层不 import 任何 DSH 包，也不写任何文件；它只读两套既有权威：
 *   - manuscript/resumes/internship-html/resume-data.js   正式简历源
 *   - manuscript/resumes/web-application/source-priority.json + 活动稿派生状态
 * 返回值只含计数、哈希与时间戳，不含履历正文；正文只在浏览器里渲染。
 */
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import net from 'node:net'
import { mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve, sep } from 'node:path'

export const PLUGIN_ID = 'dsh-resume'
export const API_PREFIX = '/resume-workbench/api/'
export const PANEL_ID = 'resume-workbench'

/** 工作台目录结构（相对工作根）。 */
export const CV_DIR = 'manuscript/resumes/internship-html'
export const WA_DIR = 'manuscript/resumes/web-application'

/** 插件自己的本地配置：不需要改 profile 的 YAML。 */
export const CONFIG_DIR = join(homedir(), '.dsh', 'plugin-data', 'dsh-resume')
const CONFIG_FILE = join(CONFIG_DIR, 'config.json')

export function readStoredConfig() {
  try {
    return JSON.parse(readFileSync(CONFIG_FILE, 'utf8'))
  } catch {
    return {}
  }
}

export function writeStoredConfig(patch) {
  const next = { ...readStoredConfig(), ...patch }
  mkdirSync(CONFIG_DIR, { recursive: true })
  writeFileSync(CONFIG_FILE, JSON.stringify(next, null, 2) + '\n', 'utf8')
  return next
}

function pickString(...values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim()
  }
  return ''
}

/**
 * 工作根解析顺序：插件行配置 > 环境变量 DSH_RESUME_ROOT > 本地 config.json。
 * 都为空时返回空字符串——面板会显示「设置工作台」引导。
 */
export function normalizeConfig(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const stored = readStoredConfig()
  const workRoot = pickString(source.workRoot, process.env.DSH_RESUME_ROOT, stored.workRoot)
  return {
    workRoot: workRoot ? resolve(workRoot) : '',
    configured: Boolean(workRoot),
    writeMode: 'off',
    pythonPath: pickString(source.pythonPath, stored.pythonPath),
    timeoutMs: Number.isFinite(source.timeoutMs) && source.timeoutMs > 0 ? source.timeoutMs : 20_000,
  }
}

export function sha256File(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex')
}

/** 目标必须落在 root 内（含 root 本身）；用于任何路径解析，杜绝 ../ 逃逸。 */
export function isInside(root, target) {
  const base = resolve(root)
  const candidate = resolve(target)
  if (candidate === base) return true
  const prefix = base.endsWith(sep) ? base : base + sep
  return candidate.startsWith(prefix)
}

/** resume-data.js 是 `window.resumeData = <JSON>;`，按 JSON 解析，不执行脚本。 */
export function parseResumeSource(text) {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) throw new Error('resume-data.js 中找不到对象字面量')
  const data = JSON.parse(text.slice(start, end + 1))
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('resumeData 必须是对象')
  }
  return data
}

function arraySummary(data) {
  return Object.entries(data)
    .filter(([, value]) => Array.isArray(value))
    .map(([key, value]) => ({ key, count: value.length }))
}

function safeStat(file) {
  try {
    const stat = statSync(file)
    return { bytes: stat.size, modifiedAt: stat.mtimeMs, isFile: stat.isFile() }
  } catch {
    return null
  }
}

export function summarizeCv(root) {
  const dir = join(root, CV_DIR)
  const source = join(dir, 'resume-data.js')
  const stat = safeStat(source)
  if (!stat || !stat.isFile) {
    return { present: false, dir, reason: '未找到 resume-data.js' }
  }
  let hash = null
  let arrays = null
  let parseError = null
  try {
    hash = sha256File(source)
    arrays = arraySummary(parseResumeSource(readFileSync(source, 'utf8')))
  } catch (error) {
    parseError = error instanceof Error ? error.message : String(error)
  }
  const backupDir = join(dir, '备份', 'cli')
  const pdfDir = join(dir, 'output', 'pdf')
  let pdfs = 0
  let latestPdfAt = null
  if (existsSync(pdfDir)) {
    for (const entry of readdirSync(pdfDir)) {
      if (!entry.toLowerCase().endsWith('.pdf')) continue
      const pdfStat = safeStat(join(pdfDir, entry))
      if (!pdfStat) continue
      pdfs += 1
      if (latestPdfAt === null || pdfStat.modifiedAt > latestPdfAt) latestPdfAt = pdfStat.modifiedAt
    }
  }
  return {
    present: true,
    dir,
    hash,
    bytes: stat.bytes,
    modifiedAt: stat.modifiedAt,
    arrays,
    parseError,
    backups: existsSync(backupDir) ? readdirSync(backupDir).length : 0,
    pdfs,
    latestPdfAt,
  }
}

export function summarizeWa(root) {
  const dir = join(root, WA_DIR)
  if (!existsSync(dir)) return { present: false, dir, reason: '未找到 web-application 目录' }

  let syncedHash = null
  let lastSynced = null
  let priorityError = null
  const priorityFile = join(dir, 'source-priority.json')
  if (existsSync(priorityFile)) {
    try {
      const priority = JSON.parse(readFileSync(priorityFile, 'utf8'))
      syncedHash = typeof priority.synced_resume_sha256 === 'string' ? priority.synced_resume_sha256 : null
      lastSynced = typeof priority.last_synced === 'string' ? priority.last_synced : null
    } catch (error) {
      priorityError = error instanceof Error ? error.message : String(error)
    }
  }

  const formalSource = join(root, CV_DIR, 'resume-data.js')
  const sourceHash = existsSync(formalSource) ? sha256File(formalSource) : null
  const stale = Boolean(syncedHash && sourceHash && syncedHash !== sourceHash)

  const companiesDir = join(dir, 'companies')
  const companies = existsSync(companiesDir)
    ? readdirSync(companiesDir).filter((entry) => entry.endsWith('.json')).length
    : 0

  let attachments = null
  const manifestFile = join(dir, 'attachments', 'manifest.json')
  if (existsSync(manifestFile)) {
    try {
      const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'))
      attachments = Array.isArray(manifest.items) ? manifest.items.length : null
    } catch {
      attachments = null
    }
  }

  return {
    present: true,
    dir,
    sourceHash,
    syncedHash,
    lastSynced,
    stale,
    companies,
    attachments,
    priorityError,
  }
}

export function summarizeTracker(root) {
  const file = join(root, WA_DIR, '秋招进度.html')
  const stat = safeStat(file)
  return {
    present: Boolean(stat),
    bytes: stat ? stat.bytes : null,
    modifiedAt: stat ? stat.modifiedAt : null,
    // 记录存在浏览器 localStorage（sgh-career-tracker-v1），服务端读不到条数。
    records: null,
    note: '投递记录保存在浏览器本地，插件不读取、也不搬动浏览器存储。',
  }
}

/** 常见 Python 安装位置：宿主进程的 PATH 往往不含 conda，需要主动找。 */
export function pythonCandidates(env = process.env) {
  const found = []
  const home = env.USERPROFILE || env.HOME || ''
  for (const dir of ['miniconda3', 'anaconda3', 'miniforge3', 'mambaforge']) {
    if (home) found.push(join(home, dir, 'python.exe'))
  }
  const localAppData = env.LOCALAPPDATA || ''
  if (localAppData) {
    const root = join(localAppData, 'Programs', 'Python')
    if (existsSync(root)) {
      for (const entry of readdirSync(root)) {
        found.push(join(root, entry, 'python.exe'))
      }
    }
  }
  found.push(
    'C:\\Python313\\python.exe',
    'C:\\Python312\\python.exe',
    'C:\\Python311\\python.exe',
    'python',
    'py',
    'python3',
  )
  return found.filter((item) => !item.includes('WindowsApps'))
}

/** 解析可用的 Python：配置 > 环境变量 > 常见安装位置 > PATH 命令。 */
export async function resolvePython(config, env = process.env) {
  const candidates = []
  if (config.pythonPath) candidates.push(config.pythonPath)
  if (env.DSH_RESUME_PYTHON) candidates.push(env.DSH_RESUME_PYTHON)
  candidates.push(...pythonCandidates(env))
  for (const candidate of [...new Set(candidates)]) {
    if (candidate.endsWith('python.exe') && !existsSync(candidate)) continue
    const version = await probePython(candidate)
    if (version) return { path: candidate, version }
  }
  return null
}

function probePython(command, timeoutMs = 4_000) {
  return new Promise((resolvePromise) => {
    let settled = false
    const finish = (value) => {
      if (settled) return
      settled = true
      resolvePromise(value)
    }
    let child
    try {
      child = spawn(command, ['-c', 'import sys;print(sys.version.split()[0])'], {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch {
      finish(null)
      return
    }
    const timer = setTimeout(() => {
      try { child.kill() } catch {}
      finish(null)
    }, timeoutMs)
    let stdout = ''
    child.stdout?.on('data', (chunk) => { stdout += String(chunk) })
    child.on('error', () => { clearTimeout(timer); finish(null) })
    child.on('close', (code) => {
      clearTimeout(timer)
      const version = stdout.trim()
      finish(code === 0 && /^\d+\.\d+/.test(version) ? version : null)
    })
  })
}

/** 子进程统一用 UTF-8，避免 Windows 控制台代码页把中文写成 GBK。 */
function pythonEnv(env = process.env) {
  return { ...env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' }
}

/** 项目 CLI 的 JSON 可能带出姓名等个人字段；只保留结构与计数。 */
const SENSITIVE_KEYS = /^(name|email|phone|mobile|id|idNumber|idCard|avatar|photo|address|birthday|qq|wechat)$/i

export function redactPersonal(value, depth = 0) {
  if (depth > 6 || value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map((item) => redactPersonal(item, depth + 1))
  const output = {}
  for (const [key, item] of Object.entries(value)) {
    if (SENSITIVE_KEYS.test(key)) continue
    output[key] = redactPersonal(item, depth + 1)
  }
  return output
}

/** 固定命令 + 固定参数数组，不经 shell；带超时与输出上限。 */
export function runCommand(command, args, { cwd, timeoutMs = 20_000, env } = {}) {
  return new Promise((resolvePromise) => {
    const child = spawn(command, args, {
      cwd,
      windowsHide: true,
      env: env ?? process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      try { child.kill() } catch {}
    }, timeoutMs)
    child.stdout?.on('data', (chunk) => {
      if (stdout.length < 200_000) stdout += String(chunk)
    })
    child.stderr?.on('data', (chunk) => {
      if (stderr.length < 20_000) stderr += String(chunk)
    })
    child.on('error', (error) => {
      clearTimeout(timer)
      resolvePromise({ ok: false, code: null, stdout, stderr: stderr + String(error), timedOut })
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      resolvePromise({ ok: code === 0 && !timedOut, code, stdout, stderr, timedOut })
    })
  })
}

function parseJsonOutput(text) {
  const trimmed = String(text || '').trim()
  if (!trimmed) return null
  try {
    return JSON.parse(trimmed)
  } catch {}
  // CLI 可能在 JSON 前后打印少量提示行，取最后一个大括号块再试一次。
  const start = trimmed.indexOf('{')
  const end = trimmed.lastIndexOf('}')
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(trimmed.slice(start, end + 1))
    } catch {}
  }
  return null
}

function portOpen(port, timeoutMs = 800) {
  return new Promise((resolvePromise) => {
    const socket = net.connect({ host: '127.0.0.1', port })
    const done = (value) => {
      socket.destroy()
      resolvePromise(value)
    }
    socket.once('connect', () => done(true))
    socket.once('error', () => done(false))
    socket.setTimeout(timeoutMs, () => done(false))
  })
}

export function createWorkbench(config) {
  const timeoutMs = config.timeoutMs

  async function status() {
    const root = config.workRoot
    const rootExists = existsSync(root)
    return {
      ok: true,
      plugin: PLUGIN_ID,
      configured: Boolean(config.workRoot),
      version: '0.4.0',
      phase: 'P2-local',
      writeMode: config.writeMode,
      capabilities: ['read', 'diagnose', 'preview', 'commit', 'export', 'wa-edit', 'attachments', 'tracker'],
      workRoot: root,
      rootExists,
      modules: rootExists
        ? {
            cv: summarizeCv(root),
            wa: summarizeWa(root),
            tracker: summarizeTracker(root),
          }
        : { cv: { present: false }, wa: { present: false }, tracker: { present: false } },
    }
  }

  async function diagnostics() {
    const root = config.workRoot
    const python = await resolvePython(config)
    const [cvPort, waPort] = await Promise.all([portOpen(8768), portOpen(8769)])
    return {
      ok: true,
      workRoot: root,
      rootExists: existsSync(root),
      node: process.version,
      python,
      cvDirExists: existsSync(join(root, CV_DIR)),
      waDirExists: existsSync(join(root, WA_DIR)),
      localServices: { cv: cvPort, wa: waPort },
      hints: [
        '首版仅只读：没有写端点，不会改动任何履历文件。',
        '正式简历校验与网申同步检查都在项目目录内执行，输出只回到本机浏览器。',
        '旧 8768/8769 服务仍可独立使用，与本插件互不影响。',
      ],
    }
  }

  async function validateCv() {
    const dir = join(config.workRoot, CV_DIR)
    if (!isInside(config.workRoot, dir) || !existsSync(join(dir, 'html_cv_cli.py'))) {
      return { ok: false, error: '未找到 html_cv_cli.py（工作根或目录配置不对）' }
    }
    const python = await resolvePython(config)
    if (!python) return { ok: false, error: '未找到可用的 Python 解释器' }
    const result = await runCommand(python.path, ['html_cv_cli.py', 'validate', '--json'], {
      cwd: dir,
      timeoutMs,
      env: pythonEnv(),
    })
    return {
      ok: result.ok,
      exitCode: result.code,
      timedOut: result.timedOut,
      python: `${python.path} ${python.version}`,
      // 项目 CLI 会返回姓名等个人字段；这里只回结构与计数。
      result: redactPersonal(parseJsonOutput(result.stdout)),
      stderr: result.stderr.slice(0, 800),
    }
  }

  async function checkWa() {
    const dir = join(config.workRoot, WA_DIR)
    if (!isInside(config.workRoot, dir) || !existsSync(join(dir, 'sync.py'))) {
      return { ok: false, error: '未找到 sync.py（工作根或目录配置不对）' }
    }
    const python = await resolvePython(config)
    if (!python) return { ok: false, error: '未找到可用的 Python 解释器' }
    const result = await runCommand(python.path, ['sync.py', 'check'], {
      cwd: dir,
      timeoutMs,
      env: pythonEnv(),
    })
    return {
      // 退出码 2 是「正式源已变、派生稿过期」的预期结果，不是故障。
      ok: result.code === 0 || result.code === 2,
      exitCode: result.code,
      stale: result.code === 2,
      timedOut: result.timedOut,
      python: `${python.path} ${python.version}`,
      output: result.stdout.split('\n').filter(Boolean).slice(-12).join('\n').slice(0, 2000),
      stderr: result.stderr.slice(0, 800),
    }
  }

  return { status, diagnostics, validateCv, checkWa }
}
