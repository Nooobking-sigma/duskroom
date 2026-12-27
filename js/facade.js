// The building on the front page. Every window is a room; tap one to switch its light.
const W = 92, H = 118, GX = 34, GY = 46
const S = {
  two: '<path d="M18 118V88q0-14 14-14t14 14v30zM52 118V92q0-13 13-13t13 13v26z"/><circle cx="32" cy="60" r="10"/><circle cx="65" cy="66" r="9.5"/>',
  one: '<path d="M24 118V90q0-18 22-18t22 18v28z"/><circle cx="46" cy="55" r="13"/>',
  wave: '<path d="M20 118V90q0-17 20-17t20 17v28z"/><circle cx="40" cy="57" r="12"/><path class="arm" d="M58 88q14-8 14-30" stroke-width="8" stroke-linecap="round" fill="none"/>',
  cat: '<path d="M30 118q-6-30 12-36l-2-14 8 6h8l8-6-1 16q14 12 6 34zM70 112q14-4 10-20" /><path d="M70 114q16-2 13-22" stroke-width="5" fill="none" stroke-linecap="round"/>',
  plant: '<path d="M34 118l-4-24h32l-4 24zM46 94q-2-26-22-30 2 24 22 30zm0 0q0-34 18-42 6 28-18 42zm0 0q8-18 28-18-6 18-28 18z"/>',
  lamp: '<path d="M30 60l8-24h18l8 24zM45 60h4v50h-4zM34 110h26v8H34z"/>',
  screen: '<path d="M14 118V96h64v22zM22 58h48v32H22z"/><path d="M42 90h8v8h-8z"/>',
  empty: ''
}
const plan = ['plant', 'two', 'empty', 'one', 'lamp', 'cat', 'wave', 'empty', 'two', 'screen', 'one', 'plant', 'empty', 'wave', 'lamp', 'two', 'one', 'cat', 'empty', 'screen']
const lit = [1, 1, 0, 1, 1, 1, 1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1], tone = ['#ffc46b', '#ffd899', '#f9b36a', '#ffe3b0']
export function facade() {
  const cols = 5, rows = 6, w = cols * (W + GX) + GX, h = rows * (H + GY) + 60; let out = ''
  for (let i = 0; i < cols * rows; i++) {
    const x = GX + (i % cols) * (W + GX), y = 58 + Math.floor(i / cols) * (H + GY)
    out += `<g class="win${lit[i % 20] ? ' lit' : ''}" transform="translate(${x} ${y})" style="--t:${tone[i % 4]}"><path class="glass" d="M0 ${H}V${i < cols ? 40 : 0}${i < cols ? `a46 40 0 0 1 ${W} 0` : `h${W}`}V${H}z"/><g class="who">${S[plan[(i + (i >= 20 ? 6 : 0)) % 20]]}</g><path class="bars" d="M${W / 2} 0V${H}M0 ${i < cols ? 44 : 38}H${W}"/><rect class="ledge" x="-9" y="${H}" width="${W + 18}" height="13" rx="2"/></g>`
  }
  const t = document.createElement('div'); t.className = 'facade'; t.setAttribute('aria-hidden', 'true')
  t.innerHTML = `<svg viewBox="-26 0 ${w + 52} ${h}" preserveAspectRatio="xMidYMin meet"><rect class="wall" x="0" y="22" width="${w}" height="${h + 900}"/><rect class="cornice" x="-18" y="8" width="${w + 36}" height="18" rx="3"/><rect class="cornice2" x="-6" y="26" width="${w + 12}" height="7"/>${out}</svg>`
  t.addEventListener('click', e => e.target.closest('.win')?.classList.toggle('lit'))
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const timer = !calm && setInterval(() => { if (!t.isConnected) return clearInterval(timer); if (document.hidden) return; const a = t.querySelectorAll('.win'); a[Math.random() * a.length | 0].classList.toggle('lit') }, 4200)
  return t
}
