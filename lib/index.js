/**
 * dsh-resume Host 半。
 *
 * 路由形态（实测 rc.5）：
 *   - exact：精确单路径；
 *   - prefix：必须**不带尾斜杠**才吃到子路径；
 *   - WebResourceRoute 只服务 GET/HEAD（其余方法宿主在匹配前就 405），
 *     所以带 POST 的写端点必须用 handler 路由（IncomingMessage/ServerResponse）。
 *   - 两种形态都拿不到 peer（plain 路由不建立 PeerScope），鉴权靠
 *     「loopback + 同源」判据，见 authorizeHeaders。
 */
import { appendFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { CV_PREFIX, SHIM_SOURCE, createCvEditor, readAsset, rewriteIndex } from './app/cv-editor.js'
import { createTracker } from './app/tracker.js'
import { createWaEditor } from './app/wa-editor.js'
import { API_PREFIX, PLUGIN_ID, createWorkbench, normalizeConfig, writeStoredConfig } from './app/workbench.js'

export const name = PLUGIN_ID
export const inject = ['webServer']

export const ROUTES = Object.freeze({
  [`${API_PREFIX}status`]: { method: 'GET', action: 'status' },
  [`${API_PREFIX}diagnostics`]: { method: 'GET', action: 'diagnostics' },
  [`${API_PREFIX}cv/validate`]: { method: 'GET', action: 'cvValidate' },
  [`${API_PREFIX}wa/check`]: { method: 'GET', action: 'waCheck' },
  [`${API_PREFIX}cv/preview`]: { method: 'POST', action: 'cvPreview' },
  [`${API_PREFIX}cv/commit`]: { method: 'POST', action: 'cvCommit' },
  [`${API_PREFIX}cv/export`]: { method: 'POST', action: 'cvExport' },
  [`${API_PREFIX}cv/download`]: { method: 'GET', action: 'cvDownload' },
  [`${API_PREFIX}wa/master`]: { method: 'GET', action: 'waMaster' },
  [`${API_PREFIX}wa/commit`]: { method: 'POST', action: 'waCommit' },
  [`${API_PREFIX}wa/attachments`]: { method: 'GET', action: 'waAttachments' },
  [`${API_PREFIX}wa/attachment`]: { method: 'GET', action: 'waAttachment' },
  [`${API_PREFIX}tracker`]: { method: 'GET', action: 'trackerState' },
  [`${API_PREFIX}tracker/preview`]: { method: 'POST', action: 'trackerPreview' },
  [`${API_PREFIX}tracker/commit`]: { method: 'POST', action: 'trackerCommit' },
  [`${API_PREFIX}tracker/export`]: { method: 'GET', action: 'trackerExport' },
  [`${API_PREFIX}tracker/record`]: { method: 'POST', action: 'trackerUpsert' },
  [`${API_PREFIX}tracker/record/delete`]: { method: 'POST', action: 'trackerDelete' },
  [`${API_PREFIX}companies`]: { method: 'GET', action: 'companies' },
  [`${API_PREFIX}config`]: { method: 'GET', action: 'configGet' },
  [`${API_PREFIX}config/set`]: { method: 'POST', action: 'configSet' },
})

const MAX_BODY_BYTES = 4 * 1024 * 1024

function bootLog(line) {
  if (process.env.DSH_RESUME_DEBUG !== '1') return
  try {
    appendFileSync(join(tmpdir(), 'dsh-resume-boot.log'), new Date().toISOString() + ' ' + line + '\n')
  } catch {}
}

export function authorizePeer(peer) {
  return Boolean(peer && typeof peer === 'object' && peer.principal && peer.principal.kind === 'owner')
}

/**
 * 读/写权限判据（peer 在 plain 路由上拿不到，所以以请求头为准）：
 *   1. 浏览器同源请求（Sec-Fetch-Site: same-origin / same-site）；
 *   2. 非浏览器客户端只放行 loopback Host；
 *   3. 跨站页面一律拒绝。
 * 这是本机桌面应用里的防御性边界，不是多用户鉴权。
 */
export function authorizeHeaders(getHeader) {
  const site = getHeader('sec-fetch-site')
  if (site === 'same-origin' || site === 'same-site') return true
  if (site === 'cross-site' || site === 'none') return false
  const host = getHeader('host') || ''
  return /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i.test(host)
}

export function authorizeRequest(request, peer) {
  if (authorizePeer(peer)) return true
  return authorizeHeaders((name) => request.headers.get(name))
}

function jsonResponse(body) {
  return {
    status: 200,
    body,
  }
}

function errorResponse(status, code, message) {
  return { status, body: { error: { code, message } } }
}

/**
 * 纯逻辑核心：不碰 http 对象，便于单测。
 * 输入 { method, pathname, searchParams, getHeader, body }，
 * 输出 { status, body } 或 { status, bytes, contentType, filename }。
 */
export function createApiCore(config) {
  const workbench = createWorkbench(config)
  const editor = createCvEditor(config)
  const wa = createWaEditor(config)
  const tracker = createTracker()

  return async function call({ method, pathname, searchParams, getHeader, body }) {
    const route = ROUTES[pathname]
    if (!route) return errorResponse(404, 'NOT_FOUND', '未知端点')
    if (!authorizeHeaders(getHeader)) return errorResponse(403, 'FORBIDDEN', '仅本机同源页面可访问简历工作台')
    if (method !== route.method) return errorResponse(405, 'METHOD_NOT_ALLOWED', '该端点只接受 ' + route.method)

    switch (route.action) {
      case 'status':
        return jsonResponse(await workbench.status())
      case 'diagnostics':
        return jsonResponse(await workbench.diagnostics())
      case 'cvValidate':
        return jsonResponse(await workbench.validateCv())
      case 'waCheck':
        return jsonResponse(await workbench.checkWa())
      case 'cvPreview': {
        if (!body || typeof body !== 'object') return errorResponse(400, 'BAD_REQUEST', '请求体必须是 JSON')
        const result = await editor.preview(body.resumeData ?? body)
        return { status: result.ok ? 200 : 400, body: result }
      }
      case 'cvCommit': {
        if (!body || !body.previewId) return errorResponse(400, 'BAD_REQUEST', '缺少 previewId')
        const result = await editor.commit(body.previewId)
        return { status: result.ok ? 200 : 409, body: result }
      }
      case 'cvExport': {
        const result = await editor.exportPdf()
        return { status: result.ok ? 200 : 500, body: result }
      }
      case 'cvDownload': {
        const entry = editor.download(searchParams.get('id') || '')
        if (!entry) return errorResponse(404, 'NOT_FOUND', '文件已过期')
        const { readFileSync } = await import('node:fs')
        return {
          status: 200,
          bytes: readFileSync(entry.path),
          contentType: 'application/pdf',
          filename: entry.name,
        }
      }
      case 'waMaster':
        return jsonResponse(await wa.read())
      case 'waCommit': {
        if (!body || typeof body !== 'object') return errorResponse(400, 'BAD_REQUEST', '请求体必须是 JSON')
        const result = await wa.write(body.revision, body.changes)
        if (result.ok) return jsonResponse(result)
        return { status: result.code === 'CONFLICT' ? 409 : 400, body: result }
      }
      case 'waAttachments':
        return jsonResponse(await wa.attachments())
      case 'waAttachment': {
        const entry = await wa.attachmentPath(searchParams.get('id') || '')
        if (!entry) return errorResponse(404, 'NOT_FOUND', '未登记的附件')
        const { readFileSync } = await import('node:fs')
        return {
          status: 200,
          bytes: readFileSync(entry.path),
          contentType: entry.mime || 'application/octet-stream',
          filename: entry.name,
        }
      }
      case 'trackerState':
        return jsonResponse(tracker.state())
      case 'trackerPreview': {
        if (!body || typeof body.text !== 'string') return errorResponse(400, 'BAD_REQUEST', '缺少导出 JSON 内容')
        const result = tracker.previewImport(body.text)
        return { status: result.ok ? 200 : 400, body: result }
      }
      case 'trackerCommit': {
        if (!body || !body.token) return errorResponse(400, 'BAD_REQUEST', '缺少 token')
        const result = tracker.commitImport(body.token)
        return { status: result.ok ? 200 : 409, body: result }
      }
      case 'configGet':
        return jsonResponse({
          ok: true,
          configured: Boolean(config.workRoot),
          workRoot: config.workRoot || '',
        })
      case 'configSet': {
        const root = body && typeof body.workRoot === 'string' ? body.workRoot.trim() : ''
        if (!root) return errorResponse(400, 'BAD_REQUEST', '工作根不能为空')
        const { existsSync } = await import('node:fs')
        if (!existsSync(root)) return errorResponse(400, 'NOT_FOUND', '这个目录不存在：' + root)
        writeStoredConfig({ workRoot: root })
        config.workRoot = root
        config.configured = true
        return jsonResponse({ ok: true, workRoot: root, configured: true })
      }
      case 'companies': {
        const master = await wa.read()
        if (!master.ok) return jsonResponse(master)
        return jsonResponse({
          ok: true,
          companies: (master.companies || []).map(({ id, name }) => ({ id, name })),
        })
      }
      case 'trackerUpsert': {
        if (!body || typeof body !== 'object') return errorResponse(400, 'BAD_REQUEST', '请求体必须是 JSON')
        const result = tracker.upsertRecord(body.record || body)
        return { status: result.ok ? 200 : 400, body: result }
      }
      case 'trackerDelete': {
        if (!body || !body.id) return errorResponse(400, 'BAD_REQUEST', '缺少记录 id')
        const result = tracker.deleteRecord(body.id)
        return { status: result.ok ? 200 : 404, body: result }
      }
      case 'trackerExport': {
        const exported = tracker.exportDocument()
        return {
          status: 200,
          bytes: Buffer.from(JSON.stringify(exported.document, null, 2) + '\n', 'utf8'),
          contentType: 'application/json; charset=utf-8',
          filename: exported.filename,
        }
      }
      default:
        return errorResponse(404, 'NOT_FOUND', '未知端点')
    }
  }
}

function readRequestBody(request) {
  return new Promise((resolvePromise) => {
    let size = 0
    const chunks = []
    request.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        request.destroy()
        resolvePromise({ tooLarge: true, text: '' })
        return
      }
      chunks.push(chunk)
    })
    request.on('end', () => resolvePromise({ tooLarge: false, text: Buffer.concat(chunks).toString('utf8') }))
    request.on('error', () => resolvePromise({ tooLarge: false, text: '' }))
  })
}

