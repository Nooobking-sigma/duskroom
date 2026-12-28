// The call screen.
import {COMFORTABLE_SIZE, NAME} from '#config'
import {$, el, iconEl, store, toast, dur, hue, str, copy, download, clamp, pick} from '#util'
import {me, setMic, setCam, hasMic, micLevel} from '#media'
import {myProfile, openProfile, showCard, dress, avatar, nameStyle, PLAIN} from '#profile'
import {makeMini, canMini} from '#mini'
import {play, audio, ambience, BOARD, SOUND_NAMES} from '#sounds'
import {effect, clearEffects} from '#fx'
import {makeCall} from '#call'
import {makeBoard, boardTile} from '#board'
import {isOwner, removeOwner} from '#key'
import {openSettings, problem, select, toggle} from '#settings'
import {setTheme} from '#app'
import {makeChat, REACTIONS} from '#chat'
import {makeTogether} from '#together'
import {openPalette, openInvite, openKeys, makeRing, makePanels, makeMover, makeTips, zoomable} from '#tools'
import {makeConsole} from '#console'
import {LOOKS, THEMES} from '#owner'
import {makeRecorder, makePopOut, makePointer, makeCaptions, makeLooks, makePolls, makeHall, boardPic} from '#extras'
import {makeFloors, FLOORS} from '#floors'
import {makeWatch} from '#watch'
import {makeGames} from '#games'
import {makeSky, WEATHER, WEATHER_ICONS} from '#sky'
import {buildRecap} from '#recap'
import {editRoom, rooms, roomTheme} from '#saved'

let hushed = false
const sfx = n => !hushed && store.get('sfx', true) && play(n)

