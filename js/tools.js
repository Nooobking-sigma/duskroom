// Your own side of the call: quick search, invites, ring light, volumes, connection, moving windows around, zooming in.
import {el, iconEl, store, toast, copy, clamp, dur, hue} from '#util'
import {avatar} from '#profile'
import {NAME} from '#config'
import {qrSvg} from '#saved'

export const sheet = (title, cls, ...k) => { const d = el('dialog' + cls, {onclose: () => setTimeout(() => d.remove(), 260), onclick: e => { if (e.target === d) d.close() }}, el('div.dlg-head', {}, el('h2', {}, title), el('button.quiet', {icon: 'x', 'aria-label': 'Close', onclick: () => d.close()})), el('div.dlg-body', {}, ...k)); document.body.append(d); d.tabIndex = -1; d.showModal(); d.focus(); return d }

// ---- quick search over everything you can do. list() -> [{t, ic, k, w, run}]
export function openPalette(list) {
  const old = document.querySelector('dialog.palette'); if (old) return old.close()
  let sel = 0, shown = []; const all = list(), inp = el('input', {placeholder: 'What do you want to do?', 'aria-label': 'Search for something to do', autocomplete: 'off', spellcheck: false}), out = el('div.plist2', {role: 'listbox'})
  const score = (a, q) => { const t = a.t.toLowerCase(), w = (a.w || '').toLowerCase(); if (t.startsWith(q)) return 4; if (t.split(' ').some(s => s.startsWith(q))) return 3; if (q.split(' ').every(s => t.includes(s) || w.includes(s))) return 2; let i = 0; for (const ch of t) if (ch === q[i]) i++; return i === q.length && q.length > 2 ? 1 : 0 }
  const paint = () => { const q = inp.value.trim().toLowerCase(); shown = q ? all.map(a => [score(a, q), a]).filter(a => a[0]).sort((a, b) => b[0] - a[0]).map(a => a[1]).slice(0, 40) : all; sel = clamp(sel, 0, Math.max(0, shown.length - 1)); out.replaceChildren(...(shown.length ? shown.map((a, i) => el('button.item' + (i === sel ? '.sel' : ''), {icon: a.ic, role: 'option', 'aria-selected': String(i === sel), onclick: () => go(a), onpointermove: () => { if (sel !== i) { sel = i; mark() } }}, el('span', {}, a.t), a.k ? el('kbd', {}, a.k) : null)) : [el('p.hint', {}, 'Nothing matches that. Try “chat”, “theme” or someone’s name.')])) }
  const mark = () => [...out.children].forEach((n, i) => { n.classList.toggle('sel', i === sel); n.setAttribute('aria-selected', String(i === sel)); if (i === sel) n.scrollIntoView({block: 'nearest'}) }), go = a => { d.close(); setTimeout(() => a.run(), 30) }
  inp.oninput = () => { sel = 0; paint() }
  const d = el('dialog.palette', {onclose: () => setTimeout(() => d.remove(), 260), onclick: e => { if (e.target === d) d.close() }, onkeydown: e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (shown.length) { sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length; mark() } } else if (e.key === 'Enter') { e.preventDefault(); if (shown[sel]) go(shown[sel]) } }}, el('div.pin', {}, iconEl('search', 21), inp), out)
  document.body.append(d); paint(); d.showModal(); inp.focus()
}

