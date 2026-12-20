#!/usr/bin/env node
// ../src → desktop/dist/ (index.html + shell.html + bridge.js). Node 내장 모듈만 쓴다(@resvg는 아이콘 전용).
//
//   node build-desktop.mjs     Tauri가 서빙할 dist/ 를 만든다
//
// index.html 은 mobile/build.mjs 와 같은 방식으로 만든다: 진입점 boot()를 bridge 시작 호출로 바꾸고
// IIFE를 bridge 로 넘긴다. shell.html 은 손대지 않은 완성본으로, bridge가 HTML 파일로 내보낼 때 뼈대로 쓴다.
// bridge(window.offidiaDesktop)는 mobile/viewer.js(window.offidiaMobile)와 같은 임베디드 계약을
// Tauri 명령으로 구현한다. 이름이 offidiaMobile 인 기존 훅(app-mode-save.js 등)은 그대로 쓰기 위해
// bridge가 window.offidiaMobile 에도 같은 객체를 건다.
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { assemble, appVersion, revisionCount } from '../tools/assemble.mjs'

const src = fileURLToPath(new URL('../src/', import.meta.url))
const dist = fileURLToPath(new URL('./dist/', import.meta.url))
const { html } = assemble(src, undefined, { version: appVersion(src, revisionCount(src)) })
const entry = /\nboot\(\)\s*(?=\}\)\(\);)/
if (!entry.test(html)) throw new Error('Could not find the Offidia boot entry')

mkdirSync(dist, { recursive: true })
copyFileSync(fileURLToPath(new URL('./bridge.js', import.meta.url)), fileURLToPath(new URL('./dist/bridge.js', import.meta.url)))
writeFileSync(fileURLToPath(new URL('./dist/shell.html', import.meta.url)), html)
const index = html
  .replace('<div id="app"></div>', '<div id="app"></div>\n<script src="bridge.js"></script>')
  .replace("'use strict';\n(() => {", "'use strict';\nwindow.offidiaDesktop.prepare.then(() => {")
  .replace(entry, `
void window.offidiaDesktop.start({
  parse: offidiaParse, demo: bootDoc(), boot, h, modal, toast, tt, setMode,
  portable: (shell, doc) => docOutText(docOut(shell, doc)),
  current: () => ({ body: docText(S.doc), docId: S.doc.docId, page: S.pageId, rev: S.rev, dirty: dirty() }),
  download: downloadHtml,
  refreshStatus: renderStatus,
  saved(docId, rev) {
    if (S.doc.docId === docId && S.rev === rev) S.savedRev = rev
    renderStatus()
  },
  restoreMode: () => setMode(lsGet(modeKey(), null) === 'edit' ? 'edit' : 'view'),
  blank() {
    const home = newPage('')
    return normalizeDoc({ format: FORMAT, version: 1, docId: uuid(), title: tt('새 문서'), home: home.id, pages: [home] })
  },
  open(doc, page, keepPosition = false) {
    const same = S.doc.docId === doc.docId
    if (keepPosition && same) page = S.pageId
    closePeek()
    S.doc = doc
    S.savedRev = ++S.rev
    S.expanded = new Set(lsGet(expandKey(), [doc.home]))
    if (!same) {
      endRun()
      if (F.handle) disconnect(false)
      S.undo = []
      S.redo = []
      cloudHome = doc.docId
      NAV.stack.length = 0
      NAV.idx = -1
      NAV.last = null
    }
    if (same && S.pageId === page && pageById(page)) renderAll()
    else go(page || doc.home, { replace: true })
    if (!same && !keepPosition) setMode(lsGet(modeKey(), null) === 'edit' ? 'edit' : 'view')
  },
})
`)
  .replace(/\}\)\(\);\s*<\/script>\s*<\/body>/, '});\n</script>\n</body>')
if (!index.includes('window.offidiaDesktop.start({')) throw new Error('Desktop entry was not inserted')
writeFileSync(fileURLToPath(new URL('./dist/index.html', import.meta.url)), index)
console.log('빌드: desktop/dist/index.html (+ shell.html, bridge.js)')
