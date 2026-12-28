// Music together: a piano and a beat maker. Every sound is made on each person's own device from tiny messages, so it stays clear.
import {el, store, clamp, ticker, hue} from '#util'
import {audio} from '#sounds'

let bus, nz
const out = () => { const a = audio(); if (!bus) { bus = a.createGain(); bus.gain.value = store.get('jamVol', 70) / 100; const k = a.createDynamicsCompressor(); bus.connect(k).connect(a.destination) } return a }
const osc = (a, type, f, t, d, v, to, cut) => { const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d * .6); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(.0006, t + d); if (cut) { const b = a.createBiquadFilter(); b.type = 'lowpass'; b.frequency.setValueAtTime(cut, t); b.frequency.exponentialRampToValueAtTime(Math.max(200, cut / 5), t + d); o.connect(b).connect(g) } else o.connect(g); g.connect(bus); o.start(t); o.stop(t + d + .05) }
const hiss = (a, type, f, t, d, v) => { if (!nz) { nz = a.createBuffer(1, a.sampleRate, a.sampleRate); const c = nz.getChannelData(0); for (let i = 0; i < c.length; i++) c[i] = Math.random() * 2 - 1 } const n = a.createBufferSource(), b = a.createBiquadFilter(), g = a.createGain(); n.buffer = nz; b.type = type; b.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0006, t + d); n.connect(b).connect(g).connect(bus); n.start(t, Math.random() * .5); n.stop(t + d + .05) }
const hz = m => 440 * 2 ** ((m - 69) / 12)
export const VOICE = {
  Piano: (a, f, t) => { osc(a, 'triangle', f, t, 1.6, .3); osc(a, 'sine', f * 2, t, .9, .09); osc(a, 'sine', f * 3, t, .4, .04) },
  Organ: (a, f, t) => { for (const [k, v] of [[1, .15], [2, .09], [3, .05], [.5, .08]]) osc(a, 'sine', f * k, t, 1.1, v) },
  Pluck: (a, f, t) => osc(a, 'sawtooth', f, t, .7, .2, 0, 3200),
  Bells: (a, f, t) => { osc(a, 'sine', f * 2, t, 2.2, .18); osc(a, 'sine', f * 5.4, t, .9, .05) },
  Bass: (a, f, t) => { osc(a, 'triangle', f / 4, t, .9, .4); osc(a, 'sawtooth', f / 4, t, .5, .12, 0, 900) }
}
const ROWS = [['Kick', '🥁', (a, t) => osc(a, 'sine', 150, t, .34, .9, 42)], ['Snare', '🪘', (a, t) => { hiss(a, 'highpass', 1700, t, .18, .4); osc(a, 'triangle', 190, t, .12, .3, 120) }], ['Hat', '🎩', (a, t) => hiss(a, 'highpass', 7500, t, .06, .26)], ['Clap', '👏', (a, t) => { for (const d of [0, .012, .026]) hiss(a, 'bandpass', 1500, t + d, .11, .4) }], ['Tom', '🛢️', (a, t) => osc(a, 'sine', 230, t, .3, .5, 95)],
  ['Low note', '🔵', (a, t) => VOICE.Pluck(a, hz(48), t)], ['Middle note', '🟡', (a, t) => VOICE.Pluck(a, hz(55), t)], ['High note', '🔴', (a, t) => VOICE.Pluck(a, hz(63), t)]]
const KEYS = 'awsedftgyhujkolp;', BLACK = [1, 3, 6, 8, 10, 13, 15], START = {0: 'x...x...x...x...', 1: '....x.......x...', 2: '..x...x...x...x.', 5: 'x.....x...x.....'}

