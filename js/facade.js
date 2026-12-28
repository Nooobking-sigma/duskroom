// The evening street on the front page. Every window is a room; tap one to switch its light.
import {calm} from '#motion'
import {skyline} from '#sky'
const W = 92, H = 118, GX = 34, GY = 46
const S = {
  two: '<g class="lean"><path d="M18 118V88q0-14 14-14t14 14v30z"/><circle cx="32" cy="60" r="10"/></g><g class="lean b"><path d="M52 118V92q0-13 13-13t13 13v26z"/><circle cx="65" cy="66" r="9.5"/></g>',
  one: '<g class="lean"><path d="M24 118V90q0-18 22-18t22 18v28z"/><circle cx="46" cy="55" r="13"/></g>',
  wave: '<path d="M20 118V90q0-17 20-17t20 17v28z"/><circle cx="40" cy="57" r="12"/><path class="arm" d="M58 92q12-8 13-34" stroke-width="8" stroke-linecap="round" fill="none"/>',
  cat: '<path d="M30 118q-6-30 12-36l-2-14 8 6h8l8-6-1 16q14 12 6 34z"/><path class="tail" d="M66 114q18 0 16-24" stroke-width="5" fill="none" stroke-linecap="round"/>',
  plant: '<path d="M34 118l-4-24h32l-4 24zM46 94q-2-26-22-30 2 24 22 30zm0 0q0-34 18-42 6 28-18 42zm0 0q8-18 28-18-6 18-28 18z"/>',
  lamp: '<path d="M30 60l8-24h18l8 24zM45 60h4v50h-4zM34 110h26v8H34z"/>',
  screen: '<path d="M14 118V96h64v22zM22 58h48v32H22z"/><path d="M42 90h8v8h-8z"/>',
  empty: ''
}
const plan = ['plant', 'two', 'empty', 'one', 'lamp', 'cat', 'wave', 'empty', 'two', 'screen', 'one', 'plant', 'empty', 'wave', 'lamp', 'two', 'one', 'cat', 'empty', 'screen']
const lit = [1, 1, 0, 1, 1, 1, 1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1], tone = ['#ffc46b', '#ffd899', '#f9b36a', '#ffe3b0']
const roof = w => `<g class="roof"><path class="wall" d="M70 9v-42h64v42zM62-33l40-22 40 22z"/><path class="wall" d="M${w - 128} 9v-66h5V9zM${w - 146}-42h41v4h-41zM${w - 140}-52h29v4h-29z"/><circle class="beacon" cx="${w - 125.5}" cy="-61" r="4"/><path class="wire" d="M134-26Q${(w + 6) / 2} 8 ${w - 126}-40"/>${[...Array(9)].map((_, i) => { const t = (i + 1) / 10, x0 = 134, x2 = w - 126, x1 = (w + 6) / 2, q = (a, b, c) => (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c; return `<circle class="bulb" style="--i:${i}" cx="${q(x0, x1, x2).toFixed(1)}" cy="${(q(-26, 8, -40) + 6).toFixed(1)}" r="4.2"/>` }).join('')}</g>`
export function facade() {
  const cols = 5, rows = 6, w = cols * (W + GX) + GX, h = rows * (H + GY) + 60; let out = ''
  for (let i = 0; i < cols * rows; i++) {
    const x = GX + (i % cols) * (W + GX), y = 58 + Math.floor(i / cols) * (H + GY), who = S[plan[(i + (i >= 20 ? 6 : 0)) % 20]]
    out += `<g class="win" data-lit="${lit[i % 20]}" transform="translate(${x} ${y})" style="--t:${tone[i % 4]}"><path class="glass" d="M0 ${H}V${i < cols ? 40 : 0}${i < cols ? `a46 40 0 0 1 ${W} 0` : `h${W}`}V${H}z"/>${who ? '' : `<g class="eyes" style="--i:${i}"><ellipse cx="38" cy="78" rx="3.6" ry="5"/><ellipse cx="54" cy="78" rx="3.6" ry="5"/></g>`}<g class="who" style="--i:${i}">${who}</g><path class="bars" d="M${W / 2} 0V${H}M0 ${i < cols ? 44 : 38}H${W}"/><rect class="ledge" x="-9" y="${H}" width="${W + 18}" height="13" rx="2"/></g>`
  }
  const t = document.createElement('div'); t.className = 'facade'; t.setAttribute('aria-hidden', 'true')
  t.innerHTML = `<svg viewBox="-26 -66 ${w + 52} ${h + 66}" preserveAspectRatio="xMidYMin meet">${roof(w)}<rect class="wall" x="0" y="22" width="${w}" height="${h + 900}"/><rect class="cornice" x="-18" y="8" width="${w + 36}" height="18" rx="3"/><rect class="cornice2" x="-6" y="26" width="${w + 12}" height="7"/>${out}</svg>`
  const wins = [...t.querySelectorAll('.win')], still = calm()
  // People come home: the lights go on one after another.
  wins.filter(n => n.dataset.lit === '1').sort(() => Math.random() - .5).forEach((n, i) => still ? n.classList.add('lit') : setTimeout(() => n.classList.add('lit'), 120 + i * 65))
  t.addEventListener('click', e => e.target.closest('.win')?.classList.toggle('lit'))
  const timer = !still && setInterval(() => { if (!t.isConnected) return clearInterval(timer); if (!document.hidden) wins[Math.random() * wins.length | 0].classList.toggle('lit') }, 4200)
  return t
}

