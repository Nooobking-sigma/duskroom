// Every sound is synthesised here, so there are no audio files to load or license.
let ctx, out, sfxGain, ambGain
export function audio() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)()
    out = ctx.createDynamicsCompressor(); out.connect(ctx.destination)
    sfxGain = ctx.createGain(); sfxGain.gain.value = .5; sfxGain.connect(out)
    ambGain = ctx.createGain(); ambGain.gain.value = .22; ambGain.connect(out)
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}
export const setSfxVolume = v => { audio(); sfxGain.gain.value = v }
let nbuf
const noise = () => { if (!nbuf) { nbuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1 } const n = ctx.createBufferSource(); n.buffer = nbuf; n.loop = true; return n }
function tone(f, t, d, {type = 'sine', v = .3, to, a = .005} = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain(), s = ctx.currentTime + t
  o.type = type; o.frequency.setValueAtTime(f, s); if (to) o.frequency.exponentialRampToValueAtTime(to, s + d)
  g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(v, s + a); g.gain.exponentialRampToValueAtTime(.0008, s + d)
  o.connect(g).connect(sfxGain); o.start(s); o.stop(s + d + .05)
}
function burst(t, d, {f = 1000, q = 1, v = .3, type = 'bandpass', to} = {}) {
  const n = noise(), b = ctx.createBiquadFilter(), g = ctx.createGain(), s = ctx.currentTime + t
  b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, s); if (to) b.frequency.exponentialRampToValueAtTime(to, s + d)
  g.gain.setValueAtTime(v, s); g.gain.exponentialRampToValueAtTime(.0008, s + d)
  n.connect(b).connect(g).connect(sfxGain); n.start(s, Math.random()); n.stop(s + d + .05)
}
const S = {
  join: () => { tone(523, 0, .25, {v: .16}); tone(784, .1, .4, {v: .16}) },
  leave: () => { tone(659, 0, .2, {v: .13}); tone(440, .1, .35, {v: .13}) },
  message: () => tone(880, 0, .18, {v: .12, to: 990}),
  hand: () => { tone(660, 0, .18, {v: .15, type: 'triangle'}); tone(880, .12, .3, {v: .15, type: 'triangle'}) },
  on: () => tone(620, 0, .1, {v: .1, to: 780}), off: () => tone(620, 0, .1, {v: .1, to: 440}),
  ding: () => { tone(1568, 0, 1.4, {v: .25}); tone(3136, 0, .8, {v: .07}) },
  tada: () => [[392, 0], [523, .12], [659, .12], [784, .12], [1047, .14]].forEach(([f, t], i) => tone(f, t, i ? 1.1 : .14, {type: 'sawtooth', v: .1})),
  airhorn: () => [0, .22, .44].forEach((t, i) => [466, 470, 587].forEach(f => tone(f, t, i == 2 ? .9 : .17, {type: 'sawtooth', v: .13, a: .01}))),
  applause: () => { for (let i = 0; i < 130; i++) burst(Math.random() * 2.6, .05, {f: 900 + Math.random() * 1600, q: 1.5, v: .16}) },
  drumroll: () => { for (let i = 0; i < 48; i++) burst(i * .042, .07, {f: 220, q: .8, v: .1 + i * .006}); burst(2.05, .9, {f: 6000, type: 'highpass', v: .3}); tone(80, 2.05, .4, {v: .5}) },
  rimshot: () => { burst(0, .09, {f: 400, v: .5}); burst(.17, .09, {f: 400, v: .5}); burst(.42, .6, {f: 7000, type: 'highpass', v: .28}); tone(90, .42, .25, {v: .5}) },
  sad: () => [[311, 0], [294, .32], [277, .64], [262, .96]].forEach(([f, t], i) => tone(f, t, i == 3 ? 1.2 : .3, {type: 'sawtooth', v: .13, to: i == 3 ? 233 : f})),
  boo: () => { for (let i = 0; i < 6; i++) tone(150 + i * 9, i * .02, 1.4, {type: 'sawtooth', v: .05, to: 110}) },
  boing: () => { tone(160, 0, .5, {to: 620, v: .35}); tone(620, .25, .4, {to: 210, v: .2}) },
  laser: () => [0, .14, .28].forEach(t => tone(1900, t, .16, {type: 'square', to: 180, v: .1})),
  pop: () => tone(420, 0, .09, {to: 1100, v: .4}),
  buzzer: () => { tone(116, 0, .7, {type: 'square', v: .18}); tone(123, 0, .7, {type: 'square', v: .18}) },
  level: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * .08, .2, {type: 'square', v: .08})),
  crickets: () => { for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) tone(4300, k * .7 + i * .06, .05, {v: .09}) },
  thunder: () => { burst(0, .3, {f: 2500, v: .5, to: 200}); burst(.1, 3, {f: 130, type: 'lowpass', v: .9}) },
  whoosh: () => burst(0, .6, {f: 300, to: 3200, q: 1.2, v: .45}),
  knock: () => [0, .17, .34].forEach(t => { tone(170, t, .1, {v: .5, to: 90}); burst(t, .04, {f: 900, v: .2}) }),
  poke: () => [0, .15, .5, .65].forEach(t => tone(988, t, .12, {type: 'triangle', v: .28})),
  tick: () => tone(1000, 0, .05, {type: 'square', v: .07}),
  gong: () => [98, 147, 196, 262, 311].forEach((f, i) => tone(f, 0, 3.2 - i * .4, {v: .2 / (1 + i * .5)})),
  fireworks: () => { for (let i = 0; i < 5; i++) { const t = i * .45; burst(t, .5, {f: 180, type: 'lowpass', v: .7}); burst(t + .08, .4, {f: 5000, type: 'highpass', v: .1}) } }
}
export const SOUND_NAMES = Object.keys(S)
export const BOARD = [['airhorn', '📣', 'Air horn'], ['applause', '👏', 'Applause'], ['drumroll', '🥁', 'Drum roll'], ['tada', '🎉', 'Ta-da'], ['rimshot', '🪘', 'Rimshot'], ['sad', '🎺', 'Sad horn'], ['boing', '🌀', 'Boing'], ['ding', '🛎️', 'Ding'], ['buzzer', '🚫', 'Buzzer'], ['level', '🕹️', 'Level up'], ['crickets', '🦗', 'Crickets'], ['laser', '🔫', 'Laser'], ['thunder', '⛈️', 'Thunder'], ['gong', '🔔', 'Gong'], ['boo', '👻', 'Boo'], ['whoosh', '💨', 'Whoosh']]
export function play(n) { if (!Object.hasOwn(S, n)) return; try { audio(); S[n]() } catch {} }

