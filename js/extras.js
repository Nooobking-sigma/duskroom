// Parts of the call screen that stand on their own: recording, pointing, pop-out video, captions, and the backgrounds panel.
import {$, el, store, toast, ticker, download, initials, hue, uid, str, clamp} from '#util'
import {me, setVoice, setBoost, resetCam, pipe, FRAMES, FILTERS, BACKDROPS, photos, addPhoto, usePhoto, dropPhoto} from '#media'
import {audio, VOICES} from '#sounds'
import {textOn, paper} from '#board'
import {isOwner} from '#key'

// Draws the windows as they are on screen right now. Used by recording and the photo booth.
// x: {stage, tiles, board, order()}
export function drawStage({stage, tiles, board, order}, g, CW, CH) {
  const W = stage.clientWidth, H = stage.clientHeight, k = Math.min(CW / W, CH / H), ox = (CW - W * k) / 2, oy = (CH - H * k) / 2; g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--night'); g.fillRect(0, 0, CW, CH)
      for (const id of order()) { const t = tiles.get(id); if (!t || t.n.hidden) continue; const X = ox + parseFloat(t.n.style.left) * k, y = oy + parseFloat(t.n.style.top) * k, w = parseFloat(t.n.style.width) * k, h = parseFloat(t.n.style.height) * k - (id === 'board' ? 0 : 30 * k), v = id === 'board' ? board.cv : t.vid || {hidden: true}
        g.save(); g.beginPath(); g.roundRect(X, y, w, h, 8); g.clip(); g.fillStyle = id === 'board' ? '#fbf6ea' : '#2a4a54'; g.fillRect(X, y, w, h); const vw = v.videoWidth || v.width, vh = v.videoHeight || v.height
        if (!v.hidden && vw) { const cover = !id.endsWith(':s') && id !== 'board', s = (cover ? Math.max : Math.min)(w / vw, h / vh); try { g.drawImage(v, X + (w - vw * s) / 2, y + (h - vh * s) / 2, vw * s, vh * s) } catch {} } else if (t.prof?.pic && t.dark) { const im = $('.avatar img', t.dark), q = t.prof; if (q.bg !== 'room') { g.fillStyle = q.c1; g.fillRect(X, y, w, h); const bi = $('.bgimg', t.dark); if (bi?.naturalWidth) { const s = Math.max(w / bi.naturalWidth, h / bi.naturalHeight); g.drawImage(bi, X + (w - bi.naturalWidth * s) / 2, y + (h - bi.naturalHeight * s) / 2, bi.naturalWidth * s, bi.naturalHeight * s) } } if (im?.naturalWidth) { const d = h * .55, s = Math.max(d / im.naturalWidth, d / im.naturalHeight); g.beginPath(); g.arc(X + w / 2, y + h / 2, d / 2, 0, 7); g.clip(); g.drawImage(im, X + w / 2 - im.naturalWidth * s / 2, y + h / 2 - im.naturalHeight * s / 2, im.naturalWidth * s, im.naturalHeight * s) } } else { g.fillStyle = '#ffe3b0'; g.font = `600 ${h * .3}px Figtree`; g.textAlign = 'center'; g.fillText(initials(t.name || t.n.label || ''), X + w / 2, y + h * .6) }
        g.restore(); if (t.name) { g.fillStyle = '#f4ead6'; g.font = `600 ${15 * Math.max(.8, k)}px Figtree`; g.textAlign = 'left'; g.fillText(t.name, X + 6, y + h + 19 * k) } }
}

