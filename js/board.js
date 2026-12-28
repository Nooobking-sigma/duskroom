// Shared whiteboard. Points are stored 0..1 so every screen size sees the same drawing.
import {el, uid, download} from '#util'
export function makeBoard(sendOp, canDraw) {
  const cv = el('canvas.board-cv', {'aria-label': 'Whiteboard'}), g = cv.getContext('2d'); let strokes = [], cur = null, tool = {c: '#1d3a44', w: 4, e: false}, out = [], timer, raf
  const line = (s, from = 0) => { const W = cv.width, H = cv.height, p = s.p; if (!p.length) return; g.globalCompositeOperation = s.e ? 'destination-out' : 'source-over'; g.strokeStyle = g.fillStyle = s.c; g.lineWidth = s.w * W / 1000; g.lineCap = g.lineJoin = 'round'
    if (p.length === 1) { g.beginPath(); g.arc(p[0][0] * W, p[0][1] * H, g.lineWidth / 2, 0, 7); g.fill(); return }
    g.beginPath(); g.moveTo(p[Math.max(0, from - 1)][0] * W, p[Math.max(0, from - 1)][1] * H); for (let i = Math.max(1, from); i < p.length; i++) g.lineTo(p[i][0] * W, p[i][1] * H); g.stroke() }
  const redraw = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { g.clearRect(0, 0, cv.width, cv.height); strokes.forEach(s => line(s)) }) }
  const pt = e => { const r = cv.getBoundingClientRect(); return [+((e.clientX - r.left) / r.width).toFixed(4), +((e.clientY - r.top) / r.height).toFixed(4)] }
  const flush = () => { timer = 0; if (cur && out.length) { sendOp({op: 'pts', id: cur.id, p: out}); out = [] } }
  cv.onpointerdown = e => { if (!canDraw() || e.button) return; cv.setPointerCapture(e.pointerId); cur = {id: uid(), c: tool.c, w: tool.e ? 28 : tool.w, e: tool.e, p: [pt(e)], mine: true}; strokes.push(cur); line(cur); sendOp({op: 'add', s: {...cur, mine: undefined}}) }
  cv.onpointermove = e => { if (!cur) return; const n = cur.p.length; for (const x of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const q = pt(x), l = cur.p.at(-1); if (Math.hypot(q[0] - l[0], q[1] - l[1]) > .0015) { cur.p.push(q); out.push(q) } } line(cur, n); timer ||= setTimeout(flush, 50) }
  cv.onpointerup = cv.onpointercancel = () => { flush(); cur = null }
  const num = (v, d) => Number.isFinite(+v) ? +v : d, pts = a => Array.isArray(a) ? a.slice(0, 4000).filter(Array.isArray).map(q => [num(q[0], 0), num(q[1], 0)]) : []
  const clean = s => ({id: String(s?.id).slice(0, 12), c: /^#[0-9a-f]{6}$/i.test(s?.c) ? s.c : '#1d3a44', w: Math.min(60, num(s?.w, 4)), e: !!s?.e, p: pts(s?.p)})
  return {
    cv, get tool() { return tool }, get strokes() { return strokes },
    op(d) {
      if (d.op === 'add' && strokes.length < 5000) { const s = clean(d.s); strokes.push(s); line(s) }
      else if (d.op === 'pts') { const s = strokes.find(x => x.id === d.id); if (s && s.p.length < 20000) { const n = s.p.length; s.p.push(...pts(d.p)); line(s, n) } }
      else if (d.op === 'del') { strokes = strokes.filter(x => x.id !== d.id); redraw() }
      else if (d.op === 'clear') { strokes = []; redraw() }
      else if (d.op === 'snap' && Array.isArray(d.s)) { const have = new Set(strokes.map(s => s.id)); strokes = d.s.slice(0, 5000).map(clean).filter(s => !have.has(s.id)).concat(strokes); redraw() }
    },
    undo() { const s = strokes.findLast(x => x.mine); if (s) { strokes = strokes.filter(x => x !== s); redraw(); sendOp({op: 'del', id: s.id}) } },
    clear() { strokes = []; redraw(); sendOp({op: 'clear'}) },
    snap: () => ({op: 'snap', s: strokes.map(({mine, ...s}) => s)}),
    fit() { const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * d), h = Math.round(r.height * d); if (w > 0 && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; redraw() } },
    save() { const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const x = c.getContext('2d'); x.fillStyle = '#fbf6ea'; x.fillRect(0, 0, c.width, c.height); x.drawImage(cv, 0, 0); c.toBlob(b => download(b, 'whiteboard.png')) }
  }
}
// The board as a window in the call, with its row of pens.
export function boardTile(board, allowed) {
  const cs = ['#1d3a44', '#d4574e', '#e58a3c', '#4f8a57', '#3f7fb5', '#8a5fb0'], tools = el('div.tools'), paint = () => tools.replaceChildren(...cs.map(k => el('button.sw' + (!board.tool.e && board.tool.c === k ? '.on' : ''), {style: `--c:${k}`, 'aria-label': 'Pen colour', onclick: () => { board.tool.c = k; board.tool.e = false; paint() }})), ...[3, 7, 14].map(w => el('button.wd' + (board.tool.w === w ? '.on' : ''), {'aria-label': 'Pen size ' + w, onclick: () => { board.tool.w = w; paint() }}, el('i', {style: `width:${w + 3}px;height:${w + 3}px`}))),
    el('button' + (board.tool.e ? '.on' : ''), {icon: 'eraser', title: 'Eraser', 'aria-label': 'Eraser', onclick: () => { board.tool.e = !board.tool.e; paint() }}), el('button', {icon: 'undo-2', title: 'Undo', 'aria-label': 'Undo', onclick: board.undo}), el('button', {icon: 'trash-2', title: 'Clear', 'aria-label': 'Clear board', onclick: () => allowed('boardLock', 'drawing') && board.clear()}), el('button', {icon: 'download', title: 'Save picture', 'aria-label': 'Save picture', onclick: board.save}))
  paint(); return el('div.tile.wb', {}, el('div.pane', {}, board.cv), tools)
}