/** HTTP 头只接受 latin1；文件名用 ASCII 兜底 + RFC 5987 的 UTF-8 形式。 */
function contentDisposition(name) {
  const original = String(name || 'download')
  const ascii = original.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_')
  return 'attachment; filename="' + ascii + '"; filename*=UTF-8\'\'' + encodeURIComponent(original)
}

export function createApiHandler(core) {
  return async function handler(request, response) {
    const url = new URL(request.url || '/', 'http://127.0.0.1')
    let body = null
    if (request.method === 'POST') {
      const raw = await readRequestBody(request)
      if (raw.tooLarge) {
        response.writeHead(413, { 'content-type': 'application/json; charset=utf-8' })
        response.end(JSON.stringify({ error: { code: 'TOO_LARGE', message: '请求体过大' } }))
        return
      }
      try { body = JSON.parse(raw.text || 'null') } catch { body = null }
    }
    const result = await core({
      method: request.method || 'GET',
      pathname: url.pathname,
      searchParams: url.searchParams,
      getHeader: (name) => request.headers[name.toLowerCase()],
      body,
    })
    const headers = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
    if (result.bytes) {
      headers['content-type'] = result.contentType || 'application/octet-stream'
      if (result.filename) headers['content-disposition'] = contentDisposition(result.filename)
      response.writeHead(result.status, headers)
      response.end(result.bytes)
      return
    }
    headers['content-type'] = 'application/json; charset=utf-8'
    response.writeHead(result.status, headers)
    response.end(JSON.stringify(result.body))
  }
}

