// Mini view: a small always-on-top window with the call in it, for when you're on another tab or app.
import {el, iconEl, store, clamp} from '#util'
import {me} from '#media'
import {dress} from '#profile'

export const canMini = 'documentPictureInPicture' in window
// x: {list() -> [{id, name, track, talk, prof, uid, screen, mirror}], act: {mic, cam, hand, leave}, state() -> {mic, cam, hand}, closed()}
export function makeMini(x) {
  let win = null, byItself = false, opening = false, timer = 0, sayT = 0; const cells = new Map()
  const stage = el('div.mini-stage'), line = el('p.mini-line', {hidden: true}), more = el('span.mini-more', {hidden: true}), B = {}
  const btn = (k, f, cls = '') => B[k] = el('button.ctl' + cls, {onclick: () => { f(); setTimeout(paint, 60) }})
  const root = el('div.mini', {}, stage, more, line, el('div.mini-bar', {}, btn('mic', () => x.act.mic()), btn('cam', () => x.act.cam()), btn('hand', () => x.act.hand()), btn('back', () => { close(); window.focus() }), btn('leave', () => x.act.leave(), '.danger')))
  const set = (k, ic, label, cls = '') => { const b = B[k]; if (b.k !== ic) { b.k = ic; b.replaceChildren(iconEl(ic, 19)) } b.title = label; b.setAttribute('aria-label', label); b.classList.toggle('off', cls === 'off'); b.classList.toggle('on', cls === 'on') }
  set('back', 'maximize', 'Back to the call'); set('leave', 'phone-off', 'Leave call')

  function paint() {
    if (!win) return
    const s = x.state(); set('mic', s.mic ? 'mic' : 'mic-off', s.mic ? 'Mute' : 'Unmute', s.mic ? '' : 'off'); set('cam', s.cam ? 'video' : 'video-off', s.cam ? 'Turn camera off' : 'Turn camera on', s.cam ? '' : 'off'); set('hand', 'hand', s.hand ? 'Lower hand' : 'Raise hand', s.hand ? 'on' : '')
    const W = win.innerWidth, H = Math.max(60, win.innerHeight - 54), all = x.list(), room = clamp(Math.floor(W * H / 26000), 1, 9), room1 = all.slice(0, room); let shown = room1, n = shown.length
    let best = [0, 1]; for (let k = 1; k <= n; k++) { const r = Math.ceil(n / k), w = Math.min(W / k, H / r * 16 / 9), a = w * w; if (a > best[0]) best = [a, k] }
    // A shared screen gets the big spot, with people in a row under it.
    const scr = shown[0]?.screen; if (scr) { shown = all.slice(0, 1 + clamp(Math.floor(W / 84), 1, 5)); n = shown.length } const people = n - 1
    stage.classList.toggle('withscr', !!scr); stage.style.gridTemplateColumns = scr ? `repeat(${Math.max(1, people)},minmax(0,1fr))` : `repeat(${best[1]},1fr)`; stage.style.gridTemplateRows = scr && people ? `minmax(0,1fr) ${Math.round(Math.max(44, H * .24))}px` : ''
    for (const p of shown) {
      let t = cells.get(p.id); if (!t) { t = {vid: el('video', {autoplay: true, playsInline: true, muted: true}), dark: el('div.dark'), nm: el('span')}; t.n = el('div.mini-cell', {}, t.dark, t.vid, t.nm); cells.set(p.id, t) }
      if (p.track && t.track !== p.track) { t.track = p.track; t.vid.srcObject = new MediaStream([p.track]) } if (p.track && t.vid.paused) t.vid.play().catch(() => {})
      t.vid.hidden = !p.track; t.n.classList.toggle('talk', !!p.talk); t.n.classList.toggle('scr', !!p.screen); t.vid.classList.toggle('mirror', !!p.mirror)
      if (t.prof !== p.prof || t.name !== p.name) { t.prof = p.prof; t.name = p.name; t.nm.textContent = p.name; t.n.style.setProperty('--h', p.hue); dress(t.dark, p.prof, p.name, p.uid) }
      t.n.style.gridColumn = p === shown[0] && p.screen ? '1/-1' : ''
    }
    for (const [id, t] of cells) if (!shown.some(p => p.id === id)) { t.vid.srcObject = null; t.n.remove(); cells.delete(id) }
    shown.forEach((p, i) => { const t = cells.get(p.id).n; if (stage.children[i] !== t) stage.insertBefore(t, stage.children[i] || null) })
    more.hidden = all.length <= n; more.textContent = `+${all.length - n}`
  }
  function dressPage() { const h = win.document.documentElement; h.dataset.theme = document.documentElement.dataset.theme; h.style.cssText = document.documentElement.style.cssText }
  async function open(auto = false) {
    if (win || opening || !canMini) return !!win
    opening = true
    try {
      const w = await documentPictureInPicture.requestWindow({width: 380, height: 290})
      win = w; byItself = auto
      // Copied in rather than linked, so the window never flashes unstyled. Font addresses are made absolute.
      const css = [...document.styleSheets].map(s => { try { return [...s.cssRules].map(r => r.cssText).join('\n').replace(/url\("?([^")]+)"?\)/g, (m, u) => u.startsWith('data:') ? m : `url("${new URL(u, s.href || location.href).href}")`) } catch { return '' } }).join('\n'), style = w.document.createElement('style')
      style.textContent = css; w.document.title = 'Call'; w.document.head.append(style); w.document.body.append(root); dressPage()
      w.addEventListener('pagehide', () => { clearInterval(timer); for (const t of cells.values()) t.vid.srcObject = null; cells.clear(); stage.replaceChildren(); win = null; x.closed?.() })
      w.addEventListener('resize', paint); w.addEventListener('keydown', e => { const f = {m: x.act.mic, v: x.act.cam, h: x.act.hand}[e.key.toLowerCase()]; if (f && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) { f(); setTimeout(paint, 60) } })
      timer = setInterval(() => { dressPage(); paint() }, 400); paint(); return true
    } catch { return false } finally { opening = false }
  }
  function close() { win?.close() }
  // Chrome and Edge call this by themselves when you leave the tab during a call.
  function arm(on = store.get('mini', true)) { try { navigator.mediaSession?.setActionHandler('enterpictureinpicture', on && canMini ? () => { if (document.hidden || !document.hasFocus()) open(true); else open(false) } : null) } catch {} }
  const seen = () => { if (!document.hidden && byItself) close() }
  document.addEventListener('visibilitychange', seen); arm()
  return {open, close, arm, paint, get on() { return !!win }, toggle: () => win ? close() : open(),
    say(t) { if (!win) return; line.textContent = t; line.hidden = false; clearTimeout(sayT); sayT = setTimeout(() => line.hidden = true, 6000) },
    remove() { document.removeEventListener('visibilitychange', seen); arm(false); close() }}
}