// ---- invite people
export function openInvite(code, title) {
  const link = location.href.split('#')[0] + '#' + code, msg = `Join my call${title ? ` “${title}”` : ''}: ${link}`, e = encodeURIComponent, qr = el('div.qr'); qr.innerHTML = qrSvg(link)
  const way = (label, href, ic) => el('a.btn', {href, target: '_blank', rel: 'noopener noreferrer'}, iconEl(ic, 18), label)
  sheet('Invite people', '.invite', el('div.inv', {}, qr, el('div.invr', {}, el('p', {}, 'Anyone with the link can join. On a phone, point the camera at the code.'), el('div.linkbox', {}, el('span', {}, link.replace(/^https?:\/\//, '')), el('button.primary', {onclick: async ev => { const b = ev.currentTarget; if (await copy(link)) { b.textContent = 'Copied'; setTimeout(() => b.textContent = 'Copy', 1800) } else toast(`Call code: ${code}`) }}, 'Copy')),
    el('div.row', {}, way('Email', `mailto:?subject=${e(`Join my ${NAME} call`)}&body=${e(msg)}`, 'mail'), way('WhatsApp', `https://wa.me/?text=${e(msg)}`, 'message-square'), way('Telegram', `https://t.me/share/url?url=${e(link)}&text=${e('Join my call')}`, 'send'), navigator.share ? el('button', {icon: 'share-2', onclick: () => navigator.share({title: `Join my ${NAME} call`, url: link}).catch(() => {})}, 'More') : null))))
}

// ---- keyboard
export const KEYS = [['M', 'Mute or unmute'], ['Hold Space', 'Talk while muted'], ['V', 'Camera'], ['H', 'Raise your hand'], ['1 to 9', 'Send a reaction'], ['C', 'Chat'], ['P', 'People'], ['F', 'Floors'], ['I', 'Invite people'], ['B', 'Whiteboard'], ['G', 'Games'], ['W', 'Watch party'], ['R', 'Ring light'], ['X', 'Float my window'], ['D', 'Do not disturb'], ['L', 'Be right back'], ['K', 'Piano'], ['T', 'Transcript'], ['N', 'Mark this moment'], ['Z', 'Hide my own window'], ['Ctrl K', 'Search everything'], ['?', 'This list']]
export const openKeys = () => sheet('Keyboard shortcuts', '.keysheet', el('div.klist', {}, KEYS.map(([k, t]) => el('p', {}, el('span', {}, t), el('kbd', {}, k)))))

// ---- a ring of light around the screen, for when your room is dark
export function makeRing(root) {
  const n = el('div.ring', {hidden: true, 'aria-hidden': 'true'}); root.append(n); let on = false; const s = store.get('ring', {w: 45, b: 100, s: 9})
  const paint = () => { const k = clamp(s.w, 0, 100) / 100, c = [255, Math.round(255 - k * 62), Math.round(255 - k * 150)]; n.style.setProperty('--c', `rgb(${c})`); n.style.setProperty('--w', clamp(s.s, 3, 20) + 'vmin'); n.style.filter = `brightness(${clamp(s.b, 20, 100) / 100})` }
  const set = v => { on = v; n.hidden = !v; paint() }, slide = (t, k, a, b) => el('label.vol', {}, el('span.sl', {}, t), el('input', {type: 'range', min: a, max: b, value: s[k], oninput: e => { s[k] = +e.target.value; store.set('ring', s); paint() }}))
  return {get on() { return on }, set, toggle: () => set(!on), controls: () => [slide('Warmth', 'w', 0, 100), slide('Brightness', 'b', 20, 100), slide('Width', 's', 3, 20)]}
}

// ---- side panels about the call. x: {c, body, me() -> {name, prof}, prof(p), nameOf, talk(), live(), render}
export function makePanels(x) {
  const {c, body, nameOf} = x, row = (p, ...k) => el('div.per', {}, avatar(p ? x.prof(p) : x.me().prof, p ? nameOf(p) : x.me().name, p ? p.uid : c.uid), ...k)
  let tN = new Map()
  function talk() {
    const all = [...x.talk().entries()].map(([u, [n, ms]]) => ({u, n, ms})).filter(t => t.ms > 400).sort((a, b) => b.ms - a.ms), sum = all.reduce((a, t) => a + t.ms, 0) || 1
    if (!body.querySelector('.talkbox')) { tN = new Map(); body.replaceChildren(el('div.talkbox')) } const box = body.querySelector('.talkbox'); if (!all.length) { box.replaceChildren(el('p.hint', {}, 'Nobody has talked yet. This fills in as people do, and only you see it.')); return } if (box.querySelector('.hint')) box.replaceChildren()
    all.forEach((t, i) => { let r = tN.get(t.u); if (!r) { r = {name: el('b'), val: el('span.dim'), bar: el('i')}; r.n = el('div.talkrow', {style: `--h:${hue(t.u)}`}, el('p', {}, r.name, r.val), el('span.tbar', {}, r.bar)); tN.set(t.u, r) } r.name.textContent = t.u === c.uid ? 'You' : t.n; r.val.textContent = `${dur(t.ms / 1000)}, ${Math.round(t.ms / sum * 100)}%`; r.bar.style.transform = `scaleX(${t.ms / all[0].ms})`; if (box.children[i] !== r.n) box.insertBefore(r.n, box.children[i] || null) })
  }
  const word = p => p.rtt == null ? ['Connecting', ''] : p.net === 1 ? ['Weak', 'bad'] : p.net === 2 ? ['Fair', 'mid'] : ['Good', 'good']
  function net() {
    const ps = c.all(); body.replaceChildren(...(ps.length ? ps.map(p => { const [w, k] = word(p), v = p.cam?.getVideoTracks()[0]?.getSettings?.() || {}; return row(p, el('span.nm', {}, nameOf(p), el('small', {}, [p.rtt != null && `${p.rtt} ms`, p.loss != null && `${Math.round(p.loss * 100)}% lost`, p.relay ? 'through a relay' : p.rtt != null && 'direct', p.st.cam && v.height && `${v.height}p`].filter(Boolean).join(', '))), el('b.q' + (k ? '.' + k : ''), {}, w)) }) : [el('p.hint', {}, 'You’re alone on this floor. Once someone joins, you’ll see how good the connection to them is.')]), ps.length ? el('p.hint', {}, 'Under 150 ms feels instant. If one person is weak, it’s usually their Wi-Fi. If everyone is, it’s usually yours.') : '')
  }
  function mixer() {
    const ps = c.all(), slide = (v, label, f, top = 100) => el('input', {type: 'range', min: 0, max: top, value: v * 100, 'aria-label': label, oninput: e => f(e.target.value / 100)})
    body.replaceChildren(...(ps.length ? ps.map(p => { const pc = el('small', {}, `${Math.round(p.vol * 100)}%`); return el('div.mix', {}, row(p, el('span.nm', {}, nameOf(p), pc), el('button.quiet', {icon: p.muted ? 'volume-x' : 'volume-2', 'aria-pressed': String(!!p.muted), 'aria-label': `Mute ${nameOf(p)} for me`, title: 'Mute for me', onclick: () => { p.muted = !p.muted; c.mix(); x.render(); mixer() }})), slide(p.vol, `Volume of ${nameOf(p)}`, v => { c.setVol(p, v); pc.textContent = `${Math.round(v * 100)}%` }, 200), p.screen?.getAudioTracks().length ? el('label.vol', {}, iconEl('monitor-up', 18), slide(p.svol, `Volume of ${nameOf(p)}’s screen`, v => { p.svol = v; x.render() })) : null) }) : [el('p.hint', {}, 'When people join, you can set how loud each of them is. Only you hear the difference.')]), ps.length ? el('p.hint', {}, 'Go past 100% for quiet people. Your choices are kept for next time.') : '',
      ps.length ? el('button', {onclick: () => { ps.forEach(p => { c.setVol(p, 1); p.svol = 1; p.muted = false }); c.mix(); x.render(); mixer() }}, 'Everyone back to 100%') : '')
  }
  return {talk, net, mixer}
}

// ---- moving windows: drag one onto another to swap them, or drag your floating window to a corner
// x: {stage, tiles, listen, busy(), floating(), swap(a, b), corner(k)}
export function makeMover(x) {
  let d = null; const {stage, tiles} = x
  const target = e => [...tiles].find(([id, t]) => id !== d.id && !t.n.hidden && !t.n.classList.contains('floatme') && t.n.isConnected && (r => e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom)(t.n.getBoundingClientRect()))
  x.listen(stage, 'pointerdown', e => { const n = e.target.closest('.tile'); if (d || !n?.dataset.id || x.busy() || e.button || e.target.closest('button,input') || n.classList.contains('screen')) return; d = {id: n.dataset.id, n, x: e.clientX, y: e.clientY, on: false, p: e.pointerId} })
  x.listen(stage, 'pointermove', e => {
    if (!d || e.pointerId !== d.p) return; const dx = e.clientX - d.x, dy = e.clientY - d.y; if (!d.on) { if (Math.hypot(dx, dy) < 9) return; d.on = true; try { stage.setPointerCapture(d.p) } catch {} d.n.classList.add('held') }
    d.n.style.translate = `${dx}px ${dy}px`; if (d.n.classList.contains('floatme')) return; const t = target(e); if (d.over !== t?.[1].n) { d.over?.classList.remove('dropme'); d.over = t?.[1].n; d.over?.classList.add('dropme') }
  })
  const end = e => {
    if (!d || e.pointerId !== d.p) return; const q = d; if (!q.on) { d = null; return } const t = e.type === 'pointerup' && target(e); d = null; q.over?.classList.remove('dropme')
    const from = q.n.getBoundingClientRect(); q.n.classList.remove('held'); q.n.style.translate = ''; stage.classList.add('snap')
    if (q.n.classList.contains('floatme')) { const s = stage.getBoundingClientRect(); x.corner((from.top + from.height / 2 < s.top + s.height / 2 ? 't' : 'b') + (from.left + from.width / 2 < s.left + s.width / 2 ? 'l' : 'r')) } else if (t) { const a = t[1].n.getBoundingClientRect(); x.swap(q.id, t[0]); glide(t[1].n, a) }
    glide(q.n, from); requestAnimationFrame(() => stage.classList.remove('snap'))
  }
  // Starts from where the window was let go and settles into its new place.
  const glide = (n, a) => { const b = n.getBoundingClientRect(); if (!b.width || matchMedia('(prefers-reduced-motion: reduce)').matches) return; n.animate([{translate: `${a.left - b.left}px ${a.top - b.top}px`}, {translate: '0 0'}], {duration: 420, easing: 'cubic-bezier(.22,1,.36,1)'}) }
  x.listen(stage, 'pointerup', end); x.listen(stage, 'pointercancel', end)
}

// ---- zooming into a shared screen: scroll or pinch to zoom, drag to move, only for you
export function zoomable(t) {
  let k = 1, X = 0, Y = 0, moved = false; const P = new Map(), v = t.vid, pill = el('button.zoompill', {hidden: true, onclick: e => { e.stopPropagation(); k = 1; X = Y = 0; put(true) }})
  const put = soft => { const w = t.pane.clientWidth, h = t.pane.clientHeight; X = clamp(X, w * (1 - k), 0); Y = clamp(Y, h * (1 - k), 0); v.style.transition = soft ? 'transform .3s cubic-bezier(.22,1,.36,1)' : 'none'; v.style.transform = k > 1 ? `translate(${X}px,${Y}px) scale(${k})` : ''; pill.hidden = k <= 1; pill.textContent = `${Math.round(k * 100)}%, show all`; t.pane.classList.toggle('zoomed', k > 1) }
  const at = (cx, cy, f) => { const r = t.pane.getBoundingClientRect(), px = cx - r.left, py = cy - r.top, n = clamp(k * f, 1, 6); X = px - (px - X) * n / k; Y = py - (py - Y) * n / k; k = n < 1.03 ? 1 : n; put() }
  v.style.transformOrigin = '0 0'; t.pane.append(pill); t.pane.addEventListener('wheel', e => { e.preventDefault(); at(e.clientX, e.clientY, Math.exp(-clamp(e.deltaY, -120, 120) * .0018)) }, {passive: false})
  t.pane.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 1) moved = false })
  t.pane.addEventListener('pointermove', e => { const o = P.get(e.pointerId); if (!o) return; const n = [e.clientX, e.clientY]; if (P.size === 2) { const q = [...P].find(([i]) => i !== e.pointerId)[1], a = Math.hypot(o[0] - q[0], o[1] - q[1]), b = Math.hypot(n[0] - q[0], n[1] - q[1]); moved = true; if (a > 8) at((n[0] + q[0]) / 2, (n[1] + q[1]) / 2, b / a) } else if (k > 1) { const dx = n[0] - o[0], dy = n[1] - o[1]; if (!moved && Math.hypot(dx, dy) < 5) return; if (!moved) { moved = true; try { t.pane.setPointerCapture(e.pointerId) } catch {} } X += dx; Y += dy; put() } P.set(e.pointerId, n) })
  for (const s of ['pointerup', 'pointercancel', 'pointerleave']) t.pane.addEventListener(s, e => P.delete(e.pointerId))
  // A drag isn't a point: the click that ends it is dropped before anyone sees a ping.
  t.pane.addEventListener('click', e => { if (moved) { e.stopImmediatePropagation(); moved = false } }, true); new ResizeObserver(() => put()).observe(t.pane)
}

