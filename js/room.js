// The call screen.
import {COMFORTABLE_SIZE, MAX_FILE_MB, NAME} from '#config'
import {$, el, iconEl, store, toast, clock, dur, size, hue, initials, uid, str, copy, download, ticker, clamp, pick} from '#util'
import {me, setMic, setCam, setVoice, hasMic, micLevel, pipe, FILTERS, BACKDROPS, photos, addPhoto, usePhoto, dropPhoto} from '#media'
import {myProfile, openProfile, showCard, dress, avatar, nameStyle, PLAIN} from '#profile'
import {makeMini, canMini} from '#mini'
import {play, audio, ambience, BOARD, VOICES, SOUND_NAMES} from '#sounds'
import {effect, clearEffects} from '#fx'
import {makeCall} from '#call'
import {makeBoard} from '#board'
import {isOwner, removeOwner} from '#key'
import {openSettings, problem, select, toggle} from '#settings'
import {setTheme} from '#app'
import {makeConsole} from '#console'
import {LOOKS} from '#owner'

const REACTIONS = ['👍', '❤️', '😂', '👏', '🎉', '😮', '😢', '🔥', '🤔', '👋', '💯', '👎']
const EMOJI = [...'😀😂🥹😍😎🤔😴😭😡🤯🥳😇🙃😬🤝👍👎👏🙏💪👀🔥✨🎉❤️💛💚💙💀👻🎂🍕☕🎮🚀✅❌'].filter(c => c !== '\ufe0f')
const sfx = n => store.get('sfx', true) && play(n)

