// Your profile: picture, background, colours, effects. Saved on this device and sent straight to the people in your call.
import {el, store, toast, str, clamp, hue, initials} from '#util'

export const SHAPES = {circle: 'Circle', rounded: 'Rounded', square: 'Square', hexagon: 'Hexagon', diamond: 'Diamond', arch: 'Arch'}
export const SCENES = {none: 'None', stars: 'Stars', snow: 'Snow', rain: 'Rain', bubbles: 'Bubbles', shine: 'Shine'}
export const FONTS = {normal: '', serif: '"Young Serif",Georgia,serif', mono: 'ui-monospace,Consolas,Menlo,monospace', hand: '"Segoe Print","Bradley Hand",cursive', heavy: 'Impact,"Arial Black",sans-serif'}
const BLENDS = [['#17323b', '#f6c078'], ['#ff5f6d', '#ffc371'], ['#614385', '#516395'], ['#0f2027', '#2c7a7b'], ['#f857a6', '#ff5858'], ['#11998e', '#a8e063'], ['#1f1c2c', '#928dab'], ['#355c7d', '#c06c84']]
const PIC_MAX = 700000, IMG_MAX = 600000, GIF_FILE = 500 * 1024
const DEF = {pic: '', emoji: '', x: 50, y: 50, zoom: 1, shape: 'circle', ring: '', size: 30, bg: 'room', c1: '#17323b', c2: '#f6c078', deg: 160, img: '', dim: 0, scene: 'none', frame: '', ink: '', font: 'normal', bio: ''}

const hex = (v, d = '') => /^#[0-9a-f]{6}$/i.test(v) ? v : d, num = (v, a, b, d) => Number.isFinite(+v) ? clamp(+v, a, b) : d, one = (v, o, d) => typeof v === 'string' && Object.hasOwn(o, v) ? v : d
const image = (v, max) => typeof v === 'string' && v.length <= max && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+=*$/.test(v) ? v : ''
// Everything from other people goes through here, so a tampered profile can only ever be a picture, a colour or plain text.
export function clean(d) {
  d = d && typeof d === 'object' ? d : {}
  return {pic: image(d.pic, PIC_MAX), emoji: str(d.emoji, 12), x: num(d.x, 0, 100, 50), y: num(d.y, 0, 100, 50), zoom: num(d.zoom, 1, 3, 1), shape: one(d.shape, SHAPES, 'circle'), ring: hex(d.ring), size: num(d.size, 18, 46, 30),
    bg: ['room', 'solid', 'blend', 'image'].includes(d.bg) ? d.bg : 'room', c1: hex(d.c1, DEF.c1), c2: hex(d.c2, DEF.c2), deg: num(d.deg, 0, 360, 160), img: image(d.img, IMG_MAX), dim: num(d.dim, 0, 80, 0), scene: one(d.scene, SCENES, 'none'), frame: hex(d.frame), ink: hex(d.ink), font: one(d.font, FONTS, 'normal'), bio: str(d.bio, 200)}
}
let cur = clean(store.get('profile', {}))
export const myProfile = () => cur
export const isPlain = p => JSON.stringify(p) === JSON.stringify(DEF)
export const PLAIN = Object.freeze(clean({}))
function save(p) { cur = clean(p); try { localStorage.setItem('dr.profile', JSON.stringify(cur)); return true } catch { return false } }

// ---- drawing it
const backing = p => p.bg === 'solid' ? p.c1 : p.bg === 'blend' ? `linear-gradient(${p.deg}deg,${p.c1},${p.c2})` : p.bg === 'image' && p.img ? '#0b171b' : ''
export function avatar(p, name, uid, cls = '') {
  const k = p.pic ? el('img', {src: p.pic, alt: '', draggable: false, style: `object-position:${p.x}% ${p.y}%;transform:scale(${p.zoom});transform-origin:${p.x}% ${p.y}%`}) : el('span', {}, p.emoji || initials(name || '?'))
  return el('span.avatar.sh-' + p.shape + (p.ring ? '.ring' : '') + (p.emoji && !p.pic ? '.em' : '') + cls, {style: `--h:${hue(uid || name || 'x')};${p.ring ? `--ring:${p.ring}` : ''}`}, el('i', {}, k))
}
export function dress(d, p, name, uid) {
  const b = backing(p); d.classList.toggle('own', !!b); d.style.background = b; d.style.setProperty('--as', p.size)
  d.replaceChildren(...[p.bg === 'image' && p.img && el('img.bgimg', {src: p.img, alt: '', draggable: false}), p.bg === 'image' && p.dim > 0 && el('div.shade', {style: `opacity:${p.dim / 100}`}), p.scene !== 'none' && el('div.scene.sc-' + p.scene),
    el('div.face', {}, p.pic || p.emoji || p.ring ? avatar(p, name, uid) : el('span.ini', {}, initials(name || '?')))].filter(Boolean))
}
export const nameStyle = (n, p) => { n.style.color = p.ink; n.style.fontFamily = FONTS[p.font] || ''; return n }

