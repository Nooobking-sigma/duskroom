// Front page, lobby, and keeping the site up to date.
import {NAME} from '#config'
import {$, el, store, toast, newCode, readCode, iconEl, clock} from '#util'
import {me, initAudio, openMic, setCam, setMic, hasMic, micLevel, devices, closeAll} from '#media'
import {audio} from '#sounds'
import {loadOwner, isOwner} from '#key'
import {facade} from '#facade'
import {openSettings, devicePick, problem} from '#settings'
import {startRoom} from '#room'
import {loadRelays} from '#call'
import {roomCards, roomTheme, rooms, countdown, readPlan} from '#saved'
import {openProfile, avatar, myProfile} from '#profile'

const root = $('#root')
let room = null, stopPreview = null
export const setTheme = (t = store.get('theme', 'dusk'), accent = '') => { document.documentElement.dataset.theme = t; accent ? document.documentElement.style.setProperty('--amber', accent) : document.documentElement.style.removeProperty('--amber') }

// ---- updates: GitHub stamps every publish with a new build id. When it changes, open pages pick it up.
const build = $('meta[name=build]').content
let fresh = false
async function checkUpdate() {
  if (fresh || !build || build.includes('{')) return
  try { const v = (await (await fetch('version.json?t=' + Date.now(), {cache: 'no-store'})).json()).build; if (!v || v === build) return
    if (sessionStorage.getItem('dr.tried') === v) return   // the page itself is still cached somewhere; try again on the next visit
    fresh = v; if (room) toast('A new version is ready. It loads when this call ends.', {ms: 30000, action: 'Load now', run: () => { sessionStorage.setItem('dr.back', JSON.stringify({code: room.code, mic: me.mic, cam: me.cam})); update() }}); else if (document.activeElement?.tagName !== 'INPUT') update() } catch {}
}
async function update() { sessionStorage.setItem('dr.tried', fresh); try { await fetch(location.pathname, {cache: 'reload'}) } catch {} location.reload() }
setInterval(checkUpdate, 60000); document.addEventListener('visibilitychange', () => document.hidden || checkUpdate())

