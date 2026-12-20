'use strict'
// ---- Offidia desktop bridge (Tauri) ----------------------------------------
// mobile/viewer.js(window.offidiaMobile)와 같은 임베디드 계약을 Tauri 명령으로 구현한다.
// src/의 훅(app-mode-save.js, sync-file.js 등)은 window.offidiaMobile 을 보므로 같은 객체를 건다.
//
// 저장: 앱 데이터 폴더의 notes.json {doc, page, path}가 원본이다(편집할 때마다 쓴다).
// path(연결된 HTML 파일)가 있으면 같은 내용을 그 파일에도 써서 기존 offidia.html 작업과 이어지게 한다.
// Tauri가 없으면(브라우저에서 dist/를 여는 경우) localStorage 스냅샷으로 물러나고, 내보내기는 다운로드로 한다.
window.offidiaDesktop = window.offidiaMobile = (() => {
  const tauri = window.__TAURI__ || null
  const invoke = tauri?.core?.invoke || null
  const LS_KEY = 'offidia:desktop:snapshot'
  let renderer
  let prepared = null // {doc, page, path} | null
  let startupError
  let activeDocId = null
  let linkedPath = null
  let lastDoc = null
  let queue = Promise.resolve()
  let shellText = null
  let picker
  let pageTimer = 0

  const prepare = (async () => {
    try {
      prepared = invoke ? await invoke('load_notes') : JSON.parse(localStorage.getItem(LS_KEY) || 'null')
    } catch (error) { startupError = error }
  })()

  function mutate(task) {
    const next = queue.then(task)
    queue = next.catch(() => {})
    return next
  }
  const showError = (error) => { if (renderer) renderer.toast((error && error.message) || String(error), 5000) }
  const run = (task) => mutate(task).catch(showError)

  async function saveSnapshot(doc, page, path) {
    lastDoc = doc
    const snap = { doc, page: page || doc.home, path: path || null }
    if (invoke) await invoke('save_notes', { document: doc, page: snap.page, path: snap.path })
    else localStorage.setItem(LS_KEY, JSON.stringify(snap))
    return snap
  }

  async function getShell() {
    if (shellText == null) {
      const response = await fetch('shell.html')
      if (!response.ok) throw new Error('내보낼 HTML을 읽을 수 없습니다.')
      shellText = await response.text()
    }
    return shellText
  }

  async function writeLinked(doc) {
    if (!linkedPath || !invoke) return
    const contents = renderer.portable(await getShell(), doc)
    await invoke('write_text_file', { path: linkedPath, contents })
  }

  async function exportCurrent() {
    const doc = await renderer.parse('local.json', renderer.current().body)
    const contents = renderer.portable(await getShell(), doc)
    if (invoke) {
      const name = (doc.title || 'offidia').replace(/[\\/:*?"<>|]+/g, '_').trim() || 'offidia'
      const path = await invoke('save_file_path', { defaultName: name + '.html' })
      if (!path) return
      await invoke('write_text_file', { path, contents })
      linkedPath = path
      await saveSnapshot(doc, renderer.current().page, path)
      renderer.toast(renderer.tt('저장했습니다'))
      return
    }
    renderer.download(contents)
  }

  function importFile() {
    if (invoke) {
      void run(async () => {
        const selected = await invoke('pick_file')
        if (!selected || typeof selected !== 'string') return
        const text = await invoke('read_text_file', { path: selected })
        const doc = await renderer.parse(selected.split(/[\\/]/).pop(), text)
        linkedPath = /\.json$/i.test(selected) ? null : selected
        await saveSnapshot(doc, doc.home, linkedPath)
        activeDocId = doc.docId
        renderer.open(doc, doc.home)
        renderer.setMode('edit')
      })
      return
    }
    if (!picker) {
      picker = renderer.h('input', { type: 'file', accept: '.html,.htm,.json', hidden: true,
        onchange: () => {
          const file = picker.files[0]
          picker.value = ''
          if (!file) return
          void run(async () => {
            const doc = await renderer.parse(file.name, await file.text())
            linkedPath = null
            await saveSnapshot(doc, doc.home, null)
            activeDocId = doc.docId
            renderer.open(doc, doc.home)
            renderer.setMode('edit')
          })
        } })
      document.body.append(picker)
    }
    picker.click()
  }

  async function finishSave(notify = false) {
    await queue
    if (renderer.current().dirty) {
      changed()
      await queue
    }
    if (notify && !renderer.current().dirty) renderer.toast(renderer.tt('저장했습니다'))
  }

  function changed() {
    const edit = renderer.current()
    if (activeDocId !== edit.docId) return
    void run(async () => {
      const doc = await renderer.parse('local.json', edit.body)
      await saveSnapshot(doc, edit.page, linkedPath)
      try { await writeLinked(doc) } catch (error) { showError(error) }
      renderer.saved(edit.docId, edit.rev)
    })
  }

  const bridge = {
    prepare,
    storageStatus: () => 'saved',
    async enterEdit() {
      const cur = renderer.current()
      if (activeDocId !== cur.docId) {
        try {
          const doc = await renderer.parse('local.json', cur.body)
          await saveSnapshot(doc, cur.page, linkedPath)
          activeDocId = doc.docId
        } catch (error) { showError(error) }
      }
      if (activeDocId === cur.docId) renderer.setMode('edit')
    },
    async newDocument() {
      await finishSave()
      const doc = renderer.blank()
      linkedPath = null
      await run(async () => {
        await saveSnapshot(doc, doc.home, null)
        activeDocId = doc.docId
      })
      renderer.open(doc, doc.home)
      renderer.setMode('edit')
    },
    changed,
    finishSave,
    async downloadCopy() { await run(exportCurrent) },
    documentMenu() {
      const { tt } = renderer
      return [
        { section: tt('문서') },
        activeDocId && lastDoc && { label: lastDoc.title || tt('제목 없음'), icon: 'file-text', checked: true, action: () => {} },
        { label: tt('파일을 새 문서로 열기…'), icon: 'download', action: importFile },
        { label: tt('HTML 파일로 내보내기…'), icon: 'upload', action: () => void bridge.downloadCopy() },
      ]
    },
    connectionMenu() {
      const { tt } = renderer
      return [
        { label: tt('파일을 새 문서로 열기…'), icon: 'download', action: importFile },
        { label: tt('HTML 파일로 내보내기…'), icon: 'upload', action: () => void bridge.downloadCopy() },
      ]
    },
    rememberSetting() { /* WebView2 프로필의 localStorage가 그대로 남는다 */ },
    visit(page) {
      clearTimeout(pageTimer)
      pageTimer = setTimeout(() => { if (lastDoc) void run(() => saveSnapshot(lastDoc, page, linkedPath)) }, 400)
    },
    async start(api) {
      renderer = api
      let doc = api.demo
      let page = null
      if (prepared?.doc) {
        try {
          doc = await api.parse('notes.json', JSON.stringify(prepared.doc))
          page = prepared.page || null
          linkedPath = prepared.path || null
          activeDocId = doc.docId
          lastDoc = doc
        } catch (error) { startupError = error }
      }
      api.boot({ doc, page })
      if (prepared?.doc && !startupError) api.restoreMode()
      if (startupError) showError(startupError)
    },
  }
  return bridge
})()