// ---- a person's card
export function showCard(p, name, uid, status) {
  document.querySelector('dialog.pcard')?.remove()
  const top = el('div.pbanner', {style: `--h:${hue(uid || name)}`}), b = backing(p); if (b) top.style.background = b
  if (p.bg === 'image' && p.img) top.append(el('img.bgimg', {src: p.img, alt: ''})); if (p.scene !== 'none') top.append(el('div.scene.sc-' + p.scene))
  const d = el('dialog.pcard', {onclose: () => setTimeout(() => d.remove(), 260), onclick: e => { if (e.target === d) d.close() }}, top, avatar(p, name, uid, '.xl'), el('div.pinfo', {}, nameStyle(el('h2', {}, name), p), status ? el('p.dim', {}, status) : null, p.bio ? el('p.pbio', {}, p.bio) : null, el('button', {onclick: () => d.close()}, 'Close')))
  document.body.append(d); d.tabIndex = -1; d.showModal(); d.focus()
}

// ---- pictures: shrunk here before anyone receives them
const dataUrl = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b) })
async function shrink(file, side, max, note) {
  if (file.type === 'image/gif') { if (file.size <= GIF_FILE) return image(await dataUrl(file), max); note?.('That GIF is over 500 KB, so it will show as a still picture.') }
  const b = await createImageBitmap(file); let k = Math.min(1, side / Math.max(b.width, b.height))
  for (let i = 0; i < 7; i++, k *= .8) {
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k)); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, c.width, c.height)
    let u = c.toDataURL('image/webp', .84); if (!u.startsWith('data:image/webp')) u = c.toDataURL('image/png').length < max / 2 ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', .84)
    if (u.length <= max) return u
  }
  throw Error('too big')
}

