// The call itself: finding people, sending media straight to them, and keeping the owner's room rules.
import {joinRoom} from '#trystero'
import {APP_ID, TURN, MAX_FILE_MB} from '#config'
import {store, str, clamp} from '#util'
import {me} from '#media'
import {audio, voiceFx} from '#sounds'
import {clean, isPlain, myProfile, PLAIN} from '#profile'
import {verify, sign, isOwner} from '#key'

export const blankPolicy = () => ({seq: 0, admitted: [], banned: [], restrict: {}, looks: {}})
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}

export function makeCall(code, on) {
  const relays = store.get('relays', null)
  const room = joinRoom({appId: APP_ID, password: code, maxReceiveBytes: (MAX_FILE_MB + 5) * 1048576, relayConfig: relays ? {urls: relays, warnOnRelayFailure: false} : {redundancy: 7, warnOnRelayFailure: false}, ...(TURN.length ? {turnConfig: TURN} : {})}, code)
  const c = {code, room, peers: new Map(), self: null, uid: null, policy: blankPolicy(), signed: null, start: Date.now(), st: {}, screen: null, deaf: false, sink: store.get('sink', ''), dead: false}
  const acts = {}; for (const n of ['st', 'chat', 'react', 'own', 'cmd', 'pol', 'brd', 'poll', 'cap', 'typ', 'snd', 'file', 'prof', 'mx']) acts[n] = room.makeAction('dr-' + n)
  const send = (n, d, to) => { if (c.dead) return; const o = {}; if (to) o.target = to; else { o.target = [...c.peers.values()].filter(p => p.linked).map(p => p.id); if (!o.target.length) return } return acts[n].send(d, o).catch(() => {}) }
  const sendAll = (n, d) => { const t = [...c.peers.keys()]; return t.length && !c.dead ? acts[n].send(d, {target: t}).catch(() => {}) : null }
  c.send = send

  // ---- who may be in the room
  const open = () => !(c.policy.locked || c.policy.knock)
  c.standing = (uid, owner) => owner ? 'in' : c.policy.banned.some(b => b.id === uid) ? 'banned' : open() || c.policy.admitted.includes(uid) ? 'in' : 'waiting'
  c.myStanding = () => c.standing(c.uid, isOwner())
  c.rule = uid => obj(c.policy.restrict[uid]); c.look = uid => obj(c.policy.looks[uid])
  c.all = () => [...c.peers.values()].filter(p => p.linked)
  c.waiting = () => [...c.peers.values()].filter(p => p.st.name && c.standing(p.uid, p.owner) === 'waiting')

  function access() {
    const mine = c.myStanding() === 'in'
    for (const p of c.peers.values()) {
      const ok = mine && !p.blocked && c.standing(p.uid, p.owner) === 'in'
      if (ok && !p.linked) {
        p.linked = true
        room.addStream(me.out, {target: p.id, metadata: {type: 'cam'}}).then(tune).catch(() => {})
        if (c.screen) room.addStream(c.screen, {target: p.id, metadata: {type: 'screen'}}).then(tune).catch(() => {})
        if (!isPlain(myProfile())) send('prof', myProfile(), p.id)
        on.join(p)
      } else if (!ok && p.linked) { p.linked = false; try { room.removeStream(me.out, {target: p.id}); if (c.screen) room.removeStream(c.screen, {target: p.id}) } catch {} on.leave(p, true) }
    }
    c.mix(); on.standing(c.myStanding()); on.change()
  }
  c.access = access

  // ---- people
  const P = (id, uid) => { let p = c.peers.get(id); if (!p) c.peers.set(id, p = {id, uid, st: {}, owner: false, vol: 1, svol: 1, prof: PLAIN, level: 0, joined: Date.now(), linked: false, blocked: store.get('blocked', []).includes(uid)}); return p }
  room.onPeerJoin(async ({peerId, userId}) => {
    const p = P(peerId, userId); await c.ready
    if (c.signed) send('pol', c.signed, peerId)
    if (c.proof) send('own', c.proof, peerId)
    send('st', c.st, peerId); access()
    const old = c.all().filter(x => x !== p).map(x => x.id).concat(c.self).sort()
    if (p.linked && old[0] === c.self) on.catchup(d => send(d[0], d[1], peerId))
  })
  room.onPeerLeave(({peerId}) => { const p = c.peers.get(peerId); if (!p) return; c.peers.delete(peerId); unhear(p); if (p.linked) { p.linked = false; on.leave(p) } on.change(); tune() })
  room.onError(e => { if (e.code === 'peer-connect-failed') on.trouble(e) })
  room.onPeerStream((s, {peerId, userId, metadata}) => { const p = P(peerId, userId); if (obj(metadata).type === 'screen') p.screen = s; else { p.cam = s; hear(p) } on.change() })

  // Messages only count from people who are allowed in. State, rules and owner proof are read first, to decide that.
  const recv = (n, f, early) => acts[n].onMessage(async (d, x) => { await c.ready; const p = P(x.peerId, x.userId); if (p.proof) await p.proof; if (early || p.linked) f(d, p, x) })
  recv('st', (d, p) => {
    d = obj(d); const was = p.st
    p.st = {name: str(d.name, 32).trim() || 'Guest', mic: !!d.mic, cam: !!d.cam, share: !!d.share, hand: +d.hand || 0, rec: !!d.rec, cap: !!d.cap, away: !!d.away, saver: !!d.saver, status: str(d.status, 40)}
    if (was.saver !== p.st.saver) tune(); c.mix(); on.state(p, was); on.change()
  }, true)
  acts.own.onMessage((d, x) => { const p = P(x.peerId, x.userId); p.proof = verify(`duskroom-owner|${code}|${x.peerId}`, d).then(ok => { if (ok && !p.owner) { p.owner = true; access(); if (p.linked) on.owner(p) } }) })
  recv('prof', (d, p) => { p.prof = clean(d); on.change() }, true)
  c.sendProfile = () => send('prof', myProfile())
  recv('mx', (d, p) => on.tweak(obj(d), p))
  recv('pol', d => takePolicy(d), true)
  recv('cmd', (d, p) => { if (p.owner && d && (!Array.isArray(d.to) || d.to.includes(c.self))) on.command(d, p) })
  recv('chat', (d, p) => { if (c.policy.chatLock && !p.owner || c.rule(p.uid).chat) return; d = obj(d); on.chat({id: str(d.id, 20), text: str(d.text, 4000), re: d.re ? {name: str(d.re.name, 32), text: str(d.re.text, 120)} : null, dm: !!d.dm}, p) })
  recv('react', (d, p) => { if (!c.policy.reactLock || p.owner) on.react(str(d, 12), p) })
  recv('snd', (d, p) => { if (!c.policy.soundLock || p.owner) on.sound(str(d, 20), p) })
  recv('typ', (d, p) => on.typing(p)); recv('cap', (d, p) => on.caption(str(obj(d).t, 400), !!obj(d).f, p))
  recv('brd', (d, p) => { if (!c.policy.boardLock || p.owner || obj(d).op === 'snap') on.board(obj(d), p) })
  recv('poll', (d, p) => on.poll(obj(d), p))
  acts.file.onReceive(({byteLength, peerId}) => byteLength <= MAX_FILE_MB * 1048576 && !!c.peers.get(peerId)?.linked && (!c.policy.fileLock || c.peers.get(peerId).owner))
  acts.file.onReceiveProgress((v, {peerId, metadata}) => { const p = c.peers.get(peerId); if (p?.linked) on.fileProgress(v, p, obj(metadata)) })
  recv('file', (d, p, x) => { if (!c.policy.fileLock || p.owner) on.file(d, p, obj(x.metadata)) })
  c.sendFile = (f, meta, onProgress) => acts.file.send(f, {target: c.all().map(p => p.id), metadata: meta, onProgress})

  // ---- room rules: signed by the owner, kept and passed on by everyone, so they hold even when the owner has left
  async function takePolicy(m, saved) {
    if (!m || typeof m.j !== 'string' || !await verify(`duskroom-rules|${code}|${m.j}`, m.s)) return
    let p; try { p = JSON.parse(m.j) } catch { return }
    if (!(p.seq > c.policy.seq) || saved && Date.now() - p.seq > 12 * 3600e3) return
    const old = c.policy; c.policy = {...blankPolicy(), ...p}; c.signed = m; store.set('rules.' + code, m)
    access(); on.policy(c.policy, old)
  }
  let queue = Promise.resolve()
  c.setPolicy = f => queue = queue.then(() => change(f)).catch(e => console.error(e))
  const change = async f => {
    if (!isOwner() || c.dead) return; const p = structuredClone(c.policy); f(p); p.seq = Math.max(Date.now(), c.policy.seq + 1)
    for (const k of ['restrict', 'looks']) for (const u in p[k]) { for (const f in p[k][u]) { const v = p[k][u][f]; if (!v || Array.isArray(v) && !v.length) delete p[k][u][f] } if (!Object.keys(p[k][u]).length) delete p[k][u] }
    const j = JSON.stringify(p), m = {j, s: await sign(`duskroom-rules|${code}|${j}`)}
    const old = c.policy; await takePolicy(m); sendAll('pol', m)
    if (!undoing) { if (Date.now() - lastChange > 500) c.past.push(old); lastChange = Date.now(); if (c.past.length > 40) c.past.shift() }
  }
  // Steps the room rules back. People already let in stay in.
  let undoing = false, lastChange = 0; c.past = []
  c.undo = () => { const b = c.past.pop(); if (!b) return false; queue = queue.then(async () => { undoing = true; try { await change(p => { const inn = p.admitted; for (const k in p) delete p[k]; Object.assign(p, structuredClone(b), {admitted: [...new Set([...b.admitted, ...inn])]}) }) } finally { undoing = false } }).catch(e => console.error(e)); return true }
  c.command = (k, a = {}, to = null) => { if (!isOwner()) return; const d = {k, a, to}; send('cmd', d); if (!to || to.includes(c.self)) on.command(d, null) }
  c.prove = async () => { if (isOwner()) { c.proof = await sign(`duskroom-owner|${code}|${c.self}`); sendAll('own', c.proof); access() } }

  // ---- hearing people
  function hear(p) {
    unhear(p); const ac = audio()
    p.audio = new Audio(); p.audio.autoplay = true; p.audio.srcObject = new MediaStream(p.cam.getAudioTracks()); if (c.sink) p.audio.setSinkId?.(c.sink).catch(() => {})
    p.audio.play().catch(() => on.needClick())
    try { p.src = ac.createMediaStreamSource(p.audio.srcObject); p.an = ac.createAnalyser(); p.an.fftSize = 512; p.buf = new Uint8Array(512); p.src.connect(p.an) } catch {}
    c.mix()
  }
  function unhear(p) { p.fx?.stop(); p.fx = null; p.fxName = null; try { p.src?.disconnect() } catch {} if (p.audio) { p.audio.srcObject = null; p.audio = null } p.an = null; p.level = 0 }
  c.mix = () => {
    const pol = c.policy
    for (const p of c.peers.values()) {
      if (!p.audio) continue
      const quiet = c.deaf || p.muted || p.blocked || !p.linked || !p.st.mic || c.rule(p.uid).mic || pol.solo?.length && !pol.solo.includes(p.uid) && !p.owner
      const duck = pol.priority && pol.priority !== p.uid && [...c.peers.values()].some(q => q.uid === pol.priority && q.level > .08) ? .25 : 1
      const v = quiet ? 0 : clamp(p.vol * duck, 0, 1), name = c.look(p.uid).voice || 'none'
      if (name !== (p.fxName || 'none') && p.src) { p.fx?.stop(); p.fx = null; p.src.connect(p.an); if (name !== 'none') { const g = audio().createGain(); p.fx = voiceFx(audio(), p.src, name); p.src.connect(p.an); p.fx.out.connect(g); g.connect(audio().destination); p.fxGain = g } p.fxName = name }
      p.audio.volume = p.fx ? 0 : v; p.audio.muted = !!p.fx || v === 0; if (p.fx) p.fxGain.gain.value = v
    }
  }
  c.setSink = id => { c.sink = id; store.set('sink', id); for (const p of c.peers.values()) p.audio?.setSinkId?.(id).catch(() => {}) }
  c.levels = () => { for (const p of c.peers.values()) { let l = 0; if (p.an && p.st.mic && !c.rule(p.uid).mic) { p.an.getByteTimeDomainData(p.buf); let s = 0; for (const v of p.buf) s += (v - 128) ** 2; l = Math.min(1, Math.sqrt(s / p.buf.length) / 32) } p.level = Math.max(l, p.level * .72) } }

  // ---- sending
  me.onvideo = (now, old) => { if (now !== old) { room.replaceTrack(old, now).then(tune).catch(() => {}) } on.change() }
  c.update = d => { Object.assign(c.st, d); sendAll('st', c.st); on.change() }
  c.share = async () => {
    const s = await navigator.mediaDevices.getDisplayMedia({video: {frameRate: {ideal: 30}}, audio: true}); const v = s.getVideoTracks()[0]; v.contentHint = 'detail'
    if (c.screen) c.unshare(); c.screen = s; v.onended = () => c.unshare(); c.update({share: true})
    const to = c.all().map(p => p.id); if (to.length) await room.addStream(s, {target: to, metadata: {type: 'screen'}}); tune()
  }
  c.unshare = () => { if (!c.screen) return; const s = c.screen; c.screen = null; try { room.removeStream(s) } catch {} s.getTracks().forEach(t => t.stop()); c.update({share: false}) }
  // Everyone gets their own copy of your video, so the more people, the smaller each copy.
  function tune() {
    if (c.dead) return; const n = c.all().length, low = c.policy.quality === 'low' || store.get('lowdata', false)
    const [rate, scale] = low ? [150e3, 3] : n <= 1 ? [2.2e6, 1] : n <= 3 ? [1.1e6, 1] : n <= 5 ? [6e5, 1.5] : n <= 9 ? [3e5, 2] : [1.3e5, 4], scr = c.screen?.getVideoTracks()[0]
    for (const [id, info] of Object.entries(room.getPeers())) for (const s of info.connection?.getSenders?.() || []) {
      if (s.track?.kind !== 'video') continue
      const q = s.getParameters(); if (!q.encodings?.length) continue
      const e = q.encodings[0], isS = s.track === scr; e.maxBitrate = isS ? (low ? 6e5 : 2.5e6) : rate; e.scaleResolutionDownBy = isS ? 1 : scale; e.active = isS || !c.peers.get(id)?.st.saver
      s.setParameters(q).catch(() => {})
    }
  }
  c.tune = tune
  c.stats = async () => {
    for (const [id, info] of Object.entries(room.getPeers())) {
      const p = c.peers.get(id); if (!p || !info.connection) continue
      try { let lost = 0, got = 0; (await info.connection.getStats()).forEach(r => { if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded' && r.currentRoundTripTime != null) p.rtt = Math.round(r.currentRoundTripTime * 1000); if (r.type === 'inbound-rtp') { lost += r.packetsLost || 0; got += r.packetsReceived || 0 } })
        const dl = lost - (p.l0 || 0), dg = got - (p.g0 || 0); p.l0 = lost; p.g0 = got; p.loss = dg + dl > 0 ? clamp(dl / (dg + dl), 0, 1) : 0
        p.net = p.loss > .08 || p.rtt > 450 ? 1 : p.loss > .02 || p.rtt > 220 ? 2 : 3 } catch {}
    }
  }
  c.leave = async () => { if (c.dead) return; if (c.screen) c.unshare(); c.dead = true; me.onvideo = null; for (const p of c.peers.values()) unhear(p); c.peers.clear(); await room.leave().catch(() => {}) }
  c.ready = room.getSelf().then(async s => { c.self = s.peerId; c.uid = s.userId; const m = store.get('rules.' + code, null); if (m) await takePolicy(m, true); if (isOwner()) c.proof = await sign(`duskroom-owner|${code}|${c.self}`); access() })
  return c
}