export function startRoom(root, code, myName, left) {
  let over = false, tab = null, unread = 0, layout = store.get('layout', 'auto'), pinned = null, speaker = null, boardOn = false, consoleUi = null, lastSent = 0, held = false, reply = null, dmTo = '', clean = []
  const msgs = [], log = [], polls = new Map(), tiles = new Map(), typing = new Map(), caps = new Map()
  const pol = () => c.policy
  const every = (ms, f) => { const t = setInterval(f, ms); clean.push(() => clearInterval(t)) }
  const listen = (t, e, f, o) => { t.addEventListener(e, f, o); clean.push(() => t.removeEventListener(e, f, o)) }

  // ---- skeleton
  const stage = el('div.stage', {'aria-label': 'People in the call'}), side = el('aside.side', {hidden: true}), banner = el('div.banner', {hidden: true}), capBox = el('div.caps', {'aria-live': 'polite'}), bar = el('div.bar', {role: 'toolbar', 'aria-label': 'Call controls'})
  const tTitle = el('b'), tClock = el('span'), tTimer = el('span.timer', {hidden: true}), tFlags = el('span.flags'), topbar = el('div.top', {}, el('div.top-l', {}, tTitle, tClock, tTimer, tFlags), el('button.quiet', {icon: 'link', onclick: () => copyLink()}, el('span', {}, 'Copy link')))
  const gate = el('div.gate', {hidden: true})
  const ui = el('div.call', {}, topbar, banner, el('div.mid', {}, el('div.stage-wrap', {}, stage, capBox), side), bar, gate); root.replaceChildren(ui)

  const c = makeCall(code, {
    join(p) { log.push([p, Date.now()]); if (p.st.name) hello(p); render() },
    leave(p, soft) { const l = log.findLast(x => x[0] === p); if (l) l[2] = Date.now(); if (p.greeted) { sfx('leave'); sys(`${nameOf(p)} left`); p.greeted = false } if (pinned?.startsWith(p.id)) pinned = null; render() },
    state(p, was) { if (p.linked && !p.greeted) hello(p); if (p.linked && p.st.hand && !was.hand) { sfx('hand'); toast(`${nameOf(p)} raised a hand`, {ic: 'hand'}) } if (p.st.rec && !was.rec) toast(`${nameOf(p)} is recording this call`, {ic: 'circle', kind: 'bad'}); if (c.waiting().includes(p) && !p.knocked && isOwner()) { p.knocked = true; sfx('knock'); toast(`${p.st.name} is waiting to join`, {ms: 15000, action: 'Let in', run: () => consoleUi?.run(`admit ${p.st.name}`)}) } },
    owner(p) { sys(`${nameOf(p)} is the site owner`) },
    standing(s) { gateFor(s) }, change: () => render(), needClick: () => { if (!needed) { needed = true; toast('Your browser paused the sound', {ms: 0, action: 'Turn on sound', run: () => { audio(); c.peers.forEach(p => p.audio?.play()) }}) } },
    trouble() { const now = Date.now(); if (now - (trouble || 0) > 300000) { trouble = now; toast('Someone is trying to connect, but a network is blocking the direct connection. Switching Wi-Fi or using mobile data usually fixes it.', {ms: 9000, kind: 'bad'}) } },
    catchup(give) { const s = board.snap(); if (s.s.length) give(['brd', s]); for (const p of polls.values()) give(['poll', {op: 'new', ...p, votes: undefined, all: p.votes}]) },
    policy: applyPolicy, command, chat: getMessage, react: (e, p) => floatEmoji(e, p.id), sound: (n, p) => { if (SOUND_NAMES.includes(n)) { if (!store.get('boardMute', false)) play(n); whoPlayed(p, n) } }, tweak,
    typing(p) { typing.set(p.id, Date.now()); paintTyping() }, caption: (t, f, p) => showCaption(p.id, nameOf(p), t, f), board: d => board.op(d), poll: getPoll,
    fileProgress(v, p, m) { const id = 'f' + str(m.id, 12); let x = msgs.find(q => q.id === id); if (!x) addMsg(x = {id, uid: p.uid, name: nameOf(p), t: Date.now(), file: {name: str(m.name, 120), size: +m.size || 0, pct: 0}}); x.file.pct = v; x.paint?.() },
    file(d, p, m) { const id = 'f' + str(m.id, 12), b = new Blob([d], {type: str(m.type, 80)}); let x = msgs.find(q => q.id === id); if (!x) addMsg(x = {id, uid: p.uid, name: nameOf(p), t: Date.now(), file: {name: str(m.name, 120), size: b.size}}); Object.assign(x.file, {blob: b, pct: 1, size: b.size}); x.paint?.() }
  })
  let needed = false, trouble = 0
  const nameOf = p => c.look(p.uid).name || p.st.name || 'Guest', myShown = () => c.look(c.uid).name || myName
  // The profile people actually see, after the owner's room rules.
  const profs = new Map()
  const profOf = (u, own, owner) => { const L = c.look(u), k = [L.plain, L.pfp, L.bg, pol().profLock && !owner].join('|'), m = profs.get(u); if (m && m.own === own && m.k === k) return m.v; let v = own; if (L.plain || pol().profLock && !owner) v = PLAIN; if (L.pfp) v = {...v, pic: '', emoji: str(L.pfp, 12)}; if (L.bg) v = {...v, bg: 'solid', c1: L.bg}; profs.set(u, {own, k, v}); return v }
  const profFor = (id, p) => id === 'me' || p?.me ? profOf(c.uid, myProfile(), isOwner()) : profOf(p.uid, p.prof, p.owner)
  const profUid = u => u === c.uid ? profFor('me') : (p => p ? profFor(p.id, p) : null)([...c.peers.values()].find(p => p.uid === u))
  const setName = v => { if (pol().nameLock && !isOwner()) { toast('The owner turned off changing names'); return myName } myName = v; store.set('name', v); st(); return v }
  let profT; const editProfile = () => openProfile({name: myName, setName, status: c.st.status || '', setStatus: v => { if (v !== (c.st.status || '')) c.update({status: v}) }, change: () => { render(); clearTimeout(profT); profT = setTimeout(() => c.sendProfile(), 500) }})
  const hello = p => { p.greeted = true; sfx('join'); sys(`${nameOf(p)} joined`); if (c.all().length + 1 === COMFORTABLE_SIZE + 1) toast('That’s a big call. If video gets choppy, turn some cameras off.', {ms: 8000}) }
  const board = makeBoard(d => c.send('brd', d), () => !pol().boardLock || isOwner() || (toast('The owner locked the whiteboard'), false))
  const sys = t => addMsg({id: uid(), sys: t, t: Date.now()}, true)
  const allowed = (k, what) => { if (pol()[k] && !isOwner()) { toast(`The owner turned off ${what}`); return false } return true }
  const copyLink = async () => { await copy(location.href.split('#')[0] + '#' + code) ? toast('Link copied. Send it to anyone you want in the call.', {ic: 'link'}) : toast(`Call code: ${code}`, {ms: 9000}) }

  // ---- your own controls
  const st = () => c.update({name: myName, mic: me.mic, cam: me.cam})
  async function mic(on = !me.mic, quiet) {
    if (on && !isOwner() && (c.rule(c.uid).mic || pol().micLock)) return toast('The owner muted you', {ic: 'mic-off'})
    if (!await setMic(on)) return; if (!quiet) sfx(on ? 'on' : 'off'); store.set('micOn', on); st(); if (!on) stopSpeech(); else if (c.st.cap) startSpeech()
  }
  async function cam(on = !me.cam) { if (on && !isOwner() && c.rule(c.uid).cam) return toast('The owner turned your camera off', {ic: 'video-off'}); B.cam.disabled = true; await setCam(on); B.cam.disabled = false; store.set('camOn', me.cam); st() }
  async function share() {
    if (c.screen) return c.unshare(); if (!allowed('shareLock', 'screen sharing')) return; if (c.rule(c.uid).share && !isOwner()) return toast('The owner blocked you from sharing')
    if (!navigator.mediaDevices.getDisplayMedia) return toast('Phones can’t share their screen from a browser. Use a computer for that.', {ms: 6000})
    try { await c.share() } catch (e) { if (e.name !== 'NotAllowedError') toast('Screen sharing didn’t start. Try again.', {kind: 'bad'}) }
  }
  const hand = (on = !c.st.hand) => { if (on && !allowed('handLock', 'raising hands')) return; if (on) sfx('hand'); c.update({hand: on ? Date.now() : 0}) }
  const react = e => { if (!allowed('reactLock', 'reactions')) return; c.send('react', e); floatEmoji(e, 'me') }
  me.onerror = (k, w) => { toast(problem(k, w), {kind: 'bad', ms: 7000}); if (!over) st() }

  // ---- control bar
  const B = {}, btn = (k, ic, label, f, cls = '') => B[k] = el('button.ctl' + cls, {onclick: f, title: label, 'aria-label': label}, iconEl(ic, 22))
  const pop = el('div.pop', {hidden: true}); let popFor = null
  const popup = (from, ...kids) => { if (popFor === from) return closePop(); popFor = from; pop.style.top = ''; pop.replaceChildren(...kids.filter(Boolean)); pop.hidden = false; const r = from.getBoundingClientRect(), w = pop.offsetWidth; pop.style.left = clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8) + 'px'; pop.style.bottom = innerHeight - r.top + 12 + 'px' }
  const closePop = () => { pop.hidden = true; popFor = null }
  listen(document, 'pointerdown', e => { if (popFor && !pop.contains(e.target) && !popFor.contains(e.target)) closePop() })
  const item = (ic, label, f, on) => el('button.item' + (on ? '.on' : ''), {icon: ic, onclick: () => { closePop(); f() }}, label)
  const moreMenu = () => popup(B.more,
    item('pencil', boardOn ? 'Close whiteboard' : 'Whiteboard', () => toggleBoard(), boardOn), item('bar-chart-3', 'Polls', () => openTab('polls')), item('music', 'Soundboard', () => openTab('sounds')), item('wand-sparkles', 'Backgrounds and voice', () => openTab('looks')),
    item('captions', c.st.cap ? 'Stop my captions' : 'Caption what I say', captions, c.st.cap), item('circle', rec ? 'Stop recording' : 'Record this call', record, !!rec),
    el('hr'), el('div.seg', {role: 'group', 'aria-label': 'Layout'}, ['auto', 'grid', 'speaker', 'sidebar'].map(l => el('button' + (l === layout ? '.on' : ''), {onclick: () => { layout = l; store.set('layout', l); closePop(); place() }}, l[0].toUpperCase() + l.slice(1)))), el('hr'),
    item('picture-in-picture-2', mini.on ? 'Close mini view' : 'Mini view', () => canMini ? mini.toggle() : popOut(), mini.on), canMini ? item(store.get('mini', true) ? 'check' : 'x', 'Mini view when I switch tabs', () => { const v = !store.get('mini', true); store.set('mini', v); mini.arm(v); toast(v ? 'The call will follow you when you switch tabs' : 'Mini view won’t open by itself') }) : null, item('maximize', document.fullscreenElement ? 'Exit full screen' : 'Full screen', () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()),
    item(c.deaf ? 'volume-x' : 'volume-2', c.deaf ? 'Hear people again' : 'Silence everyone for me', () => { c.deaf = !c.deaf; c.mix(); render() }, c.deaf),
    item('user-round', 'Edit profile', editProfile), isOwner() ? item('crown', 'Owner panel', () => consoleUi.toggle()) : null, item('settings', 'Settings', settings))
  const settings = () => openSettings(c, {change: render, mini: v => mini.arm(v), theme: () => applyPolicy(pol(), pol()), owner: () => { c.prove(); ownerUi(); render() }, ownerOut})
  bar.append(el('div.grp', {}, btn('mic', 'mic', 'Mute', () => mic()), btn('cam', 'video', 'Camera', () => cam()), btn('share', 'monitor-up', 'Share screen', share), btn('hand', 'hand', 'Raise hand', () => hand()), btn('react', 'smile', 'React', () => popup(B.react, el('div.reacts', {}, REACTIONS.map(e => el('button', {onclick: () => react(e), 'aria-label': 'React ' + e}, e))))), btn('leave', 'phone-off', 'Leave call', () => leave(), '.danger')),
    el('div.grp', {}, btn('chat', 'message-square', 'Chat', () => openTab('chat')), btn('people', 'users', 'People', () => openTab('people')), btn('more', 'ellipsis', 'More', moreMenu)), pop)
  const setBtn = (b, ic, label, cls) => { if (b.dataset.ic !== ic) { b.dataset.ic = ic; b.replaceChildren(iconEl(ic, 22), ...(b.badge ? [b.badge] : [])) } b.title = label; b.setAttribute('aria-label', label); b.classList.toggle('off', cls === 'off'); b.classList.toggle('on', cls === 'on') }
  const badge = (b, n) => { b.badge?.remove(); b.badge = n ? el('i.badge', {}, n > 99 ? '99+' : String(n)) : null; if (b.badge) b.append(b.badge) }

  // ---- tiles
  let queued = 0
  function render() { if (!queued && !over) queued = setTimeout(() => { queued = 0; if (!over) paint() }, 16) }
  function tile(id) {
    let t = tiles.get(id); if (t) return t
    const vid = el('video', {autoplay: true, playsInline: true, muted: true}), pane = el('div.pane', {}, el('div.dark'), vid), sill = el('div.sill'), hat = el('span.hat')
    const n = el('div.tile', {tabIndex: 0}, hat, pane, sill); n.dataset.id = id
    const menuB = el('button.tile-menu', {'aria-label': 'Options', onclick: e => { e.stopPropagation(); tileMenu(id, menuB) }}, iconEl('ellipsis', 18)); n.append(menuB)
    n.addEventListener('dblclick', () => { pinned = pinned === id ? null : id; render() })
    n.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target === n) { pinned = pinned === id ? null : id; render() } })
    t = {n, vid, pane, sill, hat, dark: $('.dark', pane)}; tiles.set(id, t); stage.append(n); return t
  }
  function person(id, p) {
    const t = tile(id), mine = id === 'me', s = mine ? c.st : p.st, u = mine ? c.uid : p.uid, L = c.look(u), R = c.rule(u), name = mine ? myShown() : nameOf(p), camOn = s.cam && !R.cam && !(p && c.st.saver)
    const track = mine ? me.camTrack : p.cam?.getVideoTracks()[0]
    if (track && t.track !== track) { t.track = track; t.vid.srcObject = new MediaStream([track]); t.vid.play().catch(() => {}) }
    t.vid.hidden = !camOn || !track; t.vid.classList.toggle('mirror', mine && me.mirror)
    if (t.name !== name) { t.name = name; t.prof = null; t.n.setAttribute('aria-label', name) }
    const prof = profFor(id, p), frame = L.color || prof.frame; if (t.prof !== prof) { t.prof = prof; t.sig = ''; dress(t.dark, prof, name, u) }
    t.n.style.setProperty('--h', hue(u || id)); frame ? t.n.style.setProperty('--own', frame) : t.n.style.removeProperty('--own'); t.n.style.setProperty('--size', L.size || 1)
    t.n.className = 'tile' + (frame ? ' owncolor' : '') + (t.talk ? ' talk' : '') + (L.css || []).filter(k => k in LOOKS).map(k => ' lk-' + k).join('') + (camOn ? '' : ' nocam')
    t.hat.textContent = L.hat || ''; const owner = mine ? isOwner() : p.owner
    const sig = JSON.stringify([name, s.mic, s.hand, owner, L.tag, s.rec, s.status, p?.net, p?.muted, R.mic, pol().spotlight === u, pinned === id])
    if (sig !== t.sig) { t.sig = sig; t.sill.replaceChildren(...[(!s.mic || R.mic || p?.muted) && iconEl(p?.muted ? 'volume-x' : 'mic-off', 15), owner && el('span.crown', {title: 'Site owner'}, iconEl('crown', 15)), nameStyle(el('span.nm', {}, name + (mine ? ' (you)' : '')), prof), L.tag && el('span.tag', {}, L.tag), s.status && el('span.stat', {}, s.status), el('span.gap'), s.rec && el('span.rec', {title: 'Recording'}, iconEl('circle', 13)), pinned === id && iconEl('pin', 14), p?.net === 1 && el('span.weak', {title: 'Weak connection'}, iconEl('signal', 15)), s.hand && el('span.up', {}, '✋')].filter(Boolean)) }
  }
  function screen(id, stream, name) {
    const t = tile(id), v = stream.getVideoTracks()[0]; if (v && t.track !== v) { t.track = v; t.vid.srcObject = new MediaStream([v]); t.vid.play().catch(() => {}) }
    const a = id !== 'me:s' && stream.getAudioTracks()[0], p = a && c.peers.get(id.split(':')[0])
    if (a && t.at !== a) { if (t.aud) t.aud.srcObject = null; else { t.aud = new Audio(); if (!p.smuted) toast(`${nameOf(p)} is sharing with sound`, {ic: 'volume-2', ms: 7000, action: 'Mute it for me', run: () => { p.smuted = true; render() }}) } t.at = a; t.aud.srcObject = new MediaStream([a]); t.aud.play().catch(() => {}) }
    if (t.aud && p) { t.aud.volume = p.svol; t.aud.muted = c.deaf || !!p.smuted || !!c.rule(p.uid).ssound; if (c.sink && t.sink !== c.sink) { t.sink = c.sink; t.aud.setSinkId?.(c.sink).catch(() => {}) } }
    t.n.className = 'tile screen'; const sig = JSON.stringify([name, !!a, p?.smuted, p && c.rule(p.uid).ssound])
    if (t.sig !== sig) { t.sig = sig; t.name = name; t.n.setAttribute('aria-label', name); const off = p && (p.smuted || c.rule(p.uid).ssound); t.sill.replaceChildren(iconEl('monitor-up', 15), el('span.nm', {}, name), el('span.gap'), ...(a ? [el('button.sndbtn' + (off ? '.off' : ''), {icon: off ? 'volume-x' : 'volume-2', iconSize: 15, title: off ? 'Turn this screen’s sound back on, just for you' : 'Mute this screen’s sound, just for you', onclick: e => { e.stopPropagation(); if (c.rule(p.uid).ssound) return toast('The owner muted this screen for everyone'); p.smuted = !p.smuted; render() }}, off ? 'Sound off' : 'Sound on')] : [])) }
  }
  function paint() {
    const list = [], ps = c.all().filter(p => !c.look(p.uid).hidden)
    for (const p of c.all()) if (p.screen && p.st.share && p.screen.getVideoTracks().length) { screen(p.id + ':s', p.screen, `${nameOf(p)}’s screen`); list.push(p.id + ':s') }
    if (c.screen) { screen('me:s', c.screen, 'Your screen'); list.push('me:s') }
    if (boardOn) list.push('board')
    if (!c.look(c.uid).hidden || isOwner()) { person('me', null); list.push('me') }
    for (const p of ps) { person(p.id, p); list.push(p.id) }
    for (const [id, t] of tiles) if (!list.includes(id)) { if (t.aud) t.aud.srcObject = null; t.vid && (t.vid.srcObject = null); t.n.remove(); if (id !== 'board') tiles.delete(id) }
    order = list; place(); bars(); if (tab === 'people') people()
    ui.classList.toggle('alone', !ps.length && list.length === 1); alone.hidden = !!c.all().length || boardOn || !!c.screen
  }
  let order = []
  const alone = el('div.alone-card', {}, el('h2', {}, 'You’re the only one here'), el('p', {}, 'Send this link to invite people.'), el('div.linkbox', {}, el('span', {}, location.host + location.pathname + '#' + code), el('button.primary', {onclick: copyLink}, 'Copy link')), navigator.share ? el('button', {onclick: () => navigator.share({title: `Join my ${NAME} call`, url: location.href}).catch(() => {})}, 'Share') : null); $('.stage-wrap', ui).append(alone)

  function focusId() {
    const mode = pol().layout || layout, byUid = u => u === c.uid ? 'me' : c.all().find(p => p.uid === u)?.id
    if (pinned && order.includes(pinned)) return pinned
    const s = pol().spotlight && byUid(pol().spotlight); if (s && order.includes(s)) return s
    if (mode === 'grid') return null
    const show = order.find(i => i.endsWith(':s') && i !== 'me:s') || (boardOn && 'board') || order.find(i => i === 'me:s'); if (show) return show
    if (mode === 'auto') return null
    return order.includes(speaker) ? speaker : order.find(i => i !== 'me') || order[0]
  }
  function place() {
    if (over) return; const W = stage.clientWidth, H = stage.clientHeight; if (!W || !H) return
    const G = W < 600 ? 8 : 14, S = 30, mode = pol().layout || layout, f = order.length > 1 ? focusId() : null
    const put = (id, x, y, w, h) => { const n = tiles.get(id)?.n; if (!n) return; n.hidden = false; n.style.left = x + 'px'; n.style.top = y + 'px'; n.style.width = w + 'px'; n.style.height = h + 'px'; n.classList.toggle('small', w < 190); if (id === 'board') setTimeout(board.fit, 260), board.fit() }
    const grid = (ids, X, Y, W, H, ratio = 16 / 9) => {
      let best = {a: 0}; const n = ids.length
      for (let k = 1; k <= n; k++) { const r = Math.ceil(n / k); let w = (W - G * (k - 1)) / k, h = (H - G * (r - 1)) / r; const hh = w / ratio + S; if (hh < h) h = Math.min(h, W < 600 ? w * 1.15 + S : hh); else w = Math.max(Math.min(w, (h - S) * ratio), 0); if (w * (h - S) > best.a) best = {a: w * (h - S), k, r, w, h} }
      const {k, r, w, h} = best; if (!k) return; const top = Y + (H - r * h - (r - 1) * G) / 2
      ids.forEach((id, i) => { const row = Math.floor(i / k), inRow = row === r - 1 ? n - k * (r - 1) : k; put(id, X + (W - inRow * w - (inRow - 1) * G) / 2 + (i % k) * (w + G), top + row * (h + G), w, h) })
    }
    const P = 8
    if (!f) return grid(order, P, P, W - 2 * P, H - 2 * P)
    let rest = order.filter(i => i !== f); const tall = W < H * 1.05, big = f.endsWith(':s') || f === 'board'
    if (mode === 'speaker' && !big) { rest.filter(i => i !== 'me').forEach(i => tiles.get(i).n.hidden = true); rest = rest.filter(i => i === 'me') }
    const cell = tall ? 112 : clamp(W * .19, 150, 250), max = Math.max(1, Math.floor(((tall ? W : H) - 2 * P + G) / ((tall ? cell : cell / (16 / 9) + S) + G)))
    if (rest.length > max) { const rank = i => i === speaker ? 9 : i === 'me' ? 5 : c.peers.get(i)?.level || 0; const keep = new Set([...rest].sort((a, b) => rank(b) - rank(a)).slice(0, max)); rest.forEach(i => keep.has(i) || (tiles.get(i).n.hidden = true)); rest = rest.filter(i => keep.has(i)) }
    const strip = rest.length ? cell + G : 0
    if (tall) { const sh = rest.length ? 112 + G : 0; grid([f], P, P, W - 2 * P, H - 2 * P - sh); const tw = rest.length * cell + (rest.length - 1) * G; rest.forEach((id, i) => put(id, (W - tw) / 2 + i * (cell + G), H - P - 112, cell, 112)) }
    else { grid([f], P, P, W - 2 * P - strip, H - 2 * P); const ch = cell / (16 / 9) + S, th = rest.length * ch + (rest.length - 1) * G; rest.forEach((id, i) => put(id, W - P - cell, (H - th) / 2 + i * (ch + G), cell, ch)) }
  }
  const ro = new ResizeObserver(() => { stage.classList.add('snap'); place(); requestAnimationFrame(() => stage.classList.remove('snap')) }); ro.observe(stage); clean.push(() => ro.disconnect())

  function bars() {
    setBtn(B.mic, me.mic ? 'mic' : 'mic-off', me.mic ? 'Mute (M)' : 'Unmute (M)', me.mic ? '' : 'off'); setBtn(B.cam, me.cam ? 'video' : 'video-off', me.cam ? 'Turn camera off (V)' : 'Turn camera on (V)', me.cam ? '' : 'off')
    setBtn(B.share, c.screen ? 'monitor-x' : 'monitor-up', c.screen ? 'Stop sharing' : 'Share screen', c.screen ? 'on' : ''); setBtn(B.hand, 'hand', c.st.hand ? 'Lower hand (H)' : 'Raise hand (H)', c.st.hand ? 'on' : '')
    B.chat.classList.toggle('on', tab === 'chat'); B.people.classList.toggle('on', tab === 'people'); badge(B.people, c.all().length + 1); badge(B.chat, unread)
    tTitle.textContent = pol().title || code
    const f = []; if (pol().locked) f.push(['lock', 'Room is locked']); if (pol().knock) f.push(['door-open', 'New people wait to be let in']); if (pol().solo?.length) f.push(['volume-2', 'Only some people can be heard']); if (c.st.rec || c.all().some(p => p.st.rec)) f.push(['circle', 'This call is being recorded'])
    if (tFlags.dataset.s !== (tFlags.dataset.s = JSON.stringify(f))) tFlags.replaceChildren(...f.map(([i, t]) => el('span' + (i === 'circle' ? '.rec' : ''), {title: t}, iconEl(i, 15))))
  }

  function tileMenu(id, from) {
    const base = id.split(':')[0], p = c.peers.get(base), mine = base === 'me', t = tiles.get(id)
    const kids = [item(pinned === id ? 'pin-off' : 'pin', pinned === id ? 'Unpin for me' : 'Pin for me', () => { pinned = pinned === id ? null : id; render() }), t?.vid && !t.vid.hidden ? item('picture-in-picture-2', 'Pop out', () => t.vid.requestPictureInPicture?.().catch(() => {})) : null, id.endsWith(':s') ? item('maximize', 'Full screen', () => t.n.requestFullscreen?.()) : null]
    const scr = id.endsWith(':s')
    if (p && scr) { if (p.screen?.getAudioTracks().length) kids.push(el('label.vol', {}, iconEl('volume-2', 18), el('input', {type: 'range', min: 0, max: 100, value: p.svol * 100, 'aria-label': 'Screen volume', oninput: e => { p.svol = e.target.value / 100; if (p.svol) p.smuted = false; render() }})), item(p.smuted ? 'volume-2' : 'volume-x', p.smuted ? 'Hear this screen again' : 'Mute this screen for me', () => { p.smuted = !p.smuted; render() })) }
    else kids.push(mine && !scr ? item('user-round', 'Edit profile', editProfile) : p ? item('user-round', 'View profile', () => showCard(profFor(p.id, p), nameOf(p), p.uid, p.st.status)) : null)
    if (p && !scr) kids.push(el('label.vol', {}, iconEl('volume-2', 18), el('input', {type: 'range', min: 0, max: 100, value: p.vol * 100, 'aria-label': 'Volume', oninput: e => { p.vol = e.target.value / 100; c.mix() }})), item(p.muted ? 'volume-2' : 'volume-x', p.muted ? 'Hear them again' : 'Mute for me', () => { p.muted = !p.muted; c.mix(); render() }), item('send', 'Private message', () => { dmTo = p.id; openTab('chat', true) }), item('user-x', 'Block', () => block(p)))
    if (isOwner()) kids.push(el('hr'), item('crown', 'Owner commands', () => consoleUi.target(mine ? c.self : p.id)), ...(p ? [item('mic-off', 'Mute', () => consoleUi.run(`mute @${p.id}`)), item('user-x', 'Remove from call', () => consoleUi.run(`kick @${p.id}`))] : []))
    popup(from, ...kids.filter(Boolean)); const r = from.getBoundingClientRect(); pop.style.bottom = 'auto'; pop.style.top = clamp(r.bottom + 6, 8, innerHeight - pop.offsetHeight - 8) + 'px'
  }
  function block(p) { p.blocked = true; store.set('blocked', [...store.get('blocked', []), p.uid]); const n = nameOf(p); c.access(); toast(`You blocked ${n}. You can’t see or hear each other.`, {ms: 9000, action: 'Undo', run: () => { p.blocked = false; store.set('blocked', store.get('blocked', []).filter(u => u !== p.uid)); c.access() }}) }

  // ---- side panel
  const TITLES = {chat: 'Chat', people: 'People', polls: 'Polls', sounds: 'Soundboard', looks: 'Backgrounds and voice'}, sideBody = el('div.side-body'), sideHead = el('h2')
  side.append(el('div.side-head', {}, sideHead, el('button.quiet', {icon: 'x', 'aria-label': 'Close panel', onclick: () => openTab(null)})), sideBody)
  function openTab(t, force) { tab = t && (force || t !== tab) ? t : null; side.hidden = !tab; ui.classList.toggle('has-side', !!tab); if (tab) { sideHead.textContent = TITLES[tab]; sideBody.className = 'side-body ' + tab; ({chat: chatView, people, polls: pollView, sounds: soundView, looks: looksView})[tab]() } render() }

  // chat
  const list = el('div.msgs', {role: 'log'}), typeLine = el('p.typing'), pinLine = el('p.pinned', {hidden: true}), replyLine = el('div.reply', {hidden: true}), box = el('textarea', {rows: 1, placeholder: 'Message', maxLength: 4000, 'aria-label': 'Message'}), toSel = el('select', {'aria-label': 'Send to', onchange: () => { dmTo = toSel.value }}), fileIn = el('input', {type: 'file', multiple: true, hidden: true, onchange: () => { [...fileIn.files].forEach(sendFile); fileIn.value = '' }})
  let typed = 0
  box.addEventListener('input', () => { box.style.height = 'auto'; box.style.height = Math.min(130, box.scrollHeight) + 'px'; if (Date.now() - typed > 2000 && box.value) { typed = Date.now(); c.send('typ', 1) } })
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendMsg() } })
  box.addEventListener('paste', e => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); f.forEach(sendFile) } })
  const composer = el('div.composer', {}, replyLine, el('div.to', {}, 'To', toSel), el('div.compose-row', {}, el('button.quiet', {icon: 'paperclip', title: 'Send a file', 'aria-label': 'Send a file', onclick: () => fileIn.click()}), box, el('button.quiet', {icon: 'smile', title: 'Emoji', 'aria-label': 'Emoji', onclick: e => popup(e.currentTarget, el('div.reacts.many', {}, EMOJI.map(x => el('button', {onclick: () => { box.setRangeText(x, box.selectionStart, box.selectionEnd, 'end'); box.focus() }}, x))))}), el('button.send', {icon: 'send', 'aria-label': 'Send', title: 'Send', onclick: () => sendMsg()})), fileIn)
  function chatView() {
    unread = 0; const opts = [['', 'Everyone'], ...c.all().map(p => [p.id, nameOf(p) + ' (private)'])]; toSel.replaceChildren(...opts.map(([v, t]) => el('option', {value: v}, t))); if (!opts.some(o => o[0] === dmTo)) dmTo = ''; toSel.value = dmTo
    pinLine.textContent = pol().pinned || ''; pinLine.hidden = !pol().pinned; const no = !isOwner() && (pol().chatLock || c.rule(c.uid).chat); box.disabled = no; box.placeholder = no ? 'The owner turned off chat' : 'Message'
    sideBody.replaceChildren(pinLine, list, typeLine, composer, el('button.link', {onclick: saveChat}, 'Save chat')); list.scrollTop = 1e9; if (!no && innerWidth > 700) box.focus()
  }
  const saveChat = () => download(new Blob([msgs.map(m => `[${clock(m.t)}] ${m.sys || `${m.name}${m.dm ? ' (private)' : ''}: ${m.text ?? m.file.name}`}`).join('\n')], {type: 'text/plain'}), `chat-${code}.txt`)
  const rich = t => t.split(/(https?:\/\/[^\s<>"]+)/g).map((s, i) => i % 2 ? el('a', {href: s, target: '_blank', rel: 'noopener noreferrer'}, s) : s)
  function addMsg(m, quiet) {
    msgs.push(m); if (msgs.length > 500) { const o = msgs.shift(); o.node?.remove() }
    const prev = msgs.at(-2), cont = prev && !prev.sys && !m.sys && prev.uid === m.uid && !!prev.dm === !!m.dm && m.t - prev.t < 120000, stick = list.scrollHeight - list.scrollTop - list.clientHeight < 80
    m.node = m.sys ? el('p.sys', {}, m.sys, el('time', {}, clock(m.t))) : el('div.msg' + (m.mine ? '.mine' : '') + (cont ? '.cont' : '') + (m.dm ? '.dm' : ''), {style: `--h:${hue(m.uid || 'x')}`}, cont ? null : el('div.by', {}, profUid(m.uid) ? avatar(profUid(m.uid), m.name, m.uid) : null, nameStyle(el('b', {}, m.name), profUid(m.uid) || PLAIN), m.dm ? el('span', {}, m.mine ? `to ${m.dm}` : 'privately to you') : null, el('time', {}, clock(m.t))), m.re ? el('blockquote', {}, el('b', {}, m.re.name), ' ', m.re.text) : null, el('div.body' + (/^\p{Extended_Pictographic}[\p{Extended_Pictographic}\ufe0f\u200d]{0,8}$/u.test(m.text || '') ? '.huge' : ''), {}, m.text != null ? rich(m.text) : null), m.text != null ? el('div.re', {}, msgBtn('smile', 'React', e => reactMenu(m, e.currentTarget)), msgBtn('reply', 'Reply', () => setReply({name: m.name, text: m.text.slice(0, 120)})), m.mine ? msgBtn('pencil', 'Edit', () => editMsg(m)) : null, m.mine ? msgBtn('trash-2', 'Delete for everyone', () => dropMsg(m)) : null) : null, el('div.rx'))
    if (m.file) { const b = $('.body', m.node); m.paint = () => { const f = m.file; if (f.blob && !f.url) f.url = URL.createObjectURL(f.blob); b.replaceChildren(f.url && /^image\/(png|jpe?g|gif|webp|avif)$/.test(f.blob.type) ? el('img', {src: f.url, alt: f.name}) : '', el('div.file', {}, el('span', {}, f.name || 'File'), el('small', {}, f.url ? size(f.size) : `${Math.round((f.pct || 0) * 100)}%`), f.url ? el('a', {href: f.url, download: f.name, title: 'Save', 'aria-label': 'Save ' + f.name}, iconEl('download', 17)) : null)) }; m.paint() }
    list.append(m.node); if (stick || m.mine) list.scrollTop = 1e9
    if (!quiet && !m.mine) mini.say(`${m.name}: ${(m.text ?? m.file?.name ?? '').slice(0, 90)}`)
    if (!quiet && !m.mine && tab !== 'chat') { unread++; sfx('message'); toast(`${m.name}: ${(m.text ?? m.file?.name ?? '').slice(0, 90)}`, {action: 'Open', run: () => openTab('chat', true)}); render() }
  }
  const msgBtn = (ic, t, f) => el('button.quiet', {icon: ic, iconSize: 15, title: t, 'aria-label': t, onclick: f})
  const rx = m => { const b = $('.rx', m.node); b.replaceChildren(...Object.entries(m.rx || {}).filter(([, s]) => s.size).map(([e, s]) => el('button' + (s.has(c.uid) ? '.on' : ''), {title: [...s].map(u => u === c.uid ? 'You' : nameOf(c.all().find(p => p.uid === u) || {st: {}})).join(', '), onclick: () => reactMsg(m, e)}, `${e} ${s.size}`))) }
  const flip = (m, e, u) => { m.rx ||= {}; if (!Object.hasOwn(m.rx, e) && Object.keys(m.rx).length >= 12) return; const s = Object.hasOwn(m.rx, e) ? m.rx[e] : m.rx[e] = new Set(); s.has(u) ? s.delete(u) : s.add(u); rx(m) }
  // Private messages stay private: changes to them only go to the other person.
  const tell = (m, d) => { if (!m.dm) c.send('mx', {...d, id: m.id}); else if (c.peers.has(m.peer)) c.send('mx', {...d, id: m.id}, m.peer) }
  const reactMsg = (m, e) => { if (!allowed('reactLock', 'reactions')) return; flip(m, e, c.uid); tell(m, {op: 'react', e}) }
  const reactMenu = (m, b) => popup(b, el('div.reacts', {}, REACTIONS.map(e => el('button', {'aria-label': 'React ' + e, onclick: () => { closePop(); reactMsg(m, e) }}, e))))
  const setText = (m, t) => { m.text = t; const b = $('.body', m.node); b.replaceChildren(...rich(t), el('small.edited', {}, ' (edited)')) }
  const canType = () => isOwner() || !(pol().chatLock || c.rule(c.uid).chat) || (toast('The owner turned off chat'), false)
  function editMsg(m) { if (!canType()) return; const b = $('.body', m.node), a = el('textarea', {rows: 2, value: m.text, maxLength: 4000, 'aria-label': 'Edit message'}), done = ok => { const t = a.value.trim(); if (ok && t && t !== m.text && canType()) { setText(m, t); tell(m, {op: 'edit', t}) } else b.replaceChildren(...rich(m.text)) }
    a.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); done(true) } else if (e.key === 'Escape') { e.stopPropagation(); done(false) } }); b.replaceChildren(a, el('div.row', {}, el('button.link', {onclick: () => done(true)}, 'Save'), el('button.link', {onclick: () => done(false)}, 'Cancel'))); a.focus() }
  const zap = m => { m.node.remove(); const i = msgs.indexOf(m); if (i >= 0) msgs.splice(i, 1) }
  const dropMsg = m => { tell(m, {op: 'del'}); zap(m) }
  function tweak(d, p) { const m = msgs.find(q => q.id === d.id); if (!m || m.sys || m.text == null || m.dm && m.peer !== p.id) return
    if (d.op === 'react') { const e = str(d.e, 12); if (REACTIONS.includes(e) && (!pol().reactLock || p.owner)) flip(m, e, p.uid) }
    else if (m.uid !== p.uid) return
    else if (d.op === 'del') zap(m); else if (d.op === 'edit' && str(d.t, 4000).trim() && (p.owner || !pol().chatLock && !c.rule(p.uid).chat)) setText(m, str(d.t, 4000)) }
  const setReply = r => { reply = r; replyLine.hidden = !r; if (r) { replyLine.replaceChildren(el('span', {}, `Replying to ${r.name}: ${r.text}`), el('button.quiet', {icon: 'x', iconSize: 15, 'aria-label': 'Cancel reply', onclick: () => setReply(null)})); box.focus() } }
  function getMessage(m, p) { typing.delete(p.id); paintTyping(); addMsg({...m, id: p.uid.slice(0, 6) + m.id, uid: p.uid, peer: p.id, name: nameOf(p), t: Date.now()}) }
  function sendMsg() {
    let t = box.value.trim(); if (!t) return
    if (isOwner() && t[0] === '/' && consoleUi.has(t)) { box.value = ''; const r = consoleUi.run(t); if (r) toast(r.slice(0, 200)); return }
    const w = (pol().slow || 0) * 1000 - (Date.now() - lastSent); if (w > 0 && !isOwner()) return toast(`Slow mode: wait ${Math.ceil(w / 1000)}s`)
    if (!isOwner() && (pol().chatLock || c.rule(c.uid).chat)) return; lastSent = Date.now(); t = {'/shrug': '¯\\_(ツ)_/¯', '/tableflip': '(╯°□°)╯︵ ┻━┻'}[t] || t
    const p = dmTo && c.peers.get(dmTo), d = {id: uid(), text: t, re: reply, dm: !!p}; c.send('chat', d, p ? p.id : undefined); addMsg({...d, id: (c.uid || '').slice(0, 6) + d.id, uid: c.uid, name: myShown(), t: Date.now(), mine: true, peer: p?.id, dm: p ? nameOf(p) : ''}); setReply(null); box.value = ''; box.style.height = 'auto'
  }
  async function sendFile(f) {
    if (!allowed('fileLock', 'files')) return; if (f.size > MAX_FILE_MB * 1048576) return toast(`${f.name} is too big. The limit is ${MAX_FILE_MB} MB.`, {kind: 'bad'}); if (!c.all().length) return toast('Nobody is here to receive it yet')
    const id = uid(), m = {id: 'f' + id, uid: c.uid, name: myShown(), t: Date.now(), mine: true, file: {name: f.name, size: f.size, pct: 0}}; addMsg(m)
    try { await c.sendFile(f, {id, name: f.name.slice(0, 120), type: f.type, size: f.size}, v => { m.file.pct = v; m.paint() }); m.file.blob = f; m.paint() } catch { toast(`${f.name} didn’t send`, {kind: 'bad'}) }
  }
  const paintTyping = () => { const n = [...typing].filter(([i, t]) => Date.now() - t < 3500 && c.peers.has(i)).map(([i]) => nameOf(c.peers.get(i))); typeLine.textContent = n.length ? n.length > 2 ? 'Several people are typing' : `${n.join(' and ')} ${n.length > 1 ? 'are' : 'is'} typing` : '' }
  listen(ui, 'dragover', e => e.preventDefault()); listen(ui, 'drop', e => { e.preventDefault(); const f = [...e.dataTransfer.files]; if (f.length) { openTab('chat', true); f.forEach(sendFile) } })

  // people
  let seenProf = []
  function people() {
    const wait = c.waiting(), rows = [{id: 'me', uid: c.uid, st: c.st, me: true}, ...c.all().sort((a, b) => (b.st.hand ? 1 : 0) - (a.st.hand ? 1 : 0) || a.st.hand - b.st.hand)]
    const sig = JSON.stringify([rows.map(p => [p.id, p.st, p.owner, p.net, p.muted, c.look(p.uid), profs.get(p.uid)?.k]), wait.map(p => p.id), isOwner()]); if (sideBody.sig === sig && rows.every((p, i) => profFor(p.id, p) === seenProf[i]) && sideBody.classList.contains('people') && sideBody.children.length) return; sideBody.sig = sig; seenProf = rows.map(p => profFor(p.id, p))
    const nm = el('input', {value: myName, maxLength: 32, 'aria-label': 'Your name', onchange: () => { const v = nm.value.trim(); nm.value = v ? setName(v) : myName }}), stt = el('input', {value: c.st.status || '', maxLength: 40, placeholder: 'Set a status, like “back in 5”', 'aria-label': 'Status', onchange: () => c.update({status: stt.value.trim()})})
    sideBody.replaceChildren(el('div.mebox', {}, nm, stt, el('button', {icon: 'user-round', onclick: editProfile}, 'Edit profile')), ...(wait.length ? [el('h3', {}, 'Waiting to join'), ...wait.map(p => el('div.per', {}, el('span.nm', {}, p.st.name), isOwner() ? el('button', {onclick: () => consoleUi.run(`admit ${p.st.name}`)}, 'Let in') : null))] : []),
      el('div.plist', {}, rows.map(p => { const mine = p.me, b = el('button.quiet', {icon: 'ellipsis', 'aria-label': 'Options', onclick: () => tileMenu(p.id, b)}); return el('div.per', {}, el('button.avbtn', {title: 'View profile', 'aria-label': `View profile of ${mine ? myShown() : nameOf(p)}`, onclick: () => showCard(profFor(p.id, p), mine ? myShown() : nameOf(p), p.uid, p.st.status)}, avatar(profFor(p.id, p), mine ? myShown() : nameOf(p), p.uid)), el('span.nm', {}, nameStyle(el('span', {}, (mine ? myShown() : nameOf(p)) + (mine ? ' (you)' : '')), profFor(p.id, p)), p.st.status ? el('small', {}, p.st.status) : null), (mine ? isOwner() : p.owner) ? el('span.crown', {title: 'Site owner'}, iconEl('crown', 16)) : null, p.st.hand ? '✋' : null, el('span.dim', {}, iconEl(p.st.mic ? 'mic' : 'mic-off', 16)), b) })),
      el('button', {icon: 'link', onclick: copyLink}, 'Copy link'))
  }

  // polls
  function newPoll(q, o) { if (!allowed('pollLock', 'making polls')) return; const p = {id: uid(), q: q.slice(0, 160), o: o.slice(0, 8).map(s => s.slice(0, 80)), by: myShown(), owner: c.uid, t: Date.now()}; c.send('poll', {op: 'new', ...p}); polls.set(p.id, {...p, votes: {}}); pollView2() }
  function getPoll(d, p) {
    if (d.op === 'new') { if (pol().pollLock && !p.owner && !d.all || polls.has(d.id) || !Array.isArray(d.o) || polls.size > 60) return; polls.set(str(d.id, 12), {id: str(d.id, 12), q: str(d.q, 160), o: d.o.slice(0, 8).map(s => str(s, 80)), by: str(d.by, 32), owner: d.all ? str(d.owner, 80) : p.uid, t: +d.t || Date.now(), end: !!d.end, votes: d.all && typeof d.all === 'object' ? {...d.all} : {}}); if (!d.all) toast(`${str(d.by, 32)} started a poll`, {action: 'Vote', run: () => openTab('polls', true), ms: 7000}) }
    const x = polls.get(d.id); if (x && d.op === 'vote' && !x.end && Number.isInteger(d.i) && d.i < x.o.length) x.votes[p.uid] = d.i; if (x && d.op === 'end' && (p.uid === x.owner || p.owner)) x.end = true; pollView2()
  }
  const vote = (p, i) => { if (p.end) return; p.votes[c.uid] = i; c.send('poll', {op: 'vote', id: p.id, i}); pollView2() }, endPoll = (p = [...polls.values()].filter(x => !x.end).at(-1)) => { if (!p) return false; p.end = true; c.send('poll', {op: 'end', id: p.id}); pollView2(); return true }
  const pollList = el('div.polls'), pollView2 = () => { if (tab === 'polls') paintPolls() }
  const paintPolls = () => pollList.replaceChildren(...[...polls.values()].sort((a, b) => b.t - a.t).map(p => { const v = Object.values(p.votes); return el('div.poll', {}, el('h3', {}, p.q), p.o.map((o, i) => { const n = v.filter(x => x === i).length; return el('button.opt' + (p.votes[c.uid] === i ? '.mine' : ''), {disabled: p.end, onclick: () => vote(p, i), style: `--p:${v.length ? n / v.length : 0}`}, el('span', {}, o), el('b', {}, String(n))) }), el('p', {}, `${v.length} vote${v.length === 1 ? '' : 's'}, by ${p.by}${p.end ? ', closed' : ''}`, !p.end && (p.owner === c.uid || isOwner()) ? el('button.link', {onclick: () => endPoll(p)}, 'Close poll') : null)) }))
  function pollView() { const q = el('input', {placeholder: 'Ask a question', maxLength: 160, 'aria-label': 'Question'}), o = el('textarea', {rows: 3, placeholder: 'One answer per line', 'aria-label': 'Answers'}); sideBody.replaceChildren(el('form.newpoll', {onsubmit: e => { e.preventDefault(); const a = o.value.split('\n').map(s => s.trim()).filter(Boolean); if (!q.value.trim() || a.length < 2) return toast('Add a question and at least two answers'); newPoll(q.value.trim(), a); q.value = o.value = '' }}, q, o, el('button.primary', {}, 'Start poll')), pollList); paintPolls() }

  // soundboard, looks
  let lastSound = 0
  const whoPlayed = (p, n) => floatEmoji(BOARD.find(b => b[0] === n)?.[1] || '🔊', p.id)
  const soundView = () => sideBody.replaceChildren(el('div.board-snd', {}, BOARD.map(([n, e, t]) => el('button', {onclick: () => { if (!allowed('soundLock', 'the soundboard')) return; if (Date.now() - lastSound < 900) return; lastSound = Date.now(); play(n); c.send('snd', n); floatEmoji(e, 'me') }}, el('span', {}, e), t))), el('p.hint', {}, 'Everyone in the call hears these.'), toggle('Mute other people’s sounds for me', store.get('boardMute', false), v => store.set('boardMute', v)), select('Background sound, just for you', [['', 'None'], ['rain', 'Rain'], ['ocean', 'Ocean'], ['wind', 'Wind'], ['fire', 'Fireplace'], ['space', 'Space'], ['lofi', 'Slow chords']], myAmb, v => { myAmb = v; ambience(pol().ambience || v) }))
  let myAmb = ''
  function looksView() {
    const chips = (obj, cur, f) => el('div.chips', {}, Object.keys(obj).map(k => el('button' + (k === cur ? '.on' : ''), {onclick: () => f(k)}, k[0].toUpperCase() + k.slice(1))))
    const photo = el('input', {type: 'file', accept: 'image/*', hidden: true, onchange: async () => { const f = photo.files[0]; photo.value = ''; if (!f) return; try { await usePhoto(await addPhoto(f)); setBd('photo') } catch { toast('That picture couldn’t be opened', {kind: 'bad'}) } }})
    const shots = el('div.shots', {}, el('button.shot.add', {icon: 'plus', title: 'Add a photo', 'aria-label': 'Add a photo', onclick: () => photo.click()})), tint = el('input', {type: 'color', value: me.color, 'aria-label': 'Your own colour', oninput: () => { me.color = tint.value; store.set('bdColor', me.color) }, onchange: () => setBd('color')})
    photos().then(l => shots.append(...l.map(p => el('div.shotbox', {}, el('button.shot' + (me.backdrop === 'photo' && me.photoId === p.id ? '.on' : ''), {style: `background-image:url(${p.url})`, title: 'Use this photo', 'aria-label': 'Use this photo', onclick: async () => { await usePhoto(p); setBd('photo') }}), el('button.shotx', {icon: 'x', iconSize: 13, title: 'Delete this photo', 'aria-label': 'Delete this photo', onclick: async () => { await dropPhoto(p); looksView(); await pipe(); render() }})))))
    const setBd = async k => { me.backdrop = k; const done = k !== 'none' && toast('Loading background', {ms: 0}); looksView(); await pipe(); if (done) done(); looksView(); render() }
    sideBody.replaceChildren(el('h3', {}, 'Background'), chips(Object.fromEntries(Object.entries(BACKDROPS).filter(([k]) => k !== 'photo' && k !== 'color')), me.backdrop, setBd), el('div.pcolor', {}, el('label', {}, tint, el('span', {}, 'Your own colour' + (me.backdrop === 'color' ? ' (in use)' : '')))), el('h3', {}, 'Your photos'), shots, photo, el('h3', {}, 'Camera filter'), chips(FILTERS, me.filter, async k => { me.filter = k; store.set('filter', k); looksView(); await pipe(); render() }), el('h3', {}, 'Voice'), chips(Object.fromEntries(VOICES.map(v => [v, 1])), me.voice, k => { setVoice(k); looksView() }), el('p.hint', {}, 'You won’t hear your own voice change. Everyone else will.'))
  }

  // whiteboard
  function toggleBoard(on = !boardOn) {
    boardOn = on; if (on && !tiles.has('board')) {
      const cs = ['#1d3a44', '#d4574e', '#e58a3c', '#4f8a57', '#3f7fb5', '#8a5fb0'], tools = el('div.tools'); const pt = () => tools.replaceChildren(...cs.map(k => el('button.sw' + (!board.tool.e && board.tool.c === k ? '.on' : ''), {style: `--c:${k}`, 'aria-label': 'Pen colour', onclick: () => { board.tool.c = k; board.tool.e = false; pt() }})), ...[3, 7, 14].map(w => el('button.wd' + (board.tool.w === w ? '.on' : ''), {'aria-label': 'Pen size ' + w, onclick: () => { board.tool.w = w; pt() }}, el('i', {style: `width:${w + 3}px;height:${w + 3}px`}))), el('button' + (board.tool.e ? '.on' : ''), {icon: 'eraser', title: 'Eraser', 'aria-label': 'Eraser', onclick: () => { board.tool.e = !board.tool.e; pt() }}), el('button', {icon: 'undo-2', title: 'Undo', 'aria-label': 'Undo', onclick: board.undo}), el('button', {icon: 'trash-2', title: 'Clear', 'aria-label': 'Clear board', onclick: () => allowed('boardLock', 'drawing') && board.clear()}), el('button', {icon: 'download', title: 'Save picture', 'aria-label': 'Save picture', onclick: board.save}))
      pt(); tiles.set('board', {n: el('div.tile.wb', {}, el('div.pane', {}, board.cv), tools)})
    }
    if (on) stage.append(tiles.get('board').n); render()
  }

  // ---- captions
  let sr = null; const SR = window.SpeechRecognition || window.webkitSpeechRecognition
  function captions() { if (!SR) return toast('This browser can’t make captions. Chrome and Edge can.', {ms: 6000}); const on = !c.st.cap; c.update({cap: on}); if (on) { toast('Captioning what you say. Your browser’s own speech service turns it into text.', {ms: 6000}); if (me.mic) startSpeech(); else toast('Unmute to start captions') } else stopSpeech() }
  function startSpeech() { if (sr) return; sr = new SR(); sr.continuous = sr.interimResults = true; sr.lang = navigator.language; const me_ = sr; sr.onresult = e => { const r = e.results[e.results.length - 1], t = r[0].transcript.trim(); if (t) { c.send('cap', {t, f: r.isFinal}); showCaption('me', myShown(), t, r.isFinal) } }; sr.onend = () => { if (sr === me_ && c.st.cap && me.mic && !over) setTimeout(() => { try { me_.start() } catch {} }, 300) }; sr.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { stopSpeech(); c.update({cap: false}); toast('Captions were blocked by the browser', {kind: 'bad'}) } }; try { sr.start() } catch {} }
  function stopSpeech() { const s = sr; sr = null; try { s?.stop() } catch {} }
  function showCaption(id, name, t, fin) { let x = caps.get(id); if (!x) { x = {n: el('p', {}, el('b', {}, name), el('span'))}; caps.set(id, x); capBox.append(x.n) } $('span', x.n).textContent = ' ' + t.slice(-180); clearTimeout(x.t); x.t = setTimeout(() => { x.n.remove(); caps.delete(id) }, fin ? 4500 : 7000) }

  // ---- recording: draws the call onto a canvas and saves it on this device only
  let rec = null
  function record() {
    if (rec) return rec.stop(); if (!window.MediaRecorder) return toast('This browser can’t record')
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), ac = audio(), dest = ac.createMediaStreamDestination(), src = new Map(); cv.width = 1280; cv.height = 720
    const wire = () => { const want = new Map([['me', me.audioTrack], ...c.all().filter(p => p.audio).map(p => [p.id, p.cam?.getAudioTracks()[0]]), ...c.all().filter(p => p.screen && p.st.share).map(p => [p.id + ':s', p.screen.getAudioTracks()[0]])].filter(x => x[1])); for (const [k, v] of src) if (want.get(k) !== v.t) { v.s.disconnect(); src.delete(k) } for (const [k, t] of want) if (!src.has(k)) { const s = ac.createMediaStreamSource(new MediaStream([t])); s.connect(dest); src.set(k, {s, t}) } }
    const draw = () => { const W = stage.clientWidth, H = stage.clientHeight, k = Math.min(1280 / W, 720 / H), ox = (1280 - W * k) / 2, oy = (720 - H * k) / 2, css = getComputedStyle(document.documentElement); g.fillStyle = css.getPropertyValue('--night'); g.fillRect(0, 0, 1280, 720)
      for (const id of order) { const t = tiles.get(id); if (!t || t.n.hidden) continue; const x = ox + parseFloat(t.n.style.left) * k, y = oy + parseFloat(t.n.style.top) * k, w = parseFloat(t.n.style.width) * k, h = parseFloat(t.n.style.height) * k - (id === 'board' ? 0 : 30 * k), v = id === 'board' ? board.cv : t.vid
        g.save(); g.beginPath(); g.roundRect(x, y, w, h, 8); g.clip(); g.fillStyle = id === 'board' ? '#fbf6ea' : '#2a4a54'; g.fillRect(x, y, w, h); const vw = v.videoWidth || v.width, vh = v.videoHeight || v.height
        if (!v.hidden && vw) { const cover = !id.endsWith(':s') && id !== 'board', s = (cover ? Math.max : Math.min)(w / vw, h / vh); try { g.drawImage(v, x + (w - vw * s) / 2, y + (h - vh * s) / 2, vw * s, vh * s) } catch {} } else if (t.prof?.pic && t.dark) { const im = $('.avatar img', t.dark), q = t.prof; if (q.bg !== 'room') { g.fillStyle = q.c1; g.fillRect(x, y, w, h); const bi = $('.bgimg', t.dark); if (bi?.naturalWidth) { const s = Math.max(w / bi.naturalWidth, h / bi.naturalHeight); g.drawImage(bi, x + (w - bi.naturalWidth * s) / 2, y + (h - bi.naturalHeight * s) / 2, bi.naturalWidth * s, bi.naturalHeight * s) } } if (im?.naturalWidth) { const d = h * .55, s = Math.max(d / im.naturalWidth, d / im.naturalHeight); g.beginPath(); g.arc(x + w / 2, y + h / 2, d / 2, 0, 7); g.clip(); g.drawImage(im, x + w / 2 - im.naturalWidth * s / 2, y + h / 2 - im.naturalHeight * s / 2, im.naturalWidth * s, im.naturalHeight * s) } } else { g.fillStyle = '#ffe3b0'; g.font = `600 ${h * .3}px Figtree`; g.textAlign = 'center'; g.fillText(initials(t.name || ''), x + w / 2, y + h * .6) }
        g.restore(); if (t.name) { g.fillStyle = '#f4ead6'; g.font = `600 ${15 * Math.max(.8, k)}px Figtree`; g.textAlign = 'left'; g.fillText(t.name, x + 6, y + h + 19 * k) } } }
    const stopD = ticker(25, draw), stopW = setInterval(wire, 1000); wire(); const s = cv.captureStream(25); s.addTrack(dest.stream.getAudioTracks()[0]); const type = ['video/webm;codecs=vp9,opus', 'video/webm', 'video/mp4'].find(t => MediaRecorder.isTypeSupported(t)), m = new MediaRecorder(s, {mimeType: type, videoBitsPerSecond: 3e6}), parts = []
    m.ondataavailable = e => e.data.size && parts.push(e.data); m.onstop = () => { stopD(); clearInterval(stopW); src.forEach(v => v.s.disconnect()); download(new Blob(parts, {type: type.split(';')[0]}), `${code}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.${type.includes('mp4') ? 'mp4' : 'webm'}`); rec = null; if (!c.dead) c.update({rec: false}); toast('Recording saved to your downloads') }
    m.start(1000); rec = {stop: () => m.stop()}; c.update({rec: true}); toast('Recording. Everyone can see that you are.', {ic: 'circle'})
  }
  async function popOut() { const t = tiles.get(focusId() || (order.includes(speaker) ? speaker : order.find(i => i !== 'me' && i !== 'board' && !tiles.get(i).vid.hidden) || 'me')); try { await t.vid.requestPictureInPicture() } catch { toast('Nothing to pop out yet. Someone needs their camera on.') } }

  // ---- mini view
  const mini = makeMini({act: {mic: () => mic(), cam: () => cam(), hand: () => hand(), leave: () => leave()}, state: () => ({mic: me.mic, cam: me.cam, hand: c.st.hand}), closed: () => { if (!over) render() },
    list() {
      const out = [], one = (id, p) => { const mine = id === 'me', s = mine ? c.st : p.st, u = mine ? c.uid : p.uid, on = s.cam && !c.rule(u).cam && !(p && c.st.saver); return {id, uid: u, hue: hue(u || id), name: mine ? 'You' : nameOf(p), track: on ? (mine ? me.camTrack : p.cam?.getVideoTracks()[0]) || null : null, talk: tiles.get(id)?.talk, prof: profFor(id, p), mirror: mine && me.mirror} }
      for (const p of c.all()) if (p.screen && p.st.share && p.screen.getVideoTracks().length) out.push({id: p.id + ':s', uid: p.uid, hue: 200, name: `${nameOf(p)}’s screen`, track: p.screen.getVideoTracks()[0], prof: PLAIN, screen: true})
      const rank = p => p.id === speaker ? 3 : pol().spotlight === p.uid ? 2 : p.st.cam ? 1 : 0
      for (const p of c.all().filter(p => !c.look(p.uid).hidden).sort((a, b) => rank(b) - rank(a))) out.push(one(p.id, p))
      out.push(one('me')); return out
    }})
  let miniTip = !canMini
  listen(document, 'visibilitychange', () => { if (document.hidden || miniTip || mini.on || !store.get('mini', true) || store.get('miniTold', false)) return; miniTip = true; store.set('miniTold', true); setTimeout(() => toast('Want the call to follow you to other tabs? Allow picture-in-picture for this site when your browser asks, or open Mini view yourself first.', {ms: 11000, action: 'Open mini view', run: () => mini.open()}), 400) })

  // ---- things flying over the stage
  function floatEmoji(e, id) { const r = (tiles.get(id)?.n || stage).getBoundingClientRect(), n = el('span.float', {style: `left:${r.left + r.width * (.3 + Math.random() * .4)}px;top:${r.top + r.height * .7}px`}, e); document.body.append(n); setTimeout(() => n.remove(), 2600) }
  const overlay = (cls, ms, ...k) => { $('.over.' + cls)?.remove(); const n = el('div.over.' + cls, {}, ...k); document.body.append(n); if (ms) setTimeout(() => n.remove(), ms); return n }

  // ---- owner commands arriving here
  let cdT
  function command(d, p) {
    const a = d.a && typeof d.a === 'object' ? d.a : {}, t = s => str(a.text, 300)
    switch (d.k) {
      case 'force': if (a.what === 'mic' && me.mic) { mic(false, true); if (p) toast('The owner muted you', {ic: 'mic-off'}) } if (a.what === 'cam' && me.cam) { cam(false); if (p) toast('The owner turned your camera off', {ic: 'video-off'}) } if (a.what === 'share') c.unshare(); if (a.what === 'hand') c.update({hand: 0}); if (a.what === 'leave') leave(a.why ? str(a.why, 200) : 'The owner removed you from the call'); if (a.what === 'reload') leave('', {code, mic: me.mic, cam: me.cam}); break
      case 'ask': sfx('ding'); if (a.what === 'mic' && !me.mic) toast('The owner is asking you to unmute', {ms: 12000, action: 'Unmute', run: () => mic(true)}); if (a.what === 'cam' && !me.cam) toast('The owner is asking you to turn on your camera', {ms: 12000, action: 'Turn on', run: () => cam(true)}); break
      case 'toast': toast(t(), {ms: 7000, ic: 'crown'}); break
      case 'warn': { sfx('buzzer'); const o = overlay('warn', 0, el('div', {role: 'alertdialog'}, el('h2', {}, 'Warning from the owner'), el('p', {}, t()), el('button.primary', {onclick: () => o.remove()}, 'I understand'))); break }
      case 'announce': overlay('announce', 5200, el('p', {role: 'alert'}, t())); break
      case 'countdown': { clearInterval(cdT); let s = clamp(a.s | 0, 1, 600); const n = el('p', {}, String(s)); const o = overlay('count', 0, n); cdT = setInterval(() => { s--; if (s <= 0) { clearInterval(cdT); o.remove(); play('gong') } else { n.textContent = s; n.getAnimations().forEach(x => { x.cancel(); x.play() }); if (s <= 5) play('tick') } }, 1000); break }
      case 'say': try { const u = new SpeechSynthesisUtterance(t()); speechSynthesis.speak(u) } catch {} toast(t(), {ic: 'volume-2', ms: 6000}); break
      case 'clearchat': msgs.splice(0).forEach(m => m.node.remove()); unread = 0; render(); break
      case 'delmsg': case 'deluser': for (const m of [...msgs]) if (d.k === 'delmsg' ? a.ids?.includes(m.id) : !m.sys && a.uids?.includes(m.uid)) { m.node.remove(); msgs.splice(msgs.indexOf(m), 1) } break
      case 'sound': play(str(a.n, 20)); break
      case 'fx': effect(str(a.n, 20), str(a.e, 12)); break
      case 'clearfx': clearEffects(); document.querySelectorAll('.over').forEach(n => n.remove()); clearInterval(cdT); break
      case 'body': ui.classList.remove('do-quake', 'do-roll'); void ui.offsetWidth; if (['quake', 'roll'].includes(a.n)) { ui.classList.add('do-' + a.n); setTimeout(() => ui.classList.remove('do-' + a.n), 1800) } break
      case 'blackout': overlay('black', clamp(+a.s || 3, 1, 30) * 1000); break
      case 'poke': sfx('poke'); navigator.vibrate?.([120, 60, 120]); ui.classList.remove('do-quake'); void ui.offsetWidth; ui.classList.add('do-quake'); setTimeout(() => ui.classList.remove('do-quake'), 600); toast('The owner poked you', {ic: 'zap'}); break
      case 'rps': { const e = pick(['✊', '✋', '✌️']); c.send('react', e); floatEmoji(e, 'me'); break }
    }
  }
  function applyPolicy(p, old) {
    setTheme(p.theme || store.get('theme', 'dusk'), p.accent); banner.hidden = !p.banner; banner.textContent = p.banner || ''; ui.classList.toggle('disco', !!p.disco); ambience(p.ambience || myAmb); c.tune()
    if (!isOwner()) { const r = c.rule(c.uid); if ((r.mic || p.micLock) && me.mic) { mic(false, true); toast('The owner muted you', {ic: 'mic-off'}) } if (r.cam && me.cam) { cam(false); toast('The owner turned your camera off', {ic: 'video-off'}) } if ((r.share || p.shareLock) && c.screen) c.unshare(); if (p.handLock && c.st.hand) c.update({hand: 0}) }
    if (p.timer !== old.timer) timerDone = !p.timer || p.timer < Date.now(); if (tab === 'chat' && (p.pinned !== old.pinned || p.chatLock !== old.chatLock)) chatView(); if (tab === 'people') sideBody.sig = ''; consoleUi?.paint(); render()
  }
  let timerDone = true
  function gateFor(s) {
    if (over) return; if (s === 'banned') return leave('You can’t join this call')
    gate.hidden = s === 'in'; if (s === 'waiting' && !gate.childElementCount) gate.append(el('h1', {}, 'Waiting to be let in'), el('p', {}, 'The owner will see that you’re here.'), el('button.big', {onclick: () => leave()}, 'Leave'))
  }

  // ---- owner panel
  const hooks = {myName: myShown, nameOf, leave: () => leave(), lastMessages: n => msgs.filter(m => !m.sys).slice(-n).map(m => m.id), newPoll, endPoll: () => endPoll(), copyLink, attendance: () => 'name,joined,left\n' + log.map(([p, a, b]) => [`"${(p.st.name || 'Guest').replace(/"/g, '""').replace(/^[=+\-@]/, "'$&")}"`, new Date(a).toISOString(), b ? new Date(b).toISOString() : ''].join(',')).join('\n'), ownerOut}
  async function ownerOut() { await removeOwner(); consoleUi?.remove(); consoleUi = null; toast('Owner key removed from this device. Rejoin to drop the badge.'); render() }
  function ownerUi() { if (isOwner() && !consoleUi) { consoleUi = makeConsole({c, ui: hooks}); document.body.append(consoleUi.node) } }
  ownerUi(); if (isOwner() && innerWidth > 1000) consoleUi.toggle(true)

  // ---- clocks, levels, keys
  let loud = null, loudAt = 0, hush = 0, hushAt = 0
  every(110, () => {
    c.levels(); let top = null, best = .07; const lv = (id, v) => { const t = tiles.get(id); if (!t) return; const on = v > .06; if (on !== t.talk) { t.talk = on; t.n.classList.toggle('talk', on) } t.n.style.setProperty('--lvl', v.toFixed(2)) }
    lv('me', me.mic ? micLevel() : 0); for (const p of c.all()) { lv(p.id, p.level); if (p.level > best) { best = p.level; top = p.id } }
    if (top && top !== speaker) { if (loud !== top) { loud = top; loudAt = Date.now() } else if (Date.now() - loudAt > 700) { speaker = top; if (focusId() === top) place() } } else loud = null
    if (pol().priority) c.mix()
    if (!me.mic && hasMic() && micLevel() > .15) { if (++hush > 6 && Date.now() - hushAt > 45000 && store.get('mutedTip', true)) { hushAt = Date.now(); hush = 0; toast('You’re talking, but you’re muted', {ic: 'mic-off', action: 'Unmute', run: () => mic(true)}) } } else hush = Math.max(0, hush - .5)
  })
  every(1000, () => { tClock.textContent = dur((Date.now() - c.start) / 1000); const t = pol().timer, sw = pol().sw; tTimer.hidden = !t && !sw; if (!t && sw) { tTimer.classList.remove('low'); tTimer.textContent = dur((Date.now() - sw) / 1000) } if (t) { const r = (t - Date.now()) / 1000; tTimer.textContent = r > 0 ? dur(r + .9) : 'Time’s up'; tTimer.classList.toggle('low', r < 11); if (r <= 0 && !timerDone) { timerDone = true; play('gong') } } paintTyping(); if (isOwner() && pol().maxp && !pol().locked && c.all().length + 1 >= pol().maxp) consoleUi?.run('lock') })
  every(4000, () => c.stats().then(render)); listen(document, 'visibilitychange', render)
  const inField = e => e.target.closest?.('input,textarea,select,dialog,[contenteditable]')
  listen(window, 'keydown', e => {
    if (e.key === 'Escape') { closePop(); return } if (inField(e) || e.metaKey || e.altKey || e.ctrlKey || e.repeat) { if (e.code === 'Space' && !inField(e) && held) e.preventDefault(); return }
    if (e.code === 'Space' && !e.target.closest?.('button')) { e.preventDefault(); if (!me.mic) { held = true; mic(true, true) } return }
    const f = {m: () => mic(), v: () => cam(), h: () => hand(), c: () => openTab('chat'), p: () => openTab('people'), b: () => toggleBoard(), '/': () => isOwner() && consoleUi.toggle(true, true)}[e.key.toLowerCase()]; if (f) { e.preventDefault(); f() }
  })
  listen(window, 'keyup', e => { if (e.code === 'Space' && held) { held = false; mic(false, true) } }); listen(window, 'pagehide', () => { c.room.leave().catch(() => {}) })
  let wake; const awake = () => navigator.wakeLock?.request('screen').then(w => wake = w).catch(() => {}); awake(); listen(document, 'visibilitychange', () => document.hidden || awake())

  async function close() { if (over) return; over = true; if (rec) rec.stop(); stopSpeech(); mini.remove(); document.querySelectorAll('dialog.profile,dialog.pcard').forEach(n => n.close()); clean.forEach(f => f()); ambience(''); clearEffects(); clearInterval(cdT); document.querySelectorAll('.over,.float').forEach(n => n.remove()); consoleUi?.remove(); wake?.release?.(); me.onerror = null; await Promise.race([c.leave(), new Promise(r => setTimeout(r, 1500))]) }
  async function leave(why = '', again) { if (over) return; sfx('leave'); await close(); left(why, again) }
  st(); openTab(null); paint(); applyPolicy(pol(), pol())
  return {close, call: c}
}