// Moon, stars, clouds and two rows of far-off buildings. They shift a little as the pointer moves, the near ones more than the far ones.
const cloud = (c, d) => `<svg class="cloud ${c}" viewBox="0 0 300 70"><path d="${d}"/></svg>`
export function scenery(hero) {
  const n = document.createElement('div'); n.className = 'scenery'; n.setAttribute('aria-hidden', 'true')
  n.innerHTML = `<i class="hstars"></i><i class="hmoon"></i>${cloud('c1', 'M20 60a18 18 0 0 1 8-34 34 34 0 0 1 62-8 26 26 0 0 1 44 12 20 20 0 0 1 36 6 13 13 0 0 1 6 24z')}${cloud('c2', 'M10 62a14 14 0 0 1 10-27 30 30 0 0 1 52-10 40 40 0 0 1 72 4 24 24 0 0 1 42 6 14 14 0 0 1 10 27z')}${cloud('c3', 'M14 58a12 12 0 0 1 6-23 24 24 0 0 1 42-8 22 22 0 0 1 38 6 13 13 0 0 1 10 25z')}<div class="far">${skyline('f')}</div><div class="near">${skyline('n')}</div>`
  if (!calm() && matchMedia('(hover:hover)').matches) {
    let x = 0, y = 0, tx = 0, ty = 0, raf = 0
    const step = () => { x += (tx - x) * .07; y += (ty - y) * .07; hero.style.setProperty('--px', x.toFixed(4)); hero.style.setProperty('--py', y.toFixed(4)); raf = hero.isConnected && Math.abs(tx - x) + Math.abs(ty - y) > .002 ? requestAnimationFrame(step) : 0 }
    hero.addEventListener('pointermove', e => { tx = e.clientX / innerWidth - .5; ty = e.clientY / innerHeight - .5; raf ||= requestAnimationFrame(step) })
  }
  return n
}

// One lit room per floor, for the part of the page under the street.
const man = (x, y, k = 1, c = '') => `<g transform="translate(${x} ${y}) scale(${k})"><g class="lean ${c}"><path d="M-22 60V34q0-20 22-20t22 20v26z"/><circle cy="-3" r="14"/></g></g>`
const ROOMS = {
  roof: `<rect class="rsky" width="440" height="190"/><circle class="rmoon" cx="360" cy="46" r="20"/><path class="rl" d="M0 26Q110 74 220 34T440 30"/>${[30, 75, 120, 165, 215, 265, 310, 400].map((x, i) => `<circle class="bulb" style="--i:${i}" cx="${x}" cy="${[44, 55, 57, 49, 38, 28, 24, 31][i]}" r="4.5"/>`).join('')}<path d="M0 158h440v32H0zM0 134h440v5H0z"/>${[20, 90, 160, 230, 300, 370].map(x => `<path d="M${x} 134h5v26h-5z"/>`).join('')}${man(120, 98)}${man(176, 102, .92, 'b')}${man(300, 100, .96)}`,
  cinema: `<rect class="rdark" width="440" height="190"/><rect class="rscreen" x="110" y="18" width="220" height="104" rx="3"/><path class="rplay" d="M205 48l36 22-36 22z"/>${[60, 125, 190, 255, 320, 385].map((x, i) => `<g class="lean ${i % 2 ? 'b' : ''}"><path d="M${x - 24} 190v-20q0-16 24-16t24 16v20z"/><circle cx="${x}" cy="146" r="14"/></g>`).join('')}`,
  games: `<path d="M150 124h140v10H150zM160 134h10v56h-10zM270 134h10v56h-10z"/>${man(110, 100, 1.45)}${man(330, 100, 1.45, 'b')}<path d="M200 124l4-20h-3v-6h12v6h-3l4 20zM232 124l3-14a7 7 0 1 1 10 0l3 14z"/><path d="M212 0h3v34h-3zM190 54q0-22 24-22t24 22z"/>`,
  study: `<rect class="rboard" x="40" y="22" width="190" height="104" rx="3"/><path class="rdraw" pathLength="1" d="M60 100q18-60 40-24t34-18 30 26 44-40"/><path d="M36 128h198v6H36z"/>${man(262, 98, 1.5, 'b')}<path d="M320 134h100v8H320zM328 142h8v48h-8zM404 142h8v48h-8zM384 134v-44l-22-16 3-4 24 17v47zM344 82l16-20 16 14-20 16z"/>`,
  lounge: `<path d="M84 190v-52q0-14 14-14h8v30h178v-30h8q14 0 14 14v52zM112 116q0-16 16-16h134q16 0 16 16v36H112z"/>${man(160, 90, 1.25)}${man(224, 94, 1.18, 'b')}<path d="M372 78l10-32h26l10 32zM392 78h6v102h-6zM378 180h34v10h-34z"/><path d="M36 190q-6-32 12-38l-2-14 9 6h8l8-6-1 16q14 12 6 36z"/><path class="tail" d="M74 186q18 0 16-24" stroke-width="5" fill="none" stroke-linecap="round"/>`,
  lobby: `<path d="M44 190V62q0-40 44-40t44 40v128h-8V62q0-32-36-32T52 62v128z"/><path class="rdoor" d="M52 190V62q0-32 36-32v160z"/><path d="M280 128h140v10H280zM290 138h120v52H290z"/>${man(350, 74, 1.05, 'b')}${man(190, 98, 1.5)}<path d="M216 116q22-6 26-36" stroke-width="9" fill="none" stroke-linecap="round" class="arm2"/>`
}
export const roomArt = k => { const n = document.createElement('div'); n.className = 'rart r-' + k; n.setAttribute('aria-hidden', 'true'); n.innerHTML = `<svg viewBox="0 0 440 190" preserveAspectRatio="xMidYMax slice"><g class="rin">${ROOMS[k]}</g></svg>`; return n }
