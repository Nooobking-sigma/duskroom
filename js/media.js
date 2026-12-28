// Your own camera and microphone, with backgrounds, filters and voice changers.
import {store, ticker} from '#util'
import {audio, voiceFx} from '#sounds'

const CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation@0.1.1675465747/'
export const FILTERS = {none: 'none', warm: 'sepia(.28) saturate(1.25) contrast(1.03)', cool: 'saturate(1.05) hue-rotate(-12deg) brightness(1.05)', noir: 'grayscale(1) contrast(1.25)', vivid: 'saturate(1.65) contrast(1.08)', faded: 'saturate(.65) brightness(1.1) contrast(.9)', vintage: 'sepia(.6) contrast(.95) brightness(1.05)', soft: 'brightness(1.08) contrast(.94) blur(.6px)', dream: 'hue-rotate(35deg) saturate(1.3)', negative: 'invert(1)'}
export const BACKDROPS = {none: null, blur: 'blur', 'strong blur': 'blur2', dusk: ['#17323b', '#c9705a', '#ffc46b'], sea: ['#0d4a5a', '#5fb6b0', '#eaf3e4'], forest: ['#12321f', '#4f8a57', '#d9e8b0'], library: 'library', window: 'window', studio: ['#3a3f42', '#6b7276', '#3a3f42'], color: 'color', photo: 'photo'}

export const FRAMES = {none: 'None', lights: 'Fairy lights', film: 'Film strip', paper: 'Photo card', leaves: 'Autumn', stars: 'Night sky'}
const PLAIN_CAM = {b: 100, c: 100, s: 100, z: 100}
export const me = {
  adj: {...PLAIN_CAM, ...store.get('adj', {})}, frame: store.get('frame', 'none'), boost: store.get('boost', 100),
  mic: true, cam: true, micId: store.get('micId', ''), camId: store.get('camId', ''),
  filter: store.get('filter', 'none'), backdrop: 'none', voice: 'none', noise: store.get('noise', true), mirror: store.get('mirror', true), hd: store.get('hd', true),
  photo: null, photoId: '', color: store.get('bdColor', '#4fa9a2'), level: 0, out: null, audioTrack: null, blank: null, camTrack: null, onvideo: null, onerror: null
}
let actx, raw, rawCam, src, gain, dest, an, fxNode, buf
export async function initAudio() {
  if (dest) return; actx = audio(); dest = actx.createMediaStreamDestination(); gain = actx.createGain(); gain.gain.value = 0; an = actx.createAnalyser(); an.fftSize = 512; buf = new Uint8Array(an.fftSize)
  gain.connect(dest); me.audioTrack = dest.stream.getAudioTracks()[0]
  const c = document.createElement('canvas'); c.width = 16; c.height = 9; c.getContext('2d').fillRect(0, 0, 16, 9); me.blank = c.captureStream(1).getVideoTracks()[0]
  me.out = new MediaStream([me.audioTrack, me.blank])
}
const why = e => ({NotAllowedError: 'blocked', NotFoundError: 'missing', NotReadableError: 'busy', OverconstrainedError: 'missing'}[e?.name] || 'failed')
export async function openMic() {
  await initAudio()
  raw?.getTracks().forEach(t => t.stop()); raw = null
  try { raw = await navigator.mediaDevices.getUserMedia({audio: {deviceId: me.micId ? {ideal: me.micId} : undefined, echoCancellation: true, noiseSuppression: me.noise, autoGainControl: true}}) } catch (e) { me.onerror?.('mic', why(e)); return false }
  raw.getAudioTracks()[0].onended = () => { raw = null; me.onerror?.('mic', 'lost') }
  wire(); return true
}
function wire() { if (!raw) return; try { src?.disconnect() } catch {} fxNode?.stop(); src = actx.createMediaStreamSource(raw); src.connect(an); fxNode = voiceFx(actx, src, me.voice); src.connect(an); fxNode.out.connect(gain) }
export const setVoice = v => { me.voice = v; wire() }
export async function setMic(on) { if (on && !raw && !await openMic()) { me.mic = false; if (gain) gain.gain.value = 0; return false } me.mic = on; if (gain) gain.gain.setTargetAtTime(on ? me.boost / 100 : 0, actx.currentTime, .01); return true }
export const setBoost = v => { me.boost = v; store.set('boost', v); if (gain && me.mic && raw) gain.gain.setTargetAtTime(v / 100, actx.currentTime, .02) }
export const resetCam = () => { me.adj = {...PLAIN_CAM}; store.del('adj') }
const touched = () => Object.keys(PLAIN_CAM).some(k => me.adj[k] !== 100)
export const hasMic = () => !!raw
export function micLevel() { if (!raw || !an) return 0; an.getByteTimeDomainData(buf); let s = 0; for (const v of buf) s += (v - 128) ** 2; return Math.min(1, Math.sqrt(s / buf.length) / 38) }