// ---- hear yourself: three seconds of your mic, played back
export async function micTest(b, sink) {
  if (b.disabled) return; let s; b.disabled = true; const label = b.lastChild, was = label.textContent
  try { s = await navigator.mediaDevices.getUserMedia({audio: store.get('micId', '') ? {deviceId: {ideal: store.get('micId', '')}} : true}) } catch { b.disabled = false; return toast('Your browser is blocking the microphone', {kind: 'bad'}) }
  try {
    const m = new MediaRecorder(s), parts = []; m.ondataavailable = e => parts.push(e.data); const done = new Promise(r => m.onstop = r); m.start(); for (const n of [3, 2, 1]) { label.textContent = `Say something, ${n}`; await new Promise(r => setTimeout(r, 1000)) } m.stop(); await done; s.getTracks().forEach(t => t.stop())
    const a = new Audio(URL.createObjectURL(new Blob(parts, {type: m.mimeType}))); if (sink) await a.setSinkId?.(sink).catch(() => {}); label.textContent = 'Playing it back'; await a.play().catch(() => {}); await Promise.race([new Promise(r => a.onended = r), new Promise(r => setTimeout(r, 5000))]); URL.revokeObjectURL(a.src)
  } catch { toast('This browser can’t record') } finally { s.getTracks().forEach(t => t.stop()); label.textContent = was; b.disabled = false }
}