export function startRoom(root, code, myName, left) {
  hushed = store.get('dnd', false)
  let over = false, tab = null, layout = store.get('layout', 'auto'), pinned = null, speaker = null, boardOn = false, consoleUi = null, held = false, clean = [], mine = [], floatOn = store.get('float', false), corner = store.get('corner', 'br'), glideTill = 0
  const log = [], tiles = new Map(), caps = new Map(), said = [], gameLog = [], talk = new Map(), boards = new Map()
  const pol = () => c.policy
  const every = (ms, f) => { const t = setInterval(f, ms); clean.push(() => clearInterval(t)) }
  const listen = (t, e, f, o) => { t.addEventListener(e, f, o); clean.push(() => t.removeEventListener(e, f, o)) }

  // ---- skeleton
  const stage = el('div.stage', {'aria-label': 'People in the call'}), side = el('aside.side', {hidden: true}), banner = el('div.banner', {hidden: true}), capBox = el('div.caps', {'aria-live': 'polite'}), bar = el('div.bar', {role: 'toolbar', 'aria-label': 'Call controls'})
  const tTitle = el('b'), tFloor = el('button.flbtn', {hidden: true, title: 'Floors', onclick: () => openTab('floors')}), tClock = el('span'), tTimer = el('span.timer', {hidden: true}), tFocus = el('button.flbtn.fchip', {hidden: true, 'data-tip': 'Focus timer', onclick: () => openTab('focus')}), tFlags = el('span.flags'), topbar = el('div.top', {}, el('div.top-l', {}, tTitle, tFloor, tClock, tTimer, tFocus, tFlags), el('div.top-r', {}, el('button.quiet', {icon: 'search', 'data-tip': 'Search everything (Ctrl K)', 'aria-label': 'Search everything', onclick: () => palette()}), el('button.quiet', {icon: 'user-plus', 'aria-label': 'Invite people', onclick: () => invite()}, el('span', {}, 'Invite'))))
  const gate = el('div.gate', {hidden: true})
  const ui = el('div.call', {}, topbar, banner, el('div.mid', {}, el('div.stage-wrap', {}, stage, capBox), side), bar, gate); root.replaceChildren(ui)
  const hideTip = makeTips(ui), ring = makeRing(ui); clean.push(hideTip)
  const sky = makeSky(ui); clean.push(sky.remove)
  const paintSky = () => { const w = pol().sky; sky.set(w ? w !== 'off' : store.get('sky', true), w || store.get('weather', 'clear')) }

  const c = makeCall(code, {
    join(p) { p.unknock?.(); log.push([p, Date.now()]); if (p.st.name) hello(p); render() },
    leave(p, soft) { const l = log.findLast(x => x[0] === p); if (l) l[2] = Date.now(); if (p.greeted) { p.greeted = false; const moved = soft && p.inn && (p.st.floor || 0) !== (c.st.floor || 0); if (!c.moving) { sfx('leave'); sys(moved ? `${nameOf(p)} went to ${floors.label(p.st.floor || 0)}` : `${nameOf(p)} left`) } } if (pinned?.startsWith(p.id)) pinned = null; render() },
    state(p, was) { if (p.linked && !p.greeted) hello(p); if (p.linked && p.st.hand && !was.hand) { sfx('hand'); if (!hushed) toast(`${nameOf(p)} raised a hand`, {ic: 'hand'}) } if (p.st.rec && !was.rec) toast(`${nameOf(p)} is recording this call`, {ic: 'circle', kind: 'bad'}); if (c.waiting().includes(p) && !p.knocked && (isOwner() || c.meHelper())) { p.knocked = true; sfx('knock'); p.unknock = toast(`${p.st.name} is waiting to join`, {ms: 15000, action: 'Let in', run: () => letIn(p)}) } },
    owner(p) { sys(`${nameOf(p)} is the site owner`) },
    standing(s) { gateFor(s) }, change: () => render(), needClick: () => { if (!needed) { needed = true; toast('Your browser paused the sound', {ms: 0, action: 'Turn on sound', run: () => { audio(); c.peers.forEach(p => p.audio?.play()) }}) } },
    trouble() { const now = Date.now(); if (now - (trouble || 0) > 300000) { trouble = now; toast('Someone is trying to connect, but a network is blocking the direct connection. Switching Wi-Fi or using mobile data usually fixes it.', {ms: 9000, kind: 'bad'}) } },
    catchup(give) { const s = board.snap(); if (s.s.length) give(['brd', s]); for (const p of polls.values()) give(['poll', {op: 'new', ...p, votes: undefined, all: p.votes}]); const w = watch.snap(), g = games.snap(); if (w) give(['wt', w]); if (g) give(['gm', g]); if (c.hall) give(['flr', {op: 'hall', on: true}]); for (const d of fun.snap()) give(['fun', d]) },
    fun: (d, p) => fun.receive(d, p),
    floor: (d, p) => floors.receive(d, p), watch: (d, p) => watch.receive(d, p), game: (d, p) => games.receive(d, p, !pol().gameLock || p.owner), moved: p => { if (c.hall) place() }, ping: (d, p) => showPing(d, p),
    helped(op, p) { const n = nameOf(p); if (op === 'mic' && me.mic) { mic(false, true); toast(`${n} muted you`, {ic: 'mic-off'}) } if (op === 'hand' && c.st.hand) c.update({hand: 0}) },
    policy: applyPolicy, command, chat: (m, p) => chat.receive(m, p), react: (e, p) => { floatEmoji(e, p.id); combo(e, p.id) }, sound: (n, p) => { if (SOUND_NAMES.includes(n)) { if (!hushed && !store.get('boardMute', false)) play(n); whoPlayed(p, n) } }, tweak: (d, p) => chat.tweak(d, p),
    typing: p => chat.typing(p), caption: (t, f, p) => showCaption(p.id, nameOf(p), t, f), board: d => board.op(d), poll: (d, p) => getPoll(d, p),
    fileProgress: (v, p, m) => chat.progress(v, p, m), file: (d, p, m) => chat.file(d, p, m)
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
  const sys = t => chat.sys(t)
  const allowed = (k, what) => { if (pol()[k] && !isOwner()) { toast(`The owner turned off ${what}`); return false } return true }
  const invite = () => openInvite(code, pol().title || rooms().find(r => r.code === code)?.name || '')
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
  const B = {}, btn = (k, ic, label, f, cls = '') => B[k] = el('button.ctl' + cls, {onclick: f, 'data-k': k, 'data-tip': label, 'aria-label': label}, iconEl(ic, 22))
  const pop = el('div.pop', {hidden: true}); let popFor = null
  const popup = (from, ...kids) => { if (popFor === from) return closePop(); popFor = from; hideTip(); pop.style.top = ''; pop.replaceChildren(...kids.filter(Boolean)); pop.hidden = false; const r = from.getBoundingClientRect(), w = pop.offsetWidth; pop.style.left = clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8) + 'px'; pop.style.bottom = innerHeight - r.top + 12 + 'px' }
  const closePop = () => { pop.hidden = true; popFor = null }
  listen(document, 'pointerdown', e => { if (popFor && !pop.contains(e.target) && !popFor.contains(e.target)) closePop() })
  const item = (ic, label, f, on, k) => el('button.item' + (on ? '.on' : ''), {icon: ic, onclick: () => { closePop(); f() }}, label, k && !phone() ? el('kbd', {}, k) : null)
  const phone = () => innerWidth < 700
  const tileB = (ic, label, f, on) => el('button.act' + (on ? '.on' : ''), {onclick: () => { closePop(); f() }}, iconEl(ic, 24), el('span', {}, label))
  const funMenu = () => popup(B.fun, el('div.acts', {}, tileB('clapperboard', 'Watch party', () => toggleWatch(), watchOn), tileB('gamepad-2', 'Games', () => toggleGames(), gameOn), tileB('pencil', 'Whiteboard', () => toggleBoard(), boardOn), tileB('aperture', 'Photo booth', fun.booth), tileB('loader-pinwheel', 'Wheel', () => openTab('wheel', true)), tileB('music', 'Soundboard', () => openTab('sounds', true)),
    tileB('bar-chart-3', 'Polls', () => openTab('polls', true)), tileB('message-circle-question-mark', 'Questions', () => openTab('asks', true)), tileB('list-checks', 'Shared list', () => openTab('list', true)), tileB('timer', 'Focus timer', () => openTab('focus', true), !!fun.focus), tileB('footprints', 'Hallway', () => setHall(!c.hall), c.hall), tileB('cloud-sun', 'Weather', skyMenu)))
  const skyMenu = () => { const on = store.get('sky', true), w = store.get('weather', 'clear'), set = (o, k) => { store.set('sky', o); store.set('weather', k); paintSky(); if (pol().sky) toast('The owner picked the sky for this call. Yours comes back after.') }; popup(B.more, ...Object.entries(WEATHER).map(([k, t]) => item(WEATHER_ICONS[k], t, () => set(true, k), on && w === k)), el('hr'), item('x', 'No sky', () => set(false, w), !on)) }
  const ringMenu = () => { ring.set(true); popup(B.more, el('p.poph', {}, 'Ring light'), ...ring.controls(), el('hr'), item('x', 'Turn off', () => ring.set(false))) }
  const setDnd = (v = !hushed) => { hushed = v; store.set('dnd', v); bars(); toast(v ? 'Do not disturb is on. No sounds or pop-ups, except when someone mentions you.' : 'Do not disturb is off', {ic: v ? 'bell-off' : 'bell-ring'}) }
  const setFloat = (v = !floatOn) => { floatOn = v; store.set('float', v); place(); toast(v ? 'Your window floats in the corner. Drag it to another one.' : 'Your window is back with the others', {ic: 'picture-in-picture-2'}) }
  const setLayout = l => { layout = l; store.set('layout', l); place() }
  const miniToggle = () => canMini ? mini.toggle() : popped.open(), full = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.(), deafen = () => { c.deaf = !c.deaf; c.mix(); render() }
  const split = (a, b) => phone() ? el('div', {style: 'display:grid;gap:1px'}, a, el('hr'), b) : el('div.cols', {}, el('div', {}, a), el('div', {}, b))
  const moreMenu = () => popup(B.more,
    phone() ? item('users', 'People', () => openTab('people')) : null, phone() ? item('hand', c.st.hand ? 'Lower hand' : 'Raise hand', () => hand(), !!c.st.hand) : null,
    el('div.seg', {role: 'group', 'aria-label': 'Layout'}, ['auto', 'grid', 'speaker', 'sidebar'].map(l => el('button' + (l === layout ? '.on' : ''), {onclick: () => { closePop(); setLayout(l) }}, l[0].toUpperCase() + l.slice(1)))),
    item('picture-in-picture-2', 'Float my window', () => setFloat(), floatOn, 'X'), item('external-link', mini.on ? 'Close mini view' : 'Mini view', miniToggle, mini.on), item('maximize', document.fullscreenElement ? 'Exit full screen' : 'Full screen', full), el('hr'), split(
    [item('coffee', c.st.away ? 'I’m back' : 'Be right back', () => away(), c.st.away, 'L'), item('bell-off', 'Do not disturb', () => setDnd(), hushed, 'D'), item(c.deaf ? 'volume-x' : 'volume-2', c.deaf ? 'Hear people again' : 'Silence everyone for me', deafen, c.deaf), item('lamp', 'Ring light', ringMenu, ring.on, 'R'), item('wand-sparkles', 'Backgrounds and voice', () => openTab('looks', true)), item('user-round', 'Edit profile', editProfile), item('settings', 'Settings', settings)], [
    item('captions', c.st.cap ? 'Stop my captions' : 'Caption what I say', speech.toggle, c.st.cap), item('circle', recorder.on ? 'Stop recording' : 'Record this call', recorder.toggle, recorder.on), item('sliders-horizontal', 'Volumes', () => openTab('mixer', true)), item('audio-lines', 'Talk time', () => openTab('talk', true)), item('activity', 'Connection', () => openTab('net', true)), item('file-text', 'Download recap', recap), item('bookmark', 'Save this room', saveRoom), phone() ? null : item('keyboard', 'Keyboard shortcuts', openKeys, false, '?')]), ...(isOwner() ? [el('hr'), item('crown', 'Owner panel', () => consoleUi.toggle())] : []))
  const saveRoom = () => editRoom(rooms().find(r => r.code === code) || {code, name: pol().title || ''})
  // Everything you can do, for the search box.
  const palette = () => openPalette(() => { const a = (ic, t, run, k, w) => ({ic, t, run, k, w}), t = (id, ic, label, k, w) => a(ic, label, () => openTab(id, true), k, w); return [
    a(me.mic ? 'mic-off' : 'mic', me.mic ? 'Mute' : 'Unmute', () => mic(), 'M', 'microphone sound'), a(me.cam ? 'video-off' : 'video', me.cam ? 'Turn camera off' : 'Turn camera on', () => cam(), 'V', 'video'), a('monitor-up', c.screen ? 'Stop sharing' : 'Share screen', share, '', 'present'), a('hand', c.st.hand ? 'Lower hand' : 'Raise hand', () => hand(), 'H'), a('user-plus', 'Invite people', invite, 'I', 'link qr code share email whatsapp telegram'),
    t('chat', 'message-square', 'Chat', 'C', 'message'), t('people', 'users', 'People', 'P', 'participants'), t('floors', 'building-2', 'Floors', 'F', 'rooms breakout lift'),
    a('clapperboard', 'Watch party', () => toggleWatch(true), 'W', 'youtube video movie'), a('gamepad-2', 'Games', () => toggleGames(true), 'G', 'chess trivia draw four in a row'), a('pencil', 'Whiteboard', () => toggleBoard(true), 'B', 'draw'), a('aperture', 'Photo booth', fun.booth, '', 'picture photo strip'), t('wheel', 'loader-pinwheel', 'Wheel', '', 'random pick spin decide'), t('sounds', 'music', 'Soundboard'), t('polls', 'bar-chart-3', 'Polls', '', 'vote'), t('asks', 'message-circle-question-mark', 'Questions', '', 'ask q&a'), t('list', 'list-checks', 'Shared list', '', 'todo agenda tasks'), t('focus', 'timer', 'Focus timer', '', 'pomodoro study break'), a('footprints', c.hall ? 'Leave hallway mode' : 'Hallway mode', () => setHall(!c.hall), '', 'proximity walk'),
    a('coffee', c.st.away ? 'I’m back' : 'Be right back', () => away(), 'L', 'away'), a('bell-off', hushed ? 'Turn off do not disturb' : 'Do not disturb', () => setDnd(), 'D', 'quiet notifications'), a('lamp', ring.on ? 'Turn off ring light' : 'Ring light', () => ring.toggle(), 'R', 'bright dark'), t('looks', 'wand-sparkles', 'Backgrounds and voice', '', 'blur filter voice changer'), t('mixer', 'sliders-horizontal', 'Volumes', '', 'mixer loud quiet'), t('talk', 'audio-lines', 'Talk time', '', 'speaking'), t('net', 'activity', 'Connection', '', 'ping lag quality network'),
    a('picture-in-picture-2', floatOn ? 'Put my window back' : 'Float my window', () => setFloat(), 'X', 'self view'), a('external-link', mini.on ? 'Close mini view' : 'Mini view', miniToggle, '', 'pip picture in picture'), a('maximize', 'Full screen', full), a(c.deaf ? 'volume-2' : 'volume-x', c.deaf ? 'Hear people again' : 'Silence everyone for me', deafen, '', 'deafen'), a('captions', c.st.cap ? 'Stop my captions' : 'Caption what I say', speech.toggle, '', 'subtitles'), a('circle', recorder.on ? 'Stop recording' : 'Record this call', recorder.toggle), a('file-text', 'Download recap', recap, '', 'notes summary'), a('bookmark', 'Save this room', saveRoom), a('user-round', 'Edit profile', editProfile, '', 'name picture avatar'), a('settings', 'Settings', settings, '', 'preferences microphone camera'), a('keyboard', 'Keyboard shortcuts', openKeys, '?'),
    ...['auto', 'grid', 'speaker', 'sidebar'].map(l => a('layout-grid', `Layout: ${l}`, () => setLayout(l), '', 'view')), ...Object.entries(WEATHER).map(([k, n]) => a(WEATHER_ICONS[k], `Weather: ${n.toLowerCase()}`, () => { store.set('sky', true); store.set('weather', k); paintSky() }, '', 'sky')), ...THEMES.map(k => a('palette', `Colours: ${k}`, () => { store.set('theme', k); applyPolicy(pol(), pol()) }, '', 'theme')),
    ...c.all().flatMap(p => [a('pin', `Pin ${nameOf(p)}`, () => { pinned = p.id; render() }), a('send', `Message ${nameOf(p)}`, () => { chat.dm(p.id); openTab('chat', true) }), a('hand-heart', `High five ${nameOf(p)}`, () => fun.five(p))]), ...FLOORS.map((_, f) => f).filter(f => f !== (c.st.floor || 0)).map(f => a('building-2', `Go to ${floors.label(f)}`, () => floors.visit(f), '', 'floor lift')), ...(isOwner() ? [a('crown', 'Owner panel', () => consoleUi.toggle(true), '/')] : []), a('phone-off', 'Leave call', () => leave(), '', 'hang up exit quit')] })
  const settings = () => openSettings(c, {change: render, mini: v => mini.arm(v), theme: () => applyPolicy(pol(), pol()), owner: () => { c.prove(); ownerUi(); render() }, ownerOut})
  bar.append(el('div.dock', {}, el('div.grp', {}, btn('mic', 'mic', 'Mute', () => mic()), btn('cam', 'video', 'Camera', () => cam()), btn('share', 'monitor-up', 'Share screen', share), btn('hand', 'hand', 'Raise hand', () => hand()), btn('react', 'smile', 'React', () => popup(B.react, el('div.reacts', {}, REACTIONS.map(e => el('button', {onclick: () => react(e), 'aria-label': 'React ' + e}, e))))), btn('leave', 'phone-off', 'Leave call', () => leave(), '.danger')), el('i'),
    el('div.grp', {}, btn('floors', 'building-2', 'Floors', () => openTab('floors')), btn('fun', 'gamepad-2', 'Do something together', funMenu), btn('chat', 'message-square', 'Chat', () => openTab('chat')), btn('people', 'users', 'People', () => openTab('people')), btn('more', 'ellipsis', 'More', moreMenu)))); ui.append(pop)
  const setBtn = (b, ic, label, cls) => { if (b.dataset.ic !== ic) { b.dataset.ic = ic; const n = iconEl(ic, 22); n.classList.add('fresh'); b.replaceChildren(n, ...(b.badge ? [b.badge] : [])) } b.dataset.tip = label; b.setAttribute('aria-label', label); b.classList.toggle('off', cls === 'off'); b.classList.toggle('on', cls === 'on') }
  const badge = (b, n, hot) => { const t = n ? n > 99 ? '99+' : String(n) : ''; if ((b.badge?.textContent || '') === t) return; b.badge?.remove(); b.badge = t ? el('i.badge' + (hot ? '.new' : ''), {}, t) : null; if (b.badge) b.append(b.badge) }

  // ---- tiles
  let queued = 0
  function render() { if (!queued && !over) queued = setTimeout(() => { queued = 0; if (!over) paint() }, 16) }
  function tile(id) {
    let t = tiles.get(id); if (t) return t
    const vid = el('video', {autoplay: true, playsInline: true, muted: true}), pane = el('div.pane', {}, el('div.dark'), vid, el('div.curt')), sill = el('div.sill'), hat = el('span.hat')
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
    const see = !!camOn && !!track; if (t.see === undefined) { t.see = see; t.vid.hidden = !see } else if (t.see !== see) { t.see = see; if (!see) t.vid.hidden = true; t.n.classList.add('drawn'); clearTimeout(t.draw); t.draw = setTimeout(() => { t.vid.hidden = !t.see; t.n.classList.remove('drawn') }, 190) } t.vid.classList.toggle('mirror', mine && me.mirror)
    if (t.name !== name) { t.name = name; t.prof = null; t.n.setAttribute('aria-label', name) }
    const prof = profFor(id, p), frame = L.color || prof.frame; if (t.prof !== prof) { t.prof = prof; t.sig = ''; dress(t.dark, prof, name, u) }
    t.n.style.setProperty('--h', hue(u || id)); frame ? t.n.style.setProperty('--own', frame) : t.n.style.removeProperty('--own'); t.n.style.setProperty('--size', L.size || 1)
    t.n.className = 'tile' + (t.n.classList.contains('drawn') ? ' drawn' : '') + (t.n.classList.contains('held') ? ' held' : '') + (prof.bg !== 'room' ? ' ownbg' : '') + (s.away ? ' away' : '') + (frame ? ' owncolor' : '') + (t.talk ? ' talk' : '') + (L.css || []).filter(k => k in LOOKS).map(k => ' lk-' + k).join('') + (see ? '' : ' nocam')
    t.hat.textContent = L.hat || ''; const owner = mine ? isOwner() : p.owner
    const sig = JSON.stringify([name, s.mic, s.hand, owner, L.tag, s.rec, s.status, p?.net, p?.muted, R.mic, pol().spotlight === u, pinned === id, s.away, isHelper(id, p), p?.relay])
    if (sig !== t.sig) { t.sig = sig; t.sill.replaceChildren(...[(!s.mic || R.mic || p?.muted) && iconEl(p?.muted ? 'volume-x' : 'mic-off', 15), owner && el('span.crown', {title: 'Site owner'}, iconEl('crown', 15)), !owner && isHelper(id, p) && el('span.crown', {title: 'Helper'}, iconEl('shield', 15)), nameStyle(el('span.nm', {}, name + (mine ? ' (you)' : '')), prof), L.tag && el('span.tag', {}, L.tag), s.status && el('span.stat', {}, s.status), el('span.gap'), s.rec && el('span.rec', {title: 'Recording'}, iconEl('circle', 13)), pinned === id && iconEl('pin', 14), p?.net === 1 && el('span.weak', {title: 'Weak connection'}, iconEl('signal', 15)), s.hand && el('span.up', {}, '✋')].filter(Boolean)) }
  }
  const isHelper = (id, p) => id === 'me' || p?.me ? c.meHelper() : c.helper(p)
  function screen(id, stream, name) {
    const t = tile(id); if (!t.points) { t.points = true; zoomable(t); pointable(t, id) } const v = stream.getVideoTracks()[0]; if (v && t.track !== v) { t.track = v; t.vid.srcObject = new MediaStream([v]); t.vid.play().catch(() => {}) }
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
    for (const [id, t] of tiles) if (!list.includes(id)) { if (t.aud) t.aud.srcObject = null; t.vid && (t.vid.srcObject = null); if (KEEP.includes(id)) t.n.remove(); else { tiles.delete(id); t.n.dataset.id = ''; t.n.classList.add('gone'); setTimeout(() => t.n.remove(), 270) } }
    order = sorted(list); place(); bars(); if (tab === 'people') people(); if (tab === 'floors') floors.paint()
    share1()
    ui.classList.toggle('alone', !ps.length && list.length === 1); alone.hidden = !!c.all().length || boardOn || watchOn || gameOn || !!c.screen || c.moving; const up = c.people().length; $('p', alone).textContent = up ? `${up} ${up === 1 ? 'person is' : 'people are'} on other floors. Open Floors to visit, or send this link to invite more.` : 'Send this link to invite people.'
  }
  let order = []
  const sorted = l => mine.length ? [...l].sort((a, b) => (mine.includes(a) ? mine.indexOf(a) : 99) - (mine.includes(b) ? mine.indexOf(b) : 99)) : l
  const alone = el('div.alone-card', {}, el('h2', {}, 'You’re the only one here'), el('p', {}, 'Send this link to invite people.'), el('div.linkbox', {}, el('span', {}, location.host + location.pathname + '#' + code), el('button.primary', {onclick: copyLink}, 'Copy link')), el('button', {icon: 'qr-code', onclick: invite}, 'More ways to invite')); $('.stage-wrap', ui).append(alone)

  let last3 = ''
  function focusId() {
    const order = seats(), mode = pol().layout || layout, byUid = u => u === c.uid ? 'me' : c.all().find(p => p.uid === u)?.id
    if (pinned && order.includes(pinned)) return pinned
    const s = pol().spotlight && byUid(pol().spotlight); if (s && order.includes(s)) return s
    if (mode === 'grid') return null
    const show = (last3 && order.includes(last3) && last3) || order.find(i => i.endsWith(':s') && i !== 'me:s') || KEEP.find(k => order.includes(k)) || order.find(i => i === 'me:s'); if (show) return show
    if (mode === 'auto') return null
    return order.includes(speaker) ? speaker : order.find(i => i !== 'me') || order[0]
  }
  // Your own window can float in a corner instead of taking a place, unless it's the one you're looking at.
  const floating = () => floatOn && order.includes('me') && order.length > 1 && pinned !== 'me' && !hall.now() && !(pol().spotlight === c.uid), seats = () => floating() ? order.filter(i => i !== 'me') : order
  function place() {
    if (over) return; const flo = floating(), all = order; tiles.get('me')?.n.classList.toggle('floatme', flo); if (flo) { try { order = seats(); place2() } finally { order = all } const W = stage.clientWidth, H = stage.clientHeight, w = clamp(W * .2, 108, 236), h = w * .6 + 28, n = tiles.get('me').n; n.hidden = false; n.classList.add('small'); Object.assign(n.style, {width: w + 'px', height: h + 'px', left: (corner[1] === 'l' ? 10 : W - w - 10) + 'px', top: (corner[0] === 't' ? 8 : H - h - 6) + 'px'}) } else place2()
  }
  function place2() {
    const W = stage.clientWidth, H = stage.clientHeight; if (!W || !H) return
    const G = W < 600 ? 8 : 14, S = 30, mode = pol().layout || layout, f = order.length > 1 || order.some(isBig) ? focusId() : null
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
  const ro = new ResizeObserver(() => { if (Date.now() < glideTill) return place(); stage.classList.add('snap'); place(); requestAnimationFrame(() => stage.classList.remove('snap')) }); ro.observe(stage); clean.push(() => ro.disconnect())

  function bars() {
    setBtn(B.mic, me.mic ? 'mic' : 'mic-off', me.mic ? 'Mute (M)' : 'Unmute (M)', me.mic ? '' : 'off'); setBtn(B.cam, me.cam ? 'video' : 'video-off', me.cam ? 'Turn camera off (V)' : 'Turn camera on (V)', me.cam ? '' : 'off')
    setBtn(B.share, c.screen ? 'monitor-x' : 'monitor-up', c.screen ? 'Stop sharing' : 'Share screen', c.screen ? 'on' : ''); setBtn(B.hand, 'hand', c.st.hand ? 'Lower hand (H)' : 'Raise hand (H)', c.st.hand ? 'on' : '')
    B.chat.classList.toggle('on', tab === 'chat'); B.people.classList.toggle('on', tab === 'people'); badge(B.people, c.all().length + 1); badge(B.chat, chat.unread, true); B.more.classList.toggle('on', hushed || ring.on)
    B.floors.classList.toggle('on', tab === 'floors'); B.fun.classList.toggle('on', !!(boardOn || watchOn || gameOn || c.hall)); badge(B.floors, c.people().length - c.all().length)
    const fl = c.st.floor || 0; tTitle.textContent = pol().title || rooms().find(r => r.code === code)?.name || code; tFloor.hidden = !fl; tFloor.textContent = floors.label(fl)
    const f = []; if (pol().locked) f.push(['lock', 'Room is locked']); if (pol().knock) f.push(['door-open', 'New people wait to be let in']); if (c.shut(c.st.floor || 0)) f.push(['door-closed', 'The door to this floor is closed']); if (pol().solo?.length) f.push(['volume-2', 'Only some people can be heard']); if (c.st.rec || c.all().some(p => p.st.rec)) f.push(['circle', 'This call is being recorded'])
    if (tFlags.dataset.s !== (tFlags.dataset.s = JSON.stringify(f))) tFlags.replaceChildren(...f.map(([i, t]) => el('span' + (i === 'circle' ? '.rec' : ''), {title: t}, iconEl(i, 15))))
  }

  const scrId = id => id.endsWith(':s')
  function tileMenu(id, from) {
    const base = id.split(':')[0], p = c.peers.get(base), mine = base === 'me', t = tiles.get(id)
    const kids = [mine && !scrId(id) && order.length > 1 ? item('picture-in-picture-2', floatOn ? 'Put my window back' : 'Float my window', () => setFloat()) : null, item(pinned === id ? 'pin-off' : 'pin', pinned === id ? 'Unpin for me' : 'Pin for me', () => { pinned = pinned === id ? null : id; render() }), t?.vid && !t.vid.hidden ? item('picture-in-picture-2', 'Pop out', () => t.vid.requestPictureInPicture?.().catch(() => {})) : null, id.endsWith(':s') ? item('maximize', 'Full screen', () => t.n.requestFullscreen?.()) : null]
    const scr = id.endsWith(':s')
    if (p && scr) { if (p.screen?.getAudioTracks().length) kids.push(el('label.vol', {}, iconEl('volume-2', 18), el('input', {type: 'range', min: 0, max: 100, value: p.svol * 100, 'aria-label': 'Screen volume', oninput: e => { p.svol = e.target.value / 100; if (p.svol) p.smuted = false; render() }})), item(p.smuted ? 'volume-2' : 'volume-x', p.smuted ? 'Hear this screen again' : 'Mute this screen for me', () => { p.smuted = !p.smuted; render() })) }
    else kids.push(mine && !scr ? item('user-round', 'Edit profile', editProfile) : p ? item('user-round', 'View profile', () => showCard(profFor(p.id, p), nameOf(p), p.uid, p.st.status)) : null)
    if (p && !scr) kids.push(el('label.vol', {}, iconEl('volume-2', 18), el('input', {type: 'range', min: 0, max: 100, value: p.vol * 100, 'aria-label': 'Volume', oninput: e => { p.vol = e.target.value / 100; c.mix() }})), item(p.muted ? 'volume-2' : 'volume-x', p.muted ? 'Hear them again' : 'Mute for me', () => { p.muted = !p.muted; c.mix(); render() }), item('hand-heart', 'High five', () => fun.five(p)), item('send', 'Private message', () => { chat.dm(p.id); openTab('chat', true) }), item('user-x', 'Block', () => block(p)))
    if (p && !scr && !isOwner() && c.meHelper() && !p.owner) kids.push(el('hr'), item('mic-off', 'Mute', () => { c.help('mic', p); toast(`Muted ${nameOf(p)}`) }), p.st.hand ? item('hand', 'Lower their hand', () => c.help('hand', p)) : null)
    if (isOwner()) kids.push(el('hr'), item('crown', 'Owner commands', () => consoleUi.target(mine ? c.self : p.id)), ...(p ? [item('mic-off', 'Mute', () => consoleUi.run(`mute @${p.id}`)), item('shield', c.helper(p) ? 'Stop being a helper' : 'Make helper', () => consoleUi.run(`${c.helper(p) ? 'unhelper' : 'helper'} @${p.id}`)), item('user-x', 'Remove from call', () => consoleUi.run(`kick @${p.id}`))] : []))
    popup(from, ...kids.filter(Boolean)); const r = from.getBoundingClientRect(); pop.style.bottom = 'auto'; pop.style.top = clamp(r.bottom + 6, 8, innerHeight - pop.offsetHeight - 8) + 'px'
  }
  function block(p) { p.blocked = true; store.set('blocked', [...store.get('blocked', []), p.uid]); const n = nameOf(p); c.access(); toast(`You blocked ${n}. You can’t see or hear each other.`, {ms: 9000, action: 'Undo', run: () => { p.blocked = false; store.set('blocked', store.get('blocked', []).filter(u => u !== p.uid)); c.access() }}) }

  // ---- side panel
  const TITLES = {chat: 'Chat', people: 'People', polls: 'Polls', sounds: 'Soundboard', looks: 'Backgrounds and voice', floors: 'Floors', wheel: 'Wheel', list: 'Shared list', focus: 'Focus timer', asks: 'Questions', mixer: 'Volumes', talk: 'Talk time', net: 'Connection'}, sideBody = el('div.side-body'), sideHead = el('h2'), sideTools = el('span.stools')
  side.append(el('div.side-head', {}, sideHead, sideTools, el('button.quiet', {icon: 'x', 'aria-label': 'Close panel', onclick: () => openTab(null)})), sideBody)
  function openTab(t, force) {
    const was = tab; tab = t && (force || t !== tab) ? t : null; if (!!was !== !!tab) glideTill = Date.now() + 120; side.hidden = !tab; ui.classList.toggle('has-side', !!tab)
    if (tab) {
      sideHead.textContent = TITLES[tab]; sideBody.sig = ''; sideBody.replaceChildren(); sideBody.className = 'side-body ' + tab; sideTools.replaceChildren(...(tab === 'chat' ? [el('button.quiet', {icon: 'search', title: 'Search this chat', 'aria-label': 'Search this chat', onclick: () => chat.search()}), el('button.quiet', {icon: 'download', title: 'Save chat', 'aria-label': 'Save chat', onclick: () => chat.saveChat()})] : []))
      ;({chat: chat.view, people, polls: pollView, sounds: soundView, looks: looksView, floors: () => { sideBody.replaceChildren(floors.body); floors.paint(true) }, ...fun.views, mixer: panels.mixer, talk: panels.talk, net: panels.net})[tab]()
      if (was && was !== tab && !matchMedia('(prefers-reduced-motion: reduce)').matches) sideBody.animate([{opacity: 0, transform: 'translateY(8px)'}, {opacity: 1, transform: 'none'}], {duration: 260, easing: 'cubic-bezier(.22,1,.36,1)'})
    } render()
  }

  const chat = makeChat({c, body: sideBody, tab: () => tab, openTab, allowed, myShown, nameOf, profUid: u => profUid(u), popup, closePop, mini: () => mini, sfx, quiet: () => hushed, render, owner: () => consoleUi})
  listen(ui, 'dragover', e => { if (![...e.dataTransfer.types].includes('Files')) return; e.preventDefault(); ui.classList.add('dropping') }); listen(ui, 'dragleave', e => { if (!e.relatedTarget) ui.classList.remove('dropping') }); listen(ui, 'drop', e => { ui.classList.remove('dropping'); const f = [...e.dataTransfer.files]; if (!f.length) return; e.preventDefault(); openTab('chat', true); f.forEach(q => chat.sendFile(q)) })

  // people
  let seenProf = []
  function people() {
    const wait = c.waiting(), rows = [{id: 'me', uid: c.uid, st: c.st, me: true}, ...c.all().sort((a, b) => (b.st.hand ? 1 : 0) - (a.st.hand ? 1 : 0) || a.st.hand - b.st.hand)]
    const sig = JSON.stringify([rows.map(p => [p.id, p.st, p.owner, p.net, p.muted, c.look(p.uid), profs.get(p.uid)?.k]), wait.map(p => p.id), isOwner(), pol().helpers]); if (sideBody.sig === sig && rows.every((p, i) => profFor(p.id, p) === seenProf[i]) && sideBody.classList.contains('people') && sideBody.children.length) return; sideBody.sig = sig; seenProf = rows.map(p => profFor(p.id, p))
    const nm = el('input', {value: myName, maxLength: 32, 'aria-label': 'Your name', onchange: () => { const v = nm.value.trim(); nm.value = v ? setName(v) : myName }}), stt = el('input', {value: c.st.status || '', maxLength: 40, placeholder: 'Set a status, like “back in 5”', 'aria-label': 'Status', onchange: () => c.update({status: stt.value.trim()})})
    sideBody.replaceChildren(el('div.mebox', {}, nm, stt, el('button', {icon: 'user-round', onclick: editProfile}, 'Edit profile')), ...(wait.length ? [el('h3', {}, 'Waiting to join'), ...wait.map(p => el('div.per', {}, el('span.nm', {}, p.st.name), isOwner() || c.meHelper() ? el('button', {onclick: () => letIn(p)}, 'Let in') : null))] : []),
      el('div.plist', {}, rows.map(p => { const mine = p.me, b = el('button.quiet', {icon: 'ellipsis', 'aria-label': 'Options', onclick: () => tileMenu(p.id, b)}); return el('div.per', {}, el('button.avbtn', {title: 'View profile', 'aria-label': `View profile of ${mine ? myShown() : nameOf(p)}`, onclick: () => showCard(profFor(p.id, p), mine ? myShown() : nameOf(p), p.uid, p.st.status)}, avatar(profFor(p.id, p), mine ? myShown() : nameOf(p), p.uid)), el('span.nm', {}, nameStyle(el('span', {}, (mine ? myShown() : nameOf(p)) + (mine ? ' (you)' : '')), profFor(p.id, p)), p.st.status ? el('small', {}, p.st.status) : null), (mine ? isOwner() : p.owner) ? el('span.crown', {title: 'Site owner'}, iconEl('crown', 16)) : isHelper(p.id, p) ? el('span.crown', {title: 'Helper'}, iconEl('shield', 16)) : null, p.st.hand ? '✋' : null, el('span.dim', {}, iconEl(p.st.mic ? 'mic' : 'mic-off', 16)), b) })),
      el('button', {icon: 'user-plus', onclick: invite}, 'Invite people'))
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
    boardOn = on; if (on) last3 = 'board'; if (on && !tiles.has('board')) tiles.set('board', {n: boardTile(board, allowed)})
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

  const fun = makeTogether({c, ui, stage, tiles, board, order: () => order, body: sideBody, tab: () => tab, openTab, allowed, nameOf, myShown, sfx, quiet: () => hushed, float: floatEmoji, sendFile: f => chat.sendFile(f), log: t => { gameLog.push([Date.now(), t]); sys(t) }, changed: () => focusChip()})
  const focusChip = () => { const f = fun.focus; tFocus.hidden = !f; if (f) { tFocus.textContent = `${f.rest ? 'Break' : 'Focus'} ${dur(f.left / 1000 + .9)}`; tFocus.classList.toggle('rest', f.rest) } }
  const panels = makePanels({c, body: sideBody, nameOf, prof: p => profFor(p.id, p), me: () => ({name: myShown(), prof: profFor('me')}), talk: () => talk, render})

  // ---- floors
  const floors = makeFloors({c, name: nameOf, prof: p => profFor(p.id, p), myName: myShown, myProf: () => profFor('me'), can: () => allowed('floorLock', 'changing floors'), hall: (on, p) => setHall(on, p),
    before() { boards.set(c.st.floor || 0, board.snap()); if (c.st.away) c.update({away: false}) },
    after(f) { board.op({op: 'clear'}); polls.clear(); pollView2(); fun.clear(); focusChip(); if (tab in fun.views) openTab(tab, true); watch.clear(); games.clear(); if (watchOn) toggleWatch(false); if (gameOn) toggleGames(false); if (boardOn) toggleBoard(false); setHall(false, null, true); caps.forEach(x => x.n.remove()); caps.clear(); pinned = null; sys(`You’re on ${floors.label(f)}`); if (!c.all().length && boards.has(f)) board.op(boards.get(f)); render() }})

  const hall = makeHall({c, stage, tiles, nameOf, isBig, order: () => order, place, render, listen}), setHall = hall.set
  const {pointable, showPing} = makePointer({tiles, send: d => c.send('ping', d), self: () => c.self, uid: () => c.uid, name: nameOf})

  // ---- recap
  function recap() {
    const people = log.reduce((m, [p, a, b]) => { const n = p.st.name || 'Guest', o = m.get(p.id); if (o) o.b = b; else m.set(p.id, {name: n, a, b}); return m }, new Map()), left = [...boards].filter(([f]) => f !== (c.st.floor || 0)).map(([, s]) => s).concat(board.snap()).filter(s => s.s.length)
    download(buildRecap({title: pol().title || rooms().find(r => r.code === code)?.name || `Call ${code}`, start: c.start, people: [{name: myShown(), a: c.start}, ...people.values()], talk: [...talk.values()].sort((a, b) => b[1] - a[1]), polls: [...polls.values()].map(p => ({q: p.q, o: p.o.map((o, i) => [o, Object.values(p.votes).filter(v => v === i).length])})), games: gameLog, boards: left.map(boardPic), said, chat: chat.msgs.filter(m => !m.sys && !m.dm).map(m => [m.t, m.name, m.text ?? `sent a file: ${m.file.name}`])}), `recap-${code}.html`); toast('Recap saved to your downloads', {ic: 'file-text'})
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
      case 'clearchat': chat.clear(); render(); break
      case 'delmsg': case 'deluser': chat.remove(m => d.k === 'delmsg' ? a.ids?.includes(m.id) : a.uids?.includes(m.uid)); break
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
    if (p.timer !== old.timer) timerDone = !p.timer || p.timer < Date.now(); if (tab === 'chat' && (p.pinned !== old.pinned || p.chatLock !== old.chatLock)) chat.view(); if (tab === 'people') sideBody.sig = ''; consoleUi?.paint(); floors.paint(); if (!isOwner() && c.meHelper() !== amHelper) { amHelper = c.meHelper(); toast(amHelper ? 'The owner made you a helper for this call. You can mute people, lower hands and let people in.' : 'You’re no longer a helper', {ic: 'shield', ms: 9000}) } render()
  }
  let amHelper = false
  let timerDone = true
  function gateFor(s) {
    if (over) return; if (s === 'banned') return leave('You can’t join this call')
    gate.hidden = s === 'in'; if (s === 'waiting' && !gate.childElementCount) gate.append(el('h1', {}, 'Waiting to be let in'), el('p', {}, 'The owner will see that you’re here.'), el('button.big', {onclick: () => leave()}, 'Leave'))
  }

  // ---- owner panel
  const hooks = {myName: myShown, nameOf, leave: () => leave(), lastMessages: n => chat.msgs.filter(m => !m.sys).slice(-n).map(m => m.id), newPoll, endPoll: () => endPoll(), watch: t => { toggleWatch(true); watch.start(t) }, endWatch: () => watch.stop(), game: k => { games.start(k) }, endGame: () => games.stop(), floorName: f => floors.label(f), copyLink, attendance: () => 'name,joined,left\n' + log.map(([p, a, b]) => [`"${(p.st.name || 'Guest').replace(/"/g, '""').replace(/^[=+\-@]/, "'$&")}"`, new Date(a).toISOString(), b ? new Date(b).toISOString() : ''].join(',')).join('\n'), ownerOut}
  async function ownerOut() { await removeOwner(); consoleUi?.remove(); consoleUi = null; toast('Owner key removed from this device. Rejoin to drop the badge.'); render() }
  function ownerUi() { if (isOwner() && !consoleUi) { consoleUi = makeConsole({c, ui: hooks}); document.body.append(consoleUi.node) } }
  ownerUi(); if (isOwner() && innerWidth > 1000) consoleUi.toggle(true)

  // ---- clocks, levels, keys
  let loud = null, loudAt = 0, hush = 0, hushAt = 0
  every(110, () => {
    c.levels(); let top = null, best = .07; const lv = (id, v) => { const t = tiles.get(id); if (!t) return; const on = v > .06; if (on !== t.talk) { t.talk = on; t.n.classList.toggle('talk', on) } t.n.style.setProperty('--lvl', v.toFixed(2)) }
    const my = me.mic ? micLevel() : 0; lv('me', my); B.mic.classList.toggle('live', me.mic); B.mic.style.setProperty('--mine', Math.min(1, my * 1.25).toFixed(2)); for (const p of c.all()) { lv(p.id, p.level); if (p.level > best) { best = p.level; top = p.id } }
    if (top && top !== speaker) { if (loud !== top) { loud = top; loudAt = Date.now() } else if (Date.now() - loudAt > 700) { speaker = top; if (focusId() === top) place() } } else loud = null
    const talked = (u, n, v) => { if (v <= .06) return; const t = talk.get(u) || [n, 0]; t[0] = n; t[1] += 110; talk.set(u, t) }; talked(c.uid, myShown(), me.mic ? micLevel() : 0); for (const p of c.all()) talked(p.uid, nameOf(p), p.level)
    if (pol().priority) c.mix()
    if (!me.mic && hasMic() && micLevel() > .15) { if (++hush > 6 && Date.now() - hushAt > 45000 && store.get('mutedTip', true)) { hushAt = Date.now(); hush = 0; toast('You’re talking, but you’re muted', {ic: 'mic-off', action: 'Unmute', run: () => mic(true)}) } } else hush = Math.max(0, hush - .5)
  })
  every(1000, () => { tClock.textContent = dur((Date.now() - c.start) / 1000); const t = pol().timer, sw = pol().sw; tTimer.hidden = !t && !sw; if (!t && sw) { tTimer.classList.remove('low'); tTimer.textContent = dur((Date.now() - sw) / 1000) } if (t) { const r = (t - Date.now()) / 1000; tTimer.textContent = r > 0 ? dur(r + .9) : 'Time’s up'; tTimer.classList.toggle('low', r < 11); if (r <= 0 && !timerDone) { timerDone = true; play('gong') } } chat.paintTyping(); fun.tick(); focusChip(); if (tab === 'talk') panels.talk(); titleBar(); if (isOwner() && pol().maxp && !pol().locked && c.all().length + 1 >= pol().maxp) consoleUi?.run('lock') })
  every(4000, () => c.stats().then(() => { if (tab === 'net') panels.net(); render() })); listen(document, 'visibilitychange', render)
  // The tab's name tells you what you're missing.
  const titleBar = () => { const n = chat.unread, t = `${n ? `(${n}) ` : ''}${tTitle.textContent} on ${NAME}`; if (document.title !== t) document.title = t }
  makeMover({stage, tiles, listen, busy: () => hall.now() || stage.classList.contains('snap'), corner: k => { corner = k; store.set('corner', k); place() }, swap(a, b) { const l = [...order], i = l.indexOf(a), j = l.indexOf(b); if (i < 0 || j < 0) return; if (pinned === b) pinned = a; else if (pinned === a) pinned = b; [l[i], l[j]] = [l[j], l[i]]; mine = l; order = sorted(order); place() }})
  // Controls get out of the way when you stop moving, if you turned that on.
  let idleT = 0; const idle = on => { if (on !== ui.classList.contains('idle')) { glideTill = Date.now() + 120; ui.classList.toggle('idle', on) } }, stir = () => { idle(false); clearTimeout(idleT); if (store.get('hide', false)) idleT = setTimeout(() => { if (!over && !tab && !popFor && !document.querySelector('dialog[open]') && !bar.matches(':focus-within') && consoleUi?.node.hidden !== false && alone.hidden) idle(true) }, 3200) }
  for (const e of ['pointermove', 'pointerdown', 'keydown']) listen(window, e, stir, {passive: true}); clean.push(() => clearTimeout(idleT)); stir()
  const inField = e => e.target.closest?.('input,textarea,select,dialog,[contenteditable]')
  listen(window, 'keydown', e => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); return palette() }
    if (e.key === 'Escape') { closePop(); return } if (inField(e) || e.metaKey || e.altKey || e.ctrlKey || e.repeat) { if (e.code === 'Space' && !inField(e) && held) e.preventDefault(); return }
    if (e.code === 'Space' && !e.target.closest?.('button')) { e.preventDefault(); if (!me.mic) { held = true; mic(true, true) } return }
    if (hall.now() && e.key.startsWith('Arrow')) { e.preventDefault(); return hall.nudge(e.key) }
    const f = {m: () => mic(), v: () => cam(), h: () => hand(), c: () => openTab('chat'), p: () => openTab('people'), b: () => toggleBoard(), g: () => toggleGames(), w: () => toggleWatch(), f: () => openTab('floors'), l: () => away(), i: invite, r: () => ring.toggle(), x: () => setFloat(), d: () => setDnd(), '?': openKeys, '/': () => isOwner() && consoleUi.toggle(true, true)}[e.key.toLowerCase()] || (/^[1-9]$/.test(e.key) ? () => react(REACTIONS[e.key - 1]) : null); if (f) { e.preventDefault(); f() }
  })
  listen(window, 'keyup', e => { if (e.code === 'Space' && held) { held = false; mic(false, true) } }); listen(window, 'pagehide', () => { c.room.leave().catch(() => {}) })
  listen(document, 'visibilitychange', () => { if (!document.hidden) { audio(); c.peers.forEach(p => p.audio?.paused && p.audio.play().catch(() => {})) } })
  let wake; const awake = () => navigator.wakeLock?.request('screen').then(w => wake = w).catch(() => {}); awake(); listen(document, 'visibilitychange', () => document.hidden || awake())

  async function close() { if (over) return; over = true; recorder.stop(); chat.stop(); fun.clear(); speech.stop(); watch.clear(); popped.close(); mini.remove(); document.querySelectorAll('dialog.profile,dialog.pcard').forEach(n => n.close()); clean.forEach(f => f()); ambience(''); clearEffects(); clearInterval(cdT); document.querySelectorAll('.over,.float').forEach(n => n.remove()); consoleUi?.remove(); wake?.release?.(); me.onerror = null; await Promise.race([c.leave(), new Promise(r => setTimeout(r, 1500))]) }
  async function leave(why = '', again) { if (over) return; sfx('leave'); const t = Date.now() - c.start; ui.classList.add('leaving'); await close(); left(why, again, t) }
  st(); openTab(null); paint(); applyPolicy(pol(), pol())
  return {close, call: c}
}