export async function setCam(on) {
  if (!on) { stopPipe(); rawCam?.stop(); rawCam = null; me.cam = false; swap(null); return true }
  await initAudio(); rawCam?.stop()
  try { const s = await navigator.mediaDevices.getUserMedia({video: {deviceId: me.camId ? {ideal: me.camId} : undefined, width: {ideal: me.hd ? 1280 : 640}, height: {ideal: me.hd ? 720 : 360}, frameRate: {ideal: 30}}}); rawCam = s.getVideoTracks()[0] } catch (e) { rawCam = null; me.cam = false; swap(null); me.onerror?.('cam', why(e)); return false }
  const mine = rawCam; rawCam.onended = () => { if (rawCam === mine) { setCam(false); me.onerror?.('cam', 'lost') } }
  me.cam = true; await pipe(); return true
}
function swap(t) { const old = me.camTrack, now = t || me.blank; me.camTrack = t; if (me.out) { for (const x of me.out.getVideoTracks()) if (x !== now) me.out.removeTrack(x); me.out.addTrack(now) } me.onvideo?.(t || me.blank, old || me.blank); if (old && old !== rawCam && old !== t) old.stop() }

let stop = null, seg = null, segBusy = false, pcv, pctx, vid, mask, small
const stopPipe = () => { stop?.(); stop = null; if (vid) vid.srcObject = null }
export async function pipe() {
  if (!rawCam) return
  const needs = me.filter !== 'none' || me.backdrop !== 'none' || me.frame !== 'none' || touched()
  if (!needs) { stopPipe(); swap(rawCam); return }
  if (me.backdrop !== 'none' && !seg) { try { seg = await loadSeg() } catch { me.backdrop = 'none'; me.onerror?.('backdrop', 'failed'); return pipe() } }
  vid ||= Object.assign(document.createElement('video'), {muted: true, playsInline: true}); if (vid.srcObject?.getVideoTracks()[0] !== rawCam) { vid.srcObject = new MediaStream([rawCam]); await vid.play().catch(() => {}) }
  if (stop) return
  pcv = document.createElement('canvas'); pctx = pcv.getContext('2d'); mask = document.createElement('canvas'); small = document.createElement('canvas')
  const w = pcv.width = vid.videoWidth || 1280, h = pcv.height = vid.videoHeight || 720; mask.width = w; mask.height = h; small.width = w >> 3; small.height = h >> 3
  stop = ticker(30, draw); draw(); swap(pcv.captureStream(30).getVideoTracks()[0])
}
function loadSeg() {
  return new Promise((ok, no) => {
    const t = setTimeout(() => no(Error('slow')), 20000), s = document.createElement('script'); s.src = CDN + 'selfie_segmentation.js'; s.crossOrigin = 'anonymous'; s.onerror = no
    s.onload = async () => { try { const m = new window.SelfieSegmentation({locateFile: f => CDN + f}); m.setOptions({modelSelection: 1}); m.onResults(r => { const x = mask.getContext('2d'); x.globalCompositeOperation = 'copy'; x.filter = 'blur(3px)'; x.drawImage(r.segmentationMask, 0, 0, mask.width, mask.height) }); await m.initialize(); clearTimeout(t); ok(m) } catch (e) { no(e) } }
    document.head.append(s)
  })
}
const art = {}
function backdropArt(k, w, h) {
  const id = k + w + 'x' + h + (k === 'photo' ? me.photoId : k === 'color' ? me.color : ''); if (art[id]) return art[id]
  if (k === 'photo' || k === 'color') for (const o in art) if (o.startsWith(k)) delete art[o]
  const c = art[id] = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), b = BACKDROPS[k]
  if (k === 'photo') { if (me.photo) { const s = Math.max(w / me.photo.width, h / me.photo.height); x.drawImage(me.photo, (w - me.photo.width * s) / 2, (h - me.photo.height * s) / 2, me.photo.width * s, me.photo.height * s) } return c }
  if (k === 'color') { x.fillStyle = me.color; x.fillRect(0, 0, w, h); return c }
  if (Array.isArray(b)) { const g = x.createLinearGradient(0, 0, w * .2, h); b.forEach((v, i) => g.addColorStop(i / (b.length - 1), v)); x.fillStyle = g; x.fillRect(0, 0, w, h); return c }
  if (k === 'library') { x.fillStyle = '#2b1d16'; x.fillRect(0, 0, w, h); const cs = ['#7a3b2e', '#2f5d5a', '#c08a3e', '#3d4a68', '#8a8468', '#5a2f3f']; for (let r = 0; r < 5; r++) { let p = 8; const sh = h / 5; while (p < w) { const bw = 12 + Math.random() * 26, bh = sh * (.62 + Math.random() * .25); x.fillStyle = cs[Math.random() * 6 | 0]; x.fillRect(p, (r + 1) * sh - 10 - bh, bw, bh); p += bw + 2 } x.fillStyle = '#4a3224'; x.fillRect(0, (r + 1) * sh - 10, w, 10) } x.filter = 'blur(2px)'; x.drawImage(c, 0, 0) }
  if (k === 'window') { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1b3a4b'); g.addColorStop(.7, '#d98b6a'); g.addColorStop(1, '#ffcf87'); x.fillStyle = '#e8dcc6'; x.fillRect(0, 0, w, h); x.fillStyle = g; for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) x.fillRect(w * (.08 + i * .285), h * (.07 + j * .43), w * .27, h * .4) }
  return c
}
// Drawn once per size, then laid over every picture. Left and right match, because people see each other unmirrored.
const frames = {}
function frameArt(k, w, h) {
  const id = k + w + 'x' + h; if (frames[id]) return frames[id]; const c = frames[id] = document.createElement('canvas'), x = c.getContext('2d'); c.width = w; c.height = h; const u = h / 100, both = f => { f(1); x.save(); x.translate(w, 0); x.scale(-1, 1); f(-1); x.restore() }, dot = (a, b, r, col) => { x.fillStyle = col; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill() }
  if (k === 'lights') both(() => { x.strokeStyle = '#10242c'; x.lineWidth = u * .7; x.beginPath(); x.moveTo(0, 5 * u); for (let i = 0; i < 2; i++) x.quadraticCurveTo(w * (.125 + i * .25), 17 * u, w * (.25 + i * .25), 5 * u); x.stroke(); ['#ffc46b', '#e2736b', '#7cc4c0', '#ffe3b0', '#9ad08f', '#ffc46b', '#e2736b', '#7cc4c0'].forEach((col, i) => { const p = (i % 4 + .5) / 4, a = w * ((i / 4 | 0) + p) / 4, b = (5 + 24 * p * (1 - p)) * u + 2.4 * u; x.shadowColor = col; x.shadowBlur = 5 * u; dot(a, b, 1.9 * u, col); x.shadowBlur = 0 }) })
  if (k === 'film') { x.fillStyle = '#0c0f10'; x.fillRect(0, 0, w, 11 * u); x.fillRect(0, h - 11 * u, w, 11 * u); x.fillStyle = '#f1ead8'; const n = 16, s = w / n; for (let i = 0; i < n; i++) for (const y of [3 * u, h - 8 * u]) { x.beginPath(); x.roundRect(i * s + s * .28, y, s * .44, 5 * u, u); x.fill() } }
  if (k === 'paper') { x.fillStyle = '#fbf6ea'; x.beginPath(); x.rect(0, 0, w, h); x.roundRect(5 * u, 5 * u, w - 10 * u, h - 23 * u, 1.5 * u); x.fill('evenodd'); x.strokeStyle = '#00000022'; x.lineWidth = u * .4; x.strokeRect(5 * u, 5 * u, w - 10 * u, h - 23 * u) }
  if (k === 'leaves') both(() => { const cs = ['#d4574e', '#e58a3c', '#c98a2e', '#a8453a', '#e9b44c']; for (let i = 0; i < 26; i++) { const q = i / 26, side = i % 2, a = side ? (2 + (i * 7 % 9)) * u : q * w * .5, b = side ? h - q * h * .8 : h - (1 + i * 5 % 7) * u; x.save(); x.translate(a, b); x.rotate(i * 1.7); x.fillStyle = cs[i % 5]; x.beginPath(); x.moveTo(0, -6 * u); x.quadraticCurveTo(5 * u, -1 * u, 0, 6 * u); x.quadraticCurveTo(-5 * u, -1 * u, 0, -6 * u); x.fill(); x.strokeStyle = '#0002'; x.lineWidth = u * .4; x.beginPath(); x.moveTo(0, -5 * u); x.lineTo(0, 7 * u); x.stroke(); x.restore() } })
  if (k === 'stars') { const g = x.createRadialGradient(w / 2, h / 2, h * .42, w / 2, h / 2, w * .62); g.addColorStop(0, '#0c142000'); g.addColorStop(1, '#0c1420e6'); x.fillStyle = g; x.fillRect(0, 0, w, h); both(() => { for (let i = 0; i < 34; i++) { const a = (i * 37 % 100) / 100 * w * .5, b = (i * 61 % 100) / 100 * h; if (Math.hypot((a - w / 2) / w, (b - h / 2) / h) > .4) dot(a, b, (.35 + i % 3 * .3) * u, i % 4 ? '#fff8e0' : '#ffd98a') } }) }
  return c
}
// Zoom happens around the middle of the picture.
const zoomed = (g, w, h) => { const z = Math.max(1, me.adj.z / 100); g.setTransform(z, 0, 0, z, w / 2 * (1 - z), h / 2 * (1 - z)) }
function draw() {
  if (!vid.videoWidth) return
  paintCam(); pctx.setTransform(1, 0, 0, 1, 0, 0)
  if (me.frame !== 'none' && Object.hasOwn(FRAMES, me.frame)) { pctx.globalCompositeOperation = 'source-over'; pctx.filter = 'none'; pctx.drawImage(frameArt(me.frame, pcv.width, pcv.height), 0, 0) }
}
function paintCam() {
  const w = pcv.width, h = pcv.height, b = me.backdrop, A = me.adj, f = [FILTERS[me.filter], A.b !== 100 && `brightness(${A.b / 100})`, A.c !== 100 && `contrast(${A.c / 100})`, A.s !== 100 && `saturate(${A.s / 100})`].filter(q => q && q !== 'none').join(' ') || 'none'
  pctx.setTransform(1, 0, 0, 1, 0, 0)
  if (b === 'none') { pctx.globalCompositeOperation = 'copy'; pctx.filter = f; zoomed(pctx, w, h); pctx.drawImage(vid, 0, 0, w, h); return }
  if (seg && !segBusy) { segBusy = true; const t = performance.now(); seg.send({image: vid}).catch(() => {}).finally(() => setTimeout(() => segBusy = false, (performance.now() - t) * (performance.now() - t > 40 ? 1.5 : 0))) }
  pctx.globalCompositeOperation = 'copy'; pctx.filter = 'none'; zoomed(pctx, w, h); pctx.drawImage(mask, 0, 0)
  pctx.globalCompositeOperation = 'source-in'; pctx.filter = f; pctx.drawImage(vid, 0, 0, w, h)
  pctx.globalCompositeOperation = 'destination-over'; pctx.filter = 'none'
  if (b.includes('blur')) { const s = small.getContext('2d'); s.filter = `blur(${b === 'blur' ? 2 : 5}px)`; s.drawImage(vid, 0, 0, small.width, small.height); pctx.filter = f; pctx.imageSmoothingQuality = 'high'; pctx.drawImage(small, -8, -8, w + 16, h + 16) }
  else { pctx.setTransform(1, 0, 0, 1, 0, 0); pctx.drawImage(backdropArt(b, w, h), 0, 0) }
}
// ---- your own background photos, kept in this browser
const pdb = (mode, f) => new Promise((ok, no) => { const r = indexedDB.open('duskroom-photos', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onerror = () => no(r.error); r.onsuccess = () => { const q = f(r.result.transaction('p', mode).objectStore('p')); q.onsuccess = () => { ok(q.result); r.result.close() }; q.onerror = () => no(q.error) } })
let shots = null
export async function photos() { if (!shots) { let l = []; try { l = await pdb('readonly', s => s.get('list')) || [] } catch {} shots = l.map(p => ({...p, url: URL.createObjectURL(p.blob)})) } return shots }
const keep = () => pdb('readwrite', s => s.put(shots.map(({id, blob}) => ({id, blob})), 'list')).catch(() => {})
export async function addPhoto(file) {
  const b = await createImageBitmap(file), k = Math.min(1, Math.max(1280 / b.width, 720 / b.height)), c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close()
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .88)), p = {id: crypto.randomUUID().slice(0, 8), blob, url: URL.createObjectURL(blob)}
  await photos(); shots.unshift(p); while (shots.length > 12) URL.revokeObjectURL(shots.pop().url); keep(); return p
}
export async function usePhoto(p) { const b = await createImageBitmap(p.blob); me.photo?.close?.(); me.photo = b; me.photoId = p.id; me.backdrop = 'photo' }
export async function dropPhoto(p) { shots = shots.filter(q => q !== p); URL.revokeObjectURL(p.url); keep(); if (me.photoId === p.id) { me.photoId = ''; if (me.backdrop === 'photo') me.backdrop = 'none' } }
export const devices = async () => { try { return await navigator.mediaDevices.enumerateDevices() } catch { return [] } }
export function closeAll() { stopPipe(); rawCam?.stop(); rawCam = null; raw?.getTracks().forEach(t => t.stop()); raw = null; if (gain) gain.gain.value = 0 }