// ---- recording: draws the call onto a canvas and saves it on this device only
// x: {c, stage, tiles, board, code, order()}
export function makeRecorder(x) {
  const {c, stage, tiles, board, code} = x; let rec = null
  function record() {
    if (rec) return rec.stop(); if (!window.MediaRecorder) return toast('This browser can’t record')
    const cv = document.createElement('canvas'), g = cv.getContext('2d'), ac = audio(), dest = ac.createMediaStreamDestination(), src = new Map(); cv.width = 1280; cv.height = 720
    const wire = () => { const want = new Map([['me', me.audioTrack], ...c.all().filter(p => p.audio).map(p => [p.id, p.cam?.getAudioTracks()[0]]), ...c.all().filter(p => p.screen && p.st.share).map(p => [p.id + ':s', p.screen.getAudioTracks()[0]])].filter(z => z[1])); for (const [k, v] of src) if (want.get(k) !== v.t) { v.s.disconnect(); src.delete(k) } for (const [k, t] of want) if (!src.has(k)) { const s = ac.createMediaStreamSource(new MediaStream([t])); s.connect(dest); src.set(k, {s, t}) } }
    const draw = () => drawStage(x, g, 1280, 720)
    const stopD = ticker(25, draw), stopW = setInterval(wire, 1000); wire(); const s = cv.captureStream(25); s.addTrack(dest.stream.getAudioTracks()[0]); const type = ['video/webm;codecs=vp9,opus', 'video/webm', 'video/mp4'].find(t => MediaRecorder.isTypeSupported(t)), m = new MediaRecorder(s, {mimeType: type, videoBitsPerSecond: 3e6}), parts = []
    m.ondataavailable = e => e.data.size && parts.push(e.data); m.onstop = () => { stopD(); clearInterval(stopW); src.forEach(v => v.s.disconnect()); download(new Blob(parts, {type: type.split(';')[0]}), `${code}-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.${type.includes('mp4') ? 'mp4' : 'webm'}`); rec = null; if (!c.dead) c.update({rec: false}); toast('Recording saved to your downloads') }
    m.start(1000); rec = {stop: () => m.stop()}; c.update({rec: true}); toast('Recording. Everyone can see that you are.', {ic: 'circle'})
  }
  return {toggle: record, get on() { return !!rec }, stop() { rec?.stop() }}
}

// Browsers without the mini view (Safari, Firefox, phones) pop out one video. It follows the call: a shared screen first, then whoever is talking.
export function makePopOut(x) {
  const {c} = x
  let popv = null
  const popTrack = () => { const on = p => p.st.cam && !c.rule(p.uid).cam && p.cam?.getVideoTracks()[0], s = c.all().filter(x.sharing).at(-1); if (s) return s.screen.getVideoTracks()[0]; const sp = c.peers.get(x.speaker()), a = sp?.linked && on(sp) || c.all().map(on).find(Boolean); return a || (c.screen && c.screen.getVideoTracks()[0]) || me.camTrack }
  function popSync() { const t = popTrack(); if (popv && t && popv.track !== t) { popv.track = t; popv.srcObject = new MediaStream([t]); popv.play().catch(() => {}) } }
  async function popOut() {
    if (!popTrack()) return toast('Nothing to pop out yet. Someone needs their camera or screen on.'); if (!popv) { popv = el('video.popv', {muted: true, playsInline: true, autoplay: true}); popv.setAttribute('playsinline', ''); x.ui.append(popv); x.every(700, () => { if (document.pictureInPictureElement === popv || popv.webkitPresentationMode === 'picture-in-picture') popSync() }) }
    popSync(); try { if (!popv.videoWidth) await new Promise((ok, no) => { popv.onloadedmetadata = ok; setTimeout(no, 2500) }); if (popv.requestPictureInPicture) await popv.requestPictureInPicture(); else popv.webkitSetPresentationMode('picture-in-picture') } catch { toast('This browser can’t pop the call out') }
  }
  return {open: popOut, close() { if (popv && document.pictureInPictureElement === popv) document.exitPictureInPicture().catch(() => {}) }}
}

// Point at something on a shared screen: one click, and everyone sees where.
export function makePointer(x) {
  const {tiles} = x
  const inside = (t, e) => { const r = t.vid.getBoundingClientRect(), k = Math.min(r.width / t.vid.videoWidth, r.height / t.vid.videoHeight), w = t.vid.videoWidth * k, h = t.vid.videoHeight * k; return {x: (e.clientX - r.left - (r.width - w) / 2) / w, y: (e.clientY - r.top - (r.height - h) / 2) / h} }
  function pointable(t, id) { let w = 0; t.pane.title = 'Click to point something out to everyone'; t.pane.addEventListener('click', e => { clearTimeout(w); if (e.detail > 1 || !t.vid.videoWidth) return; const q = inside(t, e); if (q.x < 0 || q.x > 1 || q.y < 0 || q.y > 1) return; w = setTimeout(() => { const d = {id: id === 'me:s' ? x.self() : id.split(':')[0], ...q}; x.send(d); showPing(d) }, 230) }) }
  function showPing(d, p) { const t = tiles.get(d.id === x.self() ? 'me:s' : d.id + ':s'); if (!t || !t.vid.videoWidth || t.n.hidden) return; const r = t.vid.getBoundingClientRect(), b = t.pane.getBoundingClientRect(), k = Math.min(r.width / t.vid.videoWidth, r.height / t.vid.videoHeight), w = t.vid.videoWidth * k, h = t.vid.videoHeight * k, n = el('div.ping', {style: `left:${r.left - b.left + (r.width - w) / 2 + d.x * w}px;top:${r.top - b.top + (r.height - h) / 2 + d.y * h}px;--h:${hue(p ? p.uid : x.uid() || 'me')}`}, el('i'), el('span', {}, p ? x.name(p) : 'You')); t.pane.append(n); setTimeout(() => n.remove(), 2600) }
  return {pointable, showPing}
}

