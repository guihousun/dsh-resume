window.__ModuleLoader__.load({
  id: 'dsh-resume',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports

    const React = require('react')
    const h = React.createElement

    const API = '/resume-workbench/api/'
    const CV_URL = '/resume-workbench/cv/index.html'
    const PANEL_ID = 'resume-workbench'
    const STYLE_ID = 'dsh-resume-style'

    let layoutService = null

    const CSS = [
      '.rs-root{display:flex;flex-direction:column;height:100%;min-height:0;font-size:13px;',
      'color:var(--dsh-color-text,#1f2937);background:var(--dsh-color-bg,#fff)}',
      '.rs-head{display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid var(--dsh-color-border,#e5e7eb);flex:0 0 auto}',
      '.rs-title{font-size:14px;font-weight:650;margin:0}',
      '.rs-grow{flex:1 1 auto}',
      '.rs-btn{font:inherit;font-size:12px;padding:4px 10px;border-radius:6px;cursor:pointer;border:1px solid var(--dsh-color-border,#d1d5db);background:transparent;color:inherit;transition:background .12s;text-decoration:none}',
      '.rs-btn:hover{background:var(--dsh-color-fill,rgba(127,127,127,.1))}',
      '.rs-btn[disabled]{opacity:.5;cursor:default}',
      '.rs-btn.primary{background:var(--dsh-color-accent,#2563eb);border-color:transparent;color:#fff}',
      '.rs-tabs{display:flex;gap:2px;padding:8px 14px 0;border-bottom:1px solid var(--dsh-color-border,#e5e7eb);flex:0 0 auto}',
      '.rs-tab{font:inherit;font-size:12.5px;padding:6px 12px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--dsh-color-text-muted,#6b7280);cursor:pointer}',
      '.rs-tab.is-on{color:inherit;font-weight:600;border-bottom-color:var(--dsh-color-accent,#2563eb)}',
      '.rs-body{flex:1 1 auto;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:12px;min-height:0}',
      '.rs-body.is-cv{overflow:hidden;padding:10px;gap:8px}',
      '.rs-card{border:1px solid var(--dsh-color-border,#e5e7eb);border-radius:8px;padding:12px;display:flex;flex-direction:column;gap:8px;background:var(--dsh-color-bg-subtle,rgba(127,127,127,.03))}',
      '.rs-card h4{margin:0;font-size:12.5px;font-weight:650}',
      '.rs-kv{display:grid;grid-template-columns:auto 1fr;gap:4px 14px;font-size:12px}',
      '.rs-k{color:var(--dsh-color-text-muted,#6b7280)}',
      '.rs-v{font-variant-numeric:tabular-nums;word-break:break-all}',
      '.rs-chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center}',
      '.rs-chip{font-size:11.5px;padding:2px 8px;border-radius:999px;background:var(--dsh-color-fill,rgba(127,127,127,.1));font-variant-numeric:tabular-nums}',
      '.rs-note{font-size:12px;line-height:1.65;color:var(--dsh-color-text-muted,#6b7280);margin:0}',
      '.rs-badge{font-size:11px;padding:2px 8px;border-radius:999px;font-weight:600}',
      '.rs-badge.ok{background:rgba(22,163,74,.12);color:#15803d}',
      '.rs-badge.warn{background:rgba(217,119,6,.14);color:#b45309}',
      '.rs-badge.bad{background:rgba(220,38,38,.12);color:#b91c1c}',
      '.rs-frame{flex:1 1 auto;width:100%;min-height:360px;border:1px solid var(--dsh-color-border,#e5e7eb);border-radius:8px;background:#fff}',
      '.rs-review{flex:0 0 auto;border:1px solid rgba(37,99,235,.35);background:rgba(37,99,235,.06);border-radius:8px;padding:10px 12px;display:flex;flex-direction:column;gap:8px;max-height:34%;overflow:auto}',
      '.rs-review-head{display:flex;align-items:center;gap:8px}',
      '.rs-review-title{font-size:12.5px;font-weight:650}',
      '.rs-changes{display:flex;flex-direction:column;gap:6px}',
      '.rs-change{font-size:11.5px;border-left:3px solid var(--dsh-color-border,#d1d5db);padding-left:8px}',
      '.rs-change-path{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;color:var(--dsh-color-text-muted,#6b7280);font-size:11px}',
      '.rs-change-body{white-space:pre-wrap;word-break:break-word;line-height:1.5}',
      '.rs-change del{color:#b91c1c;text-decoration:line-through;opacity:.8}',
      '.rs-change ins{color:#15803d;text-decoration:none;background:rgba(22,163,74,.1)}',
      '.rs-field{border:1px solid var(--dsh-color-border,#e5e7eb);border-radius:6px;padding:6px 8px;display:flex;flex-direction:column;gap:4px}',
      '.rs-field.is-dirty{border-color:rgba(37,99,235,.5);background:rgba(37,99,235,.04)}',
      '.rs-field-id{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:10.5px;color:var(--dsh-color-text-muted,#6b7280)}',
      '.rs-input,.rs-area{font:inherit;font-size:12px;padding:5px 8px;border-radius:6px;border:1px solid var(--dsh-color-border,#d1d5db);background:var(--dsh-color-bg,#fff);color:inherit;width:100%;box-sizing:border-box}',
      '.rs-area{resize:vertical;min-height:52px;line-height:1.5}',
      '.rs-table{width:100%;border-collapse:collapse;font-size:11.5px}',
      '.rs-table th,.rs-table td{text-align:left;padding:4px 6px;border-bottom:1px solid var(--dsh-color-border,#e5e7eb)}',
      '.rs-table th{color:var(--dsh-color-text-muted,#6b7280);font-weight:600}',
      '.rs-entry{display:flex;align-items:center;gap:8px;font:inherit;font-size:12.5px;padding:6px 10px;border-radius:8px;border:0;background:transparent;color:inherit;cursor:pointer;width:100%}',
      '.rs-entry:hover{background:var(--dsh-color-fill,rgba(127,127,127,.1))}',
    '.rs-toolbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap}',
    '.rs-seg{display:inline-flex;border:1px solid var(--dsh-color-border,#d1d5db);border-radius:6px;overflow:hidden}',
    '.rs-seg button{font:inherit;font-size:11.5px;padding:4px 10px;border:0;background:transparent;color:inherit;cursor:pointer}',
    '.rs-seg button.is-on{background:var(--dsh-color-accent,#2563eb);color:#fff}',
    '.rs-groups{display:flex;flex-direction:column;gap:6px;min-height:0;flex:0 0 auto}',
    '.rs-group{border:1px solid var(--dsh-color-border,#e5e7eb);border-radius:8px;overflow:hidden;flex:0 0 auto}',
    '.rs-group-head{display:flex;align-items:center;gap:8px;width:100%;padding:7px 10px;border:0;background:var(--dsh-color-bg-subtle,rgba(127,127,127,.05));color:inherit;cursor:pointer;font:inherit;font-size:12px;font-weight:600;text-align:left}',
    '.rs-group-name{font-family:ui-monospace,SFMono-Regular,Consolas,monospace}',
    '.rs-caret{width:10px;color:var(--dsh-color-text-muted,#6b7280)}',
    '.rs-item{border-top:1px solid var(--dsh-color-border,#eef0f3)}',
    '.rs-row{display:flex;align-items:center;gap:10px;width:100%;padding:6px 10px;border:0;background:transparent;color:inherit;cursor:pointer;font:inherit;font-size:12px;text-align:left}',
    '.rs-row:hover{background:var(--dsh-color-fill,rgba(127,127,127,.08))}',
    '.rs-row-name{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11.5px;min-width:170px;color:var(--dsh-color-text,#1f2937)}',
    '.rs-row-preview{flex:1 1 auto;color:var(--dsh-color-text-muted,#6b7280);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.rs-row-count{font-variant-numeric:tabular-nums;color:var(--dsh-color-text-muted,#9ca3af);font-size:11px;min-width:46px;text-align:right}',
    '.rs-item.is-dirty{background:rgba(37,99,235,.06)}',
    '.rs-editor{padding:8px 10px 10px;border-top:1px dashed var(--dsh-color-border,#e5e7eb);display:flex;flex-direction:column;gap:6px}',
    '.rs-sticky{position:sticky;bottom:0;display:flex;align-items:center;gap:8px;padding:10px 12px;margin:4px -14px -14px;background:var(--dsh-color-bg,#fff);border-top:1px solid var(--dsh-color-border,#e5e7eb)}',
    '.rs-empty{display:flex;flex-direction:column;gap:10px;align-items:flex-start;padding:18px;border:1px dashed var(--dsh-color-border,#d1d5db);border-radius:10px}',
    '.rs-steps{display:flex;flex-direction:column;gap:6px;font-size:12px;color:var(--dsh-color-text-muted,#6b7280)}',
    '.rs-step{display:flex;gap:8px;align-items:flex-start;line-height:1.6}',
    '.rs-step-n{flex:0 0 18px;height:18px;border-radius:50%;background:var(--dsh-color-fill,rgba(127,127,127,.12));display:flex;align-items:center;justify-content:center;font-size:10.5px;line-height:1}',
    '.rs-drop{display:flex;flex-direction:column;gap:8px;align-items:flex-start;padding:14px;border:1px dashed var(--dsh-color-border,#d1d5db);border-radius:8px}',
    '.rs-mini{font-size:11.5px;padding:2px 8px;border-radius:999px}',
    '.rs-mini.add{background:rgba(22,163,74,.12);color:#15803d}',
    '.rs-mini.upd{background:rgba(37,99,235,.12);color:#1d4ed8}',
    '.rs-mini.keep{background:rgba(127,127,127,.14);color:#4b5563}',
  '.rs-select{font:inherit;font-size:12px;padding:5px 8px;border-radius:6px;border:1px solid var(--dsh-color-border,#d1d5db);background:var(--dsh-color-bg,#fff);color:inherit}',
  '.rs-row-label{min-width:140px;font-size:12px}',
  '.rs-row-hint{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:10.5px;color:var(--dsh-color-text-muted,#9ca3af)}',
  '.rs-row-read{color:var(--dsh-color-text-muted,#6b7280);font-size:11.5px}',
  '.rs-form{display:grid;grid-template-columns:120px 1fr;gap:8px 12px;align-items:center}',
  '.rs-form label{font-size:12px;color:var(--dsh-color-text-muted,#6b7280)}',
  '.rs-ops{display:flex;gap:6px;justify-content:flex-end}',
    ].join('')

    function ensureStyles() {
      if (typeof document === 'undefined') return () => {}
      if (document.getElementById(STYLE_ID)) return () => {}
      const style = document.createElement('style')
      style.id = STYLE_ID
      style.textContent = CSS
      document.head.appendChild(style)
      return () => { style.remove() }
    }

    function bytes(value) {
      if (value == null) return '—'
      if (value < 1024) return value + ' B'
      if (value < 1024 * 1024) return (value / 1024).toFixed(1) + ' KB'
      return (value / 1024 / 1024).toFixed(1) + ' MB'
    }

    function when(ms) {
      if (!ms) return '—'
      try { return new Date(ms).toLocaleString('zh-CN', { hour12: false }) } catch { return '—' }
    }

    function shortHash(hash) { return hash ? hash.slice(0, 12) : '—' }

    function kv(pairs) {
      const children = []
      for (const pair of pairs) {
        children.push(h('div', { className: 'rs-k', key: 'k-' + pair[0] }, pair[0]))
        children.push(h('div', { className: 'rs-v', key: 'v-' + pair[0] }, pair[1] == null ? '—' : String(pair[1])))
      }
      return h('div', { className: 'rs-kv' }, children)
    }

    function ActionButton(props) {
      return h('button', {
        type: 'button',
        className: 'rs-btn' + (props.primary ? ' primary' : ''),
        disabled: Boolean(props.busy),
        onClick: props.onClick,
      }, props.busy ? (props.busyLabel || '处理中…') : props.label)
    }

    async function getJson(path) {
      const response = await fetch(API + path, { credentials: 'same-origin', headers: { accept: 'application/json' } })
      let body = null
      try { body = await response.json() } catch { body = null }
      if (!response.ok) throw new Error((body && (body.error || (body.error && body.error.message))) || ('HTTP ' + response.status))
      return body
    }

    async function postJson(path, payload) {
      const response = await fetch(API + path, {
        method: 'POST', credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload || {}),
      })
      let body = null
      try { body = await response.json() } catch { body = null }
      if (!response.ok) {
        const error = new Error((body && (body.error || (body.error && body.error.message))) || ('HTTP ' + response.status))
        error.code = body && body.code
        throw error
      }
      return body
    }

    function useStatus() {
      const [state, setState] = React.useState({ loading: true, data: null, error: null })
      const load = React.useCallback(async () => {
        setState((prev) => ({ loading: true, data: prev.data, error: null }))
        try { setState({ loading: false, data: await getJson('status'), error: null }) }
        catch (error) { setState({ loading: false, data: null, error: String((error && error.message) || error) }) }
      }, [])
      React.useEffect(() => { load() }, [load])
      return { loading: state.loading, data: state.data, error: state.error, reload: load }
    }

    // ---------- 正式简历 ----------

    function CvTab(props) {
      const cv = props.cv || {}
      const frameRef = React.useRef(null)
      const [pending, setPending] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [notice, setNotice] = React.useState('')
      const [exported, setExported] = React.useState(null)
      const [validated, setValidated] = React.useState(null)
      const [failure, setFailure] = React.useState('')

      React.useEffect(() => {
        const onMessage = (event) => {
          if (event.origin !== window.location.origin) return
          const data = event.data
          if (!data || data.source !== 'dsh-resume') return
          if (data.type === 'preview') setPending({ id: data.previewId, preview: data.preview })
        }
        window.addEventListener('message', onMessage)
        return () => window.removeEventListener('message', onMessage)
      }, [])

      const reply = (previewId, decision) => {
        const frame = frameRef.current
        if (frame && frame.contentWindow) {
          frame.contentWindow.postMessage(Object.assign({ source: 'dsh-resume-panel', previewId }, decision), window.location.origin)
        }
      }

      const confirmWrite = async () => {
        if (!pending) return
        setBusy(true); setFailure('')
        try {
          const result = await postJson('cv/commit', { previewId: pending.id })
          reply(pending.id, { ok: true, backup: result.backup })
          setNotice('已写入正式内容源，备份为 ' + result.backup)
          setPending(null)
          if (props.onChanged) props.onChanged()
        } catch (error) {
          setFailure(String((error && error.message) || error))
          reply(pending.id, { ok: false, error: String((error && error.message) || error) })
          setPending(null)
        } finally { setBusy(false) }
      }

      const discard = () => {
        if (!pending) return
        reply(pending.id, { ok: false, error: '已在本机面板中放弃写入' })
        setPending(null)
        setNotice('已放弃这次写入，浏览器草稿仍在编辑页里')
      }

      const runValidate = async () => {
        setBusy(true); setFailure('')
        try { setValidated(await getJson('cv/validate')) }
        catch (error) { setFailure(String((error && error.message) || error)) }
        finally { setBusy(false) }
      }

      const runExport = async () => {
        setBusy(true); setFailure(''); setExported(null)
        try { setExported(await postJson('cv/export', { kind: 'pdf' })) }
        catch (error) { setFailure(String((error && error.message) || error)) }
        finally { setBusy(false) }
      }

      const changes = pending && pending.preview && Array.isArray(pending.preview.changes) ? pending.preview.changes : []

      return h(React.Fragment, null,
        h('div', { className: 'rs-chips' },
          h('span', { className: 'rs-badge ' + (cv.present ? 'ok' : 'bad') }, cv.present ? '源可用' : '源缺失'),
          h('span', { className: 'rs-chip' }, shortHash(cv.hash)),
          h('span', { className: 'rs-chip' }, bytes(cv.bytes)),
          cv.backups != null ? h('span', { className: 'rs-chip' }, '备份 ' + cv.backups) : null,
          h('div', { className: 'rs-grow' }),
          h(ActionButton, { label: '校验', busy, onClick: runValidate }),
          h(ActionButton, { label: '导出 PDF', busy, onClick: runExport })),
        notice ? h('p', { className: 'rs-note' }, notice) : null,
        failure ? h('p', { className: 'rs-note' }, '失败：' + failure) : null,
        validated ? h('div', { className: 'rs-chips' },
          h('span', { className: 'rs-badge ' + (validated.ok ? 'ok' : 'bad') }, validated.ok ? '校验通过' : '校验未通过'),
          h('span', { className: 'rs-chip' }, 'exit ' + validated.exitCode)) : null,
        exported ? h('div', { className: 'rs-chips' },
          h('a', { className: 'rs-btn', href: API + 'cv/download?id=' + encodeURIComponent(exported.fileId) }, '下载 PDF'),
          h('span', { className: 'rs-chip' }, bytes(exported.bytes)),
          h('span', { className: 'rs-note' }, '导出到临时目录，未刷新上传副本')) : null,
        pending ? h('div', { className: 'rs-review' },
          h('div', { className: 'rs-review-head' },
            h('span', { className: 'rs-review-title' }, '待确认写入'),
            h('span', { className: 'rs-chip' }, (pending.preview.changeCount || changes.length) + ' 处变化'),
            h('div', { className: 'rs-grow' }),
            h(ActionButton, { label: '放弃', onClick: discard }),
            h(ActionButton, { label: '确认写入', primary: true, busy, onClick: confirmWrite })),
          h('p', { className: 'rs-note' }, '编辑页发起的保存已停在预览；确认后才备份并写回 resume-data.js。'),
          h('div', { className: 'rs-changes' }, changes.slice(0, 40).map((change, index) =>
            h('div', { className: 'rs-change', key: change.path + index },
              h('div', { className: 'rs-change-path' }, change.path),
              h('div', { className: 'rs-change-body' },
                h('del', null, String(change.before ?? '')), ' → ', h('ins', null, String(change.after ?? ''))))))) : null,
        h('iframe', { ref: frameRef, className: 'rs-frame', src: CV_URL, title: '正式简历编辑器', referrerPolicy: 'same-origin' }))
    }

    // ---------- 网申材料 ----------

    const COMMON = '__common__'

    const SENSITIVE_FIELD = /id_?number|idcard|id_card|passport/i

    function maskField(id, value) {
      const text = String(value || '')
      if (!text || !SENSITIVE_FIELD.test(id)) return text
      if (text.length <= 6) return '•'.repeat(text.length)
      return text.slice(0, 4) + '•'.repeat(Math.max(4, text.length - 8)) + text.slice(-4)
    }

    function WaTab() {
      const [master, setMaster] = React.useState(null)
      const [version, setVersion] = React.useState(COMMON)
      const [draft, setDraft] = React.useState({})
      const [query, setQuery] = React.useState('')
      const [mode, setMode] = React.useState('all')
      const [openKey, setOpenKey] = React.useState(null)
      const [collapsed, setCollapsed] = React.useState({})
      const [busy, setBusy] = React.useState(false)
      const [failure, setFailure] = React.useState('')
      const [notice, setNotice] = React.useState('')

      const load = React.useCallback(async () => {
        setBusy(true); setFailure('')
        try {
          setMaster(await getJson('wa/master'))
          setDraft({})
        } catch (error) { setFailure(String((error && error.message) || error)) }
        finally { setBusy(false) }
      }, [])
      React.useEffect(() => { load() }, [load])

      const fields = (master && master.fields) || {}
      const labels = (master && master.labels) || {}
      const companies = (master && master.companies) || []
      const company = companies.find((item) => item.id === version) || null

      // 构造当前版本的行：通用版=全部共有字段；公司版=该公司要求填的字段
      let rows = []
      if (company) {
        rows = company.fields.map((field, index) => {
          const key = company.id + ':' + index
          if (field.ref) {
            return {
              key, section: field.section || '其他', label: field.label, hint: field.ref,
              editable: true, sourceId: field.ref,
              value: draft[field.ref] !== undefined ? draft[field.ref] : (fields[field.ref] || ''),
            }
          }
          return {
            key, section: field.section || '其他', label: field.label,
            editable: false,
            note: field.attachment ? '需要附件：' + field.attachment
              : field.literal != null ? null
                : field.derived ? '自动生成（由引用字段拼接）' : '只读',
            value: field.literal != null ? field.literal : '',
          }
        })
      } else {
        const known = new Set(Object.keys(labels))
        for (const id of Object.keys(fields)) {
          const meta = labels[id] || { label: id, section: '其他字段' }
          rows.push({
            key: id, section: meta.section || '其他', label: meta.label, hint: known.has(id) ? null : id,
            editable: true, sourceId: id,
            value: draft[id] !== undefined ? draft[id] : (fields[id] || ''),
          })
        }
      }

      const isDirty = (row) => row.editable && draft[row.sourceId] !== undefined && draft[row.sourceId] !== fields[row.sourceId]
      const dirtyRows = rows.filter(isDirty)
      const q = query.trim().toLowerCase()
      const visible = rows.filter((row) => {
        if (mode === 'dirty' && !isDirty(row)) return false
        if (q) {
          const haystack = (row.label + ' ' + (row.hint || '') + ' ' + String(row.value || '')).toLowerCase()
          if (haystack.indexOf(q) < 0) return false
        }
        return true
      })
      const sectionOrder = []
      const bySection = new Map()
      for (const row of visible) {
        if (!bySection.has(row.section)) { bySection.set(row.section, []); sectionOrder.push(row.section) }
        bySection.get(row.section).push(row)
      }

      const save = async () => {
        const changes = {}
        for (const row of dirtyRows) changes[row.sourceId] = String(draft[row.sourceId])
        if (!Object.keys(changes).length) { setNotice('没有修改'); return }
        setBusy(true); setFailure(''); setNotice('')
        try {
          const result = await postJson('wa/commit', { revision: master.revision, changes })
          setNotice('已保存 ' + (result.updated || []).length + ' 个文件，备份 ' + result.backup)
          await load()
        } catch (error) { setFailure(String((error && error.message) || error)) }
        finally { setBusy(false) }
      }

      const setValue = (id, next) => {
        setDraft((prev) => {
          const copy = { ...prev }
          if (next === (fields[id] || '')) delete copy[id]
          else copy[id] = next
          return copy
        })
      }

      const MODES = [['all', '全部'], ['dirty', '已修改']]

      return h(React.Fragment, null,
        h('div', { className: 'rs-toolbar' },
          h('select', {
            className: 'rs-select', value: version,
            onChange: (event) => { setVersion(event.target.value); setOpenKey(null) },
          },
            h('option', { value: COMMON }, '通用版（共有履历）'),
            companies.map((item) => h('option', { key: item.id, value: item.id }, item.name + ' 版'))),
          h('input', {
            className: 'rs-input', style: { maxWidth: '200px' },
            placeholder: '搜索栏目或内容…', value: query,
            onChange: (event) => setQuery(event.target.value),
          }),
          h('div', { className: 'rs-seg' }, MODES.map(([id, label]) => h('button', {
            key: id, type: 'button', className: mode === id ? 'is-on' : '',
            onClick: () => setMode(id),
          }, label))),
          h('span', { className: 'rs-chip' }, dirtyRows.length ? dirtyRows.length + ' 处未保存' : '未修改'),
          h('div', { className: 'rs-grow' }),
          h(ActionButton, { label: '同步检查', busy, onClick: async () => {
            setBusy(true); setFailure('')
            try {
              const check = await getJson('wa/check')
              setNotice(check.stale ? '正式源已变更：派生稿过期（预期拦截）' : '同步检查通过')
            } catch (error) { setFailure(String((error && error.message) || error)) }
            finally { setBusy(false) }
          } })),
        notice ? h('p', { className: 'rs-note' }, notice) : null,
        failure ? h('p', { className: 'rs-note' }, '失败：' + failure) : null,
        !master && busy ? h('p', { className: 'rs-note' }, '正在读取活动稿…') : null,
        master ? h('p', { className: 'rs-note' },
          company
            ? '这是「' + company.name + '」官网要求填写的 ' + rows.length + ' 个栏目（按官方栏目分组）。引用字段改的是通用履历；附件和自动生成项只读。'
            : '这是所有公司共用的 ' + rows.length + ' 个字段（按活动稿栏目分组）。改这里会同步到所有公司稿；保存前会校验字数并备份。') : null,
        h('div', { className: 'rs-groups' }, sectionOrder.map((section) => {
          const items = bySection.get(section)
          const isCollapsed = collapsed[version + '|' + section]
          return h('div', { className: 'rs-group', key: section },
            h('button', {
              type: 'button', className: 'rs-group-head',
              onClick: () => setCollapsed((prev) => ({ ...prev, [version + '|' + section]: !prev[version + '|' + section] })),
            },
              h('span', { className: 'rs-caret' }, isCollapsed ? '▸' : '▾'),
              h('span', { className: 'rs-group-name' }, section),
              h('span', { className: 'rs-chip' }, items.length + ' 项'),
              h('div', { className: 'rs-grow' }),
              items.filter(isDirty).length ? h('span', { className: 'rs-mini upd' }, items.filter(isDirty).length + ' 修改') : null),
            isCollapsed ? null : h('div', null, items.map((row) => h('div', {
              key: row.key, className: 'rs-item' + (isDirty(row) ? ' is-dirty' : ''),
            },
              h('button', {
                type: 'button', className: 'rs-row',
                disabled: !row.editable,
                style: row.editable ? null : { cursor: 'default' },
                onClick: () => row.editable && setOpenKey(openKey === row.key ? null : row.key),
              },
                h('span', { className: 'rs-row-label' }, row.label),
                h('span', { className: 'rs-row-preview' },
                  maskField(row.sourceId || row.key, String(row.value || '').replace(/\s+/g, ' ').slice(0, 90))
                    || (row.editable ? '（空）' : '')),
                row.editable
                  ? h('span', { className: 'rs-row-count' }, String(row.value || '').length + ' 字')
                  : h('span', { className: 'rs-row-read' }, row.note || '只读')),
              openKey === row.key && row.editable ? h('div', { className: 'rs-editor' },
                h('div', { className: 'rs-row-id' },
                  (row.hint ? '通用字段 ' + row.hint : row.sourceId)
                    + (SENSITIVE_FIELD.test(row.sourceId || '') ? ' · 证件类字段，展开后可见完整值' : '')),
                h('textarea', {
                  className: 'rs-area', rows: 6, value: row.value,
                  onChange: (event) => setValue(row.sourceId, event.target.value),
                })) : null))))
        })),
        dirtyRows.length ? h('div', { className: 'rs-sticky' },
          h('span', { className: 'rs-note' }, dirtyRows.length + ' 处未保存'),
          h('div', { className: 'rs-grow' }),
          h(ActionButton, { label: '放弃修改', onClick: () => setDraft({}) }),
          h(ActionButton, { label: '保存修改', primary: true, busy, onClick: save })) : null)
    }

    // ---------- 附件 ----------

    function AttachmentsTab() {
      const [items, setItems] = React.useState(null)
      const [failure, setFailure] = React.useState('')
      const [reveal, setReveal] = React.useState(false)
      const load = React.useCallback(async () => {
        try { const result = await getJson('wa/attachments'); setItems(result.items || []) }
        catch (error) { setFailure(String((error && error.message) || error)) }
      }, [])
      React.useEffect(() => { load() }, [load])

      return h(React.Fragment, null,
        h('div', { className: 'rs-chips' },
          h('span', { className: 'rs-badge ' + (items ? 'ok' : 'warn') }, items ? items.filter((item) => item.exists).length + ' / ' + items.length + ' 可读' : '读取中'),
          h('div', { className: 'rs-grow' }),
          h(ActionButton, { label: reveal ? '隐藏证件类' : '显示证件类', onClick: () => setReveal((value) => !value) }),
          h(ActionButton, { label: '刷新', onClick: load })),
        h('p', { className: 'rs-note' }, '附件只按登记 ID 取，不接受任意路径。点「打开」走本机登记清单；缺失项保持缺失。'),
        failure ? h('p', { className: 'rs-note' }, '失败：' + failure) : null,
        items ? h('table', { className: 'rs-table' },
          h('thead', null, h('tr', null, ['ID', '材料', '状态', '大小', ''].map((label) => h('th', { key: label }, label)))),
          h('tbody', null, items.map((item) => h('tr', { key: item.id },
            h('td', null, item.id),
            h('td', null, item.name || '—'),
            h('td', null, h('span', { className: 'rs-badge ' + (item.exists ? 'ok' : 'bad') }, item.exists ? '在库' : '缺失')),
            h('td', null, bytes(item.size)),
            h('td', null, !item.exists ? '—' : (sensitive(item.id) && !reveal ? h('span', { className: 'rs-chip' }, '需展开') : h('a', { className: 'rs-btn', href: API + 'wa/attachment?id=' + encodeURIComponent(item.id), target: '_blank', rel: 'noreferrer' }, '打开'))))))) : null)
    }

    function sensitive(id) {
      return /id-?card|passport|photo|avatar|证件|身份证|照片/i.test(String(id))
    }

    // ---------- 投递进度 ----------

    const STATUS_OPTIONS = ['待确认', '已投递', '笔试', '测评', '一面', '二面', '三面', 'HR 面', 'Offer', '未通过']

    function statusTone(status) {
      const value = String(status || '')
      if (/未通过|淘汰|拒绝|挂|失败/.test(value)) return 'bad'
      if (/面|测评|笔试|Offer/i.test(value)) return 'ok'
      if (/已投递|已提交/.test(value)) return 'warn'
      return ''
    }

    function TrackerTab() {
      const [state, setState] = React.useState(null)
      const [companies, setCompanies] = React.useState([])
      const [editing, setEditing] = React.useState(null)
      const [filter, setFilter] = React.useState('')
      const [companyFilter, setCompanyFilter] = React.useState('')
      const [importing, setImporting] = React.useState(false)
      const [text, setText] = React.useState('')
      const [preview, setPreview] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [failure, setFailure] = React.useState('')
      const [notice, setNotice] = React.useState('')

      const load = React.useCallback(async () => {
        try {
          setState(await getJson('tracker'))
        } catch (error) { setFailure(String((error && error.message) || error)) }
      }, [])
      React.useEffect(() => {
        load()
        getJson('companies').then((result) => setCompanies(result.companies || [])).catch(() => {})
      }, [load])

      const records = (state && state.records) || []
      const q = filter.trim().toLowerCase()
      const shown = records.filter((record) => {
        if (companyFilter && (record.company || '') !== companyFilter) return false
        if (!q) return true
        return [record.company, record.position, record.status, record.note]
          .some((value) => String(value || '').toLowerCase().indexOf(q) >= 0)
      })

      const startNew = () => {
        setEditing({ id: null, company: companies[0] ? companies[0].name : '', position: '', status: '待确认', note: '' })
        setFailure(''); setNotice('')
      }
      const startEdit = (record) => {
        setEditing({
          id: record.id,
          company: record.company || record.name || '',
          position: record.position || record.role || '',
          status: record.status || '待确认',
          note: record.note || '',
        })
        setFailure(''); setNotice('')
      }

      const saveRecord = async () => {
        if (!editing) return
        if (!String(editing.company || '').trim()) { setFailure('公司不能为空'); return }
        setBusy(true); setFailure('')
        try {
          await postJson('tracker/record', { record: editing })
          setNotice(editing.id ? '已更新记录' : '已新增记录')
          setEditing(null)
          await load()
        } catch (error) { setFailure(String((error && error.message) || error)) }
        finally { setBusy(false) }
      }

      const removeRecord = async (record) => {
        if (!window.confirm('删除「' + (record.company || '') + ' · ' + (record.position || '') + '」这条记录？')) return
        setBusy(true); setFailure('')
        try {
          await postJson('tracker/record/delete', { id: record.id })
          setNotice('已删除')
          await load()
        } catch (error) { setFailure(String((error && error.message) || error)) }
        finally { setBusy(false) }
      }

      const onFile = (event) => {
        const file = event.target.files && event.target.files[0]
        if (!file) return
        const reader = new FileReader()
        reader.onload = () => {
          setText(String(reader.result || ''))
          setFailure(''); setPreview(null)
          setNotice('已读入 ' + file.name + '，点「预览合并」')
        }
        reader.readAsText(file, 'utf-8')
      }

      const runPreview = async () => {
        setBusy(true); setFailure(''); setNotice(''); setPreview(null)
        try { setPreview(await postJson('tracker/preview', { text })) }
        catch (error) { setFailure(String((error && error.message) || error)) }
        finally { setBusy(false) }
      }

      const runCommit = async () => {
        if (!preview) return
        setBusy(true); setFailure('')
        try {
          const result = await postJson('tracker/commit', { token: preview.token })
          setNotice('已导入，共 ' + result.count + ' 条记录')
          setPreview(null); setText(''); setImporting(false)
          await load()
        } catch (error) { setFailure(String((error && error.message) || error)) }
        finally { setBusy(false) }
      }

      const rowsOf = (list, tone, label) => list.slice(0, 10).map((item, index) => h('tr', { key: label + index },
        h('td', null, h('span', { className: 'rs-mini ' + tone }, label)),
        h('td', null, item.company || '—'),
        h('td', null, item.status || '—')))

      const field = (label, control) => h(React.Fragment, null,
        h('label', null, label), control)

      return h(React.Fragment, null,
        h('div', { className: 'rs-toolbar' },
          h('span', { className: 'rs-badge ' + (records.length ? 'ok' : 'warn') }, records.length + ' 条记录'),
          h('select', {
            className: 'rs-select', value: companyFilter,
            onChange: (event) => setCompanyFilter(event.target.value),
          },
            h('option', { value: '' }, '全部公司'),
            companies.map((item) => h('option', { key: item.id, value: item.name }, item.name))),
          h('div', { className: 'rs-grow' }),
          h(ActionButton, { label: '新增记录', primary: true, onClick: startNew }),
          h(ActionButton, { label: importing ? '收起导入' : '导入旧记录', onClick: () => { setImporting(!importing); setFailure('') } }),
          h('a', { className: 'rs-btn', href: API + 'tracker/export' }, '导出')),
        notice ? h('p', { className: 'rs-note' }, notice) : null,
        failure ? h('p', { className: 'rs-note' }, '失败：' + failure) : null,

        editing ? h('div', { className: 'rs-card' },
          h('h4', null, editing.id ? '编辑记录' : '新增记录'),
          h('div', { className: 'rs-form' },
            field('公司', h('input', {
              className: 'rs-input', list: 'rs-company-options', value: editing.company,
              placeholder: '选一个或直接输入',
              onChange: (event) => setEditing({ ...editing, company: event.target.value }),
            })),
            field('岗位', h('input', {
              className: 'rs-input', value: editing.position,
              onChange: (event) => setEditing({ ...editing, position: event.target.value }),
            })),
            field('状态', h('select', {
              className: 'rs-select', value: editing.status,
              onChange: (event) => setEditing({ ...editing, status: event.target.value }),
            }, STATUS_OPTIONS.map((option) => h('option', { key: option, value: option }, option)))),
            field('备注', h('input', {
              className: 'rs-input', value: editing.note,
              placeholder: '面试时间、结果、后续动作…',
              onChange: (event) => setEditing({ ...editing, note: event.target.value }),
            }))),
          h('datalist', { id: 'rs-company-options' },
            companies.map((item) => h('option', { key: item.id, value: item.name }))),
          h('div', { className: 'rs-ops' },
            h(ActionButton, { label: '取消', onClick: () => setEditing(null) }),
            h(ActionButton, { label: '保存', primary: true, busy, onClick: saveRecord }))) : null,

        !records.length && !editing && !importing ? h('div', { className: 'rs-empty' },
          h('p', { className: 'rs-note' }, '还没有投递记录。可以直接新增，也可以从旧进度页导入。'),
          h('div', { className: 'rs-chips' },
            h(ActionButton, { label: '新增一条', primary: true, onClick: startNew }),
            h(ActionButton, { label: '从旧页面导入', onClick: () => setImporting(true) }))) : null,

        importing ? h('div', { className: 'rs-card' },
          h('h4', null, '导入旧记录'),
          h('p', { className: 'rs-note' }, '旧进度页（8769 的「秋招进度.html」）点备份/导出得到 JSON；选文件或直接粘贴。'),
          h('input', { type: 'file', accept: '.json,application/json', onChange: onFile }),
          h('textarea', {
            className: 'rs-area', rows: 5, placeholder: '{"schema":1,"savedAt":"…","records":[…]}',
            value: text,
            onChange: (event) => { setText(event.target.value); setFailure(''); setPreview(null) },
          }),
          h('div', { className: 'rs-chips' },
            h(ActionButton, { label: '预览合并', busy, onClick: runPreview }),
            preview ? h(ActionButton, { label: '确认导入', primary: true, busy, onClick: runCommit }) : null,
            h(ActionButton, { label: '取消', onClick: () => { setImporting(false); setText(''); setPreview(null) } }))) : null,

        preview ? h('div', { className: 'rs-card' },
          h('h4', null, '合并预览 · 确认前不会写入'),
          h('div', { className: 'rs-chips' },
            h('span', { className: 'rs-mini add' }, '新增 ' + preview.added.length),
            h('span', { className: 'rs-mini upd' }, '更新 ' + preview.updated.length),
            h('span', { className: 'rs-mini keep' }, '保留本地 ' + preview.kept.length),
            h('span', { className: 'rs-chip' }, '相同 ' + preview.unchanged.length)),
          h('table', { className: 'rs-table' },
            h('thead', null, h('tr', null, ['变更', '公司', '状态'].map((label) => h('th', { key: label }, label)))),
            h('tbody', null,
              rowsOf(preview.added, 'add', '新增'),
              rowsOf(preview.updated, 'upd', '更新'),
              rowsOf(preview.kept, 'keep', '保留')))) : null,

        records.length ? h(React.Fragment, null,
          h('input', {
            className: 'rs-input', placeholder: '按公司 / 岗位 / 状态 / 备注过滤…',
            value: filter, onChange: (event) => setFilter(event.target.value),
          }),
          h('table', { className: 'rs-table' },
            h('thead', null, h('tr', null, ['公司', '岗位', '状态', '备注', ''].map((label) => h('th', { key: label }, label)))),
            h('tbody', null, shown.map((record, index) => h('tr', { key: record.id != null ? record.id : index },
              h('td', null, record.company || '—'),
              h('td', null, record.position || '—'),
              h('td', null, record.status
                ? h('span', { className: 'rs-badge ' + statusTone(record.status) }, record.status) : '—'),
              h('td', null, record.note || '—'),
              h('td', null, h('div', { className: 'rs-ops' },
                h('button', { type: 'button', className: 'rs-btn', onClick: () => startEdit(record) }, '编辑'),
                h('button', { type: 'button', className: 'rs-btn', onClick: () => removeRecord(record) }, '删除')))))))
          ) : null)
    }

    const TABS = [
      { id: 'cv', label: '正式简历' },
      { id: 'wa', label: '网申材料' },
      { id: 'attachments', label: '附件' },
      { id: 'tracker', label: '投递进度' },
    ]

    function SetupCard(props) {
      const [value, setValue] = React.useState((props.current || ''))
      const [busy, setBusy] = React.useState(false)
      const [error, setError] = React.useState('')

      const save = async () => {
        if (!value.trim()) { setError('请填写工作台目录'); return }
        setBusy(true); setError('')
        try {
          await postJson('config/set', { workRoot: value.trim() })
          if (props.onSaved) props.onSaved()
        } catch (failure) { setError(String((failure && failure.message) || failure)) }
        finally { setBusy(false) }
      }

      return h('div', { className: 'rs-empty' },
        h('h4', { style: { margin: 0 } }, '先设置简历工作台目录'),
        h('p', { className: 'rs-note' },
          '指向包含 manuscript/resumes/internship-html 与 manuscript/resumes/web-application 的项目根目录。只读操作不会改动任何文件。'),
        h('div', { className: 'rs-chips', style: { width: '100%' } },
          h('input', {
            className: 'rs-input', style: { maxWidth: '520px' },
            placeholder: '例如 D:\\我的项目\\简历工作台',
            value, onChange: (event) => setValue(event.target.value),
          }),
          h(ActionButton, { label: '保存', primary: true, busy, onClick: save })),
        error ? h('p', { className: 'rs-note' }, '失败：' + error) : null,
        h('p', { className: 'rs-note' }, '也可以设置环境变量 DSH_RESUME_ROOT，或写入 ~/.dsh/plugin-data/dsh-resume/config.json。'))
    }

    function WorkbenchPanel(props) {
      const options = props || {}
      const tabState = React.useState('cv')
      const tab = tabState[0]
      const setTab = tabState[1]
      const status = useStatus()

      const back = () => {
        if (layoutService && typeof layoutService.selectPanel === 'function') layoutService.selectPanel(null)
      }

      return h('div', { className: 'rs-root' },
        h('div', { className: 'rs-head' },
          h('h3', { className: 'rs-title' }, '简历工作台'),
          status.data ? h('span', { className: 'rs-badge warn' }, status.data.phase === 'P2-local' ? '本机可用' : '只读') : null,
          h('div', { className: 'rs-grow' }),
          h(ActionButton, { label: '刷新', busy: status.loading, onClick: status.reload }),
          options.mode === 'main' ? h('button', { type: 'button', className: 'rs-btn', onClick: back }, '返回对话') : null),
        h('div', { className: 'rs-tabs', role: 'tablist' },
          TABS.map((item) => h('button', {
            key: item.id, type: 'button', role: 'tab',
            'aria-selected': tab === item.id,
            className: 'rs-tab' + (tab === item.id ? ' is-on' : ''),
            onClick: () => setTab(item.id),
          }, item.label))),
        h('div', { className: 'rs-body' + (tab === 'cv' ? ' is-cv' : '') },
          status.error ? h('div', { className: 'rs-card' }, h('p', { className: 'rs-note' }, '读取失败：' + status.error)) : null,
          status.data && status.data.configured === false
            ? h(SetupCard, { current: status.data.workRoot, onSaved: status.reload })
            : h(React.Fragment, null,
                tab === 'cv' ? h(CvTab, { cv: status.data && status.data.modules && status.data.modules.cv, onChanged: status.reload }) : null,
                tab === 'wa' ? h(WaTab, null) : null,
                tab === 'attachments' ? h(AttachmentsTab, null) : null,
                tab === 'tracker' ? h(TrackerTab, null) : null)))
    }

    function PanelIcon(props) {
      const size = (props && props.size) || 16
      const active = Boolean(props && props.active)
      return h('span', {
        'aria-hidden': 'true',
        style: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: size + 'px', height: size + 'px', opacity: active ? 1 : 0.72 },
      }, h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round',
      },
        h('rect', { x: 4, y: 3, width: 16, height: 18, rx: 2 }),
        h('path', { d: 'M8 8h8M8 12h8M8 16h5' })))
    }

    function SidebarFooterEntry(props) {
      const wide = props && props.wide !== false
      const open = () => {
        if (layoutService && typeof layoutService.selectPanel === 'function') layoutService.selectPanel(PANEL_ID)
      }
      return h('button', {
        type: 'button', className: 'rs-entry', title: '简历工作台', 'aria-label': '简历工作台', onClick: open,
      }, h(PanelIcon, { size: 16 }), wide ? h('span', null, '简历工作台') : null)
    }

    function registerBetterSidebarTab(ctx) {
      try {
        const service = ctx.get('betterSidebar')
        if (!service || typeof service.registerTab !== 'function') return null
        return service.registerTab({
          id: 'dsh-resume:workbench',
          title: '简历工作台',
          description: '正式简历、网申材料、附件与投递进度',
          order: 120,
          single: true,
          component: () => h(WorkbenchPanel, { mode: 'tab' }),
        })
      } catch { return null }
    }

    function apply(ctx) {
      const slots = ctx.get('slots')
      if (!slots) return
      layoutService = ctx.get('layout') || null

      const offStyles = ensureStyles()
      if (typeof ctx.effect === 'function') ctx.effect(() => offStyles)

      slots.inject('main', () => slots.register(
        { name: 'main', key: PANEL_ID },
        () => h(WorkbenchPanel, { mode: 'main' }),
      ))

      let navRegistered = false
      try {
        slots.inject('sidebar.panellist', () => slots.register(
          { name: 'sidebar.panellist', id: PANEL_ID, order: 70, label: '简历工作台' },
          (props) => h(PanelIcon, props),
        ))
        navRegistered = true
      } catch { navRegistered = false }

      if (!navRegistered) {
        slots.inject('sidebar.footer.action', () => slots.register(
          { name: 'sidebar.footer.action', id: PANEL_ID, order: 40 },
          (props) => h(SidebarFooterEntry, props),
        ))
      }

      const offTab = registerBetterSidebarTab(ctx)
      if (typeof offTab === 'function' && typeof ctx.effect === 'function') ctx.effect(() => offTab)
    }

    exports.name = 'dsh-resume'
    exports.inject = ['slots']
    exports.apply = apply
    exports.WorkbenchPanel = WorkbenchPanel

    return module.exports
  },
})
