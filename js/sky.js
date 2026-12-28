// The sky behind the call. It follows the clock on your device: dawn, day, dusk and night, with weather if you like.
import {el, hash} from '#util'
export const WEATHER = {clear: 'Clear', rain: 'Rain', snow: 'Snow', fog: 'Fog', surprise: 'Surprise me'}
// hour, top, middle, horizon
const KEYS = [[0, '#0a1420', '#122437', '#1f3a4c'], [4.5, '#0d1a2a', '#1c3247', '#3c4f5e'], [6, '#27435c', '#7d6b7c', '#e8a07a'], [7.5, '#4c86a6', '#93b8c2', '#f3d9b0'], [12, '#3f86b0', '#7fb4c9', '#cfe3e2'], [16, '#4683a5', '#8fb3bd', '#e6d8b8'], [18, '#2c4a63', '#a8705f', '#f0a96b'], [19.3, '#1a3042', '#5b4a5c', '#c0705a'], [21, '#0d1a29', '#1a3145', '#2f4656'], [24, '#0a1420', '#122437', '#1f3a4c']]
const mix = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')
export function skyAt(h) { const i = KEYS.findIndex(k => k[0] > h), b = KEYS[i < 0 ? KEYS.length - 1 : i], a = KEYS[(i < 0 ? KEYS.length : i) - 1], k = (h - a[0]) / (b[0] - a[0] || 1); return [1, 2, 3].map(j => mix(a[j], b[j], k)) }
const skyline = () => { let x = 0, d = '', w = ''; for (let i = 0; x < 1600; i++) { const r = hash('b' + i), bw = 46 + r % 70, bh = 92 + (r >> 6) % 128; d += `M${x} 260V${260 - bh}h${bw}V260z`; for (let a = 10; a < bw - 12; a += 17) for (let b = 12; b < bh - 12; b += 20) if (hash(`${i},${a},${b}`) % 5 < 2) w += `M${x + a} ${260 - bh + b}h7v9h-7z`; x += bw + (r % 3 ? 0 : 14) } return `<svg viewBox="0 0 1600 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path class="sb" d="${d}"/><path class="sw2" d="${w}"/></svg>` }
export function makeSky(root) {
  const orb = el('i.orb'), stars = el('i.stars'), fall = el('i.fall'), town = el('div.town'), n = el('div.sky', {hidden: true, 'aria-hidden': 'true'}, stars, orb, town, fall); town.innerHTML = skyline(); root.prepend(n)
  let on = false, weather = 'clear'
  function paint(d = new Date()) {
    n.hidden = !on; root.classList.toggle('skyon', on); if (!on) return
    const h = d.getHours() + d.getMinutes() / 60, day = h >= 6 && h < 19, w = weather === 'surprise' ? ['clear', 'clear', 'rain', 'clear', 'snow', 'fog'][hash(d.toDateString() + d.getHours()) % 6] : weather
    let c = skyAt(h); if (w !== 'clear') c = c.map(k => mix(k, day ? '#7e8f97' : '#1c2a35', .55)); n.style.background = `linear-gradient(${c[0]},${c[1]} 55%,${c[2]})`
    const k = day ? (h - 6) / 13 : ((h < 6 ? h + 24 : h) - 19) / 11; orb.className = 'orb ' + (day ? 'sun' : 'moon'); orb.style.left = 6 + k * 84 + '%'; orb.style.top = 62 - Math.sin(k * Math.PI) * 54 + '%'; orb.hidden = w !== 'clear'
    stars.style.opacity = w === 'clear' ? h < 5 || h > 20.5 ? 1 : h < 6.3 || h > 19 ? .4 : 0 : 0; town.style.setProperty('--lit', day && h > 7 && h < 17.5 ? .12 : .9); fall.className = 'fall ' + w
  }
  const t = setInterval(paint, 60000); return {set(o, w) { on = !!o; weather = Object.hasOwn(WEATHER, w) ? w : 'clear'; paint() }, paint, remove: () => clearInterval(t)}
}
