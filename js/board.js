// Shared whiteboard. Points are stored 0..1 so every screen size sees the same drawing.
import {el, uid, download} from '#util'
export const PAPERS = ['plain', 'dots', 'grid', 'lines']
export const textOn = (g, s, W, H) => { const z = (10 + s.w * 3) * W / 1000; g.fillStyle = s.c; g.font = `600 ${z}px Figtree, sans-serif`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(s.t, s.p[0][0] * W, s.p[0][1] * H) }
export const paper = (g, k, W, H) => { const s = W / 40; g.strokeStyle = g.fillStyle = '#1d3a4430'; g.lineWidth = W / 1000; if (k === 'dots') for (let x = s / 2; x < W; x += s) for (let y = s / 2; y < H; y += s) { g.beginPath(); g.arc(x, y, W / 700, 0, 7); g.fill() } if (k === 'grid' || k === 'lines') { g.beginPath(); for (let y = s; y < H; y += k === 'grid' ? s : s * 1.5) { g.moveTo(0, y); g.lineTo(W, y) } if (k === 'grid') for (let x = s; x < W; x += s) { g.moveTo(x, 0); g.lineTo(x, H) } g.stroke() } }
// Shapes are sent as ordinary lines, so everything that knows a line knows a shape. r: height of the board for each unit of width.
const shape = (k, a, b, r) => { const [x1, y1] = a, [x2, y2] = b; if (k === 'line') return [a, b]; if (k === 'box') return [a, [x2, y1], b, [x1, y2], a, [(x1 * 3 + x2) / 4, y1]]
  if (k === 'round') return Array.from({length: 41}, (_, i) => { const t = i / 40 * Math.PI * 2; return [(x1 + x2) / 2 + Math.cos(t) * (x2 - x1) / 2, (y1 + y2) / 2 + Math.sin(t) * (y2 - y1) / 2] })
  const t = Math.atan2((y2 - y1) * r, x2 - x1), L = Math.min(.035, Math.hypot(x2 - x1, (y2 - y1) * r) / 2), q = d => [x2 - Math.cos(t + d) * L, y2 - Math.sin(t + d) * L / r]; return [a, b, q(.5), b, q(-.5)] }
