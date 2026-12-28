// Things to do together: photo booth, wheel, shared list, focus timer, question box, high fives.
// Everything travels as small {k: ...} messages and is checked on arrival, so an odd message can only ever be ignored.
import {el, iconEl, toast, str, uid, clamp, dur, download, hue} from '#util'
import {play} from '#sounds'
import {effect} from '#fx'
import {drawStage} from '#extras'
import {isOwner} from '#key'
import {calm} from '#motion'

const COLS = ['#ffc46b', '#d4574e', '#4fa9a2', '#e58a3c', '#5b8fc9', '#9a78c2', '#6fae63', '#e08aa6']
// x: {c, ui, stage, tiles, order(), board, body, tab(), openTab, allowed, nameOf, myShown, popup, sfx, quiet(), float(e, id), sendFile, changed()}
export function makeTogether(x) {
  const {c, ui, allowed, nameOf, myShown, body} = x, send = (d, to) => c.send('fun', d, to), wait = ms => new Promise(r => setTimeout(r, ms))
  let list = [], asks = new Map(), focus = null, wheel = null, booth = false, boothAt = 0, wheelAt = 0, options = null
  const show = t => { if (x.tab() === t) views[t]() }

  // ---- photo booth: three pictures of everyone's windows, made on each person's own device
  async function runBooth(by) {
    if (booth) return; booth = true; boothAt = Date.now(); toast(`${by} started the photo booth. Three pictures, look at your camera.`, {ic: 'aperture', ms: 3200})
    const shots = [], n = el('p', {}), o = el('div.over.booth', {}, n); document.body.append(o); await wait(900)
    try {
      for (let i = 0; i < 3 && !c.dead; i++) {
        for (const s of ['3', '2', '1']) { n.textContent = s; n.getAnimations().forEach(a => { a.cancel(); a.play() }); if (!calm()) n.animate([{scale: 1.5, opacity: 0}, {scale: 1, opacity: 1}], {duration: 260, easing: 'cubic-bezier(.22,1,.36,1)'}); play('tick'); await wait(i ? 560 : 780) }
        n.textContent = ''; const cv = document.createElement('canvas'); cv.width = 960; cv.height = 540; group(cv.getContext('2d')); shots.push(cv); const f = el('div.flash'); document.body.append(f); setTimeout(() => f.remove(), 600); play('pop'); await wait(620)
      }
    } finally { o.remove(); booth = false }
    if (!c.dead) strip(shots)
  }
  // The booth's own arrangement: just the people, filling the picture.
  function group(g) {
    const ids = x.order().filter(i => !i.endsWith(':s') && !['board', 'watch', 'game'].includes(i)).slice(0, 16), n = ids.length || 1, G = 10, W = 960, H = 540; let cols = 1, best = 0
    for (let k = 1; k <= n; k++) { const r = Math.ceil(n / k), w = (W - G * (k + 1)) / k, h = (H - G * (r + 1)) / r, v = Math.min(w / 1.45, h); if (v > best) { best = v; cols = k } } const rows = Math.ceil(n / cols), h = (H - G * (rows + 1)) / rows
    const t = new Map(ids.map((id, i) => { const row = Math.floor(i / cols), inRow = row === rows - 1 ? n - cols * (rows - 1) : cols, w = (W - G * (inRow + 1)) / inRow; return [id, {...x.tiles.get(id), n: {hidden: false, label: x.tiles.get(id)?.name, style: {left: G + (i % cols) * (w + G), top: G + row * (h + G), width: w, height: h + 30}}, name: ''}] }))
    drawStage({stage: {clientWidth: W, clientHeight: H}, tiles: t, board: x.board, order: () => ids}, g, W, H)
  }
  function strip(shots) {
    const W = 1040, H = 1890, cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = W; cv.height = H; g.fillStyle = '#fbf6ea'; g.fillRect(0, 0, W, H)
    shots.forEach((s, i) => { g.save(); g.beginPath(); g.roundRect(40, 40 + i * 568, 960, 540, 12); g.clip(); g.drawImage(s, 40, 40 + i * 568); g.restore() }); g.fillStyle = '#17323b'; g.textAlign = 'center'; g.font = '400 58px "Young Serif", Georgia, serif'; g.fillText(c.policy.title || 'Duskroom', W / 2, 1808); g.font = '500 28px Figtree, sans-serif'; g.fillText(new Date().toLocaleDateString([], {dateStyle: 'long'}), W / 2, 1852)
    cv.className = 'strip'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Your photo strip'); const file = () => new Promise(r => cv.toBlob(r, 'image/jpeg', .9))
    const d = el('dialog.stripdlg', {onclose: () => setTimeout(() => d.remove(), 260), onclick: e => { if (e.target === d) d.close() }}, el('div.dlg-head', {}, el('h2', {}, 'Your photo strip'), el('button.quiet', {icon: 'x', 'aria-label': 'Close', onclick: () => d.close()})), el('div.dlg-body', {}, cv, el('div.row', {}, el('button.primary', {icon: 'download', onclick: async () => download(await file(), 'photo-strip.jpg')}, 'Save'), el('button', {icon: 'send', onclick: async () => { x.sendFile(new File([await file()], 'photo-strip.jpg', {type: 'image/jpeg'})); d.close() }}, 'Send in chat')))); document.body.append(d); d.tabIndex = -1; d.showModal(); d.focus()
  }
  const startBooth = () => { if (!allowed('reactLock', 'the photo booth')) return; if (booth || Date.now() - boothAt < 12000) return toast('The photo booth needs a moment'); send({k: 'booth'}); runBooth('You') }

  // ---- wheel: the person who spins picks the winner, everyone sees the same spin
  const spin = () => { const o = (options || defaults()).filter(Boolean).slice(0, 24); if (o.length < 2) return toast('The wheel needs at least two things on it'); if (!allowed('gameLock', 'games')) return; if (wheel) return; const i = crypto.getRandomValues(new Uint32Array(1))[0] % o.length, d = {k: 'wheel', o, i, r: Math.random()}; send(d); runWheel(d, myShown()) }
  const defaults = () => [myShown(), ...c.all().map(nameOf)]
  function runWheel(d, by) {
    const o = (Array.isArray(d.o) ? d.o : []).slice(0, 24).map(s => str(s, 40)).filter(Boolean), i = d.i | 0; if (o.length < 2 || !o[i] || wheel || Date.now() - wheelAt < 1500) return; wheelAt = Date.now()
    const n = o.length, a = 360 / n, pt = (deg, r) => [100 + r * Math.sin(deg * Math.PI / 180), 100 - r * Math.cos(deg * Math.PI / 180)].map(v => v.toFixed(2)), NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), mk = (t, at, txt) => { const q = document.createElementNS(NS, t); for (const k in at) q.setAttribute(k, at[k]); if (txt) q.textContent = txt; return q }
    svg.setAttribute('viewBox', '0 0 200 200'); const g = mk('g', {class: 'spin'}); svg.append(g)
    o.forEach((t, k) => { const [x1, y1] = pt(k * a, 96), [x2, y2] = pt((k + 1) * a, 96); g.append(mk('path', {d: `M100 100L${x1} ${y1}A96 96 0 ${a > 180 ? 1 : 0} 1 ${x2} ${y2}z`, fill: COLS[(k === n - 1 && n % COLS.length === 1 ? k + 3 : k) % COLS.length]}), mk('text', {x: 100, y: 100, 'text-anchor': 'end', 'dominant-baseline': 'central', 'font-size': clamp(130 / n, 6, 13), transform: `rotate(${(k + .5) * a - 90} 100 100) translate(88 0)`}, t.length > 14 ? t.slice(0, 13) + '…' : t)) })
    const res = el('p.wres', {'aria-live': 'polite'}, `${by} spun the wheel`), box = el('div.wheelbox', {}, el('i.wpin'), svg, res); x.stage.parentNode.append(box); wheel = box
    const to = 360 * 6 - (i + .5) * a + (clamp(+d.r || 0, 0, 1) - .5) * a * .7, ms = calm() ? 10 : 4600; const an = g.animate([{transform: 'rotate(0deg)'}, {transform: `rotate(${to}deg)`}], {duration: ms, easing: 'cubic-bezier(.12,.75,.12,1)', fill: 'forwards'})
    const quietNow = x.quiet(); if (!quietNow && ms > 100) { let at = 60; const tick = () => { if (!box.isConnected || at > 420) return; play('tick'); at *= 1.13; setTimeout(tick, at) }; tick() }
    an.finished.then(() => { res.textContent = o[i]; box.classList.add('won'); if (!quietNow) play('tada'); effect('confetti'); x.log(`The wheel picked ${o[i]}`) }).catch(() => {}); setTimeout(() => { box.classList.add('out'); setTimeout(() => { box.remove(); wheel = null }, 300) }, ms + 3600)
  }

  // ---- shared list
  const listOp = (d, name) => {
    if (d.op === 'add' && list.length < 80 && str(d.t, 120).trim() && !list.some(i => i.id === d.id)) list.push({id: str(d.id, 12), t: str(d.t, 120).trim(), by: name, on: false})
    else if (d.op === 'tick') { const i = list.find(q => q.id === d.id); if (i) i.on = !!d.on } else if (d.op === 'del') list = list.filter(q => q.id !== d.id); show('list')
  }
  const doList = d => { listOp(d, myShown()); send({k: 'list', ...d}) }
  const listIn = el('input', {placeholder: 'Add something', maxLength: 120, 'aria-label': 'Add to the list'}), listBox = el('div.tlist'), listForm = el('form.addrow', {onsubmit: e => { e.preventDefault(); const t = listIn.value.trim(); if (t) { doList({op: 'add', id: uid(), t}); listIn.value = '' } }}, listIn, el('button.primary', {icon: 'plus', 'aria-label': 'Add'}))
  function listView() {
    listBox.replaceChildren(...(list.length ? [...list].sort((a, b) => a.on - b.on).map(i => el('div.titem' + (i.on ? '.on' : ''), {}, el('label', {}, el('input', {type: 'checkbox', checked: i.on, onchange: e => doList({op: 'tick', id: i.id, on: e.target.checked})}), el('span', {}, i.t, el('small', {}, i.by))), el('button.quiet', {icon: 'x', iconSize: 15, 'aria-label': `Remove ${i.t}`, onclick: () => doList({op: 'del', id: i.id})}))) : [el('p.hint', {}, 'One list for everyone on this floor: things to talk about, what to buy, who does what.')]))
    if (listForm.parentNode !== body) body.replaceChildren(listForm, listBox)
  }

  // ---- focus timer: everyone's clock runs by itself, so it keeps going when the person who started it leaves
  const setFocus = (d, by) => { const w = clamp(+d.w || 25, 1, 120), r = clamp(+d.r || 5, 0, 60), left = clamp(+d.left || w * 60000, 0, 120 * 60000); focus = {w, r, rest: !!d.rest && r > 0, end: Date.now() + left, by: str(by, 32)}; show('focus'); x.changed() }
  const startFocus = (w, r) => { setFocus({w, r}, myShown()); send({k: 'focus', w, r, left: w * 60000}); toast(`Focus for ${w} minutes`, {ic: 'timer'}) }, stopFocus = say => { focus = null; if (say) send({k: 'focus', off: true}); show('focus'); x.changed() }
  const fFace = el('b.fface'), fNote = el('p.dim'), fRing = el('div.fring', {}, fFace, fNote)
  function focusView() {
    let w = 25, r = 5; const pickRow = el('div.chips', {}, [[15, 3], [25, 5], [50, 10], [90, 15]].map(([a, b]) => el('button', {onclick: () => startFocus(a, b)}, `${a} and ${b}`)))
    const wi = el('input', {type: 'number', min: 1, max: 120, value: w, 'aria-label': 'Minutes of focus', oninput: () => w = +wi.value}), ri = el('input', {type: 'number', min: 0, max: 60, value: r, 'aria-label': 'Minutes of break', oninput: () => r = +ri.value})
    body.replaceChildren(...(focus ? [fRing, el('button', {icon: 'square', onclick: () => stopFocus(true)}, 'Stop for everyone')] : [el('p.hint', {}, 'Work at the same time, take breaks at the same time. Minutes of focus, then minutes of break.'), pickRow, el('div.addrow', {}, wi, ri, el('button.primary', {onclick: () => startFocus(clamp(w || 25, 1, 120), clamp(r || 0, 0, 60))}, 'Start'))])); tick()
  }
  function tick() {
    if (!focus) return; let left = focus.end - Date.now(), hop = 0
    while (left <= 0 && hop++ < 50) { if (!focus.r) { const f = focus; stopFocus(); toast('Focus time is over', {ic: 'timer', ms: 8000}); if (!x.quiet()) play('gong'); return f } focus.rest = !focus.rest; focus.end += (focus.rest ? focus.r : focus.w) * 60000; left = focus.end - Date.now(); if (left > 0) { toast(focus.rest ? `Break time, ${focus.r} minutes` : `Back to it for ${focus.w} minutes`, {ic: focus.rest ? 'coffee' : 'timer', ms: 7000}); if (!x.quiet()) play(focus.rest ? 'ding' : 'gong') } }
    fFace.textContent = dur(left / 1000 + .9); fNote.textContent = `${focus.rest ? 'Break' : 'Focus'}, started by ${focus.by}`; fRing.style.setProperty('--p', 1 - left / ((focus.rest ? focus.r : focus.w) * 60000)); fRing.classList.toggle('rest', focus.rest)
  }

  // ---- question box
  const askOp = (d, id, name, boss) => {
    if (d.op === 'add') { if (asks.size < 80 && str(d.t, 240).trim() && !asks.has(d.id)) { asks.set(str(d.id, 12), {id: str(d.id, 12), t: str(d.t, 240).trim(), by: d.anon ? '' : name, own: id, up: new Set([id]), done: false, at: Date.now()}); if (id !== c.uid && !x.quiet() && x.tab() !== 'asks') toast(`${d.anon ? 'Someone' : name} added a question`, {ic: 'message-circle-question-mark', action: 'Open', run: () => x.openTab('asks', true)}) } }
    else { const q = asks.get(d.id); if (!q) return; if (d.op === 'up') d.on ? q.up.add(id) : q.up.delete(id); else if (d.op === 'done') q.done = !!d.on; else if (d.op === 'del' && (q.own === id || boss)) asks.delete(q.id) } show('asks')
  }
  const doAsk = d => { askOp(d, c.uid, myShown(), isOwner()); send({k: 'ask', ...d}) }
  const askIn = el('textarea', {rows: 2, placeholder: 'Ask the group something', maxLength: 240, 'aria-label': 'Your question'}), anon = el('input', {type: 'checkbox'}), askBox = el('div.alist'), sendAsk = () => { const t = askIn.value.trim(); if (!t || !allowed('pollLock', 'questions')) return; doAsk({op: 'add', id: uid(), t, anon: anon.checked}); askIn.value = '' }, askForm = el('form.askform', {onsubmit: e => { e.preventDefault(); sendAsk() }}, askIn, el('div.addrow', {}, el('label.check', {}, anon, 'Leave my name off'), el('button.primary', {}, 'Ask')))
  askIn.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendAsk() } })
  function askView() {
    askBox.replaceChildren(...(asks.size ? [...asks.values()].sort((a, b) => a.done - b.done || b.up.size - a.up.size || a.at - b.at).map(q => el('div.ask' + (q.done ? '.done' : ''), {}, el('button.upv' + (q.up.has(c.uid) ? '.on' : ''), {icon: 'arrow-up', iconSize: 16, 'aria-pressed': String(q.up.has(c.uid)), 'aria-label': `Vote for this question, ${q.up.size} so far`, onclick: () => doAsk({op: 'up', id: q.id, on: !q.up.has(c.uid)})}, String(q.up.size)), el('div', {}, el('p', {}, q.t), el('small.dim', {}, q.by || 'No name')), el('button.quiet', {icon: q.done ? 'undo-2' : 'check', title: q.done ? 'Not answered yet' : 'Answered', 'aria-label': q.done ? 'Not answered yet' : 'Answered', onclick: () => doAsk({op: 'done', id: q.id, on: !q.done})}), q.own === c.uid || isOwner() ? el('button.quiet', {icon: 'trash-2', iconSize: 16, 'aria-label': 'Delete question', title: 'Delete', onclick: () => doAsk({op: 'del', id: q.id})}) : null)) : [el('p.hint', {}, 'Questions with the most votes move to the top.')]))
    if (askForm.parentNode !== body) body.replaceChildren(askForm, askBox)
  }

  // ---- wheel panel
  function wheelView() {
    const t = el('textarea', {rows: 9, value: (options || defaults()).join('\n'), 'aria-label': 'What’s on the wheel, one per line', oninput: () => { options = t.value.split('\n').map(s => s.trim().slice(0, 40)).filter(Boolean) }})
    body.replaceChildren(el('p.hint', {}, 'One per line. Everyone on the floor watches the same spin.'), t, el('div.row', {}, el('button.primary', {icon: 'loader-pinwheel', onclick: spin}, 'Spin'), el('button', {onclick: () => { options = null; wheelView() }}, 'Names of people here'), el('button', {onclick: () => { options = ['Yes', 'No']; wheelView() }}, 'Yes or no')))
  }

  // ---- high fives
  const five = p => { if (!allowed('reactLock', 'reactions')) return; send({k: 'five'}, p.id); x.float('🖐️', 'me'); toast(`You held up a hand for ${nameOf(p)}`) }
  const clap = (a, b) => { x.float('🙌', a); x.float('🙌', b); effect('emoji', '✨'); if (!x.quiet()) play('pop') }
  const fived = new Map()

  function receive(d, p) {
    const n = nameOf(p), now = Date.now(), lock = k => c.policy[k] && !p.owner
    if (d.k === 'booth') { if (!lock('reactLock') && now - boothAt > 8000) runBooth(n) }
    else if (d.k === 'wheel') { if (!lock('gameLock')) runWheel(d, n) }
    else if (d.k === 'list') listOp(d, n)
    else if (d.k === 'ask') { if (d.op !== 'add' || !lock('pollLock')) askOp(d, p.uid, n, p.owner) }
    else if (d.k === 'focus') { if (d.off) { if (focus) { stopFocus(); toast(`${n} stopped the focus timer`, {ic: 'timer'}) } } else { setFocus(d, d.by ? str(d.by, 32) : n); if (!d.by) toast(`${n} started a focus timer: ${focus.w} minutes`, {ic: 'timer', ms: 6000}) } }
    else if (d.k === 'five') { if (lock('reactLock') || now - (fived.get(p.id) || 0) < 4000) return; fived.set(p.id, now); x.float('🖐️', p.id); if (!x.quiet()) play('hand'); toast(`${n} wants a high five`, {ic: 'hand', ms: 10000, action: 'High five', run: () => { send({k: 'clap', to: p.id}); clap(p.id, 'me') }}) }
    else if (d.k === 'clap') { if (!lock('reactLock')) clap(p.id, d.to === c.self ? 'me' : str(d.to, 80)) }
    else if (d.k === 'snap') {
      if (Array.isArray(d.list) && !list.length) list = d.list.slice(0, 80).map(i => ({id: str(i?.id, 12), t: str(i?.t, 120), by: str(i?.by, 32), on: !!i?.on})).filter(i => i.t)
      if (Array.isArray(d.asks) && !asks.size) for (const q of d.asks.slice(0, 80)) if (str(q?.t)) asks.set(str(q.id, 12), {id: str(q.id, 12), t: str(q.t, 240), by: str(q.by, 32), own: str(q.own, 80), up: new Set((Array.isArray(q.up) ? q.up : []).slice(0, 100).map(u => str(u, 80))), done: !!q.done, at: +q.at || now})
      show('list'); show('asks')
    }
  }
  const views = {list: listView, focus: focusView, asks: askView, wheel: wheelView}
  return {
    views, receive, tick, booth: startBooth, five, spin,
    snap: () => [list.length || asks.size ? {k: 'snap', list, asks: [...asks.values()].map(q => ({...q, up: [...q.up]}))} : null, focus && {k: 'focus', w: focus.w, r: focus.r, rest: focus.rest, left: focus.end - Date.now(), by: focus.by}].filter(Boolean),
    clear() { list = []; asks = new Map(); focus = null; options = null; wheel?.remove(); wheel = null },
    get focus() { return focus && {rest: focus.rest, left: Math.max(0, focus.end - Date.now())} }
  }
}
