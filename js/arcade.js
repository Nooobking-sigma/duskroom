// More games. Same rules as games.js: the starter's browser is the host and keeps score, everyone else only sees the shared state.
import {el, str, pick, shuffle, clamp} from '#util'
import {play} from '#sounds'
import {WORDS} from '#words'

export const MORE = {
  ttt: ['hash', 'Noughts and crosses', 'Two play, anyone can watch'], dots: ['grip', 'Dots and boxes', 'Close a box, take another turn'], pairs: ['layers', 'Pairs', 'Remember where the matching cards are'], lights: ['house', 'Lights out', 'Guess the word together before the house goes dark'],
  rps: ['scissors', 'Rock paper scissors', 'Everyone against everyone, five rounds'], rather: ['scale', 'Would you rather', 'Pick a side and see who agrees'], fast: ['zap', 'Fastest finger', 'Press when the light turns green'], race: ['keyboard', 'Typing race', 'Same sentence, first one done wins']
}
const RATHER = [['Always be ten minutes late', 'Always be two hours early'], ['Talk to animals', 'Speak every human language'], ['Live by the sea', 'Live in the mountains'], ['Never use a phone again', 'Never watch a film again'], ['Have a rewind button for your life', 'Have a pause button for your life'], ['Only eat breakfast food', 'Only eat dinner food'], ['Be able to fly slowly', 'Be able to run extremely fast'], ['Explore space', 'Explore the deep sea'], ['Have a tiny elephant', 'Have a giant hamster'], ['Know how every book ends', 'Never know how any book ends'], ['Sing everything you say', 'Dance everywhere you go'], ['Live without music', 'Live without games'], ['Always have cold hands', 'Always have wet socks'], ['Meet your great-grandparents', 'Meet your great-grandchildren'], ['Win every argument', 'Win every race'], ['Have summer all year', 'Have winter all year'], ['Be famous for something silly', 'Do something great that nobody knows about'], ['Only whisper', 'Only shout'], ['Give up cheese', 'Give up chocolate'], ['Have a personal chef', 'Have a personal driver'], ['Read minds for a day', 'Be invisible for a day'], ['Live in a treehouse', 'Live on a boat'], ['Sleep four hours and feel great', 'Eat anything and stay healthy'], ['Be the funniest person in the room', 'Be the smartest person in the room'], ['Travel for free forever', 'Never pay for food again'], ['Fight one horse-sized duck', 'Fight a hundred duck-sized horses'], ['Lose your keys every day', 'Lose your phone once a month'], ['Be a wizard', 'Be a superhero'], ['Have a robot that cleans', 'Have a robot that does homework'], ['Always say what you think', 'Never speak first']]
const LINES = ['The lift stops on every floor, but the doors only open for good stories.', 'Somebody left the window open and now the whole kitchen smells like rain.', 'My neighbour plays the trumpet badly, loudly and only after nine o’clock.', 'Seven sleepy cats watched the bakery van turn slowly into our street.', 'We counted the lit windows until one of them winked back at us.', 'Put the kettle on, find two clean cups and tell me everything.', 'The last bus was full of umbrellas, and none of them were ours.', 'Her plan was simple: borrow a ladder, wait for dark, pick the apples.', 'Nobody agreed on the film, so we watched the snow fall instead.', 'A good map has a coffee stain, a torn corner and one wrong road.', 'He fixed the clock with a spoon and never explained how he did it.', 'If the roof garden floods again, the ducks can pay half the rent.']
const FACES = [...'🦊🐙🍄🌵🚲🎈🍉🪁🐝🎧🧦🦉🥐🪴🎲🛶'], HANDS = ['✊', '✋', '✌️'], HAND = ['Rock', 'Paper', 'Scissors']
const TTT = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]]
// Dots and boxes on a 4 by 4 board: edges 0-19 lie flat (5 rows of 4), 20-39 stand up (4 rows of 5).
const N = 4, sidesOf = (r, c) => [r * N + c, (r + 1) * N + c, 20 + r * 5 + c, 20 + r * 5 + c + 1]
export const same = s => s.toLowerCase().replace(/[’‘`´]/g, '\'').replace(/\s+/g, ' ').trim()
const RACE_T = 75

// t: helpers from games.js (see where it's called)
export function makeArcade(t) {
  const {x, ids, nm, add, timer, left, push, finish, act, seat, freeSeats, done, seats, again, head, btns, clockEl, stopBtn, scoreList} = t, P = () => t.P, H = () => t.H
  const swap = R => { const s = P().seats; R.init(); P().seats = [s[1], s[0]]; push() }, all = o => ids().every(i => o[i] !== undefined)
  const R = {
    ttt: {
      init() { Object.assign(P(), {phase: 'play', seats: [null, null], cells: '.'.repeat(9), turn: 0, win: [], over: ''}) },
      op(d, id) {
        if (seat(d, id)) return; const p = P(); if (d.op === 'again' && p.over) return swap(this)
        const i = d.i | 0; if (d.op !== 'cell' || p.over || p.seats[p.turn] !== id || !p.seats[1 - p.turn] || i < 0 || i > 8 || p.cells[i] !== '.') return
        const a = [...p.cells], m = 'XO'[p.turn]; a[i] = m; p.cells = a.join(''); const w = TTT.find(l => l.every(k => a[k] === m)); if (w) { p.win = w; p.over = `${x.name(id)} wins` } else if (!a.includes('.')) p.over = 'Nobody wins this one'; else p.turn = 1 - p.turn; done(); push()
      }, tick: freeSeats, resume: () => push()
    },
    dots: {
      init() { Object.assign(P(), {phase: 'play', seats: [null, null], edges: '.'.repeat(40), boxes: '.'.repeat(16), turn: 0, last: -1, over: ''}) },
      op(d, id) {
        if (seat(d, id)) return; const p = P(); if (d.op === 'again' && p.over) return swap(this)
        const i = d.i | 0; if (d.op !== 'edge' || p.over || p.seats[p.turn] !== id || !p.seats[1 - p.turn] || i < 0 || i > 39 || p.edges[i] !== '.') return
        const e = [...p.edges], b = [...p.boxes], m = 'XO'[p.turn]; let got = 0; e[i] = m; for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (b[r * N + c] === '.' && sidesOf(r, c).every(k => e[k] !== '.')) { b[r * N + c] = m; got++ }
        p.edges = e.join(''); p.boxes = b.join(''); p.last = i; if (!got) p.turn = 1 - p.turn
        if (!b.includes('.')) { const n = b.filter(k => k === 'X').length; p.over = n === 8 ? 'Eight boxes each, it’s a draw' : `${x.name(p.seats[n > 8 ? 0 : 1])} wins ${Math.max(n, 16 - n)} to ${Math.min(n, 16 - n)}`; done() } push()
      }, tick: freeSeats, resume: () => push()
    },
    pairs: {
      init() { const f = shuffle(FACES).slice(0, 10); H().deck = shuffle([...f, ...f]); Object.assign(P(), {phase: 'play', cards: Array(20).fill(''), own: Array(20).fill(''), open: [], turn: ids()[0]}); timer(25); push() },
      go() { const a = ids(), p = P(); p.turn = a[(a.indexOf(p.turn) + 1) % a.length]; p.phase = 'play'; timer(25) },
      shut() { const p = P(); for (const i of p.open) if (!p.own[i]) p.cards[i] = ''; p.open = [] },
      op(d, id) {
        const p = P(), i = d.i | 0; if (d.op !== 'flip' || p.phase !== 'play' || p.turn !== id || i < 0 || i > 19 || p.cards[i]) return
        p.cards[i] = H().deck[i]; p.open.push(i); if (p.open.length < 2) return push()
        const [a, b] = p.open; if (H().deck[a] === H().deck[b]) { p.own[a] = p.own[b] = id; add(id, 1); p.open = []; if (p.own.every(Boolean)) { p.phase = 'reveal'; timer(1.4) } else timer(25) } else { p.phase = 'reveal'; timer(1.5) } push()
      },
      tick() { const p = P(); if (p.phase === 'play' && !ids().includes(p.turn)) { this.shut(); this.go(); return push() } if (left() > 0) return; if (p.own.every(Boolean)) return finish(); this.shut(); this.go(); push() },
      // The old host took the deck with them, so the cards still face down are dealt again.
      resume() { const p = P(); this.shut(); const seen = new Set(p.cards.filter(Boolean)), n = p.cards.filter(k => !k).length / 2, f = FACES.filter(k => !seen.has(k)).slice(0, n), rest = shuffle([...f, ...f]); H().deck = p.cards.map(k => k || rest.pop()); if (!ids().includes(p.turn)) p.turn = ids()[0]; p.phase = 'play'; timer(25); push() }
    },
    lights: {
      init() { Object.assign(P(), {round: 0, total: 5}); H().used = new Set(); this.next() },
      next() { const p = P(), l = WORDS.filter(w => w.length > 4 && !H().used?.has(w)); if (p.round >= p.total) return finish(); p.round++; H().word = pick(l.length ? l : WORDS); (H().used ||= new Set()).add(H().word); H().at = {}; Object.assign(p, {phase: 'play', tried: '', lights: 7, word: ''}); this.mask(); timer(120); push() },
      mask() { const p = P(); p.hint = [...H().word].map(ch => !/[a-z]/i.test(ch) || p.tried.includes(ch.toLowerCase()) ? ch : '_').join('') },
      op(d, id) {
        const p = P(), l = str(d.l, 1).toLowerCase(); if (d.op !== 'letter' || p.phase !== 'play' || !/^[a-z]$/.test(l) || p.tried.includes(l) || Date.now() - (H().at[id] || 0) < 900) return
        H().at[id] = Date.now(); p.tried += l; const n = [...H().word.toLowerCase()].filter(k => k === l).length; p.by = id; n ? add(id, n * 10) : p.lights--; this.mask(); if (!p.hint.includes('_')) { add(id, 30); this.reveal() } else if (p.lights < 1) this.reveal(); else push()
      },
      reveal() { P().phase = 'reveal'; P().word = H().word || ''; timer(5); push() }, tick() { if (left() <= 0) P().phase === 'play' ? this.reveal() : this.next() }, resume() { P().round--; this.next() }
    },
    rps: {
      init() { Object.assign(P(), {round: 1, total: 5}); this.ask() }, ask() { H().picks = {}; Object.assign(P(), {phase: 'ask', answered: [], picks: {}}); timer(10); push() },
      op(d, id) { if (d.op !== 'throw' || P().phase !== 'ask' || H().picks[id] !== undefined || ![0, 1, 2].includes(d.i)) return; H().picks[id] = d.i; P().answered.push(id); all(H().picks) && ids().length > 1 ? this.reveal() : push() },
      reveal() { const k = H().picks; P().phase = 'reveal'; P().picks = k; for (const a in k) for (const b in k) if ((k[a] - k[b] + 3) % 3 === 1) add(a, 1); timer(4.5); push() },
      tick() { if (left() > 0) return; if (P().phase === 'ask') this.reveal(); else if (P().round >= P().total) finish(); else { P().round++; this.ask() } }, resume() { this.ask() }
    },
    rather: {
      init() { H().qs = shuffle(RATHER).slice(0, 8); Object.assign(P(), {i: 0, total: 8}); this.ask() }, ask() { H().picks = {}; Object.assign(P(), {phase: 'ask', o: H().qs[P().i], answered: [], picks: {}}); timer(20); push() },
      op(d, id) { if (d.op !== 'throw' || P().phase !== 'ask' || H().picks[id] !== undefined || ![0, 1].includes(d.i)) return; H().picks[id] = d.i; P().answered.push(id); all(H().picks) ? this.reveal() : push() },
      reveal() { const k = H().picks, n = Object.values(k), a = n.filter(v => !v).length, b = n.length - a; P().phase = 'reveal'; P().picks = k; if (a !== b) for (const i in k) if (k[i] === (a > b ? 0 : 1)) add(i, 1); timer(8); push() },
      tick() { if (left() > 0) return; if (P().phase === 'ask') return this.reveal(); P().i++; P().i >= P().total ? finish() : this.ask() }, resume() { H().qs = shuffle(RATHER).slice(0, P().total); this.ask() }
    },
    fast: {
      init() { Object.assign(P(), {round: 0, total: 5}); this.next() }, next() { if (P().round >= P().total) return finish(); P().round++; H().ms = {}; Object.assign(P(), {phase: 'ready', ms: {}, answered: []}); timer(2 + Math.random() * 4); push() },
      // Each person's own device measures how fast they were, so a slow connection costs nothing.
      op(d, id) { const p = P(); if (d.op !== 'tap' || H().ms[id] !== undefined || !['ready', 'go'].includes(p.phase)) return; const v = Number(d.ms); H().ms[id] = p.phase === 'ready' && !(v >= 0) || v < 0 ? -1 : clamp(Math.round(v) || 9999, 60, 9999); p.answered.push(id); all(H().ms) ? this.reveal() : push() },
      reveal() { P().phase = 'reveal'; P().ms = H().ms; Object.entries(H().ms).filter(([, v]) => v > 0).sort((a, b) => a[1] - b[1]).slice(0, 3).forEach(([i], k) => add(i, 3 - k)); timer(4.5); push() },
      tick() { if (left() > 0) return; if (P().phase === 'ready') { P().phase = 'go'; timer(3); push() } else P().phase === 'go' ? this.reveal() : this.next() }, resume() { P().round--; this.next() }
    },
    race: {
      init() { H().ls = shuffle(LINES); Object.assign(P(), {round: 0, total: 3}); this.next() }, next() { const p = P(); if (p.round >= p.total) return finish(); H().ls ||= shuffle(LINES); Object.assign(p, {phase: 'ready', text: H().ls[p.round % LINES.length], prog: {}, wpm: {}}); p.round++; timer(4); push() },
      op(d, id) {
        const p = P(); if (p.phase !== 'go') return; if (d.op === 'prog') { p.prog[id] = clamp(Math.round(+d.v) || 0, 0, 99); H().dirty = true }
        if (d.op === 'typed' && p.wpm[id] === undefined && same(str(d.t, 200)) === same(p.text)) { const place = Object.keys(p.wpm).length; p.prog[id] = 100; p.wpm[id] = Math.round(p.text.length / 5 / Math.max(1, RACE_T - left()) * 60); add(id, [100, 70, 50][place] || 30); all(p.wpm) ? this.reveal() : push() }
      },
      reveal() { P().phase = 'reveal'; timer(6); push() },
      tick() { if (left() > 0) { if (H().dirty && Date.now() - (H().at || 0) > 600) { H().at = Date.now(); H().dirty = false; push() } return } const k = P().phase; if (k === 'ready') { P().phase = 'go'; timer(RACE_T); push() } else k === 'go' ? this.reveal() : this.next() }, resume() { P().round--; this.next() }
    }
  }

  // ---- what you see
  const duel = (grid, wrap = '') => { const bar = el('div.gbar'), info = el('p.ginfo'); return {info, bar, n: el('div.gchess', {}, head(info, el('span.gap'), stopBtn()), el('div.gsq' + wrap, {}, grid), bar)} }
  const say = (p, my) => p.over || (!p.seats[0] || !p.seats[1] ? 'Take a seat to play' : my ? 'Your move' : `${nm(p.seats[p.turn])} to move`), myGo = p => p.seats[p.turn] === x.me() && !!p.seats[1 - p.turn] && !p.over
  const quiz = cls => { const clk = clockEl(), top = el('span'), mid = el('div.gq.' + cls), sc = el('div'); return {clk, top, mid, sc, n: el('div.gtrivia', {}, head(top, el('span.gap'), clk, stopBtn()), mid, sc)} }
  const waiting = p => `${p.answered.length} of ${x.here().length} ready`, chips = l => el('p.gnames', {}, l.map(i => el('span', {}, nm(i))))
  const V = {
    ttt() { const g = el('div.ttt', {role: 'grid', 'aria-label': 'Noughts and crosses board'}), d = duel(g); return {n: d.n, up() { const p = P(), my = myGo(p); d.info.textContent = say(p, my); g.replaceChildren(...[...p.cells].map((k, i) => el('button' + (k === 'X' ? '.x' : k === 'O' ? '.o' : '') + (p.win.includes(i) ? '.won3' : ''), {disabled: !my || k !== '.', 'aria-label': `Row ${1 + (i / 3 | 0)}, column ${1 + i % 3}${k === '.' ? '' : k === 'X' ? ', cross' : ', nought'}`, onclick: () => act({op: 'cell', i})}, k === '.' ? null : el('i')))); d.bar.replaceChildren(...seats(['Crosses', 'Noughts'], p.turn), ...again()) }} },
    dots() {
      const g = el('div.dots4', {role: 'grid', 'aria-label': 'Dots and boxes board'}), d = duel(g)
      return {n: d.n, up() {
        const p = P(), my = myGo(p), out = [], own = k => k === 'X' ? '.x' : k === 'O' ? '.o' : '', edge = (i, cls) => el('button.' + cls + own(p.edges[i]) + (p.last === i ? '.new' : ''), {disabled: !my || p.edges[i] !== '.', 'aria-label': `Line ${i + 1}`, onclick: () => act({op: 'edge', i})})
        for (let r = 0; r <= N; r++) { for (let c = 0; c <= N; c++) { out.push(el('i.dt')); if (c < N) out.push(edge(r * N + c, 'eh')) } if (r < N) for (let c = 0; c <= N; c++) { out.push(edge(20 + r * 5 + c, 'ev')); if (c < N) out.push(el('i.bx' + own(p.boxes[r * N + c]))) } }
        g.replaceChildren(...out); const n = k => [...p.boxes].filter(q => q === k).length; d.info.textContent = say(p, my); d.bar.replaceChildren(...seats(p.seats[0] && p.seats[1] ? [`Amber ${n('X')}`, `Teal ${n('O')}`] : ['Amber', 'Teal'], p.turn), ...again())
      }}
    },
    pairs() {
      const g = el('div.pairs'), top = el('span'), clk = clockEl(), sc = el('div.gsc'), cards = Array.from({length: 20}, (_, i) => el('button.pcd', {onclick: () => act({op: 'flip', i})}, el('span'))); g.append(...cards)
      return {clk, n: el('div.gtrivia', {}, head(top, el('span.gap'), clk, stopBtn()), el('div.gsq', {}, g), sc), up() { const p = P(), my = p.turn === x.me() && p.phase === 'play'; top.textContent = my ? 'Your turn, open two cards' : `${nm(p.turn)} ${p.turn === x.me() ? 'open' : 'opens'} two cards`; cards.forEach((b, i) => { const f = p.cards[i]; b.className = 'pcd' + (f ? ' face' : '') + (p.own[i] ? ' got' : ''); b.disabled = !my || !!f; b.firstChild.textContent = f; b.setAttribute('aria-label', `Card ${i + 1}${f ? ': ' + f : ''}`) }); sc.replaceChildren(scoreList()) }}
    },
    lights() {
      const q = quiz('glights'), wins = el('div.lhouse', {'aria-hidden': 'true'}, Array.from({length: 7}, () => el('i'))), word = el('p.lword'), keys = el('div.lkeys'), note = el('p.dim'); q.mid.append(wins, word, keys, note)
      const bs = [...'abcdefghijklmnopqrstuvwxyz'].map(l => el('button', {'aria-label': 'Letter ' + l, onclick: () => act({op: 'letter', l})}, l.toUpperCase())); keys.append(...bs)
      return {n: q.n, clk: q.clk, up() { const p = P(), rev = p.phase === 'reveal'; q.top.textContent = `Word ${p.round} of ${p.total}`; [...wins.children].forEach((w, i) => w.classList.toggle('on', i < p.lights)); word.textContent = rev ? p.word : [...p.hint].map(k => k === ' ' ? '\u2003' : k).join('\u2009'); word.classList.toggle('miss', rev && p.lights < 1); keys.hidden = rev; bs.forEach((b, i) => { const l = 'abcdefghijklmnopqrstuvwxyz'[i], on = p.tried.includes(l); b.disabled = on; b.classList.toggle('hit', on && p.hint.toLowerCase().includes(l)) }); note.textContent = rev ? p.lights > 0 ? 'The lights stayed on' : 'The house went dark' : `${p.lights} ${p.lights === 1 ? 'light' : 'lights'} left. A wrong letter turns one off.`; q.sc.replaceChildren(scoreList()) }}
    },
    rps() { const q = quiz('grps'); let mine = null, was = ''; return {n: q.n, clk: q.clk, up() {
      const p = P(), key = p.started + ':' + p.round; if (key !== was) { was = key; mine = null } q.top.textContent = `Round ${p.round} of ${p.total}`; const rev = p.phase === 'reveal'
      q.mid.replaceChildren(...(rev ? [el('div.rpsall', {}, Object.keys(p.picks).length ? Object.entries(p.picks).map(([i, k]) => el('div', {}, el('b', {}, HANDS[k]), el('span', {}, nm(i)))) : el('h2', {}, 'Nobody played this round')), el('p.dim', {}, 'One point for every person you beat')] : [el('h2', {}, mine == null ? 'Pick one' : 'Waiting for the others'), el('div.rpsrow', {}, HANDS.map((h, i) => el('button' + (mine === i ? '.mine' : ''), {disabled: mine != null, 'aria-label': HAND[i], onclick: () => { mine = i; act({op: 'throw', i}); t.paint() }}, h))), el('p.dim', {}, waiting(p))])); q.sc.replaceChildren(scoreList()) }} },
    rather() { const q = quiz('grather'); let mine = null, was = ''; return {n: q.n, clk: q.clk, up() {
      const p = P(), key = p.started + ':' + p.i, rev = p.phase === 'reveal'; if (key !== was) { was = key; mine = null } q.top.textContent = `${p.i + 1} of ${p.total}`; const n = Object.keys(p.picks).length || 1
      q.mid.replaceChildren(el('h2', {}, 'Would you rather'), el('div.sides', {}, p.o.map((o, i) => { const who = Object.keys(p.picks).filter(k => p.picks[k] === i); return el('button' + (mine === i ? '.mine' : ''), {disabled: rev || mine != null, style: `--p:${rev ? who.length / n : 0}`, onclick: () => { mine = i; act({op: 'throw', i}); t.paint() }}, el('b', {}, o), rev ? el('span', {}, `${Math.round(who.length / n * 100)}%`) : null, rev ? chips(who) : null) })), el('p.dim', {}, rev ? 'A point for everyone on the bigger side' : waiting(p))); q.sc.replaceChildren(scoreList()) }} },
    fast() { const q = quiz('gfast'), b = el('button.lamp', {onpointerdown: e => { e.preventDefault(); hit() }, onkeydown: e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); hit() } }}), list = el('div.rpsall.ms'); let at = 0, was = '', hitDone = false, mineMs = 0; q.mid.append(b, list)
      const hit = () => { if (hitDone || !['ready', 'go'].includes(P()?.phase)) return; hitDone = true; mineMs = at ? performance.now() - at : -1; act({op: 'tap', ms: mineMs}); t.paint() }
      return {n: q.n, clk: {textContent: '', classList: {toggle() {}}}, up() { const p = P(), key = p.started + ':' + p.round; if (key !== was) { was = key; at = 0; hitDone = false } if (p.phase === 'go' && !at) { at = performance.now(); if (!hitDone) play('pop') } const rev = p.phase === 'reveal', go = p.phase === 'go'
        q.top.textContent = `Round ${p.round} of ${p.total}`; b.hidden = rev; b.className = 'lamp' + (hitDone ? ' done' : go ? ' go' : ''); b.textContent = hitDone ? mineMs < 0 ? 'Too early' : `${Math.round(mineMs)} ms` : go ? 'Now!' : 'Wait for green'; list.hidden = !rev; if (rev) list.replaceChildren(...(Object.keys(p.ms).length ? Object.entries(p.ms).sort((a, c) => (a[1] < 0) - (c[1] < 0) || a[1] - c[1]).map(([i, v]) => el('div', {}, el('b', {}, v < 0 ? 'Too early' : v > 9000 ? 'Late' : `${v} ms`), el('span', {}, nm(i)))) : [el('h2', {}, 'Nobody pressed it')])); q.sc.replaceChildren(scoreList()) }} },
    race() { const q = quiz('grace'), txt = el('p.rtext'), inp = el('input', {placeholder: 'Type it here', maxLength: 200, autocomplete: 'off', autocapitalize: 'none', spellcheck: false, 'aria-label': 'Type the sentence', onpaste: e => e.preventDefault(), oninput: () => typed()}), lanes = el('div.lanes'); let was = '', sent = 0, fin = false; q.mid.append(txt, inp, lanes)
      const good = () => { const a = same(P().text), b = inp.value.toLowerCase().replace(/[’‘`´]/g, '\''); let i = 0; while (i < b.length && a[i] === b[i]) i++; return i }, show = () => { const g = good(), n = inp.value.length, s = P().text; txt.replaceChildren(el('b', {}, s.slice(0, g)), el('u', {}, s.slice(g, Math.max(g, n))), s.slice(Math.max(g, n))) }
      const typed = () => { if (P()?.phase !== 'go' || fin) return; show(); if (same(inp.value) === same(P().text)) { fin = true; inp.disabled = true; return act({op: 'typed', t: inp.value}) } if (Date.now() - sent > 500) { sent = Date.now(); act({op: 'prog', v: good() / P().text.length * 100}) } }
      return {n: q.n, clk: q.clk, up() { const p = P(), key = p.started + ':' + p.round; if (key !== was) { was = key; inp.value = ''; fin = false; show() } const go = p.phase === 'go'; inp.disabled = !go || fin; if (go && !fin && inp.dataset.k !== key) { inp.dataset.k = key; inp.focus({preventScroll: true}) } inp.placeholder = go ? 'Type it here' : 'Get ready'; q.top.textContent = `Sentence ${p.round} of ${p.total}`
        lanes.replaceChildren(...ids().map(i => el('div.lane', {}, el('span', {}, nm(i)), el('i', {}, el('u', {style: `width:${p.prog[i] || 0}%`})), el('b', {}, p.wpm[i] ? `${p.wpm[i]} wpm` : '')))); q.sc.replaceChildren(scoreList()) }} }
  }
  return {R, V, ops: ['cell', 'edge', 'flip', 'letter', 'throw', 'tap', 'prog', 'typed']}
}
