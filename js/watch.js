// Watch party: a YouTube video that plays in step for everyone on the floor.
// Whoever pressed something last is the driver. Everyone else follows the driver's clock.
import {el, iconEl, str, clamp} from '#util'

export function videoId(t) {
  t = String(t || '').trim(); if (/^[\w-]{11}$/.test(t)) return {v: t, t: 0}
  let u; try { u = new URL(/^https?:/.test(t) ? t : 'https://' + t) } catch { return null }
  const h = u.hostname.replace(/^(www|m|music)\./, ''), p = u.pathname.split('/').filter(Boolean); let v = ''
  if (h === 'youtu.be') v = p[0]; else if (h === 'youtube.com' || h === 'youtube-nocookie.com') v = u.searchParams.get('v') || (['shorts', 'live', 'embed'].includes(p[0]) ? p[1] : '')
  if (!/^[\w-]{11}$/.test(v || '')) return null
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(u.searchParams.get('t') || u.searchParams.get('start') || ''); return {v, t: m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0}
}
let api
const loadApi = () => api ||= new Promise((ok, no) => {
  if (window.YT?.Player) return ok(window.YT); const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => { api = null; no(Error('blocked')) }
  const old = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { old?.(); ok(window.YT) }; document.head.append(s); setTimeout(() => { if (!window.YT?.Player) { api = null; no(Error('slow')) } }, 15000)
})

