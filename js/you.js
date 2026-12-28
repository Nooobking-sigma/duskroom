// Things that stay on your own device: call history, kept messages, private notes, moments, and your own quick reactions.
import {el, iconEl, store, toast, clock, dur, download, str, clamp} from '#util'
import {sheet} from '#tools'

// ---- calls you were in, for the front page
export function addCall(d) { if (d.ms < 30000) return; const l = store.get('calls', []); l.unshift({...d, who: d.who.slice(0, 8)}); store.set('calls', l.slice(0, 60)) }
const long = ms => { const m = Math.round(ms / 60000); return m < 1 ? 'under a minute' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60 ? m % 60 + ' min' : ''}`.trim() }
export function callHistory(again) {
  const l = store.get('calls', []).filter(q => q && q.code && q.at); if (!l.length) return null
  const from = new Date(); from.setDate(1); from.setHours(0, 0, 0, 0); const m = l.filter(q => q.at >= from), day = t => { const d = new Date(t), n = new Date(), k = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5); return k === 0 ? 'Today' : k === 1 ? 'Yesterday' : d.toLocaleDateString([], {day: 'numeric', month: 'short'}) }
  return el('section.saved.calls', {}, el('div.shead', {}, el('h2', {}, 'Your calls'), el('button', {onclick: () => { store.del('calls'); again() }}, 'Clear')), m.length ? el('p', {}, `This month: ${m.length} ${m.length === 1 ? 'call' : 'calls'}, ${long(m.reduce((a, q) => a + q.ms, 0))}`) : null,
    el('div.clist', {}, l.slice(0, 6).map(q => el('a.crow', {href: '#' + q.code}, el('b', {}, str(q.name, 40) || q.code), el('span', {}, q.who?.length ? `with ${q.who.join(', ')}` : 'on your own'), el('time', {}, `${day(q.at)}, ${clock(q.at)}, ${long(q.ms)}`)))), el('p.hint', {}, 'Only this browser knows about these.'))
}

// ---- messages you kept
export const keepMsg = (m, room) => { const l = store.get('kept', []); if (l.some(q => q.id === m.id)) { store.set('kept', l.filter(q => q.id !== m.id)); return false } l.unshift({id: m.id, n: m.name, t: m.t, x: m.text.slice(0, 1000), r: room}); store.set('kept', l.slice(0, 200)); return true }
export const isKept = id => store.get('kept', []).some(q => q.id === id)

// ---- side panels. x: {c, body, code, said, moments, room()}
export function makeYou(x) {
  const {body, said, moments} = x
  function kept() { const l = store.get('kept', []); body.replaceChildren(...(l.length ? l.map(q => el('div.keep', {}, el('p', {}, el('b', {}, q.n), el('time', {}, new Date(q.t).toLocaleDateString([], {day: 'numeric', month: 'short'}))), el('div', {}, q.x), el('p.dim', {}, q.r, el('button.link', {onclick: () => { store.set('kept', store.get('kept', []).filter(k => k.id !== q.id)); kept() }}, 'Remove')))) : [el('p.hint', {}, 'Point at a message in the chat and press the bookmark. It stays here, on this device, after the call ends.')])) }
  function mynotes() { const k = 'notes.' + x.code, a = el('textarea.pad', {value: store.get(k, ''), maxLength: 20000, placeholder: 'Only you can see this.', 'aria-label': 'Private notes', oninput: () => { a.value ? store.set(k, a.value) : store.del(k) }}); body.replaceChildren(a, el('p.hint', {}, 'Saved in this browser for this room. They’ll be here next time you join.'), el('div.row', {}, el('button', {icon: 'download', onclick: () => a.value.trim() ? download(new Blob([a.value], {type: 'text/plain'}), `notes-${x.code}.txt`) : toast('Your notes are empty')}, 'Save as a file'))); a.focus() }
  // What was said, with the moments you marked in between.
  let seen = -1
  const all = () => [...said.map(s => ({t: s[0], n: s[1], x: s[2]})), ...moments.map(m => ({t: m[0], m, x: m[1]}))].sort((a, b) => a.t - b.t)
  function script(force = true) {
    if (!force && seen === said.length + moments.length) return; seen = said.length + moments.length; const l = all(), old = body.querySelector('.script'), stick = !old || old.scrollHeight - old.scrollTop - old.clientHeight < 60, q = x.cap, list = el('div.script', {}, l.length ? l.map(s => s.m ? el('div.moment', {}, iconEl('flag-triangle-right', 16), el('input', {value: s.x, maxLength: 80, 'aria-label': 'Name this moment', onchange: e => { s.m[1] = e.target.value.trim() || 'Moment' }}), el('time', {}, clock(s.t))) : el('p', {}, el('time', {}, clock(s.t)), el('b', {}, s.n + ' '), s.x)) : el('p.hint', {}, 'Lines show up here when people turn on their captions. You can also mark a moment to find it again in the recap.'))
    if (old) old.replaceWith(list); else body.replaceChildren(list, el('div.row', {}, el('button', {icon: 'flag-triangle-right', onclick: () => { x.mark() }}, 'Mark this moment'), el('button', {icon: 'captions', onclick: q}, 'My captions'), el('button', {icon: 'download', onclick: () => { const t = all(); t.length ? download(new Blob([t.map(s => `[${clock(s.t)}] ${s.m ? '* ' + s.x : s.n + ': ' + s.x}`).join('\n')], {type: 'text/plain'}), `transcript-${x.code}.txt`) : toast('Nothing to save yet') }}, 'Save'))); if (stick) list.scrollTop = 1e9
  }
  return {views: {kept, mynotes, script}, refresh: () => script(false)}
}

// ---- your own row of quick reactions
export const myReacts = base => { const l = store.get('reacts', null); return Array.isArray(l) && l.length === 12 ? l.map((e, i) => str(e, 12) || base[i]) : base }
export function editReacts(base, emoji, done) {
  let l = [...myReacts(base)], at = 0; const row = el('div.reacts'), any = el('input', {placeholder: 'Or paste any emoji', maxLength: 12, 'aria-label': 'Any emoji', oninput: () => { const e = any.value.trim(); if (/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(e)) { set([...new Intl.Segmenter().segment(e)].at(-1).segment); any.value = '' } }})
  const set = e => { l[at] = e; at = (at + 1) % 12; store.set('reacts', l); paint(); done?.() }, paint = () => row.replaceChildren(...l.map((e, i) => el('button' + (i === at ? '.on' : ''), {'aria-label': `Slot ${i + 1}, ${e}`, onclick: () => { at = i; paint() }}, e))); paint()
  sheet('Your quick reactions', '.reactset', el('p.hint', {}, 'Pick a slot, then pick what goes in it. The number keys 1 to 9 send the first nine.'), row, el('div.reacts.many', {}, emoji.map(e => el('button', {'aria-label': 'Use ' + e, onclick: () => set(e)}, e))), any, el('div.row', {}, el('button', {onclick: () => { l = [...base]; store.del('reacts'); at = 0; paint(); done?.() }}, 'Back to the usual ones')))
}

// ---- leaving on time
export function makeCurfew(x) {
  let at = 0, warned = false; const set = m => { at = m ? Date.now() + m * 60000 : 0; warned = m <= 1; x.changed(); if (m) toast(`You’ll leave at ${clock(at)}. There’s a warning a minute before.`, {ic: 'alarm-clock'}) }
  return {set, get at() { return at }, get left() { return at ? Math.max(0, at - Date.now()) : 0 }, tick() { if (!at) return; const l = at - Date.now(); if (l <= 0) { at = 0; return x.leave() } if (l < 60000 && !warned) { warned = true; toast('You asked to leave in a minute', {ic: 'alarm-clock', ms: 30000, action: 'Stay 10 more', run: () => set(11)}) } }}
}
