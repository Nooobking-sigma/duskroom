// Chat: messages, files, voice messages, doodles, search and mentions. Everything people type is added as text, never as HTML.
import {MAX_FILE_MB} from '#config'
import {$, el, iconEl, store, toast, clock, dur, size, hue, uid, str, download, pick, clamp, copy} from '#util'
import {avatar, nameStyle, PLAIN} from '#profile'
import {isOwner} from '#key'
import {keepMsg, isKept} from '#you'
import {videoId} from '#watch'

export const REACTIONS = ['👍', '❤️', '😂', '👏', '🎉', '😮', '😢', '🔥', '🤔', '👋', '💯', '👎']
export const EMOJI = [...'😀😂🥹😍😎🤔😴😭😡🤯🥳😇🙃😬🤝👍👎👏🙏💪👀🔥✨🎉❤️💛💚💙💀👻🎂🍕☕🎮🚀✅❌'].filter(c => c !== '\ufe0f')
const BALL = ['Yes, clearly.', 'No chance.', 'Ask again after snacks.', 'It looks likely.', 'I would not bet on it.', 'Only on a Tuesday.', 'Absolutely.', 'Very doubtful.', 'You already know the answer.']
const isPic = b => /^image\/(png|jpe?g|gif|webp|avif)$/.test(b?.type || ''), isSound = b => /^audio\//.test(b?.type || '')