// A saved whiteboard as a picture.
export const boardPic = s => { const cv = document.createElement('canvas'), g = cv.getContext('2d'), l = document.createElement('canvas'), h = l.getContext('2d'); cv.width = l.width = 1280; cv.height = l.height = 720; h.lineCap = h.lineJoin = 'round'; for (const k of s.s) { if (!k.p.length) continue; if (k.t) { h.globalCompositeOperation = 'source-over'; textOn(h, k, 1280, 720); continue } h.globalCompositeOperation = k.e ? 'destination-out' : 'source-over'; h.strokeStyle = k.c; h.lineWidth = k.w * 1.28; h.beginPath(); h.moveTo(k.p[0][0] * 1280, k.p[0][1] * 720); for (const q of k.p) h.lineTo(q[0] * 1280 + .01, q[1] * 720); h.stroke() } g.fillStyle = '#fbf6ea'; g.fillRect(0, 0, 1280, 720); paper(g, s.b, 1280, 720); g.drawImage(l, 0, 0); return cv.toDataURL('image/png') }

// Captions of what you say, made by the browser's own speech service.
export function makeCaptions(x) {
  const {c} = x
  let sr = null; const SR = window.SpeechRecognition || window.webkitSpeechRecognition
  function captions() { if (!SR) return toast('This browser can’t make captions. Chrome and Edge can.', {ms: 6000}); const on = !c.st.cap; c.update({cap: on}); if (on) { toast('Captioning what you say. Your browser’s own speech service turns it into text.', {ms: 6000}); if (me.mic) startSpeech(); else toast('Unmute to start captions') } else stopSpeech() }
  function startSpeech() { if (sr) return; sr = new SR(); sr.continuous = sr.interimResults = true; sr.lang = store.get('capLang', '') || navigator.language; const me_ = sr; sr.onresult = e => { const r = e.results[e.results.length - 1], t = r[0].transcript.trim(); if (t) { c.send('cap', {t, f: r.isFinal}); x.show(t, r.isFinal) } }; sr.onend = () => { if (sr === me_ && c.st.cap && me.mic && !x.over()) setTimeout(() => { try { me_.start() } catch {} }, 300) }; sr.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { stopSpeech(); c.update({cap: false}); toast('Captions were blocked by the browser', {kind: 'bad'}) } }; try { sr.start() } catch {} }
  function stopSpeech() { const s = sr; sr = null; try { s?.stop() } catch {} }
  return {toggle: captions, start: startSpeech, stop: stopSpeech}
}