/** 同源托管正式简历编辑页：页面与资源都从磁盘只读发出，磁盘文件不改。 */
export function createCvServer(config) {
  const editor = createCvEditor(config)
  const cvDirOf = () => editor.cvDir()

  return async function serveCv(request, peer) {
    if (!authorizeRequest(request, peer)) return new Response('forbidden', { status: 403 })
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('method not allowed', { status: 405 })
    }
    const url = new URL(request.url)
    const relative = url.pathname.slice(CV_PREFIX.length).replace(/^\/+/, '') || 'index.html'

    if (relative === 'resume-shim.js') {
      return new Response(SHIM_SOURCE, {
        headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' },
      })
    }

    const asset = readAsset(cvDirOf(), relative)
    if (!asset) return new Response('not found', { status: 404 })
    const body = asset.type.startsWith('text/html')
      ? rewriteIndex(asset.body.toString('utf8'))
      : asset.body
    return new Response(body, {
      headers: { 'content-type': asset.type, 'cache-control': 'no-store' },
    })
  }
}

export function apply(ctx, rawConfig) {
  bootLog('apply enter')
  const config = normalizeConfig(rawConfig)

  try {
    const core = createApiCore(config)
    const handler = createApiHandler(core)
    for (const [path] of Object.entries(ROUTES)) {
      ctx.effect(() => ctx.webServer.register({ kind: 'exact', path, handler }))
    }
    const serveCv = createCvServer(config)
    ctx.effect(() => ctx.webServer.register({ kind: 'prefix', path: CV_PREFIX, resource: serveCv }))
    bootLog('mounted ' + Object.keys(ROUTES).length + ' api routes + cv assets')
  } catch (error) {
    // 任何注册失败都不允许拖垮宿主：记日志后放弃本插件。
    bootLog('apply FAILED ' + (error && error.stack || error))
    return
  }

  try {
    ctx.effect(() => ctx.webServer.register({
      kind: 'exact',
      path: '/resume-workbench/ping',
      handler: (request, response) => {
        const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
        const peer = request.peer
        response.writeHead(200, headers)
        response.end(JSON.stringify({
          ok: true,
          plugin: PLUGIN_ID,
          phase: 'P1-edit',
          peer: !peer ? 'none' : (peer.principal && peer.principal.kind) || 'unknown',
        }))
      },
    }))
  } catch (error) {
    bootLog('ping FAILED ' + (error && error.stack || error))
  }
}
