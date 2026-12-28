// The call screen.
import {COMFORTABLE_SIZE, MAX_FILE_MB, NAME} from '#config'
import {$, el, iconEl, store, toast, clock, dur, size, hue, uid, str, copy, download, clamp, pick} from '#util'
import {me, setMic, setCam, hasMic, micLevel} from '#media'
import {myProfile, openProfile, showCard, dress, avatar, nameStyle, PLAIN} from '#profile'
import {makeMini, canMini} from '#mini'
import {play, audio, ambience, BOARD, SOUND_NAMES} from '#sounds'
import {effect, clearEffects} from '#fx'
import {makeCall} from '#call'
import {makeBoard} from '#board'
import {isOwner, removeOwner} from '#key'
import {openSettings, problem, select, toggle} from '#settings'
import {setTheme} from '#app'
import {makeConsole} from '#console'
import {LOOKS} from '#owner'
import {makeRecorder, makePopOut, makePointer, makeCaptions, makeLooks, makePolls, makeHall, boardPic} from '#extras'
import {makeFloors} from '#floors'
import {makeWatch} from '#watch'
import {makeGames} from '#games'
import {makeSky, WEATHER} from '#sky'
import {buildRecap} from '#recap'
import {editRoom, rooms, roomTheme, showQr} from '#saved'

const REACTIONS = ['👍', '❤️', '😂', '👏', '🎉', '😮', '😢', '🔥', '🤔', '👋', '💯', '👎']
const EMOJI = [...'😀😂🥹😍😎🤔😴😭😡🤯🥳😇🙃😬🤝👍👎👏🙏💪👀🔥✨🎉❤️💛💚💙💀👻🎂🍕☕🎮🚀✅❌'].filter(c => c !== '\ufe0f')
const sfx = n => store.get('sfx', true) && play(n)

