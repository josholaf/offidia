// ---- 플로팅 목차(노션 개요 단추) --------------------------------------------------------------
// 페이지 오른쪽 끝의 작은 단추. 마우스를 올리거나 누르면 이 페이지의 제목 목차가 펼쳐지고,
// 지금 읽고 있는 구획이 표시된다. 제목이 없는 페이지(데이터베이스 페이지 등)에서는 숨는다.
let outlinePinned = false // 눌러서 열어 둔 상태: 단추에서 마우스가 나가도 닫히지 않는다

function outlineEnsure() {
  if (ui.outline) return ui.outline
  ui.outline = h('div', { class: 'outline' },
    h('button', { class: 'outline-fab', type: 'button', 'aria-haspopup': 'true', 'aria-expanded': 'false',
      'aria-label': tt('목차'), title: tt('목차'),
      onclick: () => outlineToggle(), onpointerenter: () => outlineShow(true) },
      h('span', { class: 'outline-ico', 'aria-hidden': 'true' })),
    h('nav', { class: 'outline-panel', 'aria-label': tt('목차') }))
  ui.outline.addEventListener('pointerleave', () => { if (!outlinePinned) outlineShow(false) })
  ui.scroller.addEventListener('scroll', () => outlinePaintActive(), { passive: true })
  document.body.append(ui.outline)
  return ui.outline
}

function outlineShow(open) {
  const el = ui.outline
  if (!el) return
  el.classList.toggle('open', open)
  el.querySelector('.outline-fab').setAttribute('aria-expanded', String(open))
  if (open) el.querySelector('.outline-i.cur')?.scrollIntoView({ block: 'nearest' })
}

function outlineToggle() {
  outlinePinned = !(outlinePinned && ui.outline.classList.contains('open'))
  outlineShow(outlinePinned)
}

function renderOutline() {
  const el = outlineEnsure()
  const p = curPage()
  const list = p && !p.db ? tocEntries() : []
  const sig = list.map((e) => e.id).join('\n')
  el.classList.toggle('on', list.length > 0)
  if (!list.length) { outlinePinned = false; outlineShow(false); return }
  if (el.dataset.sig === sig) return
  el.dataset.sig = sig
  const top = Math.min(...list.map((e) => e.level))
  el.querySelector('.outline-panel').replaceChildren(...list.map((e) =>
    h('a', { class: 'outline-i', href: '#', style: `--lv:${e.level - top}`, dataset: { id: e.id },
      onclick: (ev) => { ev.preventDefault(); scrollToBlock(e.id); outlinePinned = false; outlineShow(false) } }, e.text)))
  outlinePaintActive()
}

/** 스크롤 위치에서 지금 구획을 찾아 표시한다: 위쪽 경계(위 막바로 아래)를 넘은 마지막 제목. 하나도 없으면 첫 제목. */
function outlinePaintActive() {
  const el = ui.outline
  if (!el || !el.classList.contains('on')) return
  const items = [...el.querySelectorAll('.outline-i')]
  if (!items.length) return
  const limit = 96 // 위 막대 높이 근처
  let cur = null
  for (const a of items) {
    const blk = ui.page.querySelector('.blk[data-id="' + CSS.escape(a.dataset.id) + '"]')
    if (blk && blk.getBoundingClientRect().top <= limit + 40) cur = a
  }
  items.forEach((a) => a.classList.toggle('cur', a === (cur || items[0])))
}
