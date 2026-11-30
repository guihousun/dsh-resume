/**
 * P1：正式简历的同源托管与写入协议。
 *
 * 原则：编辑面继续用既有的 index.html + script.js（IME、撤销、重排都不重写），
 * 插件只做三件事——把页面从 DSH 自己的 origin 发出去、把保存动作变成
 * 「预览 → 本人确认 → 版本校验 → 备份 → 提交」、把导出限制在临时目录。
 */
import { spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { CV_DIR, isInside, resolvePython, runCommand, sha256File } from './workbench.js'

export const CV_PREFIX = '/resume-workbench/cv'

const BRIDGE = fileURLToPath(new URL('../bridge/resume_bridge.py', import.meta.url))

const ASSET_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
}

/** 页面在沙箱里跑的胶水：拦截保存动作，交给面板预览与确认。 */
export const SHIM_SOURCE = `(function () {
  var API = '/resume-workbench/api/cv';
  var pending = new Map();
  var seq = 0;
  var originalFetch = window.fetch.bind(window);

  function post(message) {
    try { parent.postMessage(Object.assign({ source: 'dsh-resume' }, message), location.origin) } catch (error) {}
  }

  function waitForDecision(id) {
    return new Promise(function (resolve) {
      pending.set(id, resolve);
      setTimeout(function () {
        if (pending.has(id)) { pending.delete(id); resolve({ ok: false, error: '确认超时（面板未响应）' }) }
      }, 300000);
    });
  }

  window.addEventListener('message', function (event) {
    if (event.origin !== location.origin) return;
    var data = event.data;
    if (!data || data.source !== 'dsh-resume-panel') return;
    var settle = pending.get(data.previewId);
    if (!settle) return;
    pending.delete(data.previewId);
    settle(data);
  });

  function isSourceWrite(url) {
    return url === '/api/resume-data' || url === 'api/resume-data';
  }

  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    if (!isSourceWrite(url)) return originalFetch(input, init);
    var body = init && init.body ? init.body : (typeof input === 'string' ? null : input.body);
    var previewId = 'p' + (++seq) + '-' + Date.now();
    return originalFetch(API + '/preview', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: body,
      credentials: 'same-origin'
    }).then(function (response) {
      return response.json().then(function (preview) {
        if (!response.ok || !preview || !preview.ok) {
          return new Response(JSON.stringify({ error: (preview && preview.error) || '预览失败' }), {
            status: 400, headers: { 'content-type': 'application/json' }
          });
        }
        post({ type: 'preview', previewId: previewId, preview: preview });
        return waitForDecision(previewId).then(function (decision) {
          if (decision.ok) {
            post({ type: 'committed', previewId: previewId });
            return new Response(JSON.stringify({ ok: true, backup: decision.backup }), {
              status: 200, headers: { 'content-type': 'application/json' }
            });
          }
          return new Response(JSON.stringify({ error: decision.error || '已放弃写入' }), {
            status: 409, headers: { 'content-type': 'application/json' }
          });
        });
      });
    });
  };
})();
`

/** 同源托管：去掉 CDN 脚本并注入胶水；磁盘文件不改。 */
export function rewriteIndex(html) {
  const withoutCdn = html.replace(
    /<script[^>]+cdn\.jsdelivr\.net[^>]*><\/script>/gi,
    '<!-- html2canvas CDN 已由 dsh-resume 移除：编辑页不加载第三方脚本 -->',
  )
  const shim = '<script src="resume-shim.js"></script>'
  if (/<head[^>]*>/i.test(withoutCdn)) return withoutCdn.replace(/<head[^>]*>/i, (tag) => tag + '\n    ' + shim)
  return shim + withoutCdn
}