let amb
export const AMBIENCE = ['rain', 'ocean', 'wind', 'fire', 'space', 'lofi']
export function ambience(name) {
  if (amb?.name === name) return
  amb?.stop(); amb = null
  if (!AMBIENCE.includes(name)) return
  audio(); const nodes = [], timers = [], g = ctx.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.5); g.connect(ambGain)
  const layer = (type, f, v, lfo) => { const n = noise(), b = ctx.createBiquadFilter(), x = ctx.createGain(); b.type = type; b.frequency.value = f; x.gain.value = v; n.connect(b).connect(x).connect(g); n.start(); nodes.push(n)
    if (lfo) { const o = ctx.createOscillator(), d = ctx.createGain(); o.frequency.value = lfo[0]; d.gain.value = lfo[1]; o.connect(d).connect(x.gain); o.start(); nodes.push(o) } }
  if (name === 'rain') { layer('highpass', 2600, .16); layer('lowpass', 500, .3) }
  if (name === 'ocean') { layer('lowpass', 480, .5, [.09, .4]); layer('bandpass', 1500, .05, [.09, .05]) }
  if (name === 'wind') { layer('bandpass', 320, .6, [.13, .35]) }
  if (name === 'fire') { layer('lowpass', 240, .6); timers.push(setInterval(() => { if (Math.random() < .6) { const n = noise(), x = ctx.createGain(), b = ctx.createBiquadFilter(); b.type = 'highpass'; b.frequency.value = 1500 + Math.random() * 3000; x.gain.setValueAtTime(.35 * Math.random(), ctx.currentTime); x.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + .04); n.connect(b).connect(x).connect(g); n.start(0, Math.random()); n.stop(ctx.currentTime + .06) } }, 90)) }
  const chord = (fs, d, type, v) => fs.forEach(f => { const o = ctx.createOscillator(), x = ctx.createGain(), b = ctx.createBiquadFilter(), t = ctx.currentTime; o.type = type; o.frequency.value = f; b.type = 'lowpass'; b.frequency.value = 750; x.gain.setValueAtTime(0, t); x.gain.linearRampToValueAtTime(v, t + d * .25); x.gain.linearRampToValueAtTime(0, t + d); o.connect(b).connect(x).connect(g); o.start(); o.stop(t + d + .1) })
  if (name === 'space') { const f = () => chord([55, 82.5, 110, 165 + Math.random() * 3], 9, 'sawtooth', .12); f(); timers.push(setInterval(f, 6500)) }
  if (name === 'lofi') { let i = 0; const P = [[174.6, 220, 261.6, 329.6], [164.8, 196, 246.9, 293.7], [146.8, 174.6, 220, 261.6], [196, 246.9, 293.7, 349.2]]; const f = () => chord(P[i++ % 4], 3.4, 'triangle', .17); f(); timers.push(setInterval(f, 3000)); layer('highpass', 5000, .012) }
  amb = {name, stop() { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, .3); timers.forEach(clearInterval); setTimeout(() => { nodes.forEach(n => { try { n.stop() } catch {} }); g.disconnect() }, 1500) }}
}

