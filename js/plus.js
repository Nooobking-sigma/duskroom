// More to do together: notes, an agenda, scores, moods, cards, teams, a countdown, party effects, and drawing on a shared screen.
// Everything arrives as small {k: ...} messages and is checked here. Odd messages are ignored.
import {el, iconEl, toast, str, uid, clamp, dur, download, shuffle, pick, hue} from '#util'
import {play} from '#sounds'
import {effect} from '#fx'
import {makeJam} from '#jam'

const CARDS = {Easy: ['What made you laugh this week?', 'What’s the best thing you ate lately?', 'What song is stuck in your head?', 'What’s on your desk right now?', 'Which app would you delete from the world?', 'What’s your go-to snack at midnight?', 'What did you want to be when you were small?', 'Which film can you watch again and again?', 'What’s a small thing that makes your day better?', 'Morning person or night person, and why?', 'What’s the last photo you took?', 'Which place do you want to visit next?'],
  Silly: ['If your pet could talk, what would it complain about?', 'What would your ghost do all day?', 'You can only wear one colour forever. Which one?', 'What’s the worst superpower you can think of?', 'Which cartoon house would you move into?', 'What would you name a boat?', 'If you were a biscuit, which one?', 'What’s the strangest thing you believed as a child?', 'Which animal would be the rudest if it could speak?', 'What would the title of your life story be?', 'You get a statue. What pose?', 'What should be an Olympic sport but isn’t?'],
  Deep: ['What’s something you changed your mind about?', 'Who taught you something you still use?', 'What are you proud of that few people know?', 'What would you do with a free year?', 'What’s a risk you’re glad you took?', 'What does a good friend do?', 'What do you want to be better at in a year?', 'What’s the best advice you ever ignored?', 'When did you last feel really calm?', 'What tradition would you start?', 'What are you looking forward to?', 'What would you tell yourself five years ago?']}
const FACES = [['😄', 'Great'], ['🙂', 'Good'], ['😐', 'Okay'], ['😕', 'Not great'], ['😴', 'Tired']], PARTY = [['confetti', '🎊', 'Confetti'], ['fireworks', '🎆', 'Fireworks'], ['hearts', '❤️', 'Hearts'], ['balloons', '🎈', 'Balloons'], ['snow', '❄️', 'Snow'], ['stars', '⭐', 'Stars'], ['petals', '🌸', 'Petals'], ['leaves', '🍁', 'Leaves'], ['ghosts', '👻', 'Ghosts']]