// x: {send(d, to), me(), here(), name(id), can(), opened(id), toast}
export function makeWatch(x) {
  let S = null, n = 0, pl = null, ready = false, shown = '', quiet = 0, last = null, was = 0, tried = 0, wide = false
  const now = () => performance.now(), hold = el('div.wplay'), form = el('form.wform'), inp = el('input', {placeholder: 'Paste a YouTube link', 'aria-label': 'YouTube link', autocomplete: 'off', spellcheck: false}), queue = el('div.wqueue'), hint = el('p.whint', {hidden: true}), empty = el('div.wempty', {}, iconEl('clapperboard', 34), el('h2', {}, 'Watch something together'), el('p', {}, 'Paste a YouTube link below. It plays at the same moment for everyone on this floor.'))
  const go = el('button.primary', {}, 'Play'), add = el('button', {type: 'button', onclick: () => submit(true)}, 'Add to queue'), skip = el('button.quiet', {type: 'button', icon: 'skip-forward', title: 'Next in queue', 'aria-label': 'Next in queue', onclick: () => next()}), end = el('button.quiet', {type: 'button', icon: 'x', title: 'Stop for everyone', 'aria-label': 'Stop for everyone', onclick: () => { if (x.can()) { x.send({op: 'stop', n: ++n}); drop() } }})
  form.append(inp, go, add, skip, end); form.onsubmit = e => { e.preventDefault(); submit(false) }
  const node = el('div.tile.watchtile', {}, el('div.pane', {}, el('div.wbox', {}, el('div.wstage', {}, hold, empty, hint), queue, form)))
  const want = () => S.t + (S.play ? (now() - S.at) / 1000 : 0), driving = () => S?.by === x.me()

  function submit(q) {
    const r = videoId(inp.value); if (!r) return x.toast('That isn’t a YouTube link'); if (!x.can()) return; inp.value = ''
    if (q && S) { claim({q: [...S.q, r.v].slice(0, 30)}); x.toast('Added to the queue') } else claim({v: r.v, t: r.t, play: true, q: S?.q || []})
  }
  const next = () => { if (S?.q.length && x.can()) claim({v: S.q[0], t: 0, play: true, q: S.q.slice(1)}) }
  const pack = op => ({op, v: S.v, t: want(), play: S.play, q: S.q, n: S.n, by: S.by})
  // Take the wheel: my change becomes what everyone follows.
  function claim(d) { const t = d.t ?? (S ? want() : 0); S = {v: '', play: true, q: [], ...S, ...d, t, at: now(), n: ++n, by: x.me()}; x.send(pack('set')); apply() }
  function drop() { S = null; pl?.destroy?.(); pl = null; ready = false; shown = ''; last = null; hold.replaceChildren(); paint() }
  function paint() {
    empty.hidden = !!S; end.hidden = add.hidden = !S; skip.hidden = !S?.q.length; go.textContent = S ? 'Play now' : 'Play'
    queue.hidden = !S?.q.length; if (S) queue.replaceChildren(el('span', {}, 'Up next'), ...S.q.map((v, i) => el('button', {title: 'Remove from queue', 'aria-label': `Remove video ${i + 1} from the queue`, onclick: () => x.can() && claim({q: S.q.filter((_, j) => j !== i)})}, el('img', {src: `https://i.ytimg.com/vi/${v}/default.jpg`, alt: ''}))))
  }
  async function apply() {
    paint(); if (!S) return; quiet = now() + 1800; last = null
    if (!pl) {
      const slot = el('div'); hold.replaceChildren(slot); shown = S.v; pl = {}
      try { const YT = await loadApi(); if (!S) return; shown = S.v; pl = new YT.Player(slot, {width: '100%', height: '100%', videoId: S.v, playerVars: {autoplay: S.play ? 1 : 0, start: Math.floor(want()), playsinline: 1, rel: 0, origin: location.origin}, events: {onReady: () => { ready = true; tried = now(); quiet = now() + 1500; if (S) S.play ? pl.playVideo() : pl.pauseVideo() }, onStateChange: e => changed(e.data), onError: e => { hint.hidden = false; hint.textContent = [101, 150, 153].includes(e.data) ? 'The owner of this video doesn’t allow it on other sites. Try another one.' : 'This video can’t be played.' }}}) }
      catch { pl = null; hint.hidden = false; hint.textContent = 'YouTube didn’t load. Your network or an ad blocker may be stopping it.' }
      return
    }
    if (!ready) return
    if (shown !== S.v) { shown = S.v; hint.hidden = true; tried = now(); S.play ? pl.loadVideoById(S.v, want()) : pl.cueVideoById(S.v, want()); return }
    if (Math.abs(pl.getCurrentTime() - want()) > 1) pl.seekTo(want(), true); S.play ? pl.playVideo() : pl.pauseVideo()
  }
  const live = () => !!pl?.getVideoData?.()?.isLive
  function changed(st) {
    if (!S || !ready) return; const before = was; was = st; if (st === 1) hint.hidden = true
    if (st === 0) { if (driving()) S.q.length ? next() : claim({play: false, t: pl.getCurrentTime()}); return }
    if (now() < quiet) return
    if (st === 1 && !S.play && x.can()) claim({play: true, t: pl.getCurrentTime()})
    // A pause also fires for a moment while someone drags the time bar, so wait and look again.
    if (st === 2 && before === 1 && S.play) setTimeout(() => { if (S?.play && pl?.getPlayerState?.() === 2 && now() > quiet && x.can()) claim({play: false, t: pl.getCurrentTime()}) }, 450)
  }
  function tick() {
    if (!S) return; const here = x.here(); if (!here.includes(S.by) && here.slice().sort()[0] === x.me()) { S.t = want(); S.at = now(); S.by = x.me(); S.n = ++n; x.send(pack('set')) }
    if (driving() && now() - (tick.at || 0) > 4000) { tick.at = now(); if (ready && was === 1 && !live()) { S.t = pl.getCurrentTime(); S.at = now() } x.send(pack('tick')) }
    if (!ready || !pl.getPlayerState) return; const st = pl.getPlayerState(), t = pl.getCurrentTime()
    if (S.play && [-1, 2, 5].includes(st) && now() - tried > 3500 && now() > quiet) { hint.hidden = false; hint.textContent = 'Press play on the video to join in' }
    if (now() < quiet || live()) { last = {t, at: now()}; return }
    if (last) { const step = t - last.t, el = (now() - last.at) / 1000; if ((step > el * 2 + 1.6 || step < -.8) && x.can(true)) { last = {t, at: now()}; return claim({t}) } }
    last = {t, at: now()}
    if (!driving()) { const off = t - want(); if (st === 1 && S.play && Math.abs(off) > 1.5 || st === 2 && !S.play && Math.abs(off) > 1) { quiet = now() + 1800; last = null; pl.seekTo(want(), true) } }
  }
  function receive(d, p) {
    if (d.op === 'stop') { if ((d.n | 0) >= n) { n = d.n | 0; if (S) { drop(); x.toast(`${x.name(p.id)} stopped the video`) } } return }
    if (!['set', 'tick', 'snap'].includes(d.op) || !/^[\w-]{11}$/.test(d.v) || !Number.isFinite(+d.t)) return
    const k = d.n | 0; if (d.op === 'tick' ? !(S && k === S.n && p.id === S.by) && k <= n : k < n || k === n && S && str(d.by, 80) >= S.by) return
    const fresh = !S, moved = !S || S.v !== d.v || S.play !== !!d.play || d.op === 'set'; n = Math.max(n, k)
    S = {v: d.v, t: clamp(+d.t, 0, 1e6), at: now(), play: !!d.play, q: (Array.isArray(d.q) ? d.q : []).filter(v => /^[\w-]{11}$/.test(v)).slice(0, 30), n: k, by: d.op === 'snap' ? str(d.by, 80) : p.id}
    if (moved) apply(); if (fresh) x.opened(x.name(p.id))
  }
  paint()
  return {node, tick, receive, start: t => { inp.value = t; submit(false) }, stop: () => end.click(), clear() { n = 0; if (S) drop() }, get on() { return !!S }, snap: () => S ? pack('snap') : null,
    // Hidden for me only: the player is taken down, and put back in step when I open it again.
    hide() { pl?.destroy?.(); pl = null; ready = false; hold.replaceChildren() }, show() { if (S && !pl) apply() }}
}