// ---- front page
const FEATURES = [
  ['Move', 'Six floors in every call. Take the lift, see who’s where, knock on a closed door. Each floor is its own call.'],
  ['Watch', 'Paste a YouTube link and it plays at the same moment for everyone on the floor.'],
  ['Compete', 'Draw and guess, trivia, chess and four in a row, with everyone else watching.'],
  ['Wander', 'Hallway mode: drag your window around, and closer people sound louder.'],
  ['Talk', 'HD video and clear sound, push to talk, noise reduction, and a volume slider for every person.'],
  ['Share', 'Several screens at once. Click one to point something out. Files up to 50 MB go straight to the people in the call.'],
  ['Decide', 'Polls with live results, a whiteboard, raised hands in order, reactions.'],
  ['Dress up', 'Your own picture, background and colours. Voice changers, camera filters and a soundboard.'],
  ['Multitask', 'A mini view stays on top when you switch tabs, with any shared screen in it.'],
  ['Keep', 'Live captions, recording, and a recap of the whole call in one page, all on your own device.']
]
function landing() {
  document.title = `${NAME}: free video calls with no time limit`
  const go = c => { location.hash = c }
  const inp = el('input', {placeholder: 'Call code or link', 'aria-label': 'Call code or link', autocomplete: 'off', spellcheck: false, autocapitalize: 'none'})
  const err = el('p.err', {role: 'alert'})
  const mineL = rooms().map(r => r.code), recent = store.get('recent', []).filter(c => !mineL.includes(c)); let saved = roomCards(again); function again() { const n = roomCards(again); saved.replaceWith(n); saved = n }
  root.replaceChildren(el('div.home', {},
    el('section.hero', {},
      el('div.hero-in', {},
        el('header', {}, el('span.mark', {}, el('img', {src: 'img/icon.svg', alt: '', width: 34, height: 34}), NAME), el('div.row', {}, el('button.quiet', {icon: 'user-round', onclick: () => openProfile()}, 'Profile'), el('button.quiet', {icon: 'settings', title: 'Settings', 'aria-label': 'Settings', onclick: () => openSettings()}))),
        el('div.pitch', {},
          el('h1', {}, 'Free video calls with no time limit'),
          el('p', {}, 'Send the link, and whoever opens it is in. No account, no download.'),
          el('div.start', {},
            el('button.primary.big', {icon: 'video', onclick: () => go(newCode())}, 'Start a call'),
            el('form', {onsubmit: e => { e.preventDefault(); const c = readCode(inp.value); c ? go(c) : err.textContent = 'That doesn’t look like a call code. Codes look like abc-defg-hij.' }}, inp, el('button', {}, 'Join'))),
          err,
          recent.length ? el('p.recent', {}, 'Recent: ', recent.slice(0, 3).map(r => el('a', {href: '#' + r}, r))) : null)),
      facade()),
    saved,
    el('section.about', {},
      el('h2', {}, 'In the call'),
      el('dl', {}, FEATURES.map(([a, b]) => el('div', {}, el('dt', {}, a), el('dd', {}, b)))),
      el('h2', {}, 'Why it’s free'),
      el('p', {}, 'Your video doesn’t pass through a server of ours. Browsers connect straight to each other, and the connection is encrypted. With no server to pay for, there’s nothing to charge you for and no reason to stop the call.'),
      el('p', {}, 'The trade-off: your device sends a copy to each person on your floor, so a floor with cameras feels best up to about 8 people. Bigger groups can spread out over floors. On strict office, school or mobile networks, the encrypted call goes through a free public relay instead, with smaller video.'),
      el('h2', {}, 'Who can moderate'),
      el('p', {}, 'The person who runs this site can moderate a call they join. They always show up in the call with an owner badge, and they can never turn on your mic or camera. They can also name helpers, who can mute people and let people in for that one call.')),
    el('footer', {}, el('span', {}, NAME), el('a', {href: 'vendor/LICENSES.txt'}, 'Licences'))))
}