/** 读取 CV 目录内的静态资源；只允许白名单扩展名，且必须落在目录内。 */
export function readAsset(cvDir, relativePath) {
  let decoded
  try {
    decoded = decodeURIComponent(relativePath)
  } catch {
    return null
  }
  if (!decoded || decoded.includes('\0')) return null
  const cleaned = decoded.replace(/\\/g, '/')
  if (cleaned.split('/').some((segment) => segment === '..' || segment === '')) return null
  const absolute = resolve(cvDir, cleaned)
  if (!isInside(cvDir, absolute)) return null
  const type = ASSET_TYPES[extname(absolute).toLowerCase()]
  if (!type) return null
  if (!existsSync(absolute)) return null
  const stat = statSync(absolute)
  if (!stat.isFile()) return null
  return { absolute, type, body: readFileSync(absolute) }
}

/** 把两个 resumeData 摊平成 path→标量，求出真正变化的字段。 */
export function diffResume(before, after, limit = 300) {
  const flatten = (value, prefix, into) => {
    if (value === null || typeof value !== 'object') {
      into.set(prefix, value)
      return
    }
    if (Array.isArray(value)) {
      value.forEach((item, index) => flatten(item, prefix + '[' + index + ']', into))
      return
    }
    for (const [key, item] of Object.entries(value)) {
      flatten(item, prefix ? prefix + '.' + key : key, into)
    }
  }
  const left = new Map()
  const right = new Map()
  flatten(before, '', left)
  flatten(after, '', right)
  const changes = []
  const keys = new Set([...left.keys(), ...right.keys()])
  for (const key of keys) {
    const oldValue = left.has(key) ? left.get(key) : undefined
    const newValue = right.has(key) ? right.get(key) : undefined
    if (String(oldValue ?? '') === String(newValue ?? '')) continue
    changes.push({
      path: key,
      before: typeof oldValue === 'string' ? oldValue.slice(0, 400) : oldValue,
      after: typeof newValue === 'string' ? newValue.slice(0, 400) : newValue,
    })
    if (changes.length >= limit) break
  }
  return changes
}

function runWithInput(command, args, { cwd, input, timeoutMs, env }) {
  return new Promise((resolvePromise) => {
    const child = spawn(command, args, {
      cwd,
      windowsHide: true,
      env: env ?? process.env,
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      try { child.kill() } catch {}
    }, timeoutMs)
    child.stdout.on('data', (chunk) => { if (stdout.length < 400_000) stdout += String(chunk) })
    child.stderr.on('data', (chunk) => { if (stderr.length < 20_000) stderr += String(chunk) })
    child.on('error', (error) => {
      clearTimeout(timer)
      resolvePromise({ ok: false, code: null, stdout, stderr: stderr + String(error), timedOut })
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      resolvePromise({ ok: code === 0 && !timedOut, code, stdout, stderr, timedOut })
    })
    child.stdin.end(JSON.stringify(input), 'utf8')
  })
}

function parseJson(text) {
  try {
    return JSON.parse(String(text || '').trim())
  } catch {
    const start = String(text || '').indexOf('{')
    const end = String(text || '').lastIndexOf('}')
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1))
      } catch {}
    }
    return null
  }
}

