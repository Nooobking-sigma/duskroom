import {icon} from '#icons'
export const $ = (s, r = document) => r.querySelector(s)
export const $$ = (s, r = document) => [...r.querySelectorAll(s)]

// el('button.big#go', {onclick, title}, child, 'text') . Text is always inserted as text, never as HTML.
export function el(sel, props = {}, ...kids) {
  const [, tag, rest] = sel.match(/^([a-z0-9]*)(.*)$/i)
  const n = document.createElement(tag || 'div')
  for (const m of rest.matchAll(/([.#])([\w-]+)/g)) m[1] === '.' ? n.classList.add(m[2]) : (n.id = m[2])
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue
    if (k === 'icon') n.insertAdjacentHTML('afterbegin', icon(v, props.iconSize || 20))
    else if (k === 'iconSize') continue
    else if (k === 'style') n.style.cssText = v
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v)
    else if (k in n && !['list', 'form', 'type'].includes(k)) n[k] = v
    else n.setAttribute(k, v === true ? '' : v)
  }
  n.append(...kids.flat(9).filter(k => k != null && k !== false))
  return n
}
export const iconEl = (n, s) => { const t = document.createElement('template'); t.innerHTML = icon(n, s); return t.content.firstChild }

export const store = {
  get(k, d) { try { const v = localStorage.getItem('dr.' + k); return v == null ? d : JSON.parse(v) } catch { return d } },
  set(k, v) { try { localStorage.setItem('dr.' + k, JSON.stringify(v)) } catch {} },
  del(k) { try { localStorage.removeItem('dr.' + k) } catch {} }
}
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export const pick = a => a[Math.floor(Math.random() * a.length)]
export const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
export const uid = () => crypto.randomUUID().slice(0, 8)
export const str = (v, n = 200) => typeof v === 'string' ? v.slice(0, n) : ''
export const clock = (t = Date.now()) => new Date(t).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})
export const dur = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}` }
export const size = b => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'
export const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0 }
export const hue = s => [36, 14, 350, 178, 200, 96, 52, 268][hash(s) % 8]
export const initials = n => { const w = n.trim().split(/\s+/).filter(Boolean); return ((w[0] ? [...w[0]][0] : '?') + (w[1] ? [...w[1]][0] : '')).toUpperCase() }
export const download = (blob, name) => { const u = URL.createObjectURL(blob); const a = el('a', {href: u, download: name}); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000) }
export const copy = async t => { try { await navigator.clipboard.writeText(t); return true } catch { const a = el('textarea', {value: t}); document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok } }

export function newCode() {
  const A = 'abcdefghjkmnpqrstuvwxyz', r = crypto.getRandomValues(new Uint32Array(10))
  const s = [...r].map(x => A[x % A.length]).join('')
  return `${s.slice(0, 3)}-${s.slice(3, 7)}-${s.slice(7)}`
}
// Accepts a full link, a code with or without dashes, or a custom name of 6+ characters.
export function readCode(t) {
  t = String(t || '').trim(); const i = t.lastIndexOf('#'); if (i >= 0) t = t.slice(i + 1); t = t.split('?')[0]
  t = t.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')
  if (/^[a-z]{10}$/.test(t)) t = `${t.slice(0, 3)}-${t.slice(3, 7)}-${t.slice(7)}`
  return t.length >= 6 && t.length <= 48 ? t : ''
}

let box
export function toast(text, {ms = 3800, action, run, kind = '', ic} = {}) {
  box ||= document.body.appendChild(el('div#toasts', {role: 'status', 'aria-live': 'polite'}))
  const n = el('div.toast' + (kind ? '.' + kind : ''), {}, ic && iconEl(ic, 18), el('span', {}, text), action && el('button', {onclick: () => { close(); run() }}, action))
  let shut = false; const close = () => { if (shut) return; shut = true; n.classList.add('out'); setTimeout(() => n.remove(), 240) }
  // Flick it to either side to send it away.
  let x0 = null; n.onpointerdown = e => { if (e.target.closest('button')) return; x0 = e.clientX; n.setPointerCapture(e.pointerId); n.style.transition = 'none' }
  n.onpointermove = e => { if (x0 == null) return; const d = e.clientX - x0; n.style.translate = d + 'px 0'; n.style.opacity = Math.max(.2, 1 - Math.abs(d) / 260) }
  n.onpointerup = n.onpointercancel = e => { if (x0 == null) return; const d = e.clientX - x0; x0 = null; n.style.transition = ''; if (Math.abs(d) > 70) n.style.setProperty('--tx', Math.sign(d) * 320 + 'px'); n.style.translate = n.style.opacity = ''; if (Math.abs(d) > 70) close() }
  box.append(n); while (box.children.length > 4) box.firstChild.remove()
  if (ms) setTimeout(close, ms)
  return close
}

// Timer that keeps running when the tab is in the background (needed for effects and recording).
export function ticker(fps, fn) {
  let w, url
  try {
    url = URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${1000 / fps})`], {type: 'text/javascript'}))
    w = new Worker(url); w.onmessage = fn
    return () => { w.terminate(); URL.revokeObjectURL(url) }
  } catch { const t = setInterval(fn, 1000 / fps); return () => clearInterval(t) }
}