// Voice changers. Used on your own mic, and by the owner's /voice command on the listening side.
export const VOICES = ['none', 'robot', 'chipmunk', 'deep', 'monster', 'echo', 'hall', 'radio', 'underwater', 'alien']
export function voiceFx(c, input, name) {
  const all = [], osc = [], N = f => { const n = c[f](); all.push(n); return n }, end = N('createGain')
  const lfo = (type, f) => { const o = N('createOscillator'); if (type) o.type = type; o.frequency.value = f; o.start(); osc.push(o); return o }
  const filt = (type, f, q = 1) => { const b = N('createBiquadFilter'); b.type = type; b.frequency.value = f; b.Q.value = q; return b }
  const ring = f => { const g = N('createGain'); g.gain.value = 0; const o = lfo('sine', f); o.connect(g.gain); input.connect(g); return g }
  // Two crossfading delay lines whose delay keeps ramping: a small, cheap pitch shifter.
  const pitch = r => {
    const W = .1, rate = Math.abs(1 - r) / W, up = r > 1, len = Math.max(2, Math.round(c.sampleRate / rate))
    const ramp = c.createBuffer(1, len, c.sampleRate), fade = c.createBuffer(1, len, c.sampleRate), a = ramp.getChannelData(0), b = fade.getChannelData(0)
    for (let i = 0; i < len; i++) { const p = i / len; a[i] = (up ? 1 - p : p) * W; b[i] = Math.sin(Math.PI * p) }
    const t0 = c.currentTime + .02
    for (const off of [0, .5]) { const d = c.createDelay(1), g = N('createGain'); all.push(d); d.delayTime.value = 0; g.gain.value = 0
      for (const [buf, p] of [[ramp, d.delayTime], [fade, g.gain]]) { const s = N('createBufferSource'); s.buffer = buf; s.loop = true; s.connect(p); s.start(t0, off * len / c.sampleRate); osc.push(s) }
      input.connect(d); d.connect(g); g.connect(end) }
  }
  const echo = (time, fb, wet) => { const d = c.createDelay(2), f = N('createGain'), w = N('createGain'); all.push(d); d.delayTime.value = time; f.gain.value = fb; w.gain.value = wet; input.connect(end); input.connect(d); d.connect(f); f.connect(d); d.connect(w); w.connect(end) }
  switch (name) {
    case 'robot': ring(55).connect(end); break
    case 'alien': ring(420).connect(end); break
    case 'chipmunk': pitch(1.6); break
    case 'deep': pitch(.78); break
    case 'monster': pitch(.58); break
    case 'echo': echo(.28, .42, .6); break
    case 'hall': { const v = N('createConvolver'), L = c.sampleRate * 2, b = c.createBuffer(2, L, c.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); for (let i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / L) ** 3 } v.buffer = b; const w = N('createGain'); w.gain.value = .6; input.connect(end); input.connect(v); v.connect(w); w.connect(end); break }
    case 'radio': { const h = filt('highpass', 500), l = filt('lowpass', 2600), s = N('createWaveShaper'); s.curve = Float32Array.from({length: 256}, (_, i) => Math.tanh((i / 128 - 1) * 5) * .6); input.connect(h); h.connect(s); s.connect(l); l.connect(end); break }
    case 'underwater': { const l = filt('lowpass', 480, 5), o = lfo('sine', .8), g = N('createGain'); g.gain.value = 180; o.connect(g); g.connect(l.frequency); input.connect(l); l.connect(end); break }
    default: input.connect(end)
  }
  return {out: end, stop() { try { input.disconnect() } catch {} osc.forEach(o => { try { o.stop() } catch {} }); all.forEach(n => n.disconnect()) }}
}