export function createCvEditor(config) {
  const cvDir = () => join(config.workRoot, CV_DIR)
  const sourceFile = () => join(cvDir(), 'resume-data.js')
  const previews = new Map()
  const exports = new Map()

  const pythonEnv = { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' }

  async function bridge(mode, data, extra = {}) {
    const python = await resolvePython(config)
    if (!python) return { ok: false, error: '未找到可用的 Python 解释器' }
    if (!existsSync(BRIDGE)) return { ok: false, error: '缺少桥接脚本' }
    const result = await runWithInput(python.path, [BRIDGE], {
      cwd: cvDir(),
      input: { mode, data, ...extra },
      timeoutMs: config.timeoutMs,
      env: pythonEnv,
    })
    const parsed = parseJson(result.stdout)
    if (!result.ok || !parsed) {
      return { ok: false, error: (parsed && parsed.error) || result.stderr.slice(0, 400) || '桥接执行失败' }
    }
    return parsed
  }

  function currentSource() {
    if (!existsSync(sourceFile())) return null
    return { hash: sha256File(sourceFile()), text: readFileSync(sourceFile(), 'utf8') }
  }

  function parseCurrent(source) {
    if (!source) return null
    try {
      const start = source.text.indexOf('{')
      const end = source.text.lastIndexOf('}')
      return JSON.parse(source.text.slice(start, end + 1))
    } catch {
      return null
    }
  }

  async function preview(resumeData) {
    const source = currentSource()
    if (!source) return { ok: false, error: '未找到 resume-data.js' }
    const checked = await bridge('check', resumeData)
    if (!checked.ok) return { ok: false, error: checked.error || '简历结构校验未通过' }
    const before = parseCurrent(source)
    const changes = before ? diffResume(before, resumeData) : []
    const id = randomUUID()
    previews.set(id, {
      id,
      baseHash: source.hash,
      data: resumeData,
      changes,
      createdAt: Date.now(),
      used: false,
    })
    // 只保留最近 20 条预览，避免常驻内存膨胀。
    while (previews.size > 20) previews.delete(previews.keys().next().value)
    return {
      ok: true,
      previewId: id,
      baseHash: source.hash,
      changes,
      changeCount: changes.length,
      serializedHash: createHash('sha256').update(checked.serialized || '').digest('hex'),
    }
  }

  async function commit(previewId) {
    const entry = previews.get(previewId)
    if (!entry) return { ok: false, code: 'PREVIEW_NOT_FOUND', error: '预览已失效，请重新保存一次' }
    if (entry.used) return { ok: false, code: 'PREVIEW_USED', error: '这次预览已经提交过' }
    if (Date.now() - entry.createdAt > 10 * 60 * 1000) {
      return { ok: false, code: 'PREVIEW_EXPIRED', error: '预览已过期，请重新保存一次' }
    }
    const source = currentSource()
    if (!source) return { ok: false, code: 'SOURCE_MISSING', error: '未找到 resume-data.js' }
    if (source.hash !== entry.baseHash) {
      return { ok: false, code: 'SOURCE_CHANGED', error: '正式源在你确认前已被改动，请重新保存并核对' }
    }
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const backupFile = join(cvDir(), '备份', 'dsh', 'resume-data.' + stamp + '.js')
    const written = await bridge('write', entry.data, { sourceFile: sourceFile(), backupFile })
    if (!written.ok) return { ok: false, code: 'WRITE_FAILED', error: written.error || '写入失败' }
    entry.used = true
    const after = currentSource()
    return {
      ok: true,
      hash: after ? after.hash : null,
      backup: backupFile.slice(cvDir().length + 1).replace(/\\/g, '/'),
      changeCount: entry.changes.length,
    }
  }

  async function exportPdf() {
    if (!existsSync(join(cvDir(), 'html_cv_cli.py'))) return { ok: false, error: '未找到 html_cv_cli.py' }
    const python = await resolvePython(config)
    if (!python) return { ok: false, error: '未找到可用的 Python 解释器' }
    const outDir = join(tmpdir(), 'dsh-resume-export')
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    const target = join(outDir, 'resume-' + stamp + '.pdf')
    const result = await runCommand(python.path, ['html_cv_cli.py', 'export', 'pdf', '-o', target, '--json'], {
      cwd: cvDir(),
      timeoutMs: Math.max(config.timeoutMs, 180_000),
      env: pythonEnv,
    })
    if (!result.ok || !existsSync(target)) {
      return { ok: false, error: result.stderr.slice(0, 600) || '导出失败（需要本机 playwright-cli）' }
    }
    const stat = statSync(target)
    const fileId = randomUUID()
    exports.set(fileId, { path: target, createdAt: Date.now(), name: 'resume-' + stamp + '.pdf' })
    while (exports.size > 10) exports.delete(exports.keys().next().value)
    return { ok: true, fileId, bytes: stat.size, name: 'resume-' + stamp + '.pdf' }
  }

  function download(fileId) {
    return exports.get(fileId) || null
  }

  return { cvDir, preview, commit, exportPdf, download, currentSource }
}