// *bold* _slanted_ ~crossed out~ `code` ||hidden until tapped||, links, and @names.
const MARK = /(https?:\/\/[^\s<>"]+)|`([^`\n]+)`|\|\|([^|\n]+)\|\||(?<![\w*])\*([^\s*](?:[^*\n]*[^\s*])?)\*(?![\w*])|(?<![\w_\\])_([^\s_](?:[^_\n]*[^\s_])?)_(?![\w_])|(?<![\w~])~([^\s~](?:[^~\n]*[^\s~])?)~(?![\w~])|```\w*\n?([\s\S]+?)```/g
const codeBox = t => el('div.codebox', {}, el('pre', {}, t), el('button.quiet', {icon: 'copy', iconSize: 15, title: 'Copy', 'aria-label': 'Copy this code', onclick: async e => { e.stopPropagation(); toast(await copy(t) ? 'Copied' : 'Copying was blocked') }}))
// What everyone can type after a slash.
const SLASH = [['/me', 'Say what you’re doing', '/me waves'], ['/poll', 'Start a poll', '/poll Pizza? | Yes | No'], ['/choose', 'Pick one for you', '/choose tea | coffee'], ['/later', 'Send it later', '/later 5m Time to go'], ['/countdown', '3, 2, 1 for everyone', ''], ['/roll', 'Roll dice', '/roll 2d6'], ['/flip', 'Flip a coin', ''], ['/8ball', 'Ask the magic ball', '/8ball Will it rain?'], ['/shrug', '¯\\_(ツ)_/¯', ''], ['/tableflip', 'When it’s all too much', '']]
export function rich(t, names = []) {
  const out = [], plain = s => { if (!s) return; if (!names.length || !s.includes('@')) return out.push(s); let i = 0; while (i < s.length) { const at = s.indexOf('@', i); if (at < 0) break; const n = names.find(q => s.slice(at + 1, at + 1 + q.length).toLowerCase() === q.toLowerCase() && !/[\p{L}\p{N}]/u.test(s[at + 1 + q.length] || '')); if (!n) { out.push(s.slice(i, at + 1)); i = at + 1; continue } out.push(s.slice(i, at), el('mark.at', {}, s.slice(at, at + 1 + n.length))); i = at + 1 + n.length } out.push(s.slice(i)) }
  let last = 0; for (const m of t.matchAll(MARK)) { plain(t.slice(last, m.index)); last = m.index + m[0].length; out.push(m[7] ? codeBox(m[7].replace(/\n$/, '')) : m[1] ? el('a', {href: m[1], target: '_blank', rel: 'noopener noreferrer'}, m[1]) : m[2] ? el('code', {}, m[2]) : m[3] ? el('button.veil', {type: 'button', 'aria-label': 'Hidden text, tap to show', onclick: e => { e.currentTarget.classList.add('seen'); e.currentTarget.removeAttribute('aria-label') }}, m[3]) : m[4] ? el('b', {}, m[4]) : m[5] ? el('i', {}, m[5]) : el('s', {}, m[6])) } plain(t.slice(last)); return out
}

// x: {c, body, tab(), openTab, allowed, myShown, nameOf, profUid, popup, closePop, mini, sfx, quiet(), render, owner()}
export function makeChat(x) {
  const {c, body, allowed, myShown, nameOf, popup, closePop, sfx} = x, msgs = [], typing = new Map(), pol = () => c.policy
  let unread = 0, pinged = false, reply = null, dmTo = '', lastSent = 0, typed = 0, find = ''
  const list = el('div.msgs', {role: 'log'}), none = el('div.nochat', {}, iconEl('message-square', 30), el('p', {}, 'Nothing here yet. Messages stay in this call and disappear when you leave.')), typeLine = el('p.typing'), pinLine = el('p.pinned', {hidden: true}), replyLine = el('div.reply', {hidden: true}), down = el('button.todown', {hidden: true, icon: 'chevron-down', 'aria-label': 'Go to the newest message', onclick: () => list.scrollTo({top: 1e9, behavior: 'smooth'})})
  const box = el('textarea', {rows: 1, placeholder: 'Message', maxLength: 4000, 'aria-label': 'Message'}), toSel = el('select', {'aria-label': 'Send to', onchange: () => { dmTo = toSel.value }}), fileIn = el('input', {type: 'file', multiple: true, hidden: true, onchange: () => { [...fileIn.files].forEach(f => sendFile(f)); fileIn.value = '' }})
  const seek = el('input', {type: 'search', placeholder: 'Search this chat', 'aria-label': 'Search this chat', oninput: () => { find = seek.value.trim().toLowerCase(); filter() }}), seekN = el('span.dim'), seekRow = el('div.seek', {hidden: true}, seek, seekN)
  const atList = el('div.atlist', {hidden: true, role: 'listbox'}), low = () => list.scrollHeight - list.scrollTop - list.clientHeight < 90
  list.addEventListener('scroll', () => { down.hidden = low() }, {passive: true})

  // ---- writing
  const everyoneNames = () => [...c.all().map(nameOf), myShown(), 'everyone']
  let atSel = 0
  const atWord = () => { const s = box.value.slice(0, box.selectionStart), m = /(?:^|\s)@([^\s@]{0,20})$/.exec(s); return m && {q: m[1].toLowerCase(), i: s.length - m[1].length} }
  const slash = () => /^\/\w*$/.test(box.value) ? SLASH.filter(s => s[0].startsWith(box.value.toLowerCase()) && s[0] !== box.value.toLowerCase()) : []
  function atPaint() { const sl = slash(); if (sl.length) { atSel = clamp(atSel, 0, sl.length - 1); atList.hidden = false; atList.replaceChildren(...sl.map((s, i) => el('button.item' + (i === atSel ? '.sel' : ''), {type: 'button', role: 'option', 'aria-selected': String(i === atSel), onpointerdown: e => { e.preventDefault(); atPick(s[0]) }}, el('b', {}, s[0]), el('span.dim', {}, s[1])))); atList.names = sl.map(s => s[0]); atList.children[atSel]?.scrollIntoView({block: 'nearest'}); return } const w = atWord(), l = w && ![...everyoneNames()].some(n => n.toLowerCase() === w.q) ? [...new Set([...c.all().map(nameOf), 'everyone'])].filter(n => n.toLowerCase().startsWith(w.q)).slice(0, 6) : []; atSel = clamp(atSel, 0, Math.max(0, l.length - 1)); atList.hidden = !l.length; atList.replaceChildren(...l.map((n, i) => el('button.item' + (i === atSel ? '.sel' : ''), {type: 'button', role: 'option', 'aria-selected': String(i === atSel), onpointerdown: e => { e.preventDefault(); atPick(n) }}, '@' + n))); atList.names = l }
  function atPick(n) { if (n[0] === '/' && box.value[0] === '/') { box.value = n + ' '; atList.hidden = true; const e = SLASH.find(s => s[0] === n)?.[2]; fit(); box.focus(); if (!e) { box.value = n; sendMsg() } else toast(`Like this: ${e}`, {ms: 5000}); return } const w = atWord(); if (w) box.setRangeText(n + ' ', w.i, box.selectionStart, 'end'); atList.hidden = true; box.focus() }
  const fit = () => { box.style.height = 'auto'; box.style.height = Math.min(140, box.scrollHeight + 3) + 'px'; row.classList.toggle('full', !!box.value.trim()) }
  box.addEventListener('input', () => { fit(); atPaint(); if (Date.now() - typed > 2000 && box.value) { typed = Date.now(); c.send('typ', 1) } }); box.addEventListener('blur', () => { atList.hidden = true })
  const wrap = m => { const a = box.selectionStart, b = box.selectionEnd, s = box.value.slice(a, b); box.setRangeText(m + s + m, a, b, 'end'); if (!s) box.selectionStart = box.selectionEnd = a + m.length; fit() }
  box.addEventListener('keydown', e => {
    if (!atList.hidden) { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); atSel = (atSel + (e.key === 'ArrowDown' ? 1 : -1) + atList.names.length) % atList.names.length; return atPaint() } if (e.key === 'Tab' || e.key === 'Enter') { e.preventDefault(); return atPick(atList.names[atSel]) } if (e.key === 'Escape') { e.stopPropagation(); atList.hidden = true; return } }
    if ((e.ctrlKey || e.metaKey) && ['b', 'i'].includes(e.key.toLowerCase())) { e.preventDefault(); return wrap(e.key.toLowerCase() === 'b' ? '*' : '_') }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendMsg() }
    if (e.key === 'ArrowUp' && !box.value) { const m = msgs.findLast(q => q.mine && q.text != null); if (m) { e.preventDefault(); editMsg(m) } }
  })
  box.addEventListener('paste', e => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); f.forEach(q => sendFile(q)) } })
  // ---- send later: kept in this tab until it's time
  const queued = [], laterBox = el('div.laters', {hidden: true}), mins = s => { const m = /^(\d{1,4})\s*(s|m|h)?$/i.exec(s || ''); return m ? clamp(+m[1] * {s: 1, m: 60, h: 3600}[(m[2] || 'm').toLowerCase()], 1, 6 * 3600) * 1000 : 0 }
  const laterPaint = () => { laterBox.hidden = !queued.length; laterBox.replaceChildren(...queued.map(q => el('div', {}, iconEl('alarm-clock', 15), el('span', {}, q.t), el('time', {}, clock(q.at)), el('button.quiet', {icon: 'x', iconSize: 14, 'aria-label': 'Don’t send this', onclick: () => { clearTimeout(q.T); queued.splice(queued.indexOf(q), 1); laterPaint() }})))) }
  const later = (t, ms) => { if (queued.length >= 10) return toast('Ten messages are waiting already'); const q = {t, at: Date.now() + ms}; q.T = setTimeout(() => { queued.splice(queued.indexOf(q), 1); laterPaint(); if (!c.dead) say(t, true) }, ms); queued.push(q); laterPaint(); toast(`Sends at ${clock(q.at)}, if you’re still in the call`, {ic: 'alarm-clock'}) }
  function laterDlg() { const t = el('textarea', {rows: 3, maxLength: 4000, value: box.value, placeholder: 'Message', 'aria-label': 'Message'}); let m = 10; const ch = el('div.chips'), paint = () => ch.replaceChildren(...[5, 10, 15, 30, 60, 120].map(k => el('button' + (k === m ? '.on' : ''), {type: 'button', onclick: () => { m = k; paint() }}, k < 60 ? `${k} min` : `${k / 60} h`))); paint(); const d = dialog('Send later', t, ch, el('div.row', {}, el('button.primary', {onclick: () => { const v = t.value.trim(); if (!v) return; later(v, m * 60000); box.value = ''; fit(); d.close() }}, 'Send later'))); t.focus() }
  const more = b => popup(b, item('paperclip', 'Send a file', () => fileIn.click()), item('brush', 'Draw something', doodle), item('alarm-clock', 'Send later', laterDlg), item('folder-open', 'Files in this chat', () => x.openTab('files', true)), item('dices', 'Roll a dice', () => say('/roll')), item('refresh-cw', 'Flip a coin', () => say('/flip')), el('hr'), el('p.fmt', {}, el('b', {}, '*bold*'), el('i', {}, '_slanted_'), el('s', {}, '~crossed~'), el('code', {}, '`code`'), el('span', {}, '||hidden||')))
  const item = (ic, label, f) => el('button.item', {icon: ic, onclick: () => { closePop(); f() }}, label)
  const row = el('div.compose-row', {}, el('button.quiet', {icon: 'plus', title: 'Files, drawings and dice', 'aria-label': 'Files, drawings and dice', onclick: e => more(e.currentTarget)}), box,
    el('button.quiet', {icon: 'smile', title: 'Emoji', 'aria-label': 'Emoji', onclick: e => popup(e.currentTarget, el('div.reacts.many', {}, EMOJI.map(k => el('button', {onclick: () => { box.setRangeText(k, box.selectionStart, box.selectionEnd, 'end'); fit(); box.focus() }}, k))))}),
    el('button.send.voice', {icon: 'audio-lines', 'aria-label': 'Record a voice message', title: 'Record a voice message', onclick: () => startVoice()}), el('button.send.go', {icon: 'arrow-up', 'aria-label': 'Send', title: 'Send', onclick: () => sendMsg()}))
  const recRow = el('div.rec-row', {hidden: true}), composer = el('div.composer', {}, atList, laterBox, replyLine, el('div.to', {}, 'To', toSel), row, recRow, fileIn)
  const setReply = r => { reply = r; replyLine.hidden = !r; if (r) { replyLine.replaceChildren(el('span', {}, `Replying to ${r.name}: ${r.text}`), el('button.quiet', {icon: 'x', iconSize: 15, 'aria-label': 'Cancel reply', onclick: () => setReply(null)})); box.focus() } }
  const canType = () => isOwner() || !(pol().chatLock || c.rule(c.uid).chat) || (toast('The owner turned off chat'), false)
  const target = () => dmTo ? c.peers.get(dmTo)?.linked ? c.peers.get(dmTo) : null : undefined
  const gone = () => { toast('That person left, so your private message wasn’t sent.', {kind: 'bad'}); dmTo = ''; view() }

  function funny(t) {
    let m; if (/^\/me\s+\S/i.test(t)) return `_${myShown().replace(/_/g, ' ')} ${t.slice(4).trim().replace(/_/g, ' ')}_`
    if (/^\/choose\s/i.test(t)) { const o = t.slice(8).split('|').map(s => s.trim()).filter(Boolean); if (o.length > 1) return `🎯 ${o.join(', ')}: I pick *${pick(o).replace(/\*/g, '')}*` } if (/^\/(roll|dice)\b/i.test(t)) { m = /\b(\d{0,2})d(\d{1,4})\b/i.exec(t) || [0, 1, /\s(\d{1,4})$/.exec(t)?.[1] || 6]; const n = clamp(+m[1] || 1, 1, 20), s = clamp(+m[2] || 6, 2, 1000), r = Array.from({length: n}, () => 1 + Math.floor(Math.random() * s)); return `🎲 rolled ${n > 1 ? n + 'd' : 'a d'}${s}: ${r.join(' + ')}${n > 1 ? ' = ' + r.reduce((a, b) => a + b) : ''}` }
    if (/^\/(flip|coin)\b/i.test(t)) return `🪙 flipped a coin: ${Math.random() < .5 ? 'heads' : 'tails'}`
    if (/^\/8ball\b/i.test(t)) return `🎱 ${t.slice(6).trim() ? t.slice(6).trim() + ' ' : ''}${pick(BALL)}`
    return {'/shrug': '¯\\_(ツ)_/¯', '/tableflip': '(╯°□°)╯︵ ┻━┻'}[t] || t
  }
  // Slash words that do something instead of sending text. True means it was handled.
  function doSlash(t) {
    let m; if ((m = /^\/later\s+(\S+)\s+([\s\S]+)$/i.exec(t)) && mins(m[1])) { later(m[2].trim(), mins(m[1])); return true } if (/^\/countdown\s*$/i.test(t)) { x.countdown(); return true }
    if (/^\/poll\s/i.test(t)) { const o = t.slice(6).split('|').map(s => s.trim()).filter(Boolean); if (o.length < 3) toast('Like this: /poll Pizza? | Yes | No', {ms: 6000}); else { x.poll(o[0], o.slice(1)); x.openTab('polls', true) } return true }
    if (/^\/(later|me|choose)\b/i.test(t) && !/^\/me\s+\S/i.test(t) && !/^\/choose\s.*\S.*\|.*\S/i.test(t)) { toast(`Like this: ${SLASH.find(s => t.toLowerCase().startsWith(s[0]))[2]}`, {ms: 6000}); return true }
  }
  const say = (t, all) => { const keep = box.value, to = dmTo; if (all) dmTo = ''; box.value = t; sendMsg(); dmTo = to; box.value = keep; fit() }
  function sendMsg() {
    let t = box.value.trim(); if (!t) return; const o = x.owner()
    if (isOwner() && t[0] === '/' && o?.has(t)) { box.value = ''; fit(); const r = o.run(t); if (r) toast(r.slice(0, 200)); return }
    const w = (pol().slow || 0) * 1000 - (Date.now() - lastSent); if (w > 0 && !isOwner()) return toast(`Slow mode: wait ${Math.ceil(w / 1000)}s`)
    if (!canType()) return; if (t[0] === '/' && doSlash(t)) { box.value = ''; fit(); atList.hidden = true; return } const p = target(); if (p === null) return gone(); lastSent = Date.now(); t = funny(t)
    const d = {id: uid(), text: t, re: reply, dm: !!p}; c.send('chat', d, p ? p.id : undefined); add({...d, id: (c.uid || '').slice(0, 6) + d.id, uid: c.uid, name: myShown(), t: Date.now(), mine: true, peer: p?.id, dm: p ? nameOf(p) : ''}); setReply(null); box.value = ''; fit(); atList.hidden = true
  }
  async function sendFile(f, note) {
    if (!allowed('fileLock', 'files') || !canType()) return; if (f.size > MAX_FILE_MB * 1048576) return toast(`${f.name} is too big. The limit is ${MAX_FILE_MB} MB.`, {kind: 'bad'}); if (!c.all().length) return toast('Nobody is here to receive it yet')
    const p = target(); if (p === null) return gone(); const id = uid(), m = {id: 'f' + (c.uid || '').slice(0, 6) + id, uid: c.uid, name: myShown(), t: Date.now(), mine: true, dm: p ? nameOf(p) : '', file: {name: f.name, size: f.size, pct: 0, type: f.type}}; add(m)
    try { await c.sendFile(f, {id, name: f.name.slice(0, 120), type: f.type, size: f.size, dm: !!p}, v => { m.file.pct = v; m.paint() }, p?.id); m.file.blob = f; m.paint() } catch { toast(`${note || f.name} didn’t send`, {kind: 'bad'}) }
  }

  // ---- voice messages: recorded from the mic directly, so they work while you're muted in the call
  let vr = null
  async function startVoice() {
    if (vr || !allowed('fileLock', 'files') || !canType()) return; if (!window.MediaRecorder) return toast('This browser can’t record'); if (!c.all().length) return toast('Nobody is here to receive it yet')
    const v = vr = {parts: [], at: 0}; let s; try { s = await navigator.mediaDevices.getUserMedia({audio: true}) } catch { vr = null; return toast('Your browser is blocking the microphone', {kind: 'bad'}) }
    if (vr !== v) return s.getTracks().forEach(t => t.stop())
    const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported(t)) || '', m = v.m = new MediaRecorder(s, type ? {mimeType: type} : {}), t = el('b', {}, '0:00'); v.at = Date.now(); v.s = s
    m.ondataavailable = e => e.data.size && v.parts.push(e.data); m.onstop = () => { s.getTracks().forEach(k => k.stop()); clearInterval(v.t); recRow.hidden = true; row.hidden = false; vr = null; const secs = Math.max(1, Math.round((Date.now() - v.at) / 1000)); if (v.keep && v.parts.length) { const ty = (m.mimeType || type).split(';')[0] || 'audio/webm'; sendFile(new File(v.parts, `voice-${secs}s.${ty.includes('mp4') ? 'm4a' : ty.includes('ogg') ? 'ogg' : 'webm'}`, {type: ty}), 'Your voice message') } }
    recRow.replaceChildren(el('button.quiet', {icon: 'trash-2', 'aria-label': 'Throw it away', title: 'Throw it away', onclick: () => stopVoice(false)}), el('span.recdot'), t, el('span.dim', {}, 'Recording'), el('button.send', {icon: 'arrow-up', 'aria-label': 'Send voice message', title: 'Send voice message', onclick: () => stopVoice(true)})); row.hidden = true; recRow.hidden = false
    v.t = setInterval(() => { const n = (Date.now() - v.at) / 1000; t.textContent = dur(n); if (n > 180) stopVoice(true) }, 250); m.start(500)
  }
  function stopVoice(keep) { if (!vr) return; vr.keep = keep; if (vr.m && vr.m.state !== 'inactive') vr.m.stop(); else vr = null }
  function player(f) {
    const a = new Audio(f.url), secs = +/^voice-(\d+)s\./.exec(f.name || '')?.[1] || 0, fill = el('i'), t = el('small', {}, secs ? dur(secs) : ''), b = el('button.vplay', {'aria-label': 'Play voice message', onclick: () => a.paused ? a.play().catch(() => {}) : a.pause()}, iconEl('play', 18)), len = () => Number.isFinite(a.duration) && a.duration > 0 ? a.duration : secs || 1
    const face = () => { b.replaceChildren(iconEl(a.paused ? 'play' : 'pause', 18)); b.setAttribute('aria-label', a.paused ? 'Play voice message' : 'Pause') }; a.onplay = a.onpause = face; a.ontimeupdate = () => { fill.style.width = Math.min(100, a.currentTime / len() * 100) + '%'; t.textContent = dur(a.currentTime) }; a.onended = () => { fill.style.width = '0'; t.textContent = dur(len()); face() }
    return el('div.vmsg', {}, b, el('span.vbar', {onclick: e => { const r = e.currentTarget.getBoundingClientRect(); a.currentTime = (e.clientX - r.left) / r.width * len() }}, Array.from({length: 26}, (_, i) => el('u', {style: `height:${28 + hue(f.name + i) % 72}%`})), fill), t)
  }

  // ---- doodles
  function doodle() {
    const cv = el('canvas.doodle', {width: 960, height: 640, 'aria-label': 'Drawing'}), g = cv.getContext('2d'), past = []; let col = '#1d3a44', w = 8, on = false; g.fillStyle = '#fbf6ea'; g.fillRect(0, 0, 960, 640); g.lineCap = g.lineJoin = 'round'
    const pt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 960, (e.clientY - r.top) / r.height * 640] }
    cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); past.push(g.getImageData(0, 0, 960, 640)); if (past.length > 20) past.shift(); on = true; g.strokeStyle = col; g.lineWidth = w; const q = pt(e); g.beginPath(); g.moveTo(...q); g.lineTo(q[0] + .1, q[1]); g.stroke() }; cv.onpointermove = e => { if (!on) return; for (const k of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) g.lineTo(...pt(k)); g.stroke() }; cv.onpointerup = cv.onpointercancel = () => { on = false }
    const tools = el('div.dtools'), paint = () => tools.replaceChildren(...['#1d3a44', '#d4574e', '#e58a3c', '#f2c53d', '#4f8a57', '#3f7fb5', '#8a5fb0', '#fbf6ea'].map(k => el('button.sw' + (k === col ? '.on' : ''), {type: 'button', style: `--c:${k}`, 'aria-label': k === '#fbf6ea' ? 'Eraser' : 'Pen colour', onclick: () => { col = k; paint() }})), ...[4, 8, 18].map(k => el('button.wd' + (k === w ? '.on' : ''), {type: 'button', 'aria-label': 'Pen size ' + k, onclick: () => { w = k; paint() }}, el('i', {style: `width:${k + 4}px;height:${k + 4}px`}))), el('button', {type: 'button', icon: 'undo-2', 'aria-label': 'Undo', title: 'Undo', onclick: () => { const p = past.pop(); if (p) g.putImageData(p, 0, 0) }})); paint()
    const d = dialog('Draw something', cv, tools, el('div.row', {}, el('button.primary', {icon: 'send', onclick: () => cv.toBlob(b => { d.close(); sendFile(new File([b], 'drawing.png', {type: 'image/png'}), 'Your drawing') })}, 'Send drawing'))); d.classList.add('wide')
  }
  const dialog = (title, ...k) => { const d = el('dialog', {onclose: () => setTimeout(() => d.remove(), 260), onclick: e => { if (e.target === d) d.close() }}, el('div.dlg-head', {}, el('h2', {}, title), el('button.quiet', {icon: 'x', 'aria-label': 'Close', onclick: () => d.close()})), el('div.dlg-body', {}, ...k)); document.body.append(d); d.tabIndex = -1; d.showModal(); d.focus(); return d }

  // ---- looking at pictures full size
  function viewer(m) {
    const all = () => msgs.filter(q => q.file?.url && isPic(q.file.blob)); let i = Math.max(0, all().indexOf(m)); const im = el('img', {alt: ''}), cap = el('span'), save = el('button.quiet', {icon: 'download', 'aria-label': 'Save picture', title: 'Save picture', onclick: () => download(all()[i].file.blob, all()[i].file.name)})
    const go = k => { const l = all(); if (!l.length) return d.close(); i = (i + k + l.length) % l.length; im.src = l[i].file.url; im.alt = l[i].file.name; cap.textContent = `${l[i].name}, ${clock(l[i].t)}`; prev.hidden = next.hidden = l.length < 2; im.getAnimations().forEach(a => a.cancel()); if (k) im.animate([{opacity: 0, transform: `translateX(${k * 30}px)`}, {opacity: 1, transform: 'none'}], {duration: 240, easing: 'cubic-bezier(.22,1,.36,1)'}) }
    const prev = el('button.vnav.l', {icon: 'chevron-down', 'aria-label': 'Previous picture', onclick: () => go(-1)}), next = el('button.vnav.r', {icon: 'chevron-down', 'aria-label': 'Next picture', onclick: () => go(1)})
    const d = el('dialog.viewer', {onclose: () => setTimeout(() => d.remove(), 260), onclick: e => { if (e.target === d || e.target.classList.contains('vwrap')) d.close() }, onkeydown: e => { if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1) }}, el('div.vwrap', {}, im), prev, next, el('div.vfoot', {}, cap, save, el('button.quiet', {icon: 'x', 'aria-label': 'Close', onclick: () => d.close()}))); document.body.append(d); go(0); d.showModal()
  }

  // ---- showing
  const btn = (ic, t, f) => el('button.quiet', {icon: ic, iconSize: 15, title: t, 'aria-label': t, onclick: f})
  const atMe = m => !m.mine && !m.sys && m.text && (n => new RegExp(`(^|[^\\p{L}\\p{N}])@(${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}|everyone)(?![\\p{L}\\p{N}])`, 'iu').test(m.text))(myShown())
  const hit = m => !find || `${m.name || ''} ${m.text ?? ''} ${m.file?.name ?? ''} ${m.sys || ''}`.toLowerCase().includes(find)
  const filter = () => { let n = 0; for (const m of msgs) { const ok = hit(m); m.node.hidden = !ok; if (ok && find) n++ } list.classList.toggle('finding', !!find); seekN.textContent = find ? n ? `${n} found` : 'None' : ''; if (!find) list.scrollTop = 1e9 }
  let fresh = null
  // A YouTube link gets a button that starts it for everyone.
  const film = m => { $('.ytgo', m.node)?.remove(); const u = /https?:\/\/[^\s<>"]+/.exec(m.text)?.[0], v = u && videoId(u); if (v) $('.bub', m.node).append(el('button.ytgo', {icon: 'clapperboard', iconSize: 17, onclick: () => x.watch(u)}, 'Watch together')) }
  const bare = t => t.replace(/\|\|[^|\n]+\|\|/g, '(hidden)').replace(/```\w*\n?[\s\S]*?```/g, '(code)').replace(/(^|[^\w*])\*([^\s*][^*\n]*)\*(?![\w*])/g, '$1$2').replace(/(^|[^\w_\\])_([^\s_][^_\n]*)_(?![\w_])/g, '$1$2')
  const speak = m => { if (!store.get('readout', false) || x.quiet() || !m.text) return; try { const u = new SpeechSynthesisUtterance(`${m.name}: ${m.text.replace(/https?:\S+/g, 'a link').replace(/\|\|[^|\n]+\|\||```[\s\S]*?```/g, '').slice(0, 220)}`); u.volume = .9; speechSynthesis.speak(u) } catch {} }
  const byLine = m => { const prof = x.profUid(m.uid); return el('div.by', {}, prof ? avatar(prof, m.name, m.uid) : null, nameStyle(el('b', {}, m.name), prof || PLAIN), m.dm ? el('span', {}, m.mine ? `to ${m.dm}` : 'privately to you') : null, el('time', {}, clock(m.t))) }
  // Messages under a removed one get their name back, so nobody's words look like someone else's.
  const heal = i => { const m = msgs[i], q = msgs[i - 1]; if (m?.node?.classList.contains('cont') && !(q && !q.sys && q.uid === m.uid && !!q.dm === !!m.dm)) { m.node.classList.remove('cont'); m.node.prepend(byLine(m)) } }
  function add(m, quiet) {
    msgs.push(m); if (msgs.length > 500) { const o = msgs.shift(); o.node?.remove(); heal(0) } none.remove()
    const prev = msgs.at(-2), cont = prev && !prev.sys && !m.sys && prev.uid === m.uid && !!prev.dm === !!m.dm && m.t - prev.t < 120000, stick = low(), called = atMe(m)
    m.node = m.sys ? el('p.sys', {}, m.sys, el('time', {}, clock(m.t))) : el('div.msg' + (m.mine ? '.mine' : '') + (cont ? '.cont' : '') + (m.dm ? '.dm' : '') + (called ? '.called' : ''), {style: `--h:${hue(m.uid || 'x')}`}, cont ? null : byLine(m), el('div.bub', {}, m.re ? el('blockquote', {}, el('b', {}, m.re.name), ' ', m.re.text) : null, el('div.body' + (/^\p{Extended_Pictographic}[\p{Extended_Pictographic}\ufe0f\u200d]{0,8}$/u.test(m.text || '') ? '.huge' : ''), {}, m.text != null ? rich(m.text, everyoneNames()) : null)), m.text != null ? el('div.re', {}, btn('smile', 'React', e => reactMenu(m, e.currentTarget)), btn('reply', 'Reply', () => setReply({name: m.name, text: m.text.slice(0, 120)})), btn('copy', 'Copy', async () => toast(await copy(m.text) ? 'Copied' : 'Copying was blocked')), btn('bookmark', 'Keep this message', e => { const b = e.currentTarget, on = keepMsg(m, x.room()); b.classList.toggle('kept', on); toast(on ? 'Kept. It stays on this device.' : 'No longer kept', on ? {ic: 'bookmark', action: 'See all', run: () => x.openTab('kept', true)} : {}) }), m.mine ? btn('pencil', 'Edit', () => editMsg(m)) : null, m.mine ? btn('trash-2', 'Delete for everyone', () => dropMsg(m)) : null) : null, el('div.rx'))
    if (m.file) { const b = $('.body', m.node); m.paint = () => { const f = m.file; if (f.blob && !f.url) f.url = URL.createObjectURL(f.blob); if (f.url && isSound(f.blob)) { if (!f.ui) b.replaceChildren(f.ui = player(f)); return } b.replaceChildren(f.url && isPic(f.blob) ? el('button.pic', {'aria-label': 'Open picture', onclick: () => viewer(m)}, el('img', {src: f.url, alt: f.name, onload: () => { if (m.mine || low()) list.scrollTop = 1e9 }})) : '', el('div.file', {style: `--p:${f.url ? 1 : f.pct || 0}`}, iconEl('file-text', 18), el('span', {}, f.name || 'File'), el('small', {}, f.url ? size(f.size) : `${Math.round((f.pct || 0) * 100)}%`), f.url ? el('a', {href: f.url, download: f.name, title: 'Save', 'aria-label': 'Save ' + f.name}, iconEl('download', 17)) : null)) }; m.paint() }
    if (m.text != null) film(m); m.node.hidden = !hit(m); if (!m.mine && !quiet && !m.sys && (x.tab() !== 'chat' || document.hidden) && !fresh?.parentNode) list.append(fresh = el('p.newline', {}, 'New')); list.append(m.node); if (stick || m.mine) list.scrollTop = 1e9; else down.hidden = false
    if (quiet || m.mine) return; speak(m); const line = `${m.name}: ${m.text != null ? bare(m.text).slice(0, 90) : /^voice-/.test(m.file?.name || '') ? 'voice message' : m.file?.name || ''}`; x.mini().say(line)
    if (x.tab() !== 'chat' || document.hidden) { unread++; pinged ||= !!called; if (!x.quiet() || called) { sfx(called ? 'hand' : 'message'); if (x.tab() !== 'chat') toast(line, {ic: called ? 'bell-ring' : '', ms: called ? 9000 : 3800, action: 'Open', run: () => x.openTab('chat', true)}) } x.render() }
  }
  const rx = m => { const b = $('.rx', m.node); b.replaceChildren(...Object.entries(m.rx || {}).filter(([, s]) => s.size).map(([e, s]) => el('button' + (s.has(c.uid) ? '.on' : ''), {title: [...s].map(u => u === c.uid ? 'You' : nameOf(c.all().find(p => p.uid === u) || {st: {}})).join(', '), onclick: () => reactMsg(m, e)}, `${e} ${s.size}`))) }
  const flip = (m, e, u) => { m.rx ||= {}; if (!Object.hasOwn(m.rx, e) && Object.keys(m.rx).length >= 12) return; const s = Object.hasOwn(m.rx, e) ? m.rx[e] : m.rx[e] = new Set(); s.has(u) ? s.delete(u) : s.add(u); rx(m) }
  // Private messages stay private: changes to them only go to the other person.
  const tell = (m, d) => { if (!m.dm) c.send('mx', {...d, id: m.id}); else if (c.peers.has(m.peer)) c.send('mx', {...d, id: m.id}, m.peer) }
  const reactMsg = (m, e) => { if (!allowed('reactLock', 'reactions')) return; flip(m, e, c.uid); tell(m, {op: 'react', e}) }
  const reactMenu = (m, b) => popup(b, el('div.reacts', {}, REACTIONS.map(e => el('button', {'aria-label': 'React ' + e, onclick: () => { closePop(); reactMsg(m, e) }}, e))))
  const setText = (m, t) => { m.text = t; $('.body', m.node).replaceChildren(...rich(t, everyoneNames()), el('small.edited', {}, ' (edited)')); film(m) }
  function editMsg(m) { if (!canType()) return; const b = $('.body', m.node), a = el('textarea', {rows: 2, value: m.text, maxLength: 4000, 'aria-label': 'Edit message'}), done = ok => { const t = a.value.trim(); if (ok && t && t !== m.text && canType()) { setText(m, t); tell(m, {op: 'edit', t}) } else b.replaceChildren(...rich(m.text, everyoneNames())); box.focus() }
    a.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); done(true) } else if (e.key === 'Escape') { e.stopPropagation(); done(false) } }); b.replaceChildren(a, el('div.row', {}, el('button.link', {onclick: () => done(true)}, 'Save'), el('button.link', {onclick: () => done(false)}, 'Cancel'))); a.focus() }
  const zap = m => { m.node.remove(); const i = msgs.indexOf(m); if (i >= 0) { msgs.splice(i, 1); heal(i) } if (!msgs.length) list.append(none) }
  const dropMsg = m => { tell(m, {op: 'del'}); zap(m) }
  function tweak(d, p) { const m = msgs.find(q => q.id === d.id); if (!m || m.sys || m.text == null || m.dm && m.peer !== p.id) return
    if (d.op === 'react') { const e = str(d.e, 12); if (REACTIONS.includes(e) && (!pol().reactLock || p.owner)) flip(m, e, p.uid) }
    else if (m.uid !== p.uid) return
    else if (d.op === 'del') zap(m); else if (d.op === 'edit' && str(d.t, 4000).trim() && (p.owner || !pol().chatLock && !c.rule(p.uid).chat)) setText(m, str(d.t, 4000)) }
  const paintTyping = () => { const n = [...typing].filter(([i, t]) => Date.now() - t < 3500 && c.peers.has(i)).map(([i]) => nameOf(c.peers.get(i))), s = n.length ? n.length > 2 ? 'Several people are typing' : `${n.join(' and ')} ${n.length > 1 ? 'are' : 'is'} typing` : ''; if (typeLine.s !== s) { typeLine.s = s; typeLine.replaceChildren(...(s ? [el('span.dots', {}, el('i'), el('i'), el('i')), s] : [])) } }
  const saveChat = () => download(new Blob([msgs.map(m => `[${clock(m.t)}] ${m.sys || `${m.name}${m.dm ? ' (private)' : ''}: ${m.text ?? m.file.name}`}`).join('\n')], {type: 'text/plain'}), `chat-${c.code}.txt`)

  // Everything people sent, in one place.
  function files() { const l = msgs.filter(m => m.file?.url && !/^voice-/.test(m.file.name || '')).reverse(); body.replaceChildren(l.length ? el('div.filegrid', {}, l.map(m => el('div.fcell', {}, isPic(m.file.blob) ? el('button.pic', {'aria-label': 'Open ' + m.file.name, onclick: () => viewer(m)}, el('img', {src: m.file.url, alt: m.file.name})) : el('span.ficon', {}, iconEl('file-text', 30)), el('b', {title: m.file.name}, m.file.name), el('small', {}, `${m.name}, ${size(m.file.size)}`), el('a', {href: m.file.url, download: m.file.name, 'aria-label': 'Save ' + m.file.name}, iconEl('download', 17))))) : el('p.hint', {}, 'Pictures, drawings and files people send in the chat are collected here until you leave.')) }
  let wasNew = false
  function view() {
    if (!unread && wasNew) { fresh?.remove(); fresh = null } wasNew = !!unread
    unread = 0; pinged = false; const opts = [['', 'Everyone'], ...c.all().map(p => [p.id, nameOf(p) + ' (private)'])]; if (dmTo && !opts.some(o => o[0] === dmTo)) opts.push([dmTo, 'Someone who left']); toSel.replaceChildren(...opts.map(([v, t]) => el('option', {value: v}, t))); toSel.value = dmTo
    pinLine.textContent = pol().pinned || ''; pinLine.hidden = !pol().pinned; const no = !isOwner() && (pol().chatLock || c.rule(c.uid).chat); box.disabled = !!no; box.placeholder = no ? 'The owner turned off chat' : 'Message'
    if (!msgs.length) list.append(none); body.replaceChildren(seekRow, pinLine, el('div.msgwrap', {}, list, down), typeLine, composer); list.scrollTop = 1e9; if (fresh?.isConnected && list.scrollHeight > list.clientHeight) fresh.scrollIntoView({block: 'center'}); fit(); if (!no && innerWidth > 700 && !document.querySelector('dialog[open]')) box.focus({preventScroll: true})
  }
  const search = () => { seekRow.hidden = !seekRow.hidden; if (seekRow.hidden) { seek.value = find = ''; filter() } else seek.focus() }
  // Files arrive in pieces: the row shows up with the first piece and fills in.
  const row_ = (p, m, extra) => { const id = 'f' + p.uid.slice(0, 6) + str(m.id, 12); let q = msgs.find(k => k.id === id); if (!q) add(q = {id, uid: p.uid, peer: p.id, name: nameOf(p), t: Date.now(), dm: m.dm ? myShown() : '', file: {name: str(m.name, 120), size: +m.size || 0, pct: 0, ...extra}}); return q }
  return {
    msgs, view, files, add, sys: t => add({id: uid(), sys: t, t: Date.now()}, true), tweak, sendFile, search, saveChat, paintTyping, stop: () => { stopVoice(false); queued.forEach(q => clearTimeout(q.T)); try { speechSynthesis.cancel() } catch {} },
    get unread() { return unread }, get pinged() { return pinged }, dm(id) { dmTo = id },
    typing(p) { typing.set(p.id, Date.now()); paintTyping() },
    receive(m, p) { typing.delete(p.id); paintTyping(); add({...m, id: p.uid.slice(0, 6) + m.id, uid: p.uid, peer: p.id, name: nameOf(p), t: Date.now()}) },
    progress(v, p, m) { const q = row_(p, m); q.file.pct = v; if (!q.file.blob) q.paint?.() },
    file(d, p, m) { const b = new Blob([d], {type: str(m.type, 80)}), q = row_(p, m); Object.assign(q.file, {blob: b, pct: 1, size: b.size}); q.paint?.() },
    clear() { msgs.splice(0).forEach(m => m.node.remove()); unread = 0; pinged = false; fresh?.remove(); fresh = null; if (x.tab() === 'chat') list.append(none) }, remove(f) { for (const m of [...msgs]) if (!m.sys && f(m)) zap(m) }
  }
}