// x: {c, body, tab(), allowed, nameOf, send(d), show(tab)}
export function makeJam(x) {
  const {c, body, allowed} = x; let inst = store.get('inst', 'Piano'), oct = 0, mine = 0; const recent = new Map()
  const vol = () => el('label.vol', {}, el('span.sl', {}, 'My volume'), el('input', {type: 'range', min: 0, max: 100, value: store.get('jamVol', 70), oninput: e => { out(); store.set('jamVol', +e.target.value); bus.gain.value = e.target.value / 100 }}))

  // ---- piano
  let keys = []
  const sound = (n, v) => { const a = out(); VOICE[v](a, hz(n), a.currentTime + .005) }
  const light = (n, uid) => { const k = keys[n - 60 - oct * 12]; if (!k || x.tab() !== 'piano') return; k.style.setProperty('--h', hue(uid || 'me')); k.classList.remove('hit'); void k.offsetWidth; k.classList.add('hit') }
  const press = i => { const n = 60 + oct * 12 + i, now = Date.now(); if (c.policy.soundLock && !allowed('soundLock', 'sounds')) return; if (now - mine < 18) return; mine = now; sound(n, inst); light(n, c.uid); x.send({k: 'note', n, v: inst}) }
  function piano() {
    keys = []; const board = el('div.piano', {tabIndex: 0, role: 'group', 'aria-label': 'Piano. Letters on your keyboard play it while it’s selected.'}); let w = 0
    for (let i = 0; i < 17; i++) { const b = BLACK.includes(i), k = el('button.' + (b ? 'bk' : 'wk'), {tabIndex: -1, 'aria-label': 'Note ' + (i + 1)}, el('small', {}, KEYS[i].toUpperCase())); k.dataset.i = i; if (b) k.style.left = w * 10 + '%'; else w++; keys.push(k); board.append(k) }
    // Slide across the keys to play a run.
    let down = false, last = -1; const at = e => { const k = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.piano button'); const i = k ? +k.dataset.i : -1; if (i !== last && i >= 0) press(i); last = i }
    board.onpointerdown = e => { e.preventDefault(); board.focus(); down = true; last = -1; board.setPointerCapture(e.pointerId); at(e) }; board.onpointermove = e => { if (down) at(e) }; board.onpointerup = board.onpointercancel = () => { down = false }
    board.onkeydown = e => { if (e.ctrlKey || e.metaKey || e.altKey) return; const i = KEYS.indexOf(e.key.toLowerCase()); if (i < 0) return; e.stopPropagation(); e.preventDefault(); if (!e.repeat) press(i) }
    const chips = el('div.chips', {}, Object.keys(VOICE).map(v => el('button' + (v === inst ? '.on' : ''), {onclick: () => { inst = v; store.set('inst', v); piano() }}, v)))
    body.replaceChildren(chips, board, el('div.row', {}, el('button', {disabled: oct < -1, onclick: () => { oct--; piano() }}, 'Lower'), el('button', {disabled: oct > 1, onclick: () => { oct++; piano() }}, 'Higher')), vol(), el('p.hint', {}, 'Everyone on this floor hears it. Click the piano, then play with the letters on your keyboard.')); board.focus({preventScroll: true})
  }

  // ---- beat maker: everyone's own clock runs the same pattern
  let grid = ROWS.map((_, r) => [...(START[r] || '.'.repeat(16))].map(k => k === 'x')), bpm = 100, on = false, stop = null, step = 0, at = 0, cells = [], bBtn, bSlide
  const run = s => { stop?.(); stop = null; on = s; if (s) { const a = out(); step = 0; at = a.currentTime + .08; stop = ticker(40, () => { if (at < a.currentTime - .5) at = a.currentTime + .05; while (at < a.currentTime + .14) { const s_ = step; grid.forEach((r, i) => r[s_] && ROWS[i][2](a, at)); setTimeout(() => mark(s_), Math.max(0, (at - a.currentTime) * 1000)); at += 15 / bpm; step = (step + 1) % 16 } }) } else mark(-1); face(); x.changed?.() }
  const mark = s => { if (x.tab() === 'beats') cells.forEach(r => r.forEach((b, i) => b.classList.toggle('now', on && i === s))) }
  const face = () => { if (bBtn?.isConnected) { bBtn.textContent = on ? 'Stop for everyone' : 'Play for everyone'; bSlide.value = bpm; bSlide.previousSibling.textContent = `Speed ${bpm}` } }, okay = () => allowed('soundLock', 'sounds')
  function apply(d) {
    if (d.op === 'set') { const r = d.r | 0, s = d.s | 0; if (!grid[r] || s < 0 || s > 15) return; grid[r][s] = !!d.on; cells[r]?.[s]?.classList.toggle('on', !!d.on); cells[r]?.[s]?.setAttribute('aria-pressed', String(!!d.on)) }
    else if (d.op === 'bpm') { bpm = clamp(+d.v || 100, 60, 180); face() } else if (d.op === 'run') run(!!d.on)
    else if (d.op === 'all' && Array.isArray(d.g)) { grid = ROWS.map((_, r) => Array.from({length: 16}, (_, s) => String(d.g[r] || '')[s] === 'x')); if (d.v) bpm = clamp(+d.v || 100, 60, 180); if (x.tab() === 'beats') beats(); if (d.on && !on) run(true) }
  }
  const doit = d => { if (!okay()) return; apply(d); x.send({k: 'beat', ...d}) }, pack = () => grid.map(r => r.map(k => k ? 'x' : '.').join(''))
  function beats() {
    cells = grid.map((r, i) => r.map((v, s) => el('button' + (v ? '.on' : '') + (s % 4 === 0 ? '.q4' : ''), {'aria-pressed': String(v), 'aria-label': `${ROWS[i][0]}, step ${s + 1}`, onclick: () => doit({op: 'set', r: i, s, on: !grid[i][s]})})))
    bBtn = el('button.primary', {onclick: () => doit({op: 'run', on: !on})}); bSlide = el('input', {type: 'range', min: 60, max: 180, value: bpm, 'aria-label': 'Speed', oninput: e => { bpm = +e.target.value; face() }, onchange: e => doit({op: 'bpm', v: +e.target.value})})
    body.replaceChildren(el('div.beats', {}, cells.map((r, i) => el('div.brow', {style: `--h:${(i * 47 + 20) % 360}`}, el('span', {title: ROWS[i][0]}, ROWS[i][1]), r))), el('label.vol', {}, el('span.sl', {}, ''), bSlide), el('div.row', {}, bBtn, el('button', {onclick: () => doit({op: 'all', g: ROWS.map(() => '.'.repeat(16))})}, 'Empty'), el('button', {onclick: () => doit({op: 'all', g: ROWS.map((_, r) => Array.from({length: 16}, (_, s) => Math.random() < [.3, .14, .5, .1, .08, .2, .16, .12][r] || r === 0 && s === 0 ? 'x' : '.').join(''))})}, 'Surprise me')), vol(), el('p.hint', {}, 'One beat for everyone on this floor. Tap squares to switch them on.')); face()
  }
  return {
    views: {piano, beats},
    receive(d, p) {
      if (c.policy.soundLock && !p.owner) return
      if (d.k === 'note') { const n = d.n | 0, l = (recent.get(p.id) || []).filter(t => Date.now() - t < 1000); if (l.length > 40 || n < 24 || n > 108 || !Object.hasOwn(VOICE, d.v)) return; l.push(Date.now()); recent.set(p.id, l); if (!store.get('boardMute', false)) sound(n, d.v); light(n, p.uid) } else apply(d)
    },
    snap: () => on || cells.length ? {k: 'beat', op: 'all', g: pack(), v: bpm, on} : null, clear() { if (on) run(false) }, get on() { return on }
  }
}
