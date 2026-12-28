// Games for everyone on a floor. The person who starts one is the host: their browser keeps score and the secret word.
// If the host leaves, the next person takes over from the last state everyone has seen.
import {el, iconEl, str, pick, shuffle, clamp} from '#util'
import {makeBoard} from '#board'
import {play} from '#sounds'
import {WORDS, TRIVIA} from '#words'
import {Chess} from '#chess'
import {MORE, makeArcade} from '#arcade'

export const GAMES = {draw: ['pencil', 'Draw and guess', 'One draws, everyone else types what it is'], trivia: ['info', 'Trivia', 'Quick questions, faster answers score more'], chess: ['crown', 'Chess', 'Two play, anyone can watch'], four: ['layout-grid', 'Four in a row', 'Two play, anyone can watch'], ...MORE}
const DRAW_TIME = 80, ASK_TIME = 15, START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const TOPICS = ['Everything', ...new Set(TRIVIA.map(t => t[0]))]
const norm = s => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
const near = (a, b) => { if (Math.abs(a.length - b.length) > 1 || a.length < 4) return false; let i = 0, j = 0, d = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue } if (++d > 1) return false; if (a.length > b.length) i++; else if (a.length < b.length) j++; else { i++; j++ } } return d + (a.length - i) + (b.length - j) <= 1 }
const LINES = (() => { const o = []; for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) { const l = [0, 1, 2, 3].map(k => [r + dr * k, c + dc * k]); if (l.every(([a, b]) => a < 6 && b >= 0 && b < 7)) o.push(l.map(([a, b]) => a * 7 + b)) } return o })()

