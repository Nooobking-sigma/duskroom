// Full-screen particle effects on one canvas. Sleeps when nothing is falling.
import {pick} from '#util'
let cv, g, ps = [], raf = 0, last = 0, rain = null
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const COL = ['#ffc46b', '#ffe3b0', '#e2736b', '#7cc4c0', '#f4f0e6', '#9ad08f']
function boot() {
  if (!cv) { cv = document.createElement('canvas'); cv.id = 'fx'; cv.setAttribute('aria-hidden', 'true'); document.body.append(cv); g = cv.getContext('2d'); addEventListener('resize', fit); fit() }
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(step) }
}
const fit = () => { cv.width = innerWidth; cv.height = innerHeight }
const add = p => { if (ps.length < 700) ps.push({life: 1, fade: .003, vx: 0, vy: 0, ay: 0, r: 0, vr: 0, s: 8, drag: 1, ...p}) }
function step(t) {
  const k = Math.min(3, (t - last) / 16.7); last = t; g.clearRect(0, 0, cv.width, cv.height)
  if (rain && t < rain.until) { if (Math.random() < rain.rate * k) rain.make() } else rain = null
  ps = ps.filter(p => p.life > 0 && p.y < cv.height + 90 && p.y > -220)
  for (const p of ps) {
    p.vy += p.ay * k; p.vx *= p.drag; p.vy *= p.drag; p.x += p.vx * k + (p.sway ? Math.sin(t / 500 + p.ph) * p.sway : 0); p.y += p.vy * k; p.r += p.vr * k; p.life -= p.fade * k
    if (p.fuse && p.vy >= -1.5) { p.life = 0; pop(p.x, p.y) }
    g.globalAlpha = Math.max(0, Math.min(1, p.life * 2.5)); g.save(); g.translate(p.x, p.y); g.rotate(p.r)
    if (p.e) { g.font = p.s + 'px system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"'; g.textAlign = 'center'; g.fillText(p.e, 0, 0) }
    else { g.fillStyle = p.c; if (p.dot) { g.beginPath(); g.arc(0, 0, p.s, 0, 7); g.fill() } else g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2) }
    g.restore()
  }
  g.globalAlpha = 1
  raf = ps.length || rain ? requestAnimationFrame(step) : (g.clearRect(0, 0, cv.width, cv.height), 0)
}
const pop = (x, y) => { const c = pick(COL); for (let i = 0; i < 46; i++) { const a = Math.random() * 6.3, v = 1 + Math.random() * 6; add({x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, ay: .05, drag: .975, c: Math.random() < .2 ? '#fff' : c, dot: 1, s: 1.5 + Math.random() * 1.8, fade: .014}) } }
const R = {
  confetti() { for (const side of [0, 1]) for (let i = 0; i < 90; i++) add({x: side * cv.width, y: cv.height * .75, vx: (side ? -1 : 1) * (3 + Math.random() * 15), vy: -7 - Math.random() * 15, ay: .32, drag: .985, r: Math.random() * 6, vr: Math.random() * .3 - .15, c: pick(COL), s: 7 + Math.random() * 8, fade: .004}) },
  fireworks() { rain = {until: performance.now() + 4200, rate: .055, make: () => add({x: cv.width * (.15 + Math.random() * .7), y: cv.height, vx: Math.random() * 2 - 1, vy: -10 - Math.random() * cv.height / 130, ay: .19, dot: 1, s: 2.5, c: '#ffe3b0', fuse: 1, fade: .001})}; rain.make() },
  hearts() { fall(['❤️', '💛', '🧡', '💗'], 1) }, balloons() { fall(['🎈'], 1) }, snow() { rain = {until: performance.now() + 9000, rate: .7, make: () => add({x: Math.random() * cv.width, y: -10, vy: 1 + Math.random() * 1.6, sway: .7, ph: Math.random() * 6, dot: 1, s: 1.5 + Math.random() * 3, c: '#fff', fade: .0008})} },
  stars() { fall(['⭐', '✨', '🌟']) }, money() { fall(['💸', '💵', '🪙']) }, ghosts() { fall(['👻'], 1) }, petals() { fall(['🌸', '🌺']) }, leaves() { fall(['🍂', '🍁']) }
}
function fall(es, up) { rain = {until: performance.now() + 3800, rate: .28, make: () => add({e: pick(es), x: Math.random() * cv.width, y: up ? cv.height + 40 : -40, vy: (up ? -1 : 1) * (2.4 + Math.random() * 3), sway: 1, ph: Math.random() * 6, s: 24 + Math.random() * 26, vr: up ? 0 : Math.random() * .04 - .02, fade: .0015})} }
export const EFFECTS = Object.keys(R)
export function effect(name, emoji) {
  boot(); if (calm()) { for (let i = 0; i < 12; i++) add({e: emoji || '✨', x: Math.random() * cv.width, y: Math.random() * cv.height, s: 30, fade: .012}); return }
  if (name === 'emoji') fall([emoji || '🎉']); else if (Object.hasOwn(R, name)) R[name]()
}
export const clearEffects = () => { ps = []; rain = null }