// The panel for backgrounds, camera filters and voices.
export function makeLooks(x) {
  function looksView() {
    const chips = (obj, cur, f) => el('div.chips', {}, Object.keys(obj).map(k => el('button' + (k === cur ? '.on' : ''), {onclick: () => f(k)}, k[0].toUpperCase() + k.slice(1))))
    const photo = el('input', {type: 'file', accept: 'image/*', hidden: true, onchange: async () => { const f = photo.files[0]; photo.value = ''; if (!f) return; try { await usePhoto(await addPhoto(f)); setBd('photo') } catch { toast('That picture couldn’t be opened', {kind: 'bad'}) } }})
    const shots = el('div.shots', {}, el('button.shot.add', {icon: 'plus', title: 'Add a photo', 'aria-label': 'Add a photo', onclick: () => photo.click()})), tint = el('input', {type: 'color', value: me.color, 'aria-label': 'Your own colour', oninput: () => { me.color = tint.value; store.set('bdColor', me.color) }, onchange: () => setBd('color')})
    photos().then(l => shots.append(...l.map(p => el('div.shotbox', {}, el('button.shot' + (me.backdrop === 'photo' && me.photoId === p.id ? '.on' : ''), {style: `background-image:url(${p.url})`, title: 'Use this photo', 'aria-label': 'Use this photo', onclick: async () => { await usePhoto(p); setBd('photo') }}), el('button.shotx', {icon: 'x', iconSize: 13, title: 'Delete this photo', 'aria-label': 'Delete this photo', onclick: async () => { await dropPhoto(p); looksView(); await pipe(); x.render() }})))))
    const setBd = async k => { me.backdrop = k; const done = k !== 'none' && toast('Loading background', {ms: 0}); looksView(); await pipe(); if (done) done(); looksView(); x.render() }
    x.body.replaceChildren(el('h3', {}, 'Background'), chips(Object.fromEntries(Object.entries(BACKDROPS).filter(([k]) => k !== 'photo' && k !== 'color')), me.backdrop, setBd), el('div.pcolor', {}, el('label', {}, tint, el('span', {}, 'Your own colour' + (me.backdrop === 'color' ? ' (in use)' : '')))), el('h3', {}, 'Your photos'), shots, photo, el('h3', {}, 'Camera filter'), chips(FILTERS, me.filter, async k => { me.filter = k; store.set('filter', k); looksView(); await pipe(); x.render() }), el('h3', {}, 'Camera frame'), el('div.chips', {}, Object.entries(FRAMES).map(([k, t]) => el('button' + (k === me.frame ? '.on' : ''), {onclick: async () => { me.frame = k; store.set('frame', k); looksView(); await pipe(); x.render() }}, t))), el('h3', {}, 'Adjust the picture'), ...[['Brightness', 'b', 50, 170], ['Contrast', 'c', 60, 150], ['Colour', 's', 0, 200], ['Zoom', 'z', 100, 300]].map(([t, k, a, b]) => el('label.vol', {}, el('span.sl', {}, t), el('input', {type: 'range', min: a, max: b, value: me.adj[k], oninput: e => { me.adj[k] = +e.target.value; store.set('adj', me.adj); pipe() }}))), el('button.link', {onclick: async () => { resetCam(); looksView(); await pipe() }}, 'Back to normal'), el('h3', {}, 'Microphone'), el('label.vol', {}, el('span.sl', {}, 'Loudness'), el('input', {type: 'range', min: 20, max: 250, value: me.boost, oninput: e => setBoost(+e.target.value)})), el('h3', {}, 'Voice'), chips(Object.fromEntries(VOICES.map(v => [v, 1])), me.voice, k => { setVoice(k); looksView() }), el('p.hint', {}, 'You won’t hear your own voice change. Everyone else will.'))
  }
  return looksView
}

// Polls. x: {c, body, tab(), openTab, allowed, myShown}
export function makePolls(x) {
  const {c, body, openTab, allowed, myShown} = x, polls = new Map(), pol = () => c.policy
  function newPoll(q, o) { if (!allowed('pollLock', 'making polls')) return; const p = {id: uid(), q: q.slice(0, 160), o: o.slice(0, 8).map(s => s.slice(0, 80)), by: myShown(), owner: c.uid, t: Date.now()}; c.send('poll', {op: 'new', ...p}); polls.set(p.id, {...p, votes: {}}); pollView2() }
  function getPoll(d, p) {
    if (d.op === 'new') { if (pol().pollLock && !p.owner && !d.all || polls.has(d.id) || !Array.isArray(d.o) || polls.size > 60) return; polls.set(str(d.id, 12), {id: str(d.id, 12), q: str(d.q, 160), o: d.o.slice(0, 8).map(s => str(s, 80)), by: str(d.by, 32), owner: d.all ? str(d.owner, 80) : p.uid, t: +d.t || Date.now(), end: !!d.end, votes: d.all && typeof d.all === 'object' ? {...d.all} : {}}); if (!d.all) toast(`${str(d.by, 32)} started a poll`, {action: 'Vote', run: () => openTab('polls', true), ms: 7000}) }
    const q = polls.get(d.id); if (q && d.op === 'vote' && !q.end && Number.isInteger(d.i) && d.i < q.o.length) q.votes[p.uid] = d.i; if (q && d.op === 'end' && (p.uid === q.owner || p.owner)) q.end = true; pollView2()
  }
  const vote = (p, i) => { if (p.end) return; p.votes[c.uid] = i; c.send('poll', {op: 'vote', id: p.id, i}); pollView2() }, endPoll = (p = [...polls.values()].filter(x => !x.end).at(-1)) => { if (!p) return false; p.end = true; c.send('poll', {op: 'end', id: p.id}); pollView2(); return true }
  const pollList = el('div.polls'), pollView2 = () => { if (x.tab() === 'polls') paintPolls() }
  const paintPolls = () => pollList.replaceChildren(...[...polls.values()].sort((a, b) => b.t - a.t).map(p => { const v = Object.values(p.votes); return el('div.poll', {}, el('h3', {}, p.q), p.o.map((o, i) => { const n = v.filter(x => x === i).length; return el('button.opt' + (p.votes[c.uid] === i ? '.mine' : ''), {disabled: p.end, onclick: () => vote(p, i), style: `--p:${v.length ? n / v.length : 0}`}, el('span', {}, o), el('b', {}, String(n))) }), el('p', {}, `${v.length} vote${v.length === 1 ? '' : 's'}, by ${p.by}${p.end ? ', closed' : ''}`, !p.end && (p.owner === c.uid || isOwner()) ? el('button.link', {onclick: () => endPoll(p)}, 'Close poll') : null)) }))
  function pollView() { const q = el('input', {placeholder: 'Ask a question', maxLength: 160, 'aria-label': 'Question'}), o = el('textarea', {rows: 3, placeholder: 'One answer per line', 'aria-label': 'Answers'}); body.replaceChildren(el('form.newpoll', {onsubmit: e => { e.preventDefault(); const a = o.value.split('\n').map(s => s.trim()).filter(Boolean); if (!q.value.trim() || a.length < 2) return toast('Add a question and at least two answers'); newPoll(q.value.trim(), a); q.value = o.value = '' }}, q, o, el('button.primary', {}, 'Start poll')), pollList); paintPolls() }
  return {polls, newPoll, getPoll, endPoll, view: pollView, refresh: pollView2}
}