// ---- lobby
async function lobby(code) {
  document.title = `Join ${code} on ${NAME}`
  const name = el('input#name', {value: store.get('name', ''), maxLength: 32, placeholder: 'Your name', autocomplete: 'name'})
  const vid = el('video', {autoplay: true, muted: true, playsInline: true}), off = el('p.pane-note', {}, 'Camera is off'), meter = el('i')
  const face = el('button.pfpbtn', {type: 'button', onclick: () => openProfile({name: name.value, setName: v => { name.value = v; store.set('name', v); return v }, change: paintFace})}), paintFace = () => face.replaceChildren(avatar(myProfile(), name.value || 'You', 'me'), el('span', {}, 'Edit profile')); paintFace()
  const bMic = el('button.round'), bCam = el('button.round'), note = el('p.err', {role: 'alert'}), picks = el('div.picks')
  const paint = () => {
    bMic.replaceChildren(iconEl(me.mic ? 'mic' : 'mic-off')); bMic.classList.toggle('off', !me.mic); bMic.setAttribute('aria-label', me.mic ? 'Mute' : 'Unmute'); bMic.title = bMic.getAttribute('aria-label')
    bCam.replaceChildren(iconEl(me.cam ? 'video' : 'video-off')); bCam.classList.toggle('off', !me.cam); bCam.setAttribute('aria-label', me.cam ? 'Turn camera off' : 'Turn camera on'); bCam.title = bCam.getAttribute('aria-label')
    vid.hidden = !me.cam; off.hidden = me.cam; if (me.cam && me.camTrack && vid.srcObject?.getVideoTracks()[0] !== me.camTrack) vid.srcObject = new MediaStream([me.camTrack])
    vid.classList.toggle('mirror', me.mirror)
  }
  me.onvideo = paint; me.onerror = (k, w) => { note.textContent = problem(k, w); paint() }
  const join = async () => { const n = name.value.trim(); if (!n) { name.focus(); note.textContent = 'Type your name so people know who joined.'; return } store.set('name', n); enter(code, n) }
  bMic.onclick = async () => { await setMic(!me.mic); paint() }; bCam.onclick = async () => { bCam.disabled = true; await setCam(!me.cam); bCam.disabled = false; paint() }
  root.replaceChildren(el('div.lobby', {},
    el('header', {}, el('a.mark', {href: '#'}, el('img', {src: 'img/icon.svg', alt: '', width: 30, height: 30}), NAME)),
    el('div.lobby-in', {},
      el('div.tile.preview', {}, el('div.pane', {}, vid, off, el('div.pre-btns', {}, bMic, bCam)), el('div.sill', {}, el('span.meter', {}, meter))),
      el('form.lobby-form', {onsubmit: e => { e.preventDefault(); join() }},
        el('h1', {}, 'Ready to join?'),
        el('label', {htmlFor: 'name'}, 'Your name'), name, face,
        el('button.primary.big', {}, 'Join call'), note, picks,
        el('p.code', {}, 'Call code ', el('b', {}, code)),
        isOwner() ? el('p.own', {}, iconEl('crown', 16), 'You’ll join as the owner') : null))))
  paint(); if (!name.value) name.focus()
  const t = setInterval(() => { meter.style.transform = `scaleX(${me.mic ? micLevel() : 0})` }, 60); stopPreview = () => { clearInterval(t); stopPreview = null }
  await initAudio(); await setCam(me.cam); if (location.hash.slice(1) !== code && !room) return
  if (me.mic) await setMic(true); paint(); picks.replaceChildren(...await devicePick(() => paint()))
}
async function enter(code, name) {
  stopPreview?.(); audio(); await loadRelays(); store.set('recent', [code, ...store.get('recent', []).filter(c => c !== code)].slice(0, 6))
  room = {code}; Object.assign(room, startRoom(root, code, name, left))
}
function left(why, again) {
  room = null; closeAll(); setTheme(); document.title = NAME; const code = location.hash.slice(1)
  if (fresh) { location.hash = ''; return update() }
  if (again) { sessionStorage.setItem('dr.back', JSON.stringify(again)); return location.reload() }
  root.replaceChildren(el('div.left', {}, el('h1', {}, why || 'You left the call'), el('div.row', {}, el('button.primary.big', {onclick: route}, 'Rejoin'), el('button.big', {onclick: () => { location.hash = '' }}, 'Back to start'))))
}
async function route() {
  if (room) { if (location.hash.slice(1) === room.code) return; const r = room; room = null; await r.close(); closeAll(); setTheme() }
  stopPreview?.(); const raw = location.hash.slice(1), plan = readPlan(raw), code = readCode(raw.split('?')[0])
  if (code && plan && plan.at > Date.now() - 60000) { closeAll(); document.title = plan.title; return countdown(root, plan, () => { location.hash = code }) }
  if (!code) { closeAll(); me.cam = me.mic = true; return landing() }
  if (location.hash.slice(1) !== code) return location.replace('#' + code)
  if (!window.RTCPeerConnection || !navigator.mediaDevices) { root.replaceChildren(el('div.left', {}, el('h1', {}, 'This browser can’t make calls'), el('p', {}, 'Open the link in an up-to-date Chrome, Edge, Firefox or Safari. Links opened inside another app often need “Open in browser”.'))); return }
  let back; try { back = JSON.parse(sessionStorage.getItem('dr.back')); sessionStorage.removeItem('dr.back') } catch {}
  if (back?.code === code && store.get('name')) { me.mic = back.mic; me.cam = back.cam; await initAudio(); if (me.cam) await setCam(true); if (me.mic) await setMic(true); return enter(code, store.get('name')) }
  me.mic = store.get('micOn', true); me.cam = store.get('camOn', true); lobby(code)
}
addEventListener('hashchange', route)
setTheme(); loadOwner().then(route).then(checkUpdate)