// x: {send(d, to), me(), here() -> ids on this floor, name(id), can(), big(id), opened(), toast, results(line)}
export function makeGames(x) {
  let P = null, H = {}, n = 0, dead = 0, view = null, myWord = '', choices = null, says = [], sel = null, promo = null, picked = null, setup = {topic: 'Everything', rounds: 2}, turnKey = ''
  const pane = el('div.pane.game'), node = el('div.tile.gametile', {}, pane), host = () => !!P && P.host === x.me()
  const left = () => Math.max(0, (dead - performance.now()) / 1000), timer = s => { dead = performance.now() + s * 1000 }
  const ids = () => x.here().slice().sort()
  const push = () => { P.n = ++n; P.left = left(); for (const i of ids()) P.names[i] = x.name(i); x.send({op: 'state', p: P}); paint() }
  const nm = id => id === x.me() ? 'You' : P?.names[id] || x.name(id) || 'Someone'
  const add = (id, v) => { P.scores[id] = (P.scores[id] || 0) + Math.round(v) }

  // ---- host side
  const mask = () => [...H.word].map((ch, i) => ch === ' ' ? ' ' : H.shown.has(i) ? ch : '_').join('')
  const R = {
    draw: {
      init() { Object.assign(P, {phase: 'wait', round: 1, rounds: setup.rounds, done: [], drawer: '', got: [], hint: '', turn: 0}); H = {used: new Set()}; this.next() },
      next() {
        const all = ids(); P.word = ''; P.got = []; P.hint = ''
        if (all.length < 2) { P.phase = 'wait'; P.drawer = ''; return push() }
        let c = all.filter(i => !P.done.includes(i)); if (!c.length) { if (P.round >= P.rounds) return finish(); P.round++; P.done = []; c = all }
        P.drawer = c[0]; P.done.push(c[0]); P.turn++; P.phase = 'pick'; timer(14); H.used ||= new Set(); let l = WORDS.filter(w => !H.used.has(w)); if (l.length < 3) { H.used.clear(); l = WORDS }
        H.choices = shuffle(l).slice(0, 3); push(); tell(P.drawer, {op: 'choices', w: H.choices})   // state first: people ignore choices for a game they haven't heard of
      },
      choose(i) { H.word = H.choices[i] || H.choices[0]; H.used.add(H.word); H.shown = new Set(); P.phase = 'draw'; P.hint = mask(); timer(DRAW_TIME); tell(P.drawer, {op: 'word', w: H.word}); push() },
      reveal() { P.phase = 'reveal'; P.word = H.word || ''; timer(5); push() },
      op(d, id) {
        if (d.op === 'choose' && id === P.drawer && P.phase === 'pick') this.choose(clamp(d.i | 0, 0, 2))
        if (d.op === 'guess' && P.phase === 'draw' && id !== P.drawer && !P.got.includes(id) && H.word) {
          const t = str(d.t, 40).trim(), g = norm(t), w = norm(H.word); if (!g) return
          if (g === w) { P.got.push(id); add(id, 50 + 100 * left() / DRAW_TIME); add(P.drawer, 40); say({id, ok: 1}); ids().every(i => i === P.drawer || P.got.includes(i)) ? this.reveal() : push() }
          else { say({id, t}); if (near(g, w)) tell(id, {op: 'close'}) }
        }
      },
      tick() {
        if (P.phase === 'wait') { if (ids().length > 1) this.next(); return }
        if (P.phase !== 'reveal' && !ids().includes(P.drawer)) return this.reveal()
        if (P.phase === 'draw') { const free = [...H.word].map((c, i) => i).filter(i => H.word[i] !== ' ' && !H.shown.has(i)), want = left() < 22 ? 2 : left() < 45 ? 1 : 0; if (H.shown.size < want && free.length > 2) { H.shown.add(pick(free)); P.hint = mask(); push() } }
        if (left() <= 0) P.phase === 'pick' ? this.choose(0) : P.phase === 'draw' ? this.reveal() : this.next()
      },
      resume() { H = {used: new Set(), word: P.word}; P.phase = 'reveal'; timer(2); push() }
    },
    trivia: {
      init() { const l = shuffle(TRIVIA.filter(t => setup.topic === 'Everything' || t[0] === setup.topic)).slice(0, 10); H = {qs: l}; Object.assign(P, {i: 0, total: l.length, topic: setup.topic}); this.ask() },
      ask() { const [, q, ...a] = H.qs[P.i], o = shuffle(a); H.right = o.indexOf(a[0]); H.picks = {}; Object.assign(P, {phase: 'ask', q, o, answered: [], right: -1, picks: {}}); timer(ASK_TIME); push() },
      reveal() { P.phase = 'reveal'; P.right = H.right; P.picks = Object.fromEntries(Object.entries(H.picks).map(([k, v]) => [k, v.i])); for (const [k, v] of Object.entries(H.picks)) if (v.i === H.right) add(k, 100 + 100 * v.left / ASK_TIME); timer(5); push() },
      op(d, id) { if (d.op === 'pick' && P.phase === 'ask' && !H.picks[id] && Number.isInteger(d.i) && d.i >= 0 && d.i < 4) { H.picks[id] = {i: d.i, left: left()}; P.answered.push(id); ids().every(i => H.picks[i]) ? this.reveal() : push() } },
      tick() { if (left() > 0) return; if (P.phase === 'ask') this.reveal(); else { P.i++; P.i >= P.total ? finish() : this.ask() } },
      resume() { H = {qs: shuffle(TRIVIA).slice(0, P.total)}; P.i++; P.i >= P.total ? finish() : this.ask() }
    },
    chess: {
      init() { Object.assign(P, {phase: 'play', seats: [null, null], fen: START, last: null, over: '', offer: -1, seen: {}}) },
      op(d, id) {
        if (seat(d, id)) return; const s = P.seats.indexOf(id), g = new Chess(P.fen), t = g.turn() === 'w' ? 0 : 1
        if (d.op === 'again' && P.over) { this.init2(); return push() } if (s < 0 || P.over) return
        if (d.op === 'move' && P.seats[t] === id && P.seats[1 - t]) {
          let m; try { m = g.move({from: str(d.from, 2), to: str(d.to, 2), promotion: 'qrbn'.includes(d.p) && d.p ? d.p : 'q'}) } catch { return }
          P.fen = g.fen(); P.last = [m.from, m.to]; P.offer = -1; const k = P.fen.split(' ').slice(0, 4).join(' '); P.seen[k] = (P.seen[k] || 1) + 1
          P.over = g.isCheckmate() ? `Checkmate. ${P.names[id] || x.name(id)} wins` : g.isStalemate() ? 'Stalemate, it’s a draw' : g.isInsufficientMaterial() ? 'Draw: not enough pieces left to win' : g.isDrawByFiftyMoves?.() ? 'Draw: 50 moves without a capture' : P.seen[k] > 3 ? 'Draw: the same position three times' : ''; done(); push()
        }
        if (d.op === 'resign') { const o = P.seats[1 - s]; P.over = o ? `${x.name(id)} resigned. ${x.name(o)} wins` : `${x.name(id)} resigned`; done(); push() }
        if (d.op === 'draw') { if (P.offer === 1 - s) P.over = 'Draw agreed'; else P.offer = s; done(); push() }
      },
      init2() { const s = P.seats; this.init(); P.seats = [s[1], s[0]] }, tick: freeSeats, resume() { push() }
    },
    four: {
      init() { Object.assign(P, {phase: 'play', seats: [null, null], cells: '.'.repeat(42), turn: 0, last: -1, win: [], over: ''}) },
      op(d, id) {
        if (seat(d, id)) return; if (d.op === 'again' && P.over) { const s = P.seats; this.init(); P.seats = [s[1], s[0]]; return push() }
        if (d.op !== 'drop' || P.over || P.seats[P.turn] !== id || !P.seats[1 - P.turn]) return
        const c = d.c | 0; if (c < 0 || c > 6) return; const a = [...P.cells]; let r = 5; while (r >= 0 && a[r * 7 + c] !== '.') r--; if (r < 0) return
        a[r * 7 + c] = 'XO'[P.turn]; P.cells = a.join(''); P.last = r * 7 + c; const w = LINES.find(l => l.every(i => a[i] === 'XO'[P.turn])); if (w) { P.win = w; P.over = `${x.name(id)} wins` } else if (!a.includes('.')) P.over = 'Board full, it’s a draw'; else P.turn = 1 - P.turn; done(); push()
      }, tick: freeSeats, resume() { push() }
    }
  }
  function seat(d, id) { if (d.op === 'sit' && (d.s === 0 || d.s === 1) && !P.seats[d.s]) { P.seats[d.s] = id; push(); return true } if (d.op === 'stand') { P.seats = P.seats.map(s => s === id ? null : s); push(); return true } }
  function freeSeats() { const a = ids(); if (P.seats.some(s => s && !a.includes(s))) { P.seats = P.seats.map(s => a.includes(s) ? s : null); push() } }
  const done = () => { if (P.over) { const [a, b] = P.seats.map(s => s ? P.names[s] || x.name(s) : '?'); x.send({op: 'line', t: `${GAMES[P.kind][1]}, ${a} vs ${b}: ${P.over}`}); x.results(`${GAMES[P.kind][1]}, ${a} vs ${b}: ${P.over}`) } }
  function finish() { P.phase = 'end'; dead = 0; const t = `${GAMES[P.kind][1]}: ` + (table().map(([i, s]) => `${P.names[i] || x.name(i)} ${s}`).join(', ') || 'nobody scored'); x.send({op: 'line', t}); x.results(t); push() }
  const tell = (id, d) => id === x.me() ? local(d) : x.send(d, id), say = d => { x.send({op: 'say', ...d}); heard(d) }
  const act = d => host() ? R[P.kind].op(d, x.me()) : x.send(d, P?.host)
  const table = () => Object.entries(P.scores).sort((a, b) => b[1] - a[1])

  // ---- everyone's side
  const ink = makeBoard(d => x.send({op: 'ink', d}), () => P?.kind === 'draw' && P.phase === 'draw' && P.drawer === x.me())
  function heard(d) { says.push(d); if (says.length > 40) says.shift(); if (d.ok) play('ding'); paint() }
  function local(d) { if (d.op === 'choices') choices = d.w; if (d.op === 'word') { myWord = d.w; choices = null } if (d.op === 'close') heard({note: 'So close!'}); paint() }
  const tidy = (v, k = 0) => typeof v === 'string' ? v.slice(0, 200) : typeof v === 'number' || typeof v === 'boolean' || v === null ? v : k > 3 ? null : Array.isArray(v) ? v.slice(0, 80).map(y => tidy(y, k + 1)) : typeof v === 'object' ? Object.fromEntries(Object.entries(v).slice(0, 400).map(([a, b]) => [a.slice(0, 100), tidy(b, k + 1)])) : null
  function take(p) {
    p = tidy(p); if (!p || !Object.hasOwn(GAMES, p.kind) || !(p.n > n) || !p.names || !p.scores || p.seats && p.seats.length !== 2) return false
    const fresh = !P || P.kind !== p.kind || P.started !== p.started; n = p.n; if (fresh) reset(); P = p; timer(+p.left || 0); if (fresh) x.opened(p.names[p.host] || 'Someone', GAMES[p.kind][1]); paint(); return true
  }
  const reset = () => { view = null; says = []; sel = promo = picked = choices = null; myWord = ''; turnKey = '' }
  function start(kind) { if (!x.can()) return; reset(); const names = {}; for (const i of ids()) names[i] = x.name(i); P = {kind, host: x.me(), names, scores: {}, started: Date.now()}; H = {}; dead = 0; R[kind].init(); if (P.phase !== 'end') push(); x.opened('', '') }
  function stop(tellAll = true) { if (tellAll && P) x.send({op: 'stop', n: ++n}); P = null; reset(); paint() }

  // ---- drawing it
  const head = (...k) => el('div.ghead', {}, ...k), clockEl = () => el('b.gclock')
  const scoreList = () => el('ol.gscores', {}, table().map(([i, s]) => el('li' + (i === x.me() ? '.me' : ''), {}, el('span', {}, nm(i)), el('b', {}, String(s)))))
  const btns = (...k) => el('div.row.gbtns', {}, ...k)
  const endBtns = () => btns(el('button.primary', {onclick: () => start(P.kind)}, 'Play again'), el('button', {onclick: () => stop()}, 'Other games'))
  const stopBtn = () => el('button.quiet', {icon: 'x', title: 'End this game for everyone', 'aria-label': 'End this game for everyone', onclick: () => stop()})
  const final = () => { const t = table(); return el('div.gend', {}, el('h2', {}, t.length > 1 && t[0][1] === t[1][1] ? 'It’s a tie!' : t.length ? `${nm(t[0][0])} ${t[0][0] === x.me() ? 'win' : 'wins'}!` : 'Nobody scored this time'), scoreList(), endBtns()) }
  const menu = () => el('div.gmenu', {}, el('h2', {}, 'Pick a game'), el('div.gpick', {}, Object.entries(GAMES).map(([k, [ic, t, d]]) => el('button', {onclick: () => start(k)}, iconEl(ic, 26), el('b', {}, t), el('span', {}, d)))),
    el('div.gopts', {}, el('label.field', {}, el('span', {}, 'Trivia topic'), Object.assign(el('select', {onchange: e => setup.topic = e.target.value}, TOPICS.map(t => el('option', {value: t}, t))), {value: setup.topic})), el('label.field', {}, el('span', {}, 'Drawing rounds'), Object.assign(el('select', {onchange: e => setup.rounds = +e.target.value}, [1, 2, 3].map(t => el('option', {value: t}, String(t)))), {value: setup.rounds}))))

  const V = {
    draw() {
      const top = el('b.gword'), clk = clockEl(), feed = el('div.gfeed', {role: 'log'}), scores = el('div'), over = el('div.gover', {hidden: true}), tools = el('div.gtools')
      const inp = el('input', {placeholder: 'Type your guess', maxLength: 40, autocomplete: 'off', 'aria-label': 'Your guess'}), form = el('form.gguess', {onsubmit: e => { e.preventDefault(); if (inp.value.trim()) act({op: 'guess', t: inp.value}); inp.value = '' }}, inp, el('button.primary', {}, 'Guess'))
      const cs = ['#1d3a44', '#d4574e', '#e58a3c', '#f2d64b', '#4f8a57', '#3f7fb5', '#8a5fb0', '#8b5a3c', '#ffffff'], pt = () => tools.replaceChildren(...cs.map(k => el('button.sw' + (!ink.tool.e && ink.tool.c === k ? '.on' : ''), {style: `--c:${k}`, 'aria-label': 'Pen colour', onclick: () => { ink.tool.c = k; ink.tool.e = false; pt() }})), ...[3, 8, 20].map(w => el('button.wd' + (ink.tool.w === w ? '.on' : ''), {'aria-label': 'Pen size ' + w, onclick: () => { ink.tool.w = w; pt() }}, el('i', {style: `width:${w / 1.5 + 4}px;height:${w / 1.5 + 4}px`}))), el('button', {icon: 'undo-2', title: 'Undo', 'aria-label': 'Undo', onclick: () => ink.undo()}), el('button', {icon: 'trash-2', title: 'Clear', 'aria-label': 'Clear', onclick: () => ink.clear()})); pt()
      return {n: el('div.gdraw', {}, head(top, el('span.gap'), clk, stopBtn()), el('div.gmid', {}, el('div.gcanvas', {}, el('div.gpaper', {}, ink.cv, over)), el('div.gside', {}, scores, feed)), tools, form), clk, up() {
        const mine = P.drawer === x.me(), key = P.started + ':' + P.turn; if (key !== turnKey) { turnKey = key; ink.op({op: 'clear'}); says = []; if (!mine) { choices = null; myWord = '' } }
        top.textContent = P.phase === 'draw' ? (mine ? `Draw: ${myWord}` : `${P.hint.split('').join('\u2009')}  (${P.hint.split(' ').map(w => w.length).join(' + ')})`) : P.phase === 'reveal' ? `It was “${P.word}”` : `Round ${P.round} of ${P.rounds}`
        tools.hidden = !(mine && P.phase === 'draw'); const can = P.phase === 'draw' && !mine && !P.got.includes(x.me()); form.hidden = mine || P.phase === 'end'; inp.disabled = !can; inp.placeholder = P.got.includes(x.me()) ? 'You got it!' : can ? 'Type your guess' : 'Wait for the drawing'
        scores.replaceChildren(scoreList()); feed.replaceChildren(...says.slice(-14).map(s => el('p' + (s.ok ? '.ok' : ''), {}, s.note || (s.ok ? `${nm(s.id)} got it!` : el('span', {}, el('b', {}, nm(s.id) + ' '), s.t))))); feed.scrollTop = 1e9
        const o = P.phase === 'wait' ? [el('h2', {}, 'Waiting for one more player'), el('p', {}, 'Starts by itself when someone joins this floor.')] : P.phase === 'pick' ? mine ? [el('h2', {}, 'Your turn to draw'), btns(...(choices || []).map((w, i) => el('button.primary', {onclick: () => act({op: 'choose', i})}, w)))] : [el('h2', {}, `${nm(P.drawer)} is picking a word`)] : null
        over.hidden = !o; if (o) over.replaceChildren(...o); setTimeout(ink.fit, 30)
      }}
    },
    trivia() {
      const clk = clockEl(), top = el('span'), q = el('h2'), opts = el('div.gopt'), scores = el('div'), note = el('p.dim')
      return {n: el('div.gtrivia', {}, head(top, el('span.gap'), clk, stopBtn()), el('div.gq', {}, q, opts, note), scores), clk, up() {
        if (P.phase === 'ask' && !P.answered.includes(x.me()) && view.i !== P.i) { view.i = P.i; picked = null }
        top.textContent = `Question ${P.i + 1} of ${P.total}`; q.textContent = P.q; const rev = P.phase === 'reveal'
        opts.replaceChildren(...P.o.map((o, i) => el('button' + (rev && i === P.right ? '.right' : rev && picked === i ? '.wrong' : picked === i ? '.mine' : ''), {disabled: rev || picked != null, onclick: () => { picked = i; act({op: 'pick', i}); paint() }}, el('span', {}, o), rev ? el('small', {}, Object.entries(P.picks).filter(([, v]) => v === i).map(([k]) => nm(k)).join(', ')) : null)))
        note.textContent = rev ? '' : `${P.answered.length} of ${x.here().length} answered`; scores.replaceChildren(scoreList())
      }}
    },
    chess() {
      const grid = el('div.chess', {role: 'grid', 'aria-label': 'Chess board'}), bar = el('div.gbar'), info = el('p.ginfo'), pro = el('div.gover', {hidden: true}), names = {p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king'}, G = {k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟'}
      return {n: el('div.gchess', {}, head(info, el('span.gap'), stopBtn()), el('div.gsq', {}, grid, pro), bar), up() {
        const g = new Chess(P.fen), t = g.turn() === 'w' ? 0 : 1, me = x.me(), my = P.seats[t] === me && P.seats[1 - t] && !P.over, flip = P.seats[1] === me && P.seats[0] !== me, moves = my && sel ? g.moves({square: sel, verbose: true}) : []
        info.textContent = P.over || (!P.seats[0] || !P.seats[1] ? 'Take a seat to play' : my ? (g.inCheck() ? 'You’re in check' : 'Your move') : `${nm(P.seats[t])} to move${g.inCheck() ? ', in check' : ''}`)
        const cells = []; for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const f = flip ? 7 - c : c, k = flip ? r + 1 : 8 - r, sq = 'abcdefgh'[f] + k, p = g.get(sq), m = moves.find(v => v.to === sq)
          cells.push(el('button' + ((f + k) % 2 ? '.dk' : '.lt') + (P.last?.includes(sq) ? '.last' : '') + (sel === sq ? '.sel' : '') + (m ? '.go' : '') + (p?.type === 'k' && p.color === g.turn() && g.inCheck() ? '.chk' : ''), {'aria-label': sq + (p ? ` ${p.color === 'w' ? 'white' : 'black'} ${names[p.type]}` : ''), onclick: () => {
            if (!my) return; if (m) { if (m.promotion) { promo = [sel, sq]; sel = null; return paint() } act({op: 'move', from: sel, to: sq}); sel = null } else sel = p && p.color === g.turn() && sel !== sq ? sq : null; paint() }}, p ? el('span.' + (p.color === 'w' ? 'w' : 'b'), {}, G[p.type] + '\ufe0e') : null)) }
        const foc = document.activeElement?.getAttribute?.('aria-label')?.slice(0, 2), had = grid.contains(document.activeElement); grid.replaceChildren(...cells); if (had) cells.find(c => c.getAttribute('aria-label').startsWith(foc))?.focus()
        pro.hidden = !promo; if (promo) pro.replaceChildren(el('h2', {}, 'Promote to'), btns(...['q', 'r', 'b', 'n'].map(p => el('button.primary', {onclick: () => { act({op: 'move', from: promo[0], to: promo[1], p}); promo = null; paint() }}, names[p][0].toUpperCase() + names[p].slice(1)))))
        bar.replaceChildren(...seats(['White', 'Black'], t), ...(P.seats.includes(me) && !P.over && P.seats[0] && P.seats[1] ? [el('button', {onclick: () => act({op: 'draw'})}, P.offer >= 0 && P.seats[P.offer] !== me ? 'Accept draw' : P.offer >= 0 ? 'Draw offered' : 'Offer draw'), el('button', {icon: 'flag', iconSize: 16, onclick: () => act({op: 'resign'})}, 'Resign')] : []), ...again())
      }}
    },
    four() {
      const grid = el('div.four', {role: 'grid', 'aria-label': 'Four in a row board'}), bar = el('div.gbar'), info = el('p.ginfo')
      return {n: el('div.gchess', {}, head(info, el('span.gap'), stopBtn()), el('div.gsq.wide4', {}, grid), bar), up() {
        const me = x.me(), my = P.seats[P.turn] === me && P.seats[1 - P.turn] && !P.over; info.textContent = P.over || (!P.seats[0] || !P.seats[1] ? 'Take a seat to play' : my ? 'Your move' : `${nm(P.seats[P.turn])} to move`)
        grid.replaceChildren(...Array.from({length: 7}, (_, c) => el('button', {'aria-label': `Column ${c + 1}`, disabled: !my || P.cells[c] !== '.', onclick: () => act({op: 'drop', c})}, Array.from({length: 6}, (_, r) => { const i = r * 7 + c; return el('i.' + ({X: 'x', O: 'o'}[P.cells[i]] || 'e') + (P.win.includes(i) ? '.win4' : '') + (P.last === i ? '.new' : '')) }))))
        bar.replaceChildren(...seats(['Amber', 'Teal'], P.turn), ...again())
      }}
    }
  }
  const seats = (l, t) => l.map((s, i) => { const id = P.seats[i]; return id ? el('span.seat' + (t === i && !P.over ? '.on' : ''), {}, `${s}: ${nm(id)}`, id === x.me() ? el('button.link', {onclick: () => act({op: 'stand'})}, 'Leave') : null) : el('button.primary', {onclick: () => act({op: 'sit', s: i})}, `Play ${s.toLowerCase()}`) })
  const again = () => P.over ? [el('button.primary', {onclick: () => act({op: 'again'})}, 'Rematch, swap sides')] : []
  const extra = makeArcade({get P() { return P }, get H() { return H }, x, ids, nm, add, timer, left, push, finish, act, seat, freeSeats, done, seats, again, head, btns, clockEl, stopBtn, scoreList, paint: () => paint()}); Object.assign(R, extra.R); Object.assign(V, extra.V)
  function paint() {
    try {
      if (!P) { view = null; if (!pane.querySelector('.gmenu')) pane.replaceChildren(menu()); return }
      if (P.phase === 'end') { view = null; return pane.replaceChildren(head(el('span', {}, GAMES[P.kind][1]), el('span.gap'), stopBtn()), final()) }
      if (!view || view.kind !== P.kind) { view = V[P.kind](); view.kind = P.kind; pane.replaceChildren(view.n) } view.up()
    } catch (e) { console.error(e); P = null; view = null; pane.replaceChildren(menu()) }
  }
  function tick() {
    if (!P) return; const a = ids(); if (!a.includes(P.host) && a[0] === x.me()) { P.host = x.me(); if (P.phase !== 'end') R[P.kind].resume(); else push(); return }
    if (view?.clk) { const s = Math.ceil(left()); view.clk.textContent = P.phase === 'wait' ? '' : String(s); view.clk.classList.toggle('low', s <= 5) } if (host() && P.phase !== 'end') R[P.kind].tick()
  }
  paint()
  return {
    node, start, stop, tick, fit: () => ink.fit(), get on() { return !!P }, get title() { return P ? GAMES[P.kind][1] : '' }, repaint: paint,
    clear() { P = null; n = 0; reset(); paint() },
    snap: () => P ? {op: 'snap', p: {...P, left: left()}, ink: P.kind === 'draw' ? ink.snap() : null} : null,
    receive(d, p, ok) {
      if (d.op === 'state') { if (d.p?.host === p.id && (ok || P && P.host === p.id)) take(d.p) }
      else if (d.op === 'snap') { if (take(d.p) && d.ink) { turnKey = P.started + ':' + P.turn; ink.op({op: 'clear'}); ink.op(d.ink) } }
      else if (d.op === 'stop') { if (ok && P) { n = Math.max(n, d.n | 0); P = null; reset(); paint(); x.toast(`${x.name(p.id)} ended the game`) } }
      else if (d.op === 'ink') { if (P?.kind === 'draw' && P.phase === 'draw' && P.drawer === p.id && d.d && typeof d.d === 'object') ink.op(d.d) }
      else if (P && p.id === P.host && d.op === 'line') x.results(str(d.t, 400))
      else if (P && p.id === P.host && d.op === 'say') heard({id: str(d.id, 80), t: str(d.t, 40), ok: !!d.ok})
      else if (P && p.id === P.host && ['choices', 'word', 'close'].includes(d.op)) local({op: d.op, w: Array.isArray(d.w) ? d.w.slice(0, 3).map(w => str(w, 40)) : str(d.w, 40)})
      else if (host() && ['choose', 'guess', 'pick', 'sit', 'stand', 'move', 'resign', 'draw', 'again', 'drop', ...extra.ops].includes(d.op)) R[P.kind].op(d, p.id)
    }
  }
}
