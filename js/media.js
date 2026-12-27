// Your own camera and microphone, with backgrounds, filters and voice changers.
import {store, ticker} from '#util'
import {audio, voiceFx} from '#sounds'

const CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation@0.1.1675465747/'
export const FILTERS = {none: 'none', warm: 'sepia(.28) saturate(1.25) contrast(1.03)', cool: 'saturate(1.05) hue-rotate(-12deg) brightness(1.05)', noir: 'grayscale(1) contrast(1.25)', vivid: 'saturate(1.65) contrast(1.08)', faded: 'saturate(.65) brightness(1.1) contrast(.9)', vintage: 'sepia(.6) contrast(.95) brightness(1.05)', soft: 'brightness(1.08) contrast(.94) blur(.6px)', dream: 'hue-rotate(35deg) saturate(1.3)', negative: 'invert(1)'}
export const BACKDROPS = {none: null, blur: 'blur', 'strong blur': 'blur2', dusk: ['#17323b', '#c9705a', '#ffc46b'], sea: ['#0d4a5a', '#5fb6b0', '#eaf3e4'], forest: ['#12321f', '#4f8a57', '#d9e8b0'], library: 'library', window: 'window', studio: ['#3a3f42', '#6b7276', '#3a3f42'], photo: 'photo'}

export const me = {
  mic: true, cam: true, micId: store.get('micId', ''), camId: store.get('camId', ''),
  filter: store.get('filter', 'none'), backdrop: 'none', voice: 'none', noise: store.get('noise', true), mirror: store.get('mirror', true), hd: store.get('hd', true),
  photo: null, level: 0, out: null, audioTrack: null, blank: null, camTrack: null, onvideo: null, onerror: null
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
export async function setMic(on) { if (on && !raw && !await openMic()) { me.mic = false; if (gain) gain.gain.value = 0; return false } me.mic = on; if (gain) gain.gain.setTargetAtTime(on ? 1 : 0, actx.currentTime, .01); return true }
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
  const needs = me.filter !== 'none' || me.backdrop !== 'none'
  if (!needs) { stopPipe(); swap(rawCam); return }
  if (me.backdrop !== 'none' && !seg) { try { seg = await loadSeg() } catch { me.backdrop = 'none'; me.onerror?.('backdrop', 'failed'); return pipe() } }
  vid ||= Object.assign(document.createElement('video'), {muted: true, playsInline: true}); vid.srcObject = new MediaStream([rawCam]); await vid.play().catch(() => {})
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
  const id = k + w + 'x' + h; if (k !== 'photo' && art[id]) return art[id]
  const c = art[id] = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), b = BACKDROPS[k]
  if (k === 'photo') { if (me.photo) { const s = Math.max(w / me.photo.width, h / me.photo.height); x.drawImage(me.photo, (w - me.photo.width * s) / 2, (h - me.photo.height * s) / 2, me.photo.width * s, me.photo.height * s) } return c }
  if (Array.isArray(b)) { const g = x.createLinearGradient(0, 0, w * .2, h); b.forEach((v, i) => g.addColorStop(i / (b.length - 1), v)); x.fillStyle = g; x.fillRect(0, 0, w, h); return c }
  if (k === 'library') { x.fillStyle = '#2b1d16'; x.fillRect(0, 0, w, h); const cs = ['#7a3b2e', '#2f5d5a', '#c08a3e', '#3d4a68', '#8a8468', '#5a2f3f']; for (let r = 0; r < 5; r++) { let p = 8; const sh = h / 5; while (p < w) { const bw = 12 + Math.random() * 26, bh = sh * (.62 + Math.random() * .25); x.fillStyle = cs[Math.random() * 6 | 0]; x.fillRect(p, (r + 1) * sh - 10 - bh, bw, bh); p += bw + 2 } x.fillStyle = '#4a3224'; x.fillRect(0, (r + 1) * sh - 10, w, 10) } x.filter = 'blur(2px)'; x.drawImage(c, 0, 0) }
  if (k === 'window') { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1b3a4b'); g.addColorStop(.7, '#d98b6a'); g.addColorStop(1, '#ffcf87'); x.fillStyle = '#e8dcc6'; x.fillRect(0, 0, w, h); x.fillStyle = g; for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) x.fillRect(w * (.08 + i * .285), h * (.07 + j * .43), w * .27, h * .4) }
  return c
}
function draw() {
  if (!vid.videoWidth) return
  const w = pcv.width, h = pcv.height, b = me.backdrop, f = FILTERS[me.filter] || 'none'
  if (b === 'none') { pctx.globalCompositeOperation = 'copy'; pctx.filter = f; pctx.drawImage(vid, 0, 0, w, h); return }
  if (seg && !segBusy) { segBusy = true; const t = performance.now(); seg.send({image: vid}).catch(() => {}).finally(() => setTimeout(() => segBusy = false, (performance.now() - t) * (performance.now() - t > 40 ? 1.5 : 0))) }
  pctx.globalCompositeOperation = 'copy'; pctx.filter = 'none'; pctx.drawImage(mask, 0, 0)
  pctx.globalCompositeOperation = 'source-in'; pctx.filter = f; pctx.drawImage(vid, 0, 0, w, h)
  pctx.globalCompositeOperation = 'destination-over'; pctx.filter = 'none'
  if (b.includes('blur')) { const s = small.getContext('2d'); s.filter = `blur(${b === 'blur' ? 2 : 5}px)`; s.drawImage(vid, 0, 0, small.width, small.height); pctx.filter = f; pctx.imageSmoothingQuality = 'high'; pctx.drawImage(small, -8, -8, w + 16, h + 16) }
  else pctx.drawImage(backdropArt(b, w, h), 0, 0)
}
export const devices = async () => { try { return await navigator.mediaDevices.enumerateDevices() } catch { return [] } }
export function closeAll() { stopPipe(); rawCam?.stop(); rawCam = null; raw?.getTracks().forEach(t => t.stop()); raw = null; if (gain) gain.gain.value = 0 }