// ---- the editor. hooks: {name, setName, status, setStatus, change}
export function openProfile(hooks = {}) {
  document.querySelector('dialog.profile')?.remove()
  let p = {...cur}, name = hooks.name ?? store.get('name', ''), told = false
  const dark = el('div.dark'), nm = el('span.nm'), pane = el('div.pane', {}, dark), prev = el('div.tile.ptile', {}, pane, el('div.sill', {}, nm)), form = el('div.pform')
  const show = () => { const q = clean(p); dress(dark, q, name || 'You', 'me'); prev.style.setProperty('--h', hue('me')); q.frame ? prev.style.setProperty('--own', q.frame) : prev.style.removeProperty('--own'); prev.classList.toggle('owncolor', !!q.frame); nm.textContent = name || 'You'; nameStyle(nm, q) }
  const put = (d, again) => { Object.assign(p, d); if (!save(p) && !told) { told = true; toast('Your browser is out of space, so this profile only lasts until you close the page.', {kind: 'bad', ms: 7000}) } show(); hooks.change?.(); if (again) build() }
  const chips = (o, v, f) => el('div.chips', {}, Object.entries(o).map(([k, t]) => el('button' + (k === v ? '.on' : ''), {type: 'button', 'aria-pressed': String(k === v), onclick: () => f(k)}, t)))
  const slide = (label, k, a, b, step = 1) => el('label.pslide', {}, el('span', {}, label), el('input', {type: 'range', min: a, max: b, step, value: p[k], oninput: e => put({[k]: +e.target.value})}))
  const colour = (label, k, clear, start = '#ffc46b') => el('div.pcolor', {}, el('label', {}, el('input', {type: 'color', value: p[k] || start, 'aria-label': label, oninput: e => put({[k]: e.target.value}), onchange: () => build()}), el('span', {}, label)), clear && p[k] ? el('button.link', {type: 'button', onclick: () => put({[k]: ''}, true)}, 'Clear') : null)
  const upload = (label, k, side, max, extra = {}) => { const f = el('input', {type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif,image/*', hidden: true, onchange: async () => { const file = f.files[0]; f.value = ''; if (!file) return; try { const u = await shrink(file, side, max, t => toast(t, {ms: 6000})); if (!u) throw 0; put({[k]: u, ...extra}, true) } catch { toast('That picture couldn’t be opened', {kind: 'bad'}) } }}); return [el('button', {type: 'button', icon: 'image', onclick: () => f.click()}, label), f] }
  const text = (label, v, max, f, tag = 'input') => el('label.field', {}, el('span', {}, label), el(tag, {value: v, maxLength: max, rows: 2, oninput: e => f(e.target.value)}))
  function build() {
    const emoji = el('input.pemoji', {value: p.emoji, maxLength: 12, placeholder: '😎', 'aria-label': 'Emoji as picture', onchange: e => put({emoji: e.target.value.trim(), ...(e.target.value.trim() ? {pic: ''} : {})}, true)})
    form.replaceChildren(
      el('section', {}, el('h3', {}, 'Picture'), el('div.row', {}, upload(p.pic ? 'Change picture' : 'Upload picture', 'pic', 512, PIC_MAX, {emoji: '', x: 50, y: 50, zoom: 1}), p.pic ? el('button', {type: 'button', onclick: () => put({pic: ''}, true)}, 'Remove') : null, el('label.pem', {}, 'or an emoji', emoji)),
        chips(SHAPES, p.shape, k => put({shape: k}, true)), p.pic ? [slide('Zoom', 'zoom', 1, 3, .05), slide('Left to right', 'x', 0, 100), slide('Up and down', 'y', 0, 100)] : null, slide('Size', 'size', 18, 46), colour('Ring', 'ring', true)),
      el('section', {}, el('h3', {}, 'Background'), chips({room: 'Curtains', solid: 'Colour', blend: 'Blend', image: 'Picture'}, p.bg, k => put({bg: k}, true)),
        p.bg === 'solid' ? colour('Colour', 'c1') : null,
        p.bg === 'blend' ? [el('div.pblends', {}, BLENDS.map(([a, b]) => el('button', {type: 'button', 'aria-label': `Blend ${a} to ${b}`, style: `background:linear-gradient(160deg,${a},${b})`, onclick: () => put({c1: a, c2: b}, true)}))), el('div.row', {}, colour('From', 'c1'), colour('To', 'c2')), slide('Angle', 'deg', 0, 360)] : null,
        p.bg === 'image' ? [el('div.row', {}, upload(p.img ? 'Change background' : 'Upload background', 'img', 1280, IMG_MAX), p.img ? el('button', {type: 'button', onclick: () => put({img: ''}, true)}, 'Remove') : null), p.img ? slide('Darken', 'dim', 0, 80) : null] : null,
        el('h3', {}, 'Moving effect'), chips(SCENES, p.scene, k => put({scene: k}, true))),
      el('section', {}, el('h3', {}, 'Name and frame'), text('Name', name, 32, v => { name = v; show(); clearTimeout(form.t); form.t = setTimeout(pushName, 600) }), hooks.setStatus ? text('Status', hooks.status || '', 40, v => { hooks.status = v; clearTimeout(form.s); form.s = setTimeout(() => hooks.setStatus(v.trim()), 600) }) : null,
        text('About you', p.bio, 200, v => put({bio: v}), 'textarea'), chips(Object.fromEntries(Object.keys(FONTS).map(k => [k, k[0].toUpperCase() + k.slice(1)])), p.font, k => put({font: k}, true)), el('div.row', {}, colour('Name colour', 'ink', true, '#f4ead6'), colour('Window frame', 'frame', true))),
      el('button.link', {type: 'button', onclick: () => { p = {...DEF}; put({}, true) }}, 'Reset to the plain look'))
  }
  const pushName = () => { const v = name.trim(); if (!v) return; const r = hooks.setName ? hooks.setName(v) : (store.set('name', v), v); if (r && r !== v) { name = r; build(); show() } }
  const d = el('dialog.profile', {onclose: () => { clearTimeout(form.t); pushName(); if (hooks.setStatus) hooks.setStatus((hooks.status || '').trim()); setTimeout(() => d.remove(), 260) }, onclick: e => { if (e.target === d) d.close() }}, el('div.dlg-head', {}, el('h2', {}, 'Your profile'), el('button.primary', {onclick: () => d.close()}, 'Done')), el('div.pbody', {}, el('div.pside', {}, prev, el('p.hint', {}, 'This shows when your camera is off, and next to your name. It stays on this device and goes only to people in your calls.')), form))
  build(); show(); document.body.append(d); d.tabIndex = -1; d.showModal(); d.focus()
}