// Hallway mode: drag your window around. The closer two windows are, the louder those people hear each other.
export function makeHall(x) {
  const {c, stage, tiles, nameOf, isBig} = x
  const hallNow = () => c.hall && !x.order().some(isBig)
  function setHall(on, p, quiet) {
    if (on === c.hall) return; c.hall = on; if (!p && !quiet) c.send('flr', {op: 'hall', on}); if (on && !c.st.pos) c.update({pos: [.15 + Math.random() * .7, .2 + Math.random() * .6]})
    if (!quiet) toast(on ? `${p ? nameOf(p) + ' turned on hallway mode' : 'Hallway mode is on'}. Drag your window: closer people sound louder.` : `${p ? nameOf(p) + ' turned off hallway mode' : 'Hallway mode is off'}`, {ic: 'footprints', ms: 6000}); c.mix(); x.render()
  }
  const posOf = (st, id) => st.pos || [.15 + hue(id) % 70 / 100, .3 + hue(id + 'y') % 45 / 100], ratio = () => stage.clientWidth / Math.max(1, stage.clientHeight)
  function mixHall(on) { const m = posOf(c.st, c.self || 'me'), k = ratio(); for (const p of c.all()) { const q = posOf(p.st, p.id), d = Math.hypot((q[0] - m[0]) * k, q[1] - m[1]); p.prox = on ? clamp(1.12 - d * 1.05, 0, 1) ** 1.6 : 1 } c.mix() }
  function placeHall(put, W, H) {
    const w = clamp(Math.min(W * .24, H * .4), 104, 260), h = w * .62 + 30, at = (id, q) => { put(id, q[0] * (W - w), q[1] * (H - h), w, h); const p = c.peers.get(id); tiles.get(id)?.n.style.setProperty('--far', p ? (.35 + p.prox * .65).toFixed(2) : 1) }
    for (const id of x.order()) at(id, id === 'me' ? posOf(c.st, c.self || 'me') : posOf(c.peers.get(id)?.st || {}, id))
  }
  let sent = 0, dragging = null
  const move = (px, py, last) => { c.st.pos = [clamp(px, 0, 1), clamp(py, 0, 1)]; x.place(); if (last) c.update({}); else if (Date.now() - sent > 70) { sent = Date.now(); c.send('pos', c.st.pos) } }
  x.listen(stage, 'pointerdown', e => { const n = e.target.closest('.tile'); if (!hallNow() || n?.dataset.id !== 'me' || e.target.closest('button')) return; const r = n.getBoundingClientRect(); dragging = [e.clientX - r.left, e.clientY - r.top, r.width, r.height]; stage.setPointerCapture(e.pointerId); stage.classList.add('snap') })
  x.listen(stage, 'pointermove', e => { if (!dragging) return; const r = stage.getBoundingClientRect(), [dx, dy, w, h] = dragging; move((e.clientX - r.left - dx) / (r.width - w), (e.clientY - r.top - dy) / (r.height - h)) })
  for (const k of ['pointerup', 'pointercancel']) x.listen(stage, k, () => { if (!dragging) return; dragging = null; stage.classList.remove('snap'); move(...c.st.pos, true) })
  const nudge = k => { const [a, b] = c.st.pos || [.5, .5], d = .05; move(a + (k === 'ArrowRight' ? d : k === 'ArrowLeft' ? -d : 0), b + (k === 'ArrowDown' ? d : k === 'ArrowUp' ? -d : 0), true) }
  return {now: hallNow, set: setHall, mix: mixHall, layout: placeHall, nudge}
}
