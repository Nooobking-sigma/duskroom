// The building: six floors, each one its own small call. You always see who is where.
import {el, iconEl, toast, str} from '#util'
import {avatar} from '#profile'
import {play} from '#sounds'

export const FLOORS = ['Lobby', 'Lounge', 'Study', 'Game room', 'Cinema', 'Rooftop']
// x: {c, name(p), prof(p), myName(), myProf(), can(), change(), tell(text)}
export function makeFloors(x) {
  const {c} = x, body = el('div.building'); let sig = '', riding = false
  const label = f => c.policy.floors?.[f] || FLOORS[f], here = () => c.st.floor || 0
  async function go(f, why) {
    if (f === here() || riding || !FLOORS[f]) return; riding = true
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, num = el('b', {}, label(here())), lift = el('div.lift', {'aria-live': 'assertive'}, el('i'), el('i'), el('div.liftsign', {}, iconEl(f > here() ? 'chevron-up' : 'chevron-down', 26), num)); document.querySelector('.stage-wrap')?.append(lift)
    try { await new Promise(r => setTimeout(r, calm ? 50 : 480)); if (c.dead) return; num.textContent = label(f); x.before(f); c.go(f); x.after(f); play('ding'); if (why) toast(why); await new Promise(r => setTimeout(r, calm ? 50 : 260)); lift.classList.add('open'); setTimeout(() => lift.remove(), calm ? 0 : 520) } finally { riding = false; if (c.dead) lift.remove() }
  }
  const visit = f => { if (!x.can()) return; if (c.shut(f)) return knock(f); go(f) }
  const knock = f => { if (!x.can()) return; const t = c.people().filter(p => (p.st.floor || 0) === f); t.forEach(p => c.send('flr', {op: 'knock', f: here()}, p.id)); play('knock'); toast(t.length ? `You knocked on ${label(f)}` : 'Nobody is there') }
  const call = p => { c.send('flr', {op: 'invite', f: here()}, p.id); toast(`You asked ${x.name(p)} to come to ${label(here())}`) }
  const door = on => { if (on) return c.update({door: true}); c.update({door: false}); c.send('flr', {op: 'open'}); c.access() }
  const asked = new Map()
  function receive(d, p) {
    const n = x.name(p), f = d.f | 0, now = Date.now()
    if (['knock', 'invite'].includes(d.op)) { if (now - (asked.get(p.id) || 0) < 2500) return; asked.set(p.id, now) }
    if (d.op === 'knock') { play('knock'); const at = here(); toast(`${n} is knocking from ${label(p.st.floor || 0)}`, {ic: 'door-open', ms: 14000, action: 'Let in', run: () => { if (here() !== at) return; c.ok.add(p.id); c.send('flr', {op: 'ok', id: p.id}); c.send('flr', {op: 'come', f: at}, p.id) }}) }
    else if (d.op === 'come' && FLOORS[f]) { if ((p.st.floor || 0) === f) toast(`${n} opened the door to ${label(f)}`, {ic: 'door-open', ms: 14000, action: 'Go in', run: () => go(f)}) }
    else if (d.op === 'invite' && FLOORS[f] && f !== here()) { play('hand'); toast(`${n} wants you on ${label(f)}`, {ic: 'building-2', ms: 14000, action: 'Go there', run: () => go(f)}) }
    else if (d.op === 'ok' && p.linked) { c.ok.add(str(d.id, 80)); c.access() }
    else if (d.op === 'open' && p.linked && c.st.door) c.update({door: false})
    else if (d.op === 'hall' && p.linked) x.hall(!!d.on, p)
  }
  function paint(force) {
    const all = [{id: 'me', st: c.st, me: true}, ...c.people()], s = JSON.stringify([here(), all.map(p => [p.id, p.st.floor, p.st.door, p.me ? x.myName() : x.name(p)]), c.policy.floors, c.policy.floorLock]); if (!force && s === sig) return; sig = s
    body.replaceChildren(el('div.broof'), ...FLOORS.map((_, f) => {
      const ps = all.filter(p => (p.st.floor || 0) === f), mine = f === here(), shut = c.shut(f), show = ps.slice(0, ps.length > 5 ? 4 : 5)
      return el('div.bfloor' + (mine ? '.mine' : ''), {}, el('div.bname', {}, el('b', {}, label(f)), shut ? el('span.dim', {title: 'The door is closed'}, iconEl('door-closed', 15)) : null, el('span.dim', {}, ps.length ? `${ps.length} here` : 'Empty')),
        el('div.bwins', {}, ...show.map(p => el('button.bwin.lit', {title: p.me ? 'You' : mine ? x.name(p) : `Ask ${x.name(p)} to come to your floor`, 'aria-label': p.me ? 'You' : mine ? x.name(p) : `Ask ${x.name(p)} to come to your floor`, onclick: () => p.me || mine ? null : call(p)}, avatar(p.me ? x.myProf() : x.prof(p), p.me ? x.myName() : x.name(p), p.me ? c.uid : p.uid))), ps.length > 5 ? el('span.bwin.lit', {}, `+${ps.length - 4}`) : null, ...Array.from({length: Math.max(0, 5 - ps.length)}, () => el('span.bwin'))),
        el('div.bgo', {}, mine ? (f ? el('button', {onclick: () => door(!shut)}, shut ? 'Open door' : 'Close door') : el('span.dim', {}, 'You’re here')) : [el('button' + (shut ? '' : '.primary'), {onclick: () => visit(f)}, shut ? 'Knock' : f > here() ? 'Go up' : 'Go down'), !shut && ps.length ? el('button.quiet', {icon: 'bell-ring', title: 'Knock without going', 'aria-label': `Knock on ${label(f)}`, onclick: () => knock(f)}) : null]))
    }).reverse(), el('p.hint', {}, 'People on other floors can’t see or hear you. Tap someone in a window to ask them over. Close the door and people have to knock.'))
  }
  return {body, go, visit, receive, paint, label, call, get shut() { return c.shut(here()) }}
}
