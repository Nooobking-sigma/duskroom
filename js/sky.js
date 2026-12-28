// The sky behind the call. It follows the clock on your device: dawn, day, dusk and night, with weather if you like.
import {el, hash} from '#util'
export const WEATHER = {clear: 'Clear', rain: 'Rain', storm: 'Thunderstorm', snow: 'Snow', fog: 'Fog', aurora: 'Northern lights', fireflies: 'Fireflies', petals: 'Falling petals', surprise: 'Surprise me'}
export const WEATHER_ICONS = {clear: 'sun', rain: 'cloud-rain', storm: 'cloud-lightning', snow: 'snowflake', fog: 'cloud-fog', aurora: 'rainbow', fireflies: 'sparkle', petals: 'flower-2', surprise: 'dices'}
// hour, top, middle, horizon
const KEYS = [[0, '#0a1420', '#122437', '#1f3a4c'], [4.5, '#0d1a2a', '#1c3247', '#3c4f5e'], [6, '#27435c', '#7d6b7c', '#e8a07a'], [7.5, '#4c86a6', '#93b8c2', '#f3d9b0'], [12, '#3f86b0', '#7fb4c9', '#cfe3e2'], [16, '#4683a5', '#8fb3bd', '#e6d8b8'], [18, '#2c4a63', '#a8705f', '#f0a96b'], [19.3, '#1a3042', '#5b4a5c', '#c0705a'], [21, '#0d1a29', '#1a3145', '#2f4656'], [24, '#0a1420', '#122437', '#1f3a4c']]
const mix = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')
export function skyAt(h) { const i = KEYS.findIndex(k => k[0] > h), b = KEYS[i < 0 ? KEYS.length - 1 : i], a = KEYS[(i < 0 ? KEYS.length : i) - 1], k = (h - a[0]) / (b[0] - a[0] || 1); return [1, 2, 3].map(j => mix(a[j], b[j], k)) }
// Seeded, so every visit shows the same town.
export const skyline = (seed = 'b') => { let x = 0, d = '', w = ''; for (let i = 0; x < 1600; i++) { const r = hash(seed + i), bw = 46 + r % 70, bh = 92 + (r >> 6) % 128; d += `M${x} 260V${260 - bh}h${bw}V260z`; if (r % 7 === 0) d += `M${x + bw / 2} ${260 - bh - 22}h3v22h-3z`; for (let a = 10; a < bw - 12; a += 17) for (let b = 12; b < bh - 12; b += 20) if (hash(`${i},${a},${b}`) % 5 < 2) w += `M${x + a} ${260 - bh + b}h7v9h-7z`; x += bw + (r % 3 ? 0 : 14) } return `<svg viewBox="0 0 1600 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><path class="sb" d="${d}"/><path class="sw2" d="${w}"/></svg>` }
const drift = (n, cls) => Array.from({length: n}, (_, i) => { const r = k => hash(cls + i + k) % 1000 / 1000; return el('i', {style: `left:${(r('x') * 100).toFixed(1)}%;top:${(r('y') * 100).toFixed(1)}%;--d:${(6 + r('d') * 8).toFixed(1)}s;--w:-${(r('w') * 14).toFixed(1)}s;--s:${(.6 + r('s') * .8).toFixed(2)};--mx:${(r('m') * 160 - 80).toFixed(0)}px;--my:${(r('n') * 120 - 60).toFixed(0)}px`}) })
export function makeSky(root) {
  const orb = el('i.orb'), stars = el('i.stars'), fall = el('i.fall'), town = el('div.town'), clouds = el('div.clouds', {}, el('i'), el('i'), el('i')), extra = el('div.wx'), meteor = el('i.meteor'), n = el('div.sky', {hidden: true, 'aria-hidden': 'true'}, stars, meteor, orb, clouds, extra, town, fall); town.innerHTML = skyline(); root.prepend(n)
  let on = false, weather = 'clear', shown = ''
  function paint(d = new Date()) {
    n.hidden = !on; root.classList.toggle('skyon', on); if (!on) return
    const h = d.getHours() + d.getMinutes() / 60, day = h >= 6 && h < 19, w = weather === 'surprise' ? ['clear', 'petals', 'rain', 'aurora', 'snow', 'fog', 'fireflies', 'storm'][hash(d.toDateString() + d.getHours()) % 8] : weather, grey = ['rain', 'storm', 'snow', 'fog'].includes(w)
    let c = skyAt(w === 'aurora' ? 23 : w === 'fireflies' && day ? 19.6 : h); if (grey) c = c.map(k => mix(k, day && w !== 'storm' ? '#7e8f97' : '#1c2a35', w === 'storm' ? .75 : .55)); n.style.background = `linear-gradient(${c[0]},${c[1]} 55%,${c[2]})`
    const night = !day || w === 'aurora' || w === 'fireflies', k = day ? (h - 6) / 13 : ((h < 6 ? h + 24 : h) - 19) / 11; orb.className = 'orb ' + (night ? 'moon' : 'sun'); orb.style.left = 6 + k * 84 + '%'; orb.style.top = 62 - Math.sin(k * Math.PI) * 54 + '%'; orb.hidden = grey || w === 'aurora'
    stars.style.opacity = grey ? 0 : night ? h < 5 || h > 20.5 || w === 'aurora' ? 1 : .5 : h < 6.3 ? .4 : 0; meteor.hidden = +stars.style.opacity < .9; clouds.style.opacity = w === 'aurora' || w === 'fireflies' ? 0 : night ? .16 : .75; town.style.setProperty('--lit', night || grey || h < 7 || h > 17.5 ? .9 : .12); fall.className = 'fall ' + (w === 'storm' ? 'rain' : w)
    if (shown !== w) { shown = w; extra.className = 'wx ' + w; extra.replaceChildren(...(w === 'fireflies' ? drift(26, 'f') : w === 'petals' ? drift(22, 'p') : w === 'aurora' ? [el('i'), el('i'), el('i')] : w === 'storm' ? [el('i')] : [])) }
  }
  const t = setInterval(paint, 60000); return {set(o, w) { on = !!o; weather = Object.hasOwn(WEATHER, w) ? w : 'clear'; paint() }, paint, remove: () => clearInterval(t)}
}
