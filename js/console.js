// The owner panel. Only appears on a device that holds the owner key.
import {el, iconEl, clamp, store, $} from '#util'
import {makeOwner, COMMANDS, GROUPS} from '#owner'
export function makeConsole({c, ui}) {
  const chosen = new Set(); let group = 'People', favs = new Set(store.get('favs', [])), hist = store.get('hist', []), hi = -1, sel = 0, armed = null
  const logBox = el('div.olog', {role: 'log'}), inp = el('input', {placeholder: 'Type / or a command', spellcheck: false, autocomplete: 'off', autocapitalize: 'none', 'aria-label': 'Owner command'}), hints = el('div.ohints', {hidden: true}), who = el('div.owho'), info = el('p.oinfo', {hidden: true}), tabs = el('div.otabs', {role: 'tablist'}), grid = el('div.ogrid')
  const o = makeOwner({c, ui, refresh: () => paintGrid(), log(l, out, ok) { logBox.append(el('p' + (ok ? '' : '.bad'), {}, el('b', {}, '/' + l.replace(/@([\w-]{16,})/g, (m, id) => '@' + (o.everyone().find(p => p.id === id)?.name || 'someone'))), out ? el('span', {}, out) : null)); while (logBox.children.length > 60) logBox.firstChild.remove(); logBox.scrollTop = 1e9 }})
  const head = el('div.ohead', {}, iconEl('crown', 18), el('b', {}, 'Owner panel'), el('button.quiet', {icon: 'undo-2', title: 'Undo your last change', 'aria-label': 'Undo your last change', onclick: () => o.run('undo')}), el('button.quiet', {icon: 'x', 'aria-label': 'Close owner panel', onclick: () => toggle(false)}))
  const node = el('section.owner', {hidden: true, 'aria-label': 'Owner panel'}, head, who, info, tabs, grid, logBox, el('form.oline', {onsubmit: e => { e.preventDefault(); submit() }}, hints, inp, el('button.send', {icon: 'send', 'aria-label': 'Run'})))
  // drag by the header
  head.onpointerdown = e => { if (e.target.closest('button') || innerWidth < 700) return; const r = node.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top; head.setPointerCapture(e.pointerId); head.onpointermove = m => { node.style.left = clamp(m.clientX - dx, 0, innerWidth - 120) + 'px'; node.style.top = clamp(m.clientY - dy, 0, innerHeight - 60) + 'px'; node.style.bottom = 'auto'; node.style.right = 'auto'; dock(false) }; head.onpointerup = () => head.onpointermove = null }
  // What's going on with the person you picked, including limits you set earlier.
  const LIMITS = {mic: 'mic locked', cam: 'camera locked', chat: 'chat off', share: 'can’t share', ssound: 'screen muted'}
  const about = all => { const u = chosen.size === 1 && all.find(p => chosen.has(p.id)), s = u && (u.p ? u.p.st : c.st), r = u ? Object.keys(c.rule(u.uid)).map(k => LIMITS[k]).filter(Boolean) : []; info.hidden = !u; if (u) info.textContent = [`mic ${s.mic ? 'on' : 'off'}`, `camera ${s.cam ? 'on' : 'off'}`, s.share && 'sharing', s.hand && 'hand up', u.p?.rtt != null && `${u.p.rtt} ms`, ...r].filter(Boolean).join(', ') }
  // Same name twice, or a name like “all”: use the exact person instead.
  const token = id => { const all = o.everyone(), p = all.find(q => q.id === id), n = p.name.toLowerCase().replace(/\s+/g, ''); return /["\s]*"/.test(p.name) || !n || ['all', 'everyone', 'others', 'me', 'random', 'muted', 'hands'].includes(n) || all.filter(q => q.name.toLowerCase().replace(/\s+/g, '') === n).length > 1 ? '@' + id : p.name.includes(' ') ? `@"${p.name}"` : '@' + p.name }
  const people = () => { const all = o.everyone(); about(all); for (const id of chosen) if (!all.some(p => p.id === id)) chosen.delete(id); const sig = JSON.stringify([all.map(p => [p.id, p.name]), [...chosen]]); if (who.sig === sig) return; who.sig = sig
    who.replaceChildren(el('button' + (all.length > 1 && chosen.size === all.length ? '.on' : ''), {onclick: () => { chosen.size === all.length ? chosen.clear() : all.forEach(p => chosen.add(p.id)); people() }}, 'All'), ...all.map(p => el('button' + (chosen.has(p.id) ? '.on' : ''), {'aria-pressed': String(chosen.has(p.id)), onclick: () => { chosen.has(p.id) ? chosen.delete(p.id) : chosen.add(p.id); people() }}, p.me ? 'You' : p.name))) }
  const at = () => [...chosen].map(id => '@' + id).join(' ')
  const needsText = m => m.use.replace(/\[[^\]]*\]/g, '').replace(/@who/g, '').trim()
  function click(m, b) {
    if (m.who && !chosen.size) { who.classList.remove('nudge'); void who.offsetWidth; who.classList.add('nudge'); return note('Pick someone at the top first') }
    if (needsText(m)) { inp.value = `/${m.n} ` + (m.use.includes('@who') && chosen.size ? [...chosen].map(token).join(' ') + ' ' : ''); inp.focus(); return suggest() }
    if (m.sure && armed !== m) { armed = m; b.classList.add('sure'); b.textContent = 'Click again to confirm'; setTimeout(() => { if (armed === m) { armed = null; paintGrid() } }, 3000); return }
    armed = null; o.run(m.n + (m.use.includes('@who') && chosen.size ? ' ' + at() : '')); if (m.sure) paintGrid()
  }
  const note = t => { logBox.append(el('p.bad', {}, el('span', {}, t))); logBox.scrollTop = 1e9 }
  function paintGrid() {
    tabs.replaceChildren(...['★', ...GROUPS, 'Macros'].map(g => el('button' + (g === group ? '.on' : ''), {role: 'tab', 'aria-selected': String(g === group), title: g === '★' ? 'Favourites' : '', 'aria-label': g === '★' ? 'Favourites' : g, onclick: () => { group = g; paintGrid(); grid.scrollTop = 0 }}, g)))
    grid.replaceChildren(...(group === 'Macros' ? [...Object.entries(o.macros).map(([k, v]) => el('button', {title: v, onclick: () => o.run('run ' + k)}, k)), el('button.add', {onclick: () => { inp.value = '/macro name = '; inp.focus() }}, 'New macro')] : [...COMMANDS.filter(m => group === '★' ? favs.has(m.n) : m.g === group).map(m => { const b = el('button' + (favs.has(m.n) ? '.fav' : ''), {title: m.d + (m.use ? `\n/${m.n} ${m.use}` : '') + `\nRight-click to ${favs.has(m.n) ? 'remove from' : 'add to'} favourites`, onclick: () => click(m, b), oncontextmenu: e => { e.preventDefault(); favs.has(m.n) ? favs.delete(m.n) : favs.add(m.n); store.set('favs', [...favs]); paintGrid() }}, m.n); return b }), group === '★' && !favs.size ? el('p.hint.wide', {}, 'Right-click any command in the other tabs to keep it here. On a phone, press and hold.') : ''].filter(Boolean)))
  }
  function options() {
    const v = inp.value.replace(/^\//, ''), sp = v.indexOf(' ')
    if (sp < 0) { const q = v.toLowerCase(); if (!inp.value) return []; return [...COMMANDS.filter(m => m.n.startsWith(q)), ...COMMANDS.filter(m => !m.n.startsWith(q) && (m.al.some(a => a.startsWith(q)) || q.length > 1 && (m.n.includes(q) || m.d.toLowerCase().includes(q))))].slice(0, 8).map(m => ({t: `/${m.n} ${m.use}`, d: m.d, v: `/${m.n}${m.use ? ' ' : ''}`})) }
    const m = o.find(v.slice(0, sp).toLowerCase()), last = v.split(' ').pop(), base = inp.value.slice(0, inp.value.length - last.length); if (!m) return []
    if (last[0] === '@') return [...o.everyone().map(p => p.name), 'all', 'others', 'me', 'random', 'muted', 'hands'].filter(n => n.toLowerCase().startsWith(last.slice(1).toLowerCase())).slice(0, 8).map(n => ({t: '@' + n, d: '', v: base + (n.includes(' ') ? `@"${n}"` : '@' + n) + ' '}))
    const opts = typeof m.opts === 'function' ? m.opts() : m.opts; if (opts && !/@\S*$/.test(v)) return opts.filter(n => n.startsWith(last.toLowerCase()) && n !== last).slice(0, 10).map(n => ({t: n, d: '', v: base + n}))
    if (m.who && !v.includes('@')) return [{t: `/${m.n} ${m.use}`, d: 'Type @ to pick someone', v: inp.value + '@'}]
    return []
  }
  function suggest() { const l = options(); sel = clamp(sel, 0, Math.max(0, l.length - 1)); hints.hidden = !l.length || document.activeElement !== inp; hints.replaceChildren(...l.map((h, i) => el('button' + (i === sel ? '.on' : ''), {type: 'button', onpointerdown: e => { e.preventDefault(); inp.value = h.v; sel = 0; suggest() }}, el('b', {}, h.t), h.d ? el('span', {}, h.d) : null))); return l }
  function submit() { const v = inp.value.trim(); if (!v) return; hist = [v, ...hist.filter(h => h !== v)].slice(0, 40); store.set('hist', hist); hi = -1; inp.value = ''; sel = 0; suggest(); const m = o.find(v.replace(/^\//, '').split(' ')[0].toLowerCase()); o.run(m?.who && !v.includes('@') && chosen.size ? v.replace(/^(\S+)/, `$1 ${at()}`) : v) }
  inp.addEventListener('input', () => { sel = 0; suggest() }); inp.addEventListener('focus', suggest); inp.addEventListener('blur', () => hints.hidden = true)
  inp.addEventListener('keydown', e => {
    const l = hints.hidden ? [] : options()
    if (e.key === 'Tab' && l.length) { e.preventDefault(); inp.value = l[sel].v; sel = 0; suggest() }
    else if (e.key === 'ArrowDown' && l.length) { e.preventDefault(); sel = (sel + 1) % l.length; suggest() }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (l.length && inp.value) { sel = (sel - 1 + l.length) % l.length; suggest() } else if (hist.length) { hi = (hi + 1) % hist.length; inp.value = hist[hi]; hints.hidden = true } }
    else if (e.key === 'Escape') { inp.value = ''; inp.blur() }
  })
  const dock = on => $('.call')?.classList.toggle('docked', on)
  function toggle(on = node.hidden, focus) { node.hidden = !on; dock(on && !node.style.left); if (on) { who.sig = ''; people(); paintGrid(); if (focus) { inp.focus(); inp.value = '/'; suggest() } } }
  const t = setInterval(() => node.hidden || people(), 1000)
  return {node, toggle, run: l => o.run(l), has: l => { const n = l.slice(1).split(' ')[0].toLowerCase(); return !!o.find(n) || Object.hasOwn(o.macros, n) }, paint: people, target(id) { chosen.clear(); chosen.add(id); toggle(true); people() }, remove() { dock(false); clearInterval(t); o.stop(); node.remove() }}
}