export function makeBoard(sendOp, canDraw) {
  const cv = el('canvas.board-cv', {'aria-label': 'Whiteboard'}), g = cv.getContext('2d'); let strokes = [], cur = null, tool = {c: '#1d3a44', w: 4, e: false, k: 'pen'}, bg = 'plain', undone = [], from = null, onbg = null, out = [], timer, raf
  const line = (s, from = 0) => { const W = cv.width, H = cv.height, p = s.p; if (!p.length) return; if (s.t) { g.globalCompositeOperation = 'source-over'; return textOn(g, s, W, H) } g.globalCompositeOperation = s.e ? 'destination-out' : 'source-over'; g.strokeStyle = g.fillStyle = s.c; g.lineWidth = s.w * W / 1000; g.lineCap = g.lineJoin = 'round'
    if (p.length === 1) { g.beginPath(); g.arc(p[0][0] * W, p[0][1] * H, g.lineWidth / 2, 0, 7); g.fill(); return }
    g.beginPath(); g.moveTo(p[Math.max(0, from - 1)][0] * W, p[Math.max(0, from - 1)][1] * H); for (let i = Math.max(1, from); i < p.length; i++) g.lineTo(p[i][0] * W, p[i][1] * H); g.stroke() }
  const redraw = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { g.clearRect(0, 0, cv.width, cv.height); strokes.forEach(s => line(s)) }) }
  const pt = e => { const r = cv.getBoundingClientRect(); return [+((e.clientX - r.left) / r.width).toFixed(4), +((e.clientY - r.top) / r.height).toFixed(4)] }
  const flush = () => { timer = 0; if (cur && out.length) { sendOp({op: 'pts', id: cur.id, p: out}); out = [] } }
  cv.onpointerdown = e => { if (!canDraw() || e.button) return; undone = []; if (tool.k === 'text' && !tool.e) { e.preventDefault(); return write(e) } if (tool.k !== 'pen' && !tool.e) { cv.setPointerCapture(e.pointerId); from = pt(e); cur = {id: uid(), c: tool.c, w: tool.w, e: false, p: [from], mine: true, shape: true}; strokes.push(cur); return } cv.setPointerCapture(e.pointerId); cur = {id: uid(), c: tool.c, w: tool.e ? 28 : tool.w, e: tool.e, p: [pt(e)], mine: true}; strokes.push(cur); line(cur); sendOp({op: 'add', s: {...cur, mine: undefined}}) }
  cv.onpointermove = e => { if (!cur) return; if (cur.shape) { cur.p = shape(tool.k, from, pt(e), cv.height / cv.width).map(q => q.map(v => +v.toFixed(4))); return redraw() } const n = cur.p.length; for (const x of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const q = pt(x), l = cur.p.at(-1); if (Math.hypot(q[0] - l[0], q[1] - l[1]) > .0015) { cur.p.push(q); out.push(q) } } line(cur, n); timer ||= setTimeout(flush, 50) }
  cv.onpointerup = cv.onpointercancel = () => { if (cur?.shape) { delete cur.shape; if (cur.p.length > 1) { sendOp({op: 'add', s: {...cur, mine: undefined}}); redraw() } else strokes = strokes.filter(s => s !== cur); cur = null; return } flush(); cur = null }
  // Typing on the board: a box where you clicked, Enter puts the words down.
  function write(e) { const old = cv.parentNode.querySelector('.bdtext'); if (old) { old.blur(); return } const [x, y] = pt(e), r = cv.getBoundingClientRect(), i = el('input.bdtext', {maxLength: 120, 'aria-label': 'Text on the whiteboard', style: `left:${x * 100}%;top:${y * 100}%;color:${tool.c};font-size:${(10 + tool.w * 3) * r.width / 1000}px`}); let ok = true; const put = () => { if (!ok) return; ok = false; const t = i.value.trim(); i.remove(); if (!t || !canDraw()) return; const s = {id: uid(), c: tool.c, w: tool.w, e: false, t, p: [[x, y]], mine: true}; strokes.push(s); line(s); sendOp({op: 'add', s: {...s, mine: undefined}}) }; i.onblur = put; i.onkeydown = k => { k.stopPropagation(); if (k.key === 'Enter') put(); if (k.key === 'Escape') { ok = false; i.remove() } }; cv.parentNode.append(i); i.focus() }
  const setBg = k => { bg = PAPERS.includes(k) ? k : 'plain'; onbg?.(bg) }
  const num = (v, d) => Number.isFinite(+v) ? +v : d, pts = a => Array.isArray(a) ? a.slice(0, 4000).filter(Array.isArray).map(q => [num(q[0], 0), num(q[1], 0)]) : []
  const clean = s => ({id: String(s?.id).slice(0, 12), c: /^#[0-9a-f]{6}$/i.test(s?.c) ? s.c : '#1d3a44', w: Math.min(60, num(s?.w, 4)), e: !!s?.e, ...(typeof s?.t === 'string' && s.t ? {t: s.t.slice(0, 120)} : {}), p: pts(s?.p)})
  return {
    cv, get tool() { return tool }, get strokes() { return strokes },
    op(d) {
      if (d.op === 'add' && strokes.length < 5000) { const s = clean(d.s); strokes.push(s); line(s) }
      else if (d.op === 'pts') { const s = strokes.find(x => x.id === d.id); if (s && s.p.length < 20000) { const n = s.p.length; s.p.push(...pts(d.p)); line(s, n) } }
      else if (d.op === 'del') { strokes = strokes.filter(x => x.id !== d.id); redraw() }
      else if (d.op === 'clear') { strokes = []; redraw() } else if (d.op === 'bg') setBg(d.b)
      else if (d.op === 'snap' && Array.isArray(d.s)) { if (d.b) setBg(d.b); const have = new Set(strokes.map(s => s.id)); strokes = d.s.slice(0, 5000).map(clean).filter(s => !have.has(s.id)).concat(strokes); redraw() }
    },
    undo() { const s = strokes.findLast(x => x.mine); if (s) { strokes = strokes.filter(x => x !== s); undone.push(s); redraw(); sendOp({op: 'del', id: s.id}) } },
    redo() { const s = undone.pop(); if (s && canDraw()) { s.id = uid(); strokes.push(s); redraw(); sendOp({op: 'add', s: {...s, mine: undefined}}) } },
    get bg() { return bg }, paper(k) { if (canDraw()) { setBg(k); sendOp({op: 'bg', b: bg}) } }, onbg(f) { onbg = f; f(bg) },
    clear() { strokes = []; redraw(); sendOp({op: 'clear'}) },
    snap: () => ({op: 'snap', b: bg, s: strokes.map(({mine, ...s}) => s)}),
    fit() { const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * d), h = Math.round(r.height * d); if (w > 0 && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; redraw() } },
    save() { const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const x = c.getContext('2d'); x.fillStyle = '#fbf6ea'; x.fillRect(0, 0, c.width, c.height); paper(x, bg, c.width, c.height); x.drawImage(cv, 0, 0); c.toBlob(b => download(b, 'whiteboard.png')) }
  }
}
// The board as a window in the call, with its row of pens.
export function boardTile(board, allowed) {
  const cs = ['#1d3a44', '#d4574e', '#e58a3c', '#4f8a57', '#3f7fb5', '#8a5fb0'], tools = el('div.tools'), paint = () => tools.replaceChildren(...cs.map(k => el('button.sw' + (!board.tool.e && board.tool.c === k ? '.on' : ''), {style: `--c:${k}`, 'aria-label': 'Pen colour', onclick: () => { board.tool.c = k; board.tool.e = false; paint() }})), ...[3, 7, 14].map(w => el('button.wd' + (board.tool.w === w ? '.on' : ''), {'aria-label': 'Pen size ' + w, onclick: () => { board.tool.w = w; paint() }}, el('i', {style: `width:${w + 3}px;height:${w + 3}px`}))),
    ...[['pen', 'pencil', 'Pen'], ['line', 'slash', 'Straight line'], ['arrow', 'arrow-up-right', 'Arrow'], ['box', 'square', 'Box'], ['round', 'circle', 'Circle'], ['text', 'type', 'Text']].map(([k, ic, t]) => el('button.shp' + (!board.tool.e && board.tool.k === k ? '.on' : ''), {icon: ic, title: t, 'aria-label': t, onclick: () => { board.tool.k = k; board.tool.e = false; paint() }})), el('button' + (board.tool.e ? '.on' : ''), {icon: 'eraser', title: 'Eraser', 'aria-label': 'Eraser', onclick: () => { board.tool.e = !board.tool.e; paint() }}), el('button', {icon: 'undo-2', title: 'Undo', 'aria-label': 'Undo', onclick: board.undo}), el('button', {icon: 'redo-2', title: 'Redo', 'aria-label': 'Redo', onclick: board.redo}), el('button', {icon: 'grid-3x3', title: 'Paper: plain, dots, grid or lines', 'aria-label': 'Change the paper', onclick: () => board.paper(PAPERS[(PAPERS.indexOf(board.bg) + 1) % 4])}), el('button', {icon: 'trash-2', title: 'Clear', 'aria-label': 'Clear board', onclick: () => allowed('boardLock', 'drawing') && board.clear()}), el('button', {icon: 'download', title: 'Save picture', 'aria-label': 'Save picture', onclick: board.save}))
  paint(); const pane = el('div.pane', {}, board.cv); board.onbg(k => { pane.dataset.paper = k }); return el('div.tile.wb', {}, pane, tools)
}