// ---- names for buttons, shown above them
export function makeTips(root) {
  let n = null, t = 0; const hide = () => { clearTimeout(t); if (n) { const o = n; n = null; o.classList.add('out'); setTimeout(() => o.remove(), 180) } }
  const over = e => { const b = e.target.closest?.('[data-tip]'); if (!b || e.pointerType === 'touch') return; if (n?.b === b) return; const quick = !!n; hide(); t = setTimeout(() => { if (!b.isConnected || !b.dataset.tip || document.querySelector('.pop:not([hidden])')) return; const m = /^(.*?)(?: \((.+)\))?$/.exec(b.dataset.tip), r = b.getBoundingClientRect(); n = el('div.tip.out', {'aria-hidden': 'true'}, m[1], m[2] ? el('kbd', {}, m[2]) : null); n.b = b; document.body.append(n); n.style.left = clamp(r.left + r.width / 2, n.offsetWidth / 2 + 6, innerWidth - n.offsetWidth / 2 - 6) + 'px'; n.style.top = r.top - 13 + 'px'; void n.offsetWidth; n.classList.remove('out') }, quick ? 0 : 380) }
  const out = e => { if (!e.relatedTarget?.closest?.('[data-tip]')) hide() }; root.addEventListener('pointerover', over); root.addEventListener('pointerout', out); root.addEventListener('pointerdown', hide); return hide
}