export function startRoom(root, code, myName, left) {
  let over = false, tab = null, unread = 0, layout = store.get('layout', 'auto'), pinned = null, speaker = null, boardOn = false, consoleUi = null, lastSent = 0, held = false, reply = null, dmTo = '', clean = []
  const msgs = [], log = [], tiles = new Map(), typing = new Map(), caps = new Map(), said = [], gameLog = [], talk = new Map(), boards = new Map()
  const pol = () => c.policy
  const every = (ms, f) => { const t = setInterval(f, ms); clean.push(() => clearInterval(t)) }
  const listen = (t, e, f, o) => { t.addEventListener(e, f, o); clean.push(() => t.removeEventListener(e, f, o)) }

  // ---- skeleton
  const stage = el('div.stage', {'aria-label': 'People in the call'}), side = el('aside.side', {hidden: true}), banner = el('div.banner', {hidden: true}), capBox = el('div.caps', {'aria-live': 'polite'}), bar = el('div.bar', {role: 'toolbar', 'aria-label': 'Call controls'})
  const tTitle = el('b'), tFloor = el('button.flbtn', {hidden: true, title: 'Floors', onclick: () => openTab('floors')}), tClock = el('span'), tTimer = el('span.timer', {hidden: true}), tFlags = el('span.flags'), topbar = el('div.top', {}, el('div.top-l', {}, tTitle, tFloor, tClock, tTimer, tFlags), el('div.top-r', {}, el('button.quiet', {icon: 'qr-code', title: 'QR code to join on a phone', 'aria-label': 'QR code to join on a phone', onclick: () => showQr(code)}), el('button.quiet', {icon: 'link', title: 'Copy link', 'aria-label': 'Copy link', onclick: () => copyLink()}, el('span', {}, 'Copy link'))))
  const gate = el('div.gate', {hidden: true})
  const ui = el('div.call', {}, topbar, banner, el('div.mid', {}, el('div.stage-wrap', {}, stage, capBox), side), bar, gate); root.replaceChildren(ui)
  const sky = makeSky(ui); clean.push(sky.remove)
  const paintSky = () => { const w = pol().sky; sky.set(w ? w !== 'off' : store.get('sky', true), w || store.get('weather', 'clear')) }

  const c = makeCall(code, {
    join(p) { p.unknock?.(); log.push([p, Date.now()]); if (p.st.name) hello(p); render() },
    leave(p, soft) { const l = log.findLast(x => x[0] === p); if (l) l[2] = Date.now(); if (p.greeted) { p.greeted = false; const moved = soft && p.inn && (p.st.floor || 0) !== (c.st.floor || 0); if (!c.moving) { sfx('leave'); sys(moved ? `${nameOf(p)} went to ${floors.label(p.st.floor || 0)}` : `${nameOf(p)} left`) } } if (pinned?.startsWith(p.id)) pinned = null; render() },
    state(p, was) { if (p.linked && !p.greeted) hello(p); if (p.linked && p.st.hand && !was.hand) { sfx('hand'); toast(`${nameOf(p)} raised a hand`, {ic: 'hand'}) } if (p.st.rec && !was.rec) toast(`${nameOf(p)} is recording this call`, {ic: 'circle', kind: 'bad'}); if (c.waiting().includes(p) && !p.knocked && (isOwner() || c.meHelper())) { p.knocked = true; sfx('knock'); p.unknock = toast(`${p.st.name} is waiting to join`, {ms: 15000, action: 'Let in', run: () => letIn(p)}) } },
    owner(p) { sys(`${nameOf(p)} is the site owner`) },
    standing(s) { gateFor(s) }, change: () => render(), needClick: () => { if (!needed) { needed = true; toast('Your browser paused the sound', {ms: 0, action: 'Turn on sound', run: () => { audio(); c.peers.forEach(p => p.audio?.play()) }}) } },
    trouble() { const now = Date.now(); if (now - (trouble || 0) > 300000) { trouble = now; toast('Someone is trying to connect, but a network is blocking the direct connection. Switching Wi-Fi or using mobile data usually fixes it.', {ms: 9000, kind: 'bad'}) } },
    catchup(give) { const s = board.snap(); if (s.s.length) give(['brd', s]); for (const p of polls.values()) give(['poll', {op: 'new', ...p, votes: undefined, all: p.votes}]); const w = watch.snap(), g = games.snap(); if (w) give(['wt', w]); if (g) give(['gm', g]); if (c.hall) give(['flr', {op: 'hall', on: true}]) },
    floor: (d, p) => floors.receive(d, p), watch: (d, p) => watch.receive(d, p), game: (d, p) => games.receive(d, p, !pol().gameLock || p.owner), moved: p => { if (c.hall) place() }, ping: (d, p) => showPing(d, p),
    helped(op, p) { const n = nameOf(p); if (op === 'mic' && me.mic) { mic(false, true); toast(`${n} muted you`, {ic: 'mic-off'}) } if (op === 'hand' && c.st.hand) c.update({hand: 0}) },
    policy: applyPolicy, command, chat: getMessage, react: (e, p) => { floatEmoji(e, p.id); combo(e, p.id) }, sound: (n, p) => { if (SOUND_NAMES.includes(n)) { if (!store.get('boardMute', false)) play(n); whoPlayed(p, n) } }, tweak,
    typing(p) { typing.set(p.id, Date.now()); paintTyping() }, caption: (t, f, p) => showCaption(p.id, nameOf(p), t, f), board: d => board.op(d), poll: (d, p) => getPoll(d, p),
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
  const hello = p => { p.greeted = true; if (c.moving) return; sfx('join'); sys(`${nameOf(p)} joined`); if (c.all().length + 1 === COMFORTABLE_SIZE + 1) toast('That’s a big call. If video gets choppy, turn some cameras off.', {ms: 8000}) }
  const board = makeBoard(d => c.send('brd', d), () => !pol().boardLock || isOwner() || (toast('The owner locked the whiteboard'), false))
  const sys = t => addMsg({id: uid(), sys: t, t: Date.now()}, true)
  const allowed = (k, what) => { if (pol()[k] && !isOwner()) { toast(`The owner turned off ${what}`); return false } return true }
  const copyLink = async () => { await copy(location.href.split('#')[0] + '#' + code) ? toast('Link copied. Send it to anyone you want in the call.', {ic: 'link'}) : toast(`Call code: ${code}`, {ms: 9000}) }

  // ---- your own controls
  const st = () => c.update({name: myName, mic: me.mic, cam: me.cam})
  async function mic(on = !me.mic, quiet) {
    if (on && !isOwner() && (c.rule(c.uid).mic || pol().micLock)) return toast('The owner muted you', {ic: 'mic-off'})
    if (!await setMic(on)) return; if (!quiet) sfx(on ? 'on' : 'off'); store.set('micOn', on); st(); if (!on) speech.stop(); else if (c.st.cap) speech.start()
  }
  async function cam(on = !me.cam) { if (on && !isOwner() && c.rule(c.uid).cam) return toast('The owner turned your camera off', {ic: 'video-off'}); B.cam.disabled = true; await setCam(on); B.cam.disabled = false; store.set('camOn', me.cam); st() }
  async function share() {
    if (c.screen) return c.unshare(); if (!allowed('shareLock', 'screen sharing')) return; if (c.rule(c.uid).share && !isOwner()) return toast('The owner blocked you from sharing')
    if (!navigator.mediaDevices.getDisplayMedia) return toast('Phones can’t share their screen from a browser. Use a computer for that.', {ms: 6000})
    try { await c.share() } catch (e) { if (e.name !== 'NotAllowedError') toast('Screen sharing didn’t start. Try again.', {kind: 'bad'}) }
  }
  const hand = (on = !c.st.hand) => { if (on && !allowed('handLock', 'raising hands')) return; if (on) sfx('hand'); c.update({hand: on ? Date.now() : 0}) }
  const react = e => { if (!allowed('reactLock', 'reactions')) return; c.send('react', e); floatEmoji(e, 'me'); combo(e, 'me') }
  // Three people with the same reaction at about the same time set off a shower of it.
  const burst = new Map(); function combo(e, id) { const now = Date.now(), m = burst.get(e) || new Map(); m.set(id, now); for (const [k, t] of m) if (now - t > 4000) m.delete(k); burst.set(e, m); if (m.size >= 3) { m.clear(); effect('emoji', e) } }
  const letIn = p => isOwner() ? consoleUi?.run(`admit ${p.st.name}`) : c.help('admit', p)
  me.onerror = (k, w) => { toast(problem(k, w), {kind: 'bad', ms: 7000}); if (!over) st() }

  // Be right back: mic and camera off, with a sign in your window. Coming back puts them how they were.
  let before = null
  async function away(on = !c.st.away) {
    if (on === !!c.st.away) return; if (on) { before = {mic: me.mic, cam: me.cam}; if (me.mic) await mic(false, true); if (me.cam) await cam(false); c.update({away: true}); toast('You’re away. Your mic and camera are off.', {ic: 'coffee', ms: 0, action: 'I’m back', run: () => away(false)}) }
    else { c.update({away: false}); const b = before; before = null; if (b?.mic) await mic(true, true); if (b?.cam) await cam(true) }
  }
  // ---- control bar
  const B = {}, btn = (k, ic, label, f, cls = '') => B[k] = el('button.ctl' + cls, {onclick: f, title: label, 'aria-label': label}, iconEl(ic, 22))
  const pop = el('div.pop', {hidden: true}); let popFor = null
  const popup = (from, ...kids) => { if (popFor === from) return closePop(); popFor = from; pop.style.top = ''; pop.replaceChildren(...kids.filter(Boolean)); pop.hidden = false; const r = from.getBoundingClientRect(), w = pop.offsetWidth; pop.style.left = clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8) + 'px'; pop.style.bottom = innerHeight - r.top + 12 + 'px' }
  const closePop = () => { pop.hidden = true; popFor = null }
  listen(document, 'pointerdown', e => { if (popFor && !pop.contains(e.target) && !popFor.contains(e.target)) closePop() })
  const item = (ic, label, f, on) => el('button.item' + (on ? '.on' : ''), {icon: ic, onclick: () => { closePop(); f() }}, label)
  const phone = () => innerWidth < 700
  const funMenu = () => popup(B.fun, item('clapperboard', 'Watch party', () => toggleWatch(), watchOn), item('gamepad-2', 'Games', () => toggleGames(), gameOn), item('pencil', 'Whiteboard', () => toggleBoard(), boardOn), item('footprints', c.hall ? 'Leave hallway mode' : 'Hallway mode', () => setHall(!c.hall), c.hall), el('hr'),
    item('bar-chart-3', 'Polls', () => openTab('polls')), item('music', 'Soundboard', () => openTab('sounds')), item('wand-sparkles', 'Backgrounds and voice', () => openTab('looks')), item('cloud-sun', 'Sky and weather', skyMenu))
  const skyMenu = () => { const on = store.get('sky', true), w = store.get('weather', 'clear'), set = (o, k) => { store.set('sky', o); store.set('weather', k); paintSky(); if (pol().sky) toast('The owner picked the sky for this call. Yours comes back after.') }; popup(B.fun.offsetParent ? B.fun : B.more, ...Object.entries(WEATHER).map(([k, t]) => item({clear: 'sun', rain: 'cloud-sun', snow: 'sparkles', fog: 'eye-off', surprise: 'zap'}[k], t, () => set(true, k), on && w === k)), el('hr'), item('x', 'No sky', () => set(false, w), !on)) }
  const moreMenu = () => popup(B.more,
    phone() ? item('users', 'People', () => openTab('people')) : null, phone() ? item('hand', c.st.hand ? 'Lower hand' : 'Raise hand', () => hand(), !!c.st.hand) : null,
    item('coffee', c.st.away ? 'I’m back' : 'Be right back', () => away(), c.st.away), item('captions', c.st.cap ? 'Stop my captions' : 'Caption what I say', speech.toggle, c.st.cap), item('circle', recorder.on ? 'Stop recording' : 'Record this call', recorder.toggle, recorder.on), item('file-text', 'Download recap', recap), item('bookmark', 'Save this room', () => editRoom(rooms().find(r => r.code === code) || {code, name: pol().title || ''})),
    el('hr'), el('div.seg', {role: 'group', 'aria-label': 'Layout'}, ['auto', 'grid', 'speaker', 'sidebar'].map(l => el('button' + (l === layout ? '.on' : ''), {onclick: () => { layout = l; store.set('layout', l); closePop(); place() }}, l[0].toUpperCase() + l.slice(1)))), el('hr'),
    item('picture-in-picture-2', mini.on ? 'Close mini view' : 'Mini view', () => canMini ? mini.toggle() : popped.open(), mini.on), canMini ? item(store.get('mini', true) ? 'check' : 'x', 'Mini view when I switch tabs', () => { const v = !store.get('mini', true); store.set('mini', v); mini.arm(v); toast(v ? 'The call will follow you when you switch tabs' : 'Mini view won’t open by itself') }) : null, item('maximize', document.fullscreenElement ? 'Exit full screen' : 'Full screen', () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()),
    item(c.deaf ? 'volume-x' : 'volume-2', c.deaf ? 'Hear people again' : 'Silence everyone for me', () => { c.deaf = !c.deaf; c.mix(); render() }, c.deaf),
    item('user-round', 'Edit profile', editProfile), isOwner() ? item('crown', 'Owner panel', () => consoleUi.toggle()) : null, item('settings', 'Settings', settings))
  const settings = () => openSettings(c, {change: render, mini: v => mini.arm(v), theme: () => applyPolicy(pol(), pol()), owner: () => { c.prove(); ownerUi(); render() }, ownerOut})
  bar.append(el('div.grp', {}, btn('mic', 'mic', 'Mute', () => mic()), btn('cam', 'video', 'Camera', () => cam()), btn('share', 'monitor-up', 'Share screen', share), btn('hand', 'hand', 'Raise hand', () => hand()), btn('react', 'smile', 'React', () => popup(B.react, el('div.reacts', {}, REACTIONS.map(e => el('button', {onclick: () => react(e), 'aria-label': 'React ' + e}, e))))), btn('leave', 'phone-off', 'Leave call', () => leave(), '.danger')),
    el('div.grp', {}, btn('floors', 'building-2', 'Floors', () => openTab('floors')), btn('fun', 'gamepad-2', 'Do something together', funMenu), btn('chat', 'message-square', 'Chat', () => openTab('chat')), btn('people', 'users', 'People', () => openTab('people')), btn('more', 'ellipsis', 'More', moreMenu)), pop)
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
    t.n.className = 'tile' + (s.away ? ' away' : '') + (frame ? ' owncolor' : '') + (t.talk ? ' talk' : '') + (L.css || []).filter(k => k in LOOKS).map(k => ' lk-' + k).join('') + (camOn ? '' : ' nocam')
    t.hat.textContent = L.hat || ''; const owner = mine ? isOwner() : p.owner
    const sig = JSON.stringify([name, s.mic, s.hand, owner, L.tag, s.rec, s.status, p?.net, p?.muted, R.mic, pol().spotlight === u, pinned === id, s.away, isHelper(id, p), p?.relay])
    if (sig !== t.sig) { t.sig = sig; t.sill.replaceChildren(...[(!s.mic || R.mic || p?.muted) && iconEl(p?.muted ? 'volume-x' : 'mic-off', 15), owner && el('span.crown', {title: 'Site owner'}, iconEl('crown', 15)), !owner && isHelper(id, p) && el('span.crown', {title: 'Helper'}, iconEl('shield', 15)), nameStyle(el('span.nm', {}, name + (mine ? ' (you)' : '')), prof), L.tag && el('span.tag', {}, L.tag), s.status && el('span.stat', {}, s.status), el('span.gap'), s.rec && el('span.rec', {title: 'Recording'}, iconEl('circle', 13)), pinned === id && iconEl('pin', 14), p?.net === 1 && el('span.weak', {title: 'Weak connection'}, iconEl('signal', 15)), s.hand && el('span.up', {}, '✋')].filter(Boolean)) }
  }
  const isHelper = (id, p) => id === 'me' || p?.me ? c.meHelper() : c.helper(p)
  function screen(id, stream, name) {
    const t = tile(id); if (!t.points) { t.points = true; pointable(t, id) } const v = stream.getVideoTracks()[0]; if (v && t.track !== v) { t.track = v; t.vid.srcObject = new MediaStream([v]); t.vid.play().catch(() => {}) }
    const a = id !== 'me:s' && stream.getAudioTracks()[0], p = a && c.peers.get(id.split(':')[0])
    if (a && t.at !== a) { if (t.aud) t.aud.srcObject = null; else { t.aud = new Audio(); if (!p.smuted) toast(`${nameOf(p)} is sharing with sound`, {ic: 'volume-2', ms: 7000, action: 'Mute it for me', run: () => { p.smuted = true; render() }}) } t.at = a; t.aud.srcObject = new MediaStream([a]); t.aud.play().catch(() => {}) }
    if (t.aud && p) { t.aud.volume = p.svol; t.aud.muted = c.deaf || !!p.smuted || !!c.rule(p.uid).ssound; if (c.sink && t.sink !== c.sink) { t.sink = c.sink; t.aud.setSinkId?.(c.sink).catch(() => {}) } }
    t.n.className = 'tile screen'; const sig = JSON.stringify([name, !!a, p?.smuted, p && c.rule(p.uid).ssound])
    if (t.sig !== sig) { t.sig = sig; t.name = name; t.n.setAttribute('aria-label', name); const off = p && (p.smuted || c.rule(p.uid).ssound); t.sill.replaceChildren(iconEl('monitor-up', 15), el('span.nm', {}, name), el('span.gap'), ...(a ? [el('button.sndbtn' + (off ? '.off' : ''), {icon: off ? 'volume-x' : 'volume-2', iconSize: 15, title: off ? 'Turn this screen’s sound back on, just for you' : 'Mute this screen’s sound, just for you', onclick: e => { e.stopPropagation(); if (c.rule(p.uid).ssound) return toast('The owner muted this screen for everyone'); p.smuted = !p.smuted; render() }}, off ? 'Sound off' : 'Sound on')] : [])) }
  }
  const KEEP = ['board', 'watch', 'game'], isBig = id => !!id && (id.endsWith(':s') || KEEP.includes(id))
  function paint() {
    const list = [], ps = c.all().filter(p => !c.look(p.uid).hidden)
    for (const p of c.all()) if (p.screen && p.st.share && p.screen.getVideoTracks().length) { screen(p.id + ':s', p.screen, `${nameOf(p)}’s screen`); list.push(p.id + ':s') }
    if (c.screen) { screen('me:s', c.screen, 'Your screen'); list.push('me:s') }
    if (boardOn) list.push('board'); if (watchOn) list.push('watch'); if (gameOn) list.push('game')
    if (!c.look(c.uid).hidden || isOwner()) { person('me', null); list.push('me') }
    for (const p of ps) { person(p.id, p); list.push(p.id) }
    for (const [id, t] of tiles) if (!list.includes(id)) { if (t.aud) t.aud.srcObject = null; t.vid && (t.vid.srcObject = null); t.n.remove(); if (!KEEP.includes(id)) tiles.delete(id) }
    order = list; place(); bars(); if (tab === 'people') people(); if (tab === 'floors') floors.paint()
    share1()
    ui.classList.toggle('alone', !ps.length && list.length === 1); alone.hidden = !!c.all().length || boardOn || watchOn || gameOn || !!c.screen || c.moving; const up = c.people().length; $('p', alone).textContent = up ? `${up} ${up === 1 ? 'person is' : 'people are'} on other floors. Open Floors to visit, or send this link to invite more.` : 'Send this link to invite people.'
  }
  let order = []
  const alone = el('div.alone-card', {}, el('h2', {}, 'You’re the only one here'), el('p', {}, 'Send this link to invite people.'), el('div.linkbox', {}, el('span', {}, location.host + location.pathname + '#' + code), el('button.primary', {onclick: copyLink}, 'Copy link')), navigator.share ? el('button', {onclick: () => navigator.share({title: `Join my ${NAME} call`, url: location.href}).catch(() => {})}, 'Share') : null); $('.stage-wrap', ui).append(alone)

  let last3 = ''
  function focusId() {
    const mode = pol().layout || layout, byUid = u => u === c.uid ? 'me' : c.all().find(p => p.uid === u)?.id
    if (pinned && order.includes(pinned)) return pinned
    const s = pol().spotlight && byUid(pol().spotlight); if (s && order.includes(s)) return s
    if (mode === 'grid') return null
    const show = (last3 && order.includes(last3) && last3) || order.find(i => i.endsWith(':s') && i !== 'me:s') || KEEP.find(k => order.includes(k)) || order.find(i => i === 'me:s'); if (show) return show
    if (mode === 'auto') return null
    return order.includes(speaker) ? speaker : order.find(i => i !== 'me') || order[0]
  }
  function place() {
    if (over) return; const W = stage.clientWidth, H = stage.clientHeight; if (!W || !H) return
    const G = W < 600 ? 8 : 14, S = 30, mode = pol().layout || layout, f = order.length > 1 ? focusId() : null
    const put = (id, x, y, w, h) => { const n = tiles.get(id)?.n; if (!n) return; if (id === 'game') setTimeout(games.fit, 340); n.hidden = false; n.style.left = x + 'px'; n.style.top = y + 'px'; n.style.width = w + 'px'; n.style.height = h + 'px'; n.classList.toggle('small', w < 190); if (id === 'board') setTimeout(board.fit, 260), board.fit() }
    const grid = (ids, X, Y, W, H, ratio = 16 / 9) => {
      let best = {a: 0}; const n = ids.length
      for (let k = 1; k <= n; k++) { const r = Math.ceil(n / k); let w = (W - G * (k - 1)) / k, h = (H - G * (r - 1)) / r; const hh = w / ratio + S; if (hh < h) h = Math.min(h, W < 600 ? w * 1.15 + S : hh); else w = Math.max(Math.min(w, (h - S) * ratio), 0); if (w * (h - S) > best.a) best = {a: w * (h - S), k, r, w, h} }
      const {k, r, w, h} = best; if (!k) return; const top = Y + (H - r * h - (r - 1) * G) / 2
      ids.forEach((id, i) => { const row = Math.floor(i / k), inRow = row === r - 1 ? n - k * (r - 1) : k; put(id, X + (W - inRow * w - (inRow - 1) * G) / 2 + (i % k) * (w + G), top + row * (h + G), w, h) })
    }
    const P = 8, walking = hall.now(); stage.classList.toggle('hall', walking); hall.mix(walking); if (walking) return hall.layout(put, W, H)
    if (!f) return grid(order, P, P, W - 2 * P, H - 2 * P)
    let rest = order.filter(i => i !== f); const tall = W < H * 1.05, big = isBig(f)
    if (mode === 'speaker' && !big) { rest.filter(i => i !== 'me').forEach(i => tiles.get(i).n.hidden = true); rest = rest.filter(i => i === 'me') }
    const cell = tall ? 112 : clamp(W * .19, 150, 250), max = Math.max(1, Math.floor(((tall ? W : H) - 2 * P + G) / ((tall ? cell : cell / (16 / 9) + S) + G)))
    if (rest.length > max) { const rank = i => i === speaker ? 9 : i === 'me' ? 5 : c.peers.get(i)?.level || 0; const keep = new Set([...rest].sort((a, b) => rank(b) - rank(a)).slice(0, max)); rest.forEach(i => keep.has(i) || (tiles.get(i).n.hidden = true)); rest = rest.filter(i => keep.has(i)) }
    const strip = rest.length ? cell + G : 0
    if (tall) { const sh = rest.length ? 112 + G : 0; KEEP.includes(f) && f !== 'board' ? put(f, P, P, W - 2 * P, H - 2 * P - sh) : grid([f], P, P, W - 2 * P, H - 2 * P - sh); const tw = rest.length * cell + (rest.length - 1) * G; rest.forEach((id, i) => put(id, (W - tw) / 2 + i * (cell + G), H - P - 112, cell, 112)) }
    else { KEEP.includes(f) && f !== 'board' ? put(f, P, P, W - 2 * P - strip, H - 2 * P) : grid([f], P, P, W - 2 * P - strip, H - 2 * P); const ch = cell / (16 / 9) + S, th = rest.length * ch + (rest.length - 1) * G; rest.forEach((id, i) => put(id, W - P - cell, (H - th) / 2 + i * (ch + G), cell, ch)) }
  }
  const ro = new ResizeObserver(() => { stage.classList.add('snap'); place(); requestAnimationFrame(() => stage.classList.remove('snap')) }); ro.observe(stage); clean.push(() => ro.disconnect())

  function bars() {
    setBtn(B.mic, me.mic ? 'mic' : 'mic-off', me.mic ? 'Mute (M)' : 'Unmute (M)', me.mic ? '' : 'off'); setBtn(B.cam, me.cam ? 'video' : 'video-off', me.cam ? 'Turn camera off (V)' : 'Turn camera on (V)', me.cam ? '' : 'off')
    setBtn(B.share, c.screen ? 'monitor-x' : 'monitor-up', c.screen ? 'Stop sharing' : 'Share screen', c.screen ? 'on' : ''); setBtn(B.hand, 'hand', c.st.hand ? 'Lower hand (H)' : 'Raise hand (H)', c.st.hand ? 'on' : '')
    B.chat.classList.toggle('on', tab === 'chat'); B.people.classList.toggle('on', tab === 'people'); badge(B.people, c.all().length + 1); badge(B.chat, unread)
    B.floors.classList.toggle('on', tab === 'floors'); B.fun.classList.toggle('on', !!(boardOn || watchOn || gameOn || c.hall)); badge(B.floors, c.people().length - c.all().length)
    const fl = c.st.floor || 0; tTitle.textContent = pol().title || rooms().find(r => r.code === code)?.name || code; tFloor.hidden = !fl; tFloor.textContent = floors.label(fl)
    const f = []; if (pol().locked) f.push(['lock', 'Room is locked']); if (pol().knock) f.push(['door-open', 'New people wait to be let in']); if (c.shut(c.st.floor || 0)) f.push(['door-closed', 'The door to this floor is closed']); if (pol().solo?.length) f.push(['volume-2', 'Only some people can be heard']); if (c.st.rec || c.all().some(p => p.st.rec)) f.push(['circle', 'This call is being recorded'])
    if (tFlags.dataset.s !== (tFlags.dataset.s = JSON.stringify(f))) tFlags.replaceChildren(...f.map(([i, t]) => el('span' + (i === 'circle' ? '.rec' : ''), {title: t}, iconEl(i, 15))))
  }

  function tileMenu(id, from) {
    const base = id.split(':')[0], p = c.peers.get(base), mine = base === 'me', t = tiles.get(id)
    const kids = [item(pinned === id ? 'pin-off' : 'pin', pinned === id ? 'Unpin for me' : 'Pin for me', () => { pinned = pinned === id ? null : id; render() }), t?.vid && !t.vid.hidden ? item('picture-in-picture-2', 'Pop out', () => t.vid.requestPictureInPicture?.().catch(() => {})) : null, id.endsWith(':s') ? item('maximize', 'Full screen', () => t.n.requestFullscreen?.()) : null]
    const scr = id.endsWith(':s')
    if (p && scr) { if (p.screen?.getAudioTracks().length) kids.push(el('label.vol', {}, iconEl('volume-2', 18), el('input', {type: 'range', min: 0, max: 100, value: p.svol * 100, 'aria-label': 'Screen volume', oninput: e => { p.svol = e.target.value / 100; if (p.svol) p.smuted = false; render() }})), item(p.smuted ? 'volume-2' : 'volume-x', p.smuted ? 'Hear this screen again' : 'Mute this screen for me', () => { p.smuted = !p.smuted; render() })) }
    else kids.push(mine && !scr ? item('user-round', 'Edit profile', editProfile) : p ? item('user-round', 'View profile', () => showCard(profFor(p.id, p), nameOf(p), p.uid, p.st.status)) : null)
    if (p && !scr) kids.push(el('label.vol', {}, iconEl('volume-2', 18), el('input', {type: 'range', min: 0, max: 100, value: p.vol * 100, 'aria-label': 'Volume', oninput: e => { p.vol = e.target.value / 100; c.mix() }})), item(p.muted ? 'volume-2' : 'volume-x', p.muted ? 'Hear them again' : 'Mute for me', () => { p.muted = !p.muted; c.mix(); render() }), item('send', 'Private message', () => { dmTo = p.id; openTab('chat', true) }), item('user-x', 'Block', () => block(p)))
    if (p && !scr && !isOwner() && c.meHelper() && !p.owner) kids.push(el('hr'), item('mic-off', 'Mute', () => { c.help('mic', p); toast(`Muted ${nameOf(p)}`) }), p.st.hand ? item('hand', 'Lower their hand', () => c.help('hand', p)) : null)
    if (isOwner()) kids.push(el('hr'), item('crown', 'Owner commands', () => consoleUi.target(mine ? c.self : p.id)), ...(p ? [item('mic-off', 'Mute', () => consoleUi.run(`mute @${p.id}`)), item('shield', c.helper(p) ? 'Stop being a helper' : 'Make helper', () => consoleUi.run(`${c.helper(p) ? 'unhelper' : 'helper'} @${p.id}`)), item('user-x', 'Remove from call', () => consoleUi.run(`kick @${p.id}`))] : []))
    popup(from, ...kids.filter(Boolean)); const r = from.getBoundingClientRect(); pop.style.bottom = 'auto'; pop.style.top = clamp(r.bottom + 6, 8, innerHeight - pop.offsetHeight - 8) + 'px'
  }
  function block(p) { p.blocked = true; store.set('blocked', [...store.get('blocked', []), p.uid]); const n = nameOf(p); c.access(); toast(`You blocked ${n}. You can’t see or hear each other.`, {ms: 9000, action: 'Undo', run: () => { p.blocked = false; store.set('blocked', store.get('blocked', []).filter(u => u !== p.uid)); c.access() }}) }

  // ---- side panel
  const TITLES = {chat: 'Chat', people: 'People', polls: 'Polls', sounds: 'Soundboard', looks: 'Backgrounds and voice', floors: 'Floors'}, sideBody = el('div.side-body'), sideHead = el('h2')
  side.append(el('div.side-head', {}, sideHead, el('button.quiet', {icon: 'x', 'aria-label': 'Close panel', onclick: () => openTab(null)})), sideBody)
  function openTab(t, force) { tab = t && (force || t !== tab) ? t : null; side.hidden = !tab; ui.classList.toggle('has-side', !!tab); if (tab) { sideHead.textContent = TITLES[tab]; sideBody.className = 'side-body ' + tab; ({chat: chatView, people, polls: pollView, sounds: soundView, looks: looksView, floors: () => { sideBody.replaceChildren(floors.body); floors.paint(true) }})[tab]() } render() }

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
    const sig = JSON.stringify([rows.map(p => [p.id, p.st, p.owner, p.net, p.muted, c.look(p.uid), profs.get(p.uid)?.k]), wait.map(p => p.id), isOwner(), pol().helpers]); if (sideBody.sig === sig && rows.every((p, i) => profFor(p.id, p) === seenProf[i]) && sideBody.classList.contains('people') && sideBody.children.length) return; sideBody.sig = sig; seenProf = rows.map(p => profFor(p.id, p))
    const nm = el('input', {value: myName, maxLength: 32, 'aria-label': 'Your name', onchange: () => { const v = nm.value.trim(); nm.value = v ? setName(v) : myName }}), stt = el('input', {value: c.st.status || '', maxLength: 40, placeholder: 'Set a status, like “back in 5”', 'aria-label': 'Status', onchange: () => c.update({status: stt.value.trim()})})
    sideBody.replaceChildren(el('div.mebox', {}, nm, stt, el('button', {icon: 'user-round', onclick: editProfile}, 'Edit profile')), ...(wait.length ? [el('h3', {}, 'Waiting to join'), ...wait.map(p => el('div.per', {}, el('span.nm', {}, p.st.name), isOwner() || c.meHelper() ? el('button', {onclick: () => letIn(p)}, 'Let in') : null))] : []),
      el('div.plist', {}, rows.map(p => { const mine = p.me, b = el('button.quiet', {icon: 'ellipsis', 'aria-label': 'Options', onclick: () => tileMenu(p.id, b)}); return el('div.per', {}, el('button.avbtn', {title: 'View profile', 'aria-label': `View profile of ${mine ? myShown() : nameOf(p)}`, onclick: () => showCard(profFor(p.id, p), mine ? myShown() : nameOf(p), p.uid, p.st.status)}, avatar(profFor(p.id, p), mine ? myShown() : nameOf(p), p.uid)), el('span.nm', {}, nameStyle(el('span', {}, (mine ? myShown() : nameOf(p)) + (mine ? ' (you)' : '')), profFor(p.id, p)), p.st.status ? el('small', {}, p.st.status) : null), (mine ? isOwner() : p.owner) ? el('span.crown', {title: 'Site owner'}, iconEl('crown', 16)) : isHelper(p.id, p) ? el('span.crown', {title: 'Helper'}, iconEl('shield', 16)) : null, p.st.hand ? '✋' : null, el('span.dim', {}, iconEl(p.st.mic ? 'mic' : 'mic-off', 16)), b) })),
      el('button', {icon: 'link', onclick: copyLink}, 'Copy link'))
  }

  const {polls, newPoll, getPoll, endPoll, view: pollView, refresh: pollView2} = makePolls({c, body: sideBody, tab: () => tab, openTab, allowed, myShown})

  // soundboard, looks
  let lastSound = 0
  const whoPlayed = (p, n) => floatEmoji(BOARD.find(b => b[0] === n)?.[1] || '🔊', p.id)
  const soundView = () => sideBody.replaceChildren(el('div.board-snd', {}, BOARD.map(([n, e, t]) => el('button', {onclick: () => { if (!allowed('soundLock', 'the soundboard')) return; if (Date.now() - lastSound < 900) return; lastSound = Date.now(); play(n); c.send('snd', n); floatEmoji(e, 'me') }}, el('span', {}, e), t))), el('p.hint', {}, 'Everyone in the call hears these.'), toggle('Mute other people’s sounds for me', store.get('boardMute', false), v => store.set('boardMute', v)), select('Background sound, just for you', [['', 'None'], ['rain', 'Rain'], ['ocean', 'Ocean'], ['wind', 'Wind'], ['fire', 'Fireplace'], ['space', 'Space'], ['lofi', 'Slow chords']], myAmb, v => { myAmb = v; ambience(pol().ambience || v) }))
  let myAmb = ''
  const looksView = makeLooks({body: sideBody, render})
  // whiteboard
  function toggleBoard(on = !boardOn) {
    boardOn = on; if (on) last3 = 'board'; if (on && !tiles.has('board')) {
      const cs = ['#1d3a44', '#d4574e', '#e58a3c', '#4f8a57', '#3f7fb5', '#8a5fb0'], tools = el('div.tools'); const pt = () => tools.replaceChildren(...cs.map(k => el('button.sw' + (!board.tool.e && board.tool.c === k ? '.on' : ''), {style: `--c:${k}`, 'aria-label': 'Pen colour', onclick: () => { board.tool.c = k; board.tool.e = false; pt() }})), ...[3, 7, 14].map(w => el('button.wd' + (board.tool.w === w ? '.on' : ''), {'aria-label': 'Pen size ' + w, onclick: () => { board.tool.w = w; pt() }}, el('i', {style: `width:${w + 3}px;height:${w + 3}px`}))), el('button' + (board.tool.e ? '.on' : ''), {icon: 'eraser', title: 'Eraser', 'aria-label': 'Eraser', onclick: () => { board.tool.e = !board.tool.e; pt() }}), el('button', {icon: 'undo-2', title: 'Undo', 'aria-label': 'Undo', onclick: board.undo}), el('button', {icon: 'trash-2', title: 'Clear', 'aria-label': 'Clear board', onclick: () => allowed('boardLock', 'drawing') && board.clear()}), el('button', {icon: 'download', title: 'Save picture', 'aria-label': 'Save picture', onclick: board.save}))
      pt(); tiles.set('board', {n: el('div.tile.wb', {}, el('div.pane', {}, board.cv), tools)})
    }
    if (on) stage.append(tiles.get('board').n); render()
  }

  // ---- watch party and games
  const here = () => [c.self, ...c.all().map(p => p.id)].filter(Boolean), who = id => id === c.self ? myShown() : c.peers.has(id) ? nameOf(c.peers.get(id)) : ''
  let watchOn = false, gameOn = false
  const watch = makeWatch({send: (d, to) => c.send('wt', d, to), me: () => c.self, here, name: who, can: q => !pol().watchLock || isOwner() || (q || toast('The owner turned off changing the video'), false), toast, opened(n) { if (!watchOn) { toggleWatch(true); toast(`${n} started a watch party`, {ic: 'clapperboard'}) } }})
  const games = makeGames({send: (d, to) => c.send('gm', d, to), me: () => c.self, here, name: who, can: () => allowed('gameLock', 'games'), toast, results: t => gameLog.push([Date.now(), t]), opened(n, g) { if (!gameOn) { toggleGames(true); if (n) toast(`${n} started ${g}`, {ic: 'gamepad-2'}) } }})
  const shutBtn = (label, f) => el('button.tile-menu.shut', {title: label, 'aria-label': label, onclick: f}, iconEl('chevron-down', 18))
  watch.node.append(shutBtn('Hide the watch party for me', () => toggleWatch(false))); games.node.append(shutBtn('Hide the game for me', () => toggleGames(false)))
  function toggleWatch(on = !watchOn) { watchOn = on; tiles.set('watch', {n: watch.node, name: 'Watch party'}); if (on) { last3 = 'watch'; stage.append(watch.node); watch.show() } else watch.hide(); render() }
  function toggleGames(on = !gameOn) { gameOn = on; tiles.set('game', {n: games.node, name: 'Game'}); if (on) { last3 = 'game'; stage.append(games.node); games.repaint() } render() }
  every(250, () => { games.tick() }); every(500, () => watch.tick())

  // ---- floors
  const floors = makeFloors({c, name: nameOf, prof: p => profFor(p.id, p), myName: myShown, myProf: () => profFor('me'), can: () => allowed('floorLock', 'changing floors'), hall: (on, p) => setHall(on, p),
    before() { boards.set(c.st.floor || 0, board.snap()); if (c.st.away) c.update({away: false}) },
    after(f) { board.op({op: 'clear'}); polls.clear(); pollView2(); watch.clear(); games.clear(); if (watchOn) toggleWatch(false); if (gameOn) toggleGames(false); if (boardOn) toggleBoard(false); setHall(false, null, true); caps.forEach(x => x.n.remove()); caps.clear(); pinned = null; sys(`You’re on ${floors.label(f)}`); if (!c.all().length && boards.has(f)) board.op(boards.get(f)); render() }})

  const hall = makeHall({c, stage, tiles, nameOf, isBig, order: () => order, place, render, listen}), setHall = hall.set
  const {pointable, showPing} = makePointer({tiles, send: d => c.send('ping', d), self: () => c.self, uid: () => c.uid, name: nameOf})

  // ---- recap
  function recap() {
    const people = log.reduce((m, [p, a, b]) => { const n = p.st.name || 'Guest', o = m.get(p.id); if (o) o.b = b; else m.set(p.id, {name: n, a, b}); return m }, new Map()), left = [...boards].filter(([f]) => f !== (c.st.floor || 0)).map(([, s]) => s).concat(board.snap()).filter(s => s.s.length)
    download(buildRecap({title: pol().title || rooms().find(r => r.code === code)?.name || `Call ${code}`, start: c.start, people: [{name: myShown(), a: c.start}, ...people.values()], talk: [...talk.values()].sort((a, b) => b[1] - a[1]), polls: [...polls.values()].map(p => ({q: p.q, o: p.o.map((o, i) => [o, Object.values(p.votes).filter(v => v === i).length])})), games: gameLog, boards: left.map(boardPic), said, chat: msgs.filter(m => !m.sys && !m.dm).map(m => [m.t, m.name, m.text ?? `sent a file: ${m.file.name}`])}), `recap-${code}.html`); toast('Recap saved to your downloads', {ic: 'file-text'})
  }
  // ---- captions, recording, pop-out
  const speech = makeCaptions({c, over: () => over, show: (t, fin) => showCaption('me', myShown(), t, fin)}), recorder = makeRecorder({c, stage, tiles, board, code, order: () => order})
  const sharing = p => p.screen && p.st.share && p.screen.getVideoTracks().length > 0, popped = makePopOut({c, ui, every, sharing, speaker: () => speaker})
  function showCaption(id, name, t, fin) { if (fin && said.length < 5000) said.push([Date.now(), name, t]); let x = caps.get(id); if (!x) { x = {n: el('p', {}, el('b', {}, name), el('span'))}; caps.set(id, x); capBox.append(x.n) } $('span', x.n).textContent = ' ' + t.slice(-180); clearTimeout(x.t); x.t = setTimeout(() => { x.n.remove(); caps.delete(id) }, fin ? 4500 : 7000) }

  // ---- mini view
  let had = new Set(); function share1() { const now = new Set(c.all().filter(sharing).map(p => p.id)); for (const id of now) if (!had.has(id)) { shares.push(id); if (last3) { last3 = ''; place() } if (mini.on) { mini.say(`${nameOf(c.peers.get(id))} is sharing their screen`); mini.paint() } } shares = shares.filter(i => now.has(i)); had = now }
  let shares = []
  const mini = makeMini({act: {mic: () => mic(), cam: () => cam(), hand: () => hand(), leave: () => leave()}, state: () => ({mic: me.mic, cam: me.cam, hand: c.st.hand}), closed: () => { if (!over) render() },
    list() {
      const out = [], one = (id, p) => { const mine = id === 'me', s = mine ? c.st : p.st, u = mine ? c.uid : p.uid, on = s.cam && !c.rule(u).cam && !(p && c.st.saver); return {id, uid: u, hue: hue(u || id), name: mine ? 'You' : nameOf(p), track: on ? (mine ? me.camTrack : p.cam?.getVideoTracks()[0]) || null : null, talk: tiles.get(id)?.talk, prof: profFor(id, p), mirror: mine && me.mirror} }
      for (const p of c.all().filter(sharing).sort((a, b) => shares.indexOf(b.id) - shares.indexOf(a.id))) out.push({id: p.id + ':s', uid: p.uid, hue: 200, name: `${nameOf(p)}’s screen`, track: p.screen.getVideoTracks()[0], prof: PLAIN, screen: true})
      // Your own screen too, unless it's the whole display: then the mini view would film itself.
      if (c.screen && c.screen.getVideoTracks()[0]?.getSettings().displaySurface !== 'monitor') out.push({id: 'me:s', uid: c.uid, hue: 200, name: 'Your screen', track: c.screen.getVideoTracks()[0], prof: PLAIN, screen: true})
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
      case 'floor': if (Number.isInteger(a.f)) floors.go(clamp(a.f, 0, 5), p ? 'The owner moved you here' : ''); break
      case 'hall': setHall(!!a.on, null, true); toast(a.on ? 'Hallway mode is on. Drag your window: closer people sound louder.' : 'Hallway mode is off', {ic: 'footprints', ms: 6000}); break
      case 'rps': { const e = pick(['✊', '✋', '✌️']); c.send('react', e); floatEmoji(e, 'me'); break }
    }
  }
  function applyPolicy(p, old) {
    setTheme(p.theme || roomTheme(code) || store.get('theme', 'dusk'), p.accent); paintSky(); banner.hidden = !p.banner; banner.textContent = p.banner || ''; ui.classList.toggle('disco', !!p.disco); ambience(p.ambience || myAmb); c.tune()
    if (!isOwner()) { const r = c.rule(c.uid); if ((r.mic || p.micLock) && me.mic) { mic(false, true); toast('The owner muted you', {ic: 'mic-off'}) } if (r.cam && me.cam) { cam(false); toast('The owner turned your camera off', {ic: 'video-off'}) } if ((r.share || p.shareLock) && c.screen) c.unshare(); if (p.handLock && c.st.hand) c.update({hand: 0}) }
    if (p.timer !== old.timer) timerDone = !p.timer || p.timer < Date.now(); if (tab === 'chat' && (p.pinned !== old.pinned || p.chatLock !== old.chatLock)) chatView(); if (tab === 'people') sideBody.sig = ''; consoleUi?.paint(); floors.paint(); if (!isOwner() && c.meHelper() !== amHelper) { amHelper = c.meHelper(); toast(amHelper ? 'The owner made you a helper for this call. You can mute people, lower hands and let people in.' : 'You’re no longer a helper', {ic: 'shield', ms: 9000}) } render()
  }
  let amHelper = false
  let timerDone = true
  function gateFor(s) {
    if (over) return; if (s === 'banned') return leave('You can’t join this call')
    gate.hidden = s === 'in'; if (s === 'waiting' && !gate.childElementCount) gate.append(el('h1', {}, 'Waiting to be let in'), el('p', {}, 'The owner will see that you’re here.'), el('button.big', {onclick: () => leave()}, 'Leave'))
  }

  // ---- owner panel
  const hooks = {myName: myShown, nameOf, leave: () => leave(), lastMessages: n => msgs.filter(m => !m.sys).slice(-n).map(m => m.id), newPoll, endPoll: () => endPoll(), watch: t => { toggleWatch(true); watch.start(t) }, endWatch: () => watch.stop(), game: k => { games.start(k) }, endGame: () => games.stop(), floorName: f => floors.label(f), copyLink, attendance: () => 'name,joined,left\n' + log.map(([p, a, b]) => [`"${(p.st.name || 'Guest').replace(/"/g, '""').replace(/^[=+\-@]/, "'$&")}"`, new Date(a).toISOString(), b ? new Date(b).toISOString() : ''].join(',')).join('\n'), ownerOut}
  async function ownerOut() { await removeOwner(); consoleUi?.remove(); consoleUi = null; toast('Owner key removed from this device. Rejoin to drop the badge.'); render() }
  function ownerUi() { if (isOwner() && !consoleUi) { consoleUi = makeConsole({c, ui: hooks}); document.body.append(consoleUi.node) } }
  ownerUi(); if (isOwner() && innerWidth > 1000) consoleUi.toggle(true)

  // ---- clocks, levels, keys
  let loud = null, loudAt = 0, hush = 0, hushAt = 0
  every(110, () => {
    c.levels(); let top = null, best = .07; const lv = (id, v) => { const t = tiles.get(id); if (!t) return; const on = v > .06; if (on !== t.talk) { t.talk = on; t.n.classList.toggle('talk', on) } t.n.style.setProperty('--lvl', v.toFixed(2)) }
    lv('me', me.mic ? micLevel() : 0); for (const p of c.all()) { lv(p.id, p.level); if (p.level > best) { best = p.level; top = p.id } }
    if (top && top !== speaker) { if (loud !== top) { loud = top; loudAt = Date.now() } else if (Date.now() - loudAt > 700) { speaker = top; if (focusId() === top) place() } } else loud = null
    const talked = (u, n, v) => { if (v <= .06) return; const t = talk.get(u) || [n, 0]; t[0] = n; t[1] += 110; talk.set(u, t) }; talked(c.uid, myShown(), me.mic ? micLevel() : 0); for (const p of c.all()) talked(p.uid, nameOf(p), p.level)
    if (pol().priority) c.mix()
    if (!me.mic && hasMic() && micLevel() > .15) { if (++hush > 6 && Date.now() - hushAt > 45000 && store.get('mutedTip', true)) { hushAt = Date.now(); hush = 0; toast('You’re talking, but you’re muted', {ic: 'mic-off', action: 'Unmute', run: () => mic(true)}) } } else hush = Math.max(0, hush - .5)
  })
  every(1000, () => { tClock.textContent = dur((Date.now() - c.start) / 1000); const t = pol().timer, sw = pol().sw; tTimer.hidden = !t && !sw; if (!t && sw) { tTimer.classList.remove('low'); tTimer.textContent = dur((Date.now() - sw) / 1000) } if (t) { const r = (t - Date.now()) / 1000; tTimer.textContent = r > 0 ? dur(r + .9) : 'Time’s up'; tTimer.classList.toggle('low', r < 11); if (r <= 0 && !timerDone) { timerDone = true; play('gong') } } paintTyping(); if (isOwner() && pol().maxp && !pol().locked && c.all().length + 1 >= pol().maxp) consoleUi?.run('lock') })
  every(4000, () => c.stats().then(render)); listen(document, 'visibilitychange', render)
  const inField = e => e.target.closest?.('input,textarea,select,dialog,[contenteditable]')
  listen(window, 'keydown', e => {
    if (e.key === 'Escape') { closePop(); return } if (inField(e) || e.metaKey || e.altKey || e.ctrlKey || e.repeat) { if (e.code === 'Space' && !inField(e) && held) e.preventDefault(); return }
    if (e.code === 'Space' && !e.target.closest?.('button')) { e.preventDefault(); if (!me.mic) { held = true; mic(true, true) } return }
    if (hall.now() && e.key.startsWith('Arrow')) { e.preventDefault(); return hall.nudge(e.key) }
    const f = {m: () => mic(), v: () => cam(), h: () => hand(), c: () => openTab('chat'), p: () => openTab('people'), b: () => toggleBoard(), g: () => toggleGames(), w: () => toggleWatch(), f: () => openTab('floors'), l: () => away(), '/': () => isOwner() && consoleUi.toggle(true, true)}[e.key.toLowerCase()]; if (f) { e.preventDefault(); f() }
  })
  listen(window, 'keyup', e => { if (e.code === 'Space' && held) { held = false; mic(false, true) } }); listen(window, 'pagehide', () => { c.room.leave().catch(() => {}) })
  listen(document, 'visibilitychange', () => { if (!document.hidden) { audio(); c.peers.forEach(p => p.audio?.paused && p.audio.play().catch(() => {})) } })
  let wake; const awake = () => navigator.wakeLock?.request('screen').then(w => wake = w).catch(() => {}); awake(); listen(document, 'visibilitychange', () => document.hidden || awake())

  async function close() { if (over) return; over = true; recorder.stop(); speech.stop(); watch.clear(); popped.close(); mini.remove(); document.querySelectorAll('dialog.profile,dialog.pcard').forEach(n => n.close()); clean.forEach(f => f()); ambience(''); clearEffects(); clearInterval(cdT); document.querySelectorAll('.over,.float').forEach(n => n.remove()); consoleUi?.remove(); wake?.release?.(); me.onerror = null; await Promise.race([c.leave(), new Promise(r => setTimeout(r, 1500))]) }
  async function leave(why = '', again) { if (over) return; sfx('leave'); await close(); left(why, again) }
  st(); openTab(null); paint(); applyPolicy(pol(), pol())
  return {close, call: c}
}