// x: {c, body, stage, tiles, tab(), openTab, allowed, nameOf, myShown, quiet(), log, visit(f), changed()}
export function makePlus(x) {
  const {c, body, allowed, nameOf, myShown} = x, send = (d, to) => c.send('fun', d, to), show = t => { if (x.tab() === t) views[t]() }, names = id => id === c.self ? myShown() : c.peers.has(id) ? nameOf(c.peers.get(id)) : ''
  const jam = makeJam({c, body, tab: x.tab, allowed, nameOf, send, changed: x.changed}), last = new Map(), soon = (id, k, ms) => { const q = id + k, now = Date.now(); if (now - (last.get(q) || 0) < ms) return true; last.set(q, now); return false }

  // ---- shared notes: one person writes at a time, everyone else watches the words appear
  let pad = {t: '', v: 0, by: '', at: 0}, padT = 0, mineAt = 0
  const area = el('textarea.pad', {maxLength: 8000, placeholder: 'Write something. Everyone on this floor sees it as you type.', 'aria-label': 'Shared notes', oninput: () => { mineAt = Date.now(); pad = {t: area.value, v: pad.v + 1, by: '', at: 0}; padT ||= setTimeout(() => { padT = 0; send({k: 'pad', t: pad.t, v: pad.v}) }, 220) }}), padBy = el('p.typing')
  const padFace = () => { const busy = pad.by && Date.now() - pad.at < 2500; area.readOnly = !!busy; padBy.textContent = busy ? `${pad.by} is writing` : '' }
  const notes = () => { if (area.value !== pad.t) { const a = area.selectionStart; area.value = pad.t; area.setSelectionRange(a, a) } padFace(); if (area.parentNode !== body) body.replaceChildren(area, padBy, el('div.row', {}, el('button', {icon: 'download', onclick: () => pad.t.trim() ? download(new Blob([pad.t], {type: 'text/plain'}), 'shared-notes.txt') : toast('The notes are empty')}, 'Save as a file'))) }

  // ---- agenda: topics with minutes. The running one shows in the top bar.
  let plan = [], cur = -1, end = 0, rang = false
  const planSet = l => (Array.isArray(l) ? l : []).slice(0, 30).map(i => ({id: str(i?.id, 12), t: str(i?.t, 80), m: clamp(Math.round(+i?.m) || 5, 1, 180)})).filter(i => i.t)
  const planOp = d => { if (d.op === 'set') { const id = plan[cur]?.id; plan = planSet(d.l); cur = id ? plan.findIndex(i => i.id === id) : -1 } else if (d.op === 'go') { cur = plan[d.i] ? d.i : -1; end = Date.now() + clamp(Number.isFinite(+d.left) ? +d.left : (plan[cur]?.m || 0) * 6e4, -36e5, 108e5); rang = end < Date.now() } show('plan'); x.changed() }
  const doPlan = d => { planOp(d); send({k: 'plan', ...d}) }, go = i => { doPlan({op: 'go', i}); if (plan[cur]) x.log(`Now: ${plan[cur].t}`); else toast('The agenda is done', {ic: 'check'}) }
  function planView() {
    const t = el('input', {placeholder: 'Topic', maxLength: 80, 'aria-label': 'Topic'}), m = el('input.mins', {type: 'number', min: 1, max: 180, value: 5, 'aria-label': 'Minutes'})
    if (body.querySelector('.planbox')) { body.querySelector('.planbox').replaceWith(planList()); return }
    body.replaceChildren(el('form.addrow', {onsubmit: e => { e.preventDefault(); if (!t.value.trim()) return; doPlan({op: 'set', l: [...plan, {id: uid(), t: t.value.trim(), m: +m.value || 5}]}); t.value = ''; t.focus() }}, t, m, el('button.primary', {icon: 'plus', 'aria-label': 'Add topic'})), planList())
  }
  const planList = () => el('div.planbox', {}, plan.length ? plan.map((i, k) => el('div.topic' + (k === cur ? '.on' : k < cur ? '.past' : ''), {}, el('button.quiet', {icon: 'play', title: 'Start this topic', 'aria-label': `Start ${i.t}`, onclick: () => go(k)}), el('span', {}, i.t, el('small', {}, `${i.m} min`)), k ? el('button.quiet', {icon: 'arrow-up', iconSize: 15, 'aria-label': `Move ${i.t} up`, onclick: () => { const l = [...plan]; [l[k - 1], l[k]] = [l[k], l[k - 1]]; doPlan({op: 'set', l}) }}) : null, el('button.quiet', {icon: 'x', iconSize: 15, 'aria-label': `Remove ${i.t}`, onclick: () => doPlan({op: 'set', l: plan.filter(q => q !== i)})}))) : el('p.hint', {}, 'Add what you want to talk about, with minutes for each. The running topic counts down in the top bar.'),
    plan.length ? el('div.row', {}, cur < 0 ? el('button.primary', {onclick: () => go(0)}, 'Start') : el('button.primary', {onclick: () => go(cur + 1)}, cur + 1 < plan.length ? 'Next topic' : 'Finish'), cur >= 0 ? el('button', {onclick: () => doPlan({op: 'go', i: cur, left: Math.max(0, end - Date.now()) + 12e4})}, 'Add 2 minutes') : null) : null)

  // ---- scoreboard
  let score = []
  const scoreOp = d => { const s = score.find(q => q.id === d.id); if (d.op === 'add' && score.length < 12 && !s && str(d.n, 30).trim()) score.push({id: str(d.id, 12), n: str(d.n, 30).trim(), s: 0}); else if (d.op === 'pt' && s) s.s = clamp(s.s + clamp(d.d | 0, -100, 100), -9999, 9999); else if (d.op === 'del') score = score.filter(q => q !== s); else if (d.op === 'zero') score.forEach(q => q.s = 0); show('score') }
  const doScore = d => { if (!allowed('gameLock', 'games')) return; scoreOp(d); send({k: 'score', ...d}) }
  function scoreView() {
    const n = el('input', {placeholder: 'Team or person', maxLength: 30, 'aria-label': 'Team or person'}), box = el('div.scores', {}, score.length ? score.map(s => el('div.sc', {style: `--h:${hue(s.id)}`}, el('span', {}, s.n), el('button.quiet', {icon: 'minus', 'aria-label': `Take a point from ${s.n}`, onclick: () => doScore({op: 'pt', id: s.id, d: -1})}), el('b', {'aria-live': 'polite'}, String(s.s)), el('button', {icon: 'plus', 'aria-label': `Give ${s.n} a point`, onclick: () => doScore({op: 'pt', id: s.id, d: 1})}), el('button.quiet', {icon: 'x', iconSize: 14, 'aria-label': `Remove ${s.n}`, onclick: () => doScore({op: 'del', id: s.id})}))) : el('p.hint', {}, 'Keep score for anything: a quiz, a card game on the table, who made the best joke.'), score.length ? el('div.row', {}, el('button', {onclick: () => doScore({op: 'zero'})}, 'Back to zero')) : null)
    const old = body.querySelector('.scores'); if (old) return old.replaceWith(box)
    body.replaceChildren(el('form.addrow', {onsubmit: e => { e.preventDefault(); if (n.value.trim()) doScore({op: 'add', id: uid(), n: n.value.trim()}); n.value = '' }}, n, el('button.primary', {icon: 'plus', 'aria-label': 'Add to the scoreboard'})), el('button', {icon: 'users', onclick: () => [c.self, ...c.all().map(p => p.id)].map(names).filter(q => q && !score.some(s => s.n === q)).forEach(q => doScore({op: 'add', id: uid(), n: q}))}, 'Add everyone here'), box)
  }

  // ---- how is everyone?
  let mood = new Map()
  const moodSet = (id, v) => { if (v === null) mood = new Map(); else if (FACES[v]) mood.set(id, v); show('mood') }
  function moodView() { const n = mood.size, my = mood.get(c.self); body.replaceChildren(el('h3', {}, 'How are you right now?'), el('div.moods', {}, FACES.map(([f, t], i) => { const k = [...mood.values()].filter(v => v === i).length; return el('button' + (my === i ? '.on' : ''), {'aria-pressed': String(my === i), 'aria-label': `${t}, ${k} so far`, style: `--p:${n ? k / n : 0}`, onclick: () => { if (!allowed('pollLock', 'polls')) return; moodSet(c.self, i); send({k: 'mood', v: i}) }}, el('span', {}, f), el('small', {}, t), el('b', {}, k ? String(k) : '')) })), el('p.hint', {}, `${n} of ${c.all().length + 1} answered. The panel only shows counts, not names.`), n ? el('button', {onclick: () => { moodSet(0, null); send({k: 'mood', v: null}) }}, 'Ask again') : '') }

  // ---- cards that everyone sees over the call
  let box = null, boxT = 0
  const card = (cls, ...k) => { box?.remove(); clearTimeout(boxT); const n = box = el('div.bigcard.' + cls, {role: 'status'}, ...k, el('button.quiet.shutc', {icon: 'x', 'aria-label': 'Close', onclick: () => hide(n)})); x.stage.parentNode.append(n); boxT = setTimeout(() => hide(n), 45000) }, hide = n => { n?.classList.add('out'); setTimeout(() => n?.remove(), 300); if (box === n) box = null }
  const drawn = new Set(), ask = (q, by) => card('ask1', el('small', {}, `${by} drew a card`), el('p', {}, q)), draw = k => { if (!allowed('gameLock', 'games')) return; let l = CARDS[k].filter(q => !drawn.has(q)); if (!l.length) { CARDS[k].forEach(q => drawn.delete(q)); l = CARDS[k] } const q = pick(l); drawn.add(q); const i = CARDS[k].indexOf(q); send({k: 'card', d: k, i}); ask(q, myShown()) }
  const cardsView = () => body.replaceChildren(el('p.hint', {}, 'Draw a card and everyone on this floor sees the question.'), ...Object.keys(CARDS).map(k => el('button.deck.d-' + k.toLowerCase(), {onclick: () => draw(k)}, el('b', {}, k), el('span', {}, `${CARDS[k].length} questions`))))

  // ---- teams, with a floor for each
  let many = 2
  const teams = g => { const ok = (Array.isArray(g) ? g : []).slice(0, 6).map(t => (Array.isArray(t) ? t : []).slice(0, 40).filter(i => typeof i === 'string' && names(i))); if (ok.length < 2) return; const my = ok.findIndex(t => t.includes(c.self)); card('teams1', el('h2', {}, 'Teams'), el('div.tcols', {}, ok.map((t, i) => el('div' + (i === my ? '.my' : ''), {style: `--h:${[36, 178, 350, 96, 268, 200][i]}`}, el('b', {}, `Team ${i + 1}`), t.map(q => el('span', {}, names(q)))))), my >= 0 ? el('button.primary', {onclick: () => { hide(box); x.visit(Math.min(5, my + 1)) }}, 'Go to my team’s floor') : null); x.log(ok.map((t, i) => `Team ${i + 1}: ${t.map(names).join(', ')}`).join('. ')) }
  const mix = () => { const l = shuffle([c.self, ...c.all().map(p => p.id)]); if (l.length < 2) return toast('Teams need at least two people here'); if (!allowed('gameLock', 'games')) return; const n = Math.min(many, l.length), g = Array.from({length: n}, () => []); l.forEach((q, i) => g[i % n].push(q)); send({k: 'teams', g}); teams(g) }
  const teamsView = () => body.replaceChildren(el('p.hint', {}, 'Mixes everyone on this floor into random teams. Each team gets its own floor to talk on, if they want.'), el('div.chips', {}, [2, 3, 4, 5].map(n => el('button' + (n === many ? '.on' : ''), {onclick: () => { many = n; teamsView() }}, `${n} teams`))), el('button.primary', {icon: 'shuffle', onclick: mix}, 'Mix'))

  // ---- 3, 2, 1
  let counting = false
  async function count(by) { if (counting) return; counting = true; const n = el('p'), o = el('div.over.count', {'aria-hidden': 'true'}, n); document.body.append(o); toast(`${by} started a countdown`, {ic: 'timer', ms: 2500}); for (const s of ['3', '2', '1', 'Go!']) { if (c.dead) break; n.textContent = s; n.getAnimations().forEach(a => { a.cancel(); a.play() }); if (!x.quiet()) play(s === 'Go!' ? 'ding' : 'tick'); await new Promise(r => setTimeout(r, 1000)) } o.remove(); counting = false }
  const countdown = () => { if (counting || !allowed('reactLock', 'countdowns')) return; send({k: 'cd'}); count('You') }
  const party = n => { if (!allowed('reactLock', 'effects')) return; if (soon('me', 'fx', 2500)) return toast('Give the last one a moment'); send({k: 'fx', n}); effect(n) }, partyView = () => body.replaceChildren(el('div.board-snd', {}, PARTY.map(([n, e, t]) => el('button', {onclick: () => party(n)}, el('span', {}, e), t))), el('p.hint', {}, 'Fills everyone’s screen for a few seconds.'))

  // ---- drawing on a shared screen: lines fade by themselves
  const inks = new Map(), LIFE = 7000; let pen = false
  const spot = t => { const v = t.vid.getBoundingClientRect(), b = t.pane.getBoundingClientRect(), k = Math.min(v.width / t.vid.videoWidth, v.height / t.vid.videoHeight), w = t.vid.videoWidth * k, h = t.vid.videoHeight * k; return {x: v.left - b.left + (v.width - w) / 2, y: v.top - b.top + (v.height - h) / 2, w, h, b} }
  function paint(id) {
    const s = inks.get(id), t = x.tiles.get(id); if (!s) return; const now = Date.now(); s.l = s.l.filter(k => now - k.at < LIFE); if (!t?.vid?.videoWidth || !s.l.length) { s.cv.remove(); inks.delete(id); return }
    if (s.cv.parentNode !== t.pane) t.pane.append(s.cv); const d = devicePixelRatio || 1, q = spot(t), g = s.cv.getContext('2d'), W = Math.round(q.b.width * d), H = Math.round(q.b.height * d); if (s.cv.width !== W || s.cv.height !== H) { s.cv.width = W; s.cv.height = H } g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); g.lineCap = g.lineJoin = 'round'
    for (const k of s.l) { g.globalAlpha = clamp((LIFE - (now - k.at)) / 1500, 0, 1); for (const [c1, w1] of [['#0b171b', 7], [k.c, 4]]) { g.strokeStyle = c1; g.lineWidth = w1; g.beginPath(); k.p.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](q.x + a * q.w, q.y + b * q.h)); if (k.p.length === 1) g.lineTo(q.x + k.p[0][0] * q.w + .1, q.y + k.p[0][1] * q.h); g.stroke() } } requestAnimationFrame(() => paint(id))
  }
  const ink = (id, n, p, u) => { let s = inks.get(id); const fresh = !s; if (fresh) inks.set(id, s = {cv: el('canvas.scrink'), l: []}); let k = s.l.find(q => q.n === n); if (!k) { if (s.l.length > 60) return; s.l.push(k = {n, p: [], c: `hsl(${hue(u)} 90% 66%)`}) } if (k.p.length < 3000) k.p.push(...p); k.at = Date.now(); if (fresh) paint(id) }
  function drawable(t, id) {
    let d = null, buf = [], T = 0; const own = id === 'me:s' ? c.self : id.split(':')[0], at = e => { const q = spot(t); return [(e.clientX - q.b.left - q.x) / q.w, (e.clientY - q.b.top - q.y) / q.h].map(v => +clamp(v, 0, 1).toFixed(4)) }, flush = () => { T = 0; if (buf.length) { send({k: 'ink', id: own, n: d || buf.n, p: buf.splice(0)}) } }
    const eat = f => e => { if (!pen || e.target.closest('button')) return; e.stopImmediatePropagation(); f?.(e) }
    t.pane.addEventListener('pointerdown', eat(e => { if (!t.vid.videoWidth || !allowed('boardLock', 'drawing')) return; e.preventDefault(); t.pane.setPointerCapture(e.pointerId); buf.n = d = uid(); const q = at(e); buf.push(q); ink(id, d, [q], c.uid || 'me'); T ||= setTimeout(flush, 50) }), true)
    t.pane.addEventListener('pointermove', eat(e => { if (!d) return; const q = at(e); buf.push(q); ink(id, d, [q], c.uid || 'me'); T ||= setTimeout(flush, 50) }), true); for (const k of ['pointerup', 'pointercancel']) t.pane.addEventListener(k, eat(() => { clearTimeout(T); flush(); d = null }), true); t.pane.addEventListener('click', eat(), true)
  }
  const setPen = (v = !pen) => { pen = v; x.stage.classList.toggle('penning', v); toast(v ? 'Draw on the shared screen. Lines fade after a few seconds.' : 'Drawing is off', {ic: 'pen-line'}) }
  const snapScreen = id => { const v = x.tiles.get(id)?.vid; if (!v?.videoWidth) return; const cv = el('canvas', {width: v.videoWidth, height: v.videoHeight}); cv.getContext('2d').drawImage(v, 0, 0); cv.toBlob(b => { download(b, 'shared-screen.png'); toast('Picture saved to your downloads', {ic: 'camera'}) }) }

  const views = {notes, plan: planView, score: scoreView, mood: moodView, cards: cardsView, teams: teamsView, party: partyView, ...jam.views}
  function receive(d, p) {
    const n = nameOf(p), lock = k => c.policy[k] && !p.owner
    switch (d.k) {
      case 'note': case 'beat': jam.receive(d, p); break
      case 'pad': { const v = d.v | 0; if (v > pad.v || v === pad.v && p.uid < c.uid) { if (!d.s && Date.now() - mineAt < 1500) toast(`${n} is writing too`, {ic: 'pencil', ms: 2500}); pad = {t: str(d.t, 8000), v, by: d.s ? '' : n, at: Date.now()}; clearTimeout(padT); padT = 0; show('notes') } break }
      case 'plan': planOp(d); if (d.op === 'go' && plan[cur] && d.left === undefined) toast(`Now: ${plan[cur].t}`, {ic: 'list-ordered', ms: 5000}); break
      case 'score': if (!lock('gameLock')) scoreOp(d); break
      case 'mood': if (!lock('pollLock')) { const first = !mood.size; moodSet(p.id, d.v === null ? null : d.v | 0); if (first && d.v !== null && x.tab() !== 'mood' && !x.quiet()) toast(`${n} started a mood check`, {ic: 'smile', action: 'Answer', run: () => x.openTab('mood', true)}) } break
      case 'card': { const q = Object.hasOwn(CARDS, d.d) && CARDS[d.d][d.i | 0]; if (q && !lock('gameLock') && !soon(p.id, 'card', 800)) { drawn.add(q); ask(q, n) } break }
      case 'teams': if (!lock('gameLock') && !soon(p.id, 'teams', 1500)) teams(d.g); break
      case 'cd': if (!lock('reactLock') && !soon(p.id, 'cd', 5000)) count(n); break
      case 'fx': if (!lock('reactLock') && !soon(p.id, 'fx', 2000) && PARTY.some(q => q[0] === d.n)) effect(d.n); break
      case 'ink': if (!lock('boardLock') && Array.isArray(d.p)) ink(d.id === c.self ? 'me:s' : str(d.id, 80) + ':s', p.id + str(d.n, 12), d.p.slice(0, 200).filter(Array.isArray).map(q => [clamp(+q[0] || 0, 0, 1), clamp(+q[1] || 0, 0, 1)]), p.uid); break
      case 'plus': if (Array.isArray(d.score) && !score.length) { score = d.score.slice(0, 12).map(s => ({id: str(s?.id, 12), n: str(s?.n, 30), s: clamp(s?.s | 0, -9999, 9999)})).filter(s => s.n); show('score') } if (Array.isArray(d.mood) && !mood.size) { for (const m of d.mood.slice(0, 60)) if (Array.isArray(m) && FACES[m[1]]) mood.set(str(m[0], 80), m[1]); show('mood') } break
    }
  }
  return {
    views, receive, countdown, drawable, setPen, snapScreen, get pen() { return pen }, get notes() { return pad.t }, get jamming() { return jam.on },
    tick() { padFace(); if (cur >= 0 && !rang && Date.now() >= end) { rang = true; toast(`Time’s up for “${plan[cur].t}”`, {ic: 'list-ordered', ms: 9000, action: cur + 1 < plan.length ? 'Next topic' : 'Finish', run: () => go(cur + 1)}); if (!x.quiet()) play('ding') } },
    get topic() { return cur < 0 || !plan[cur] ? null : {t: plan[cur].t, over: Date.now() > end, left: dur(Math.abs(end - Date.now()) / 1000 + (Date.now() > end ? 0 : .9))} },
    get agenda() { return plan.map(i => i.t) }, get scores() { return score.map(s => `${s.n} ${s.s}`) },
    snap: () => [pad.t && {k: 'pad', t: pad.t, v: pad.v, s: 1}, plan.length && {k: 'plan', op: 'set', l: plan}, cur >= 0 && {k: 'plan', op: 'go', i: cur, left: end - Date.now()}, (score.length || mood.size) && {k: 'plus', score, mood: [...mood]}, jam.snap()].filter(Boolean),
    clear() { pad = {t: '', v: 0, by: '', at: 0}; clearTimeout(padT); padT = 0; area.value = ''; plan = []; cur = -1; score = []; mood = new Map(); hide(box); jam.clear() }
  }
}
