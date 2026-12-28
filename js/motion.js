// How one screen turns into the next. Everything here steps aside for people who asked their device for less motion.
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const wait = ms => new Promise(r => setTimeout(r, ms))

// Swaps the page with a view transition. Things sharing a view-transition-name (your own window) travel between the two screens.
export async function swap(fn, kind = 'page') {
  if (calm() || document.hidden || !document.startViewTransition) return fn()
  let out; const h = document.documentElement; h.dataset.vt = kind
  const v = document.startViewTransition(async () => { out = await fn() }), done = () => { if (h.dataset.vt === kind) delete h.dataset.vt }
  v.finished.then(done, done); v.ready.catch(() => {}); await v.updateCallbackDone; return out
}

// Starting a call from the front page: a window lights up and you go in through it.
export async function flyIn(hero, fn) {
  const wins = [...hero.querySelectorAll('.win')].filter(w => { const r = w.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight - 20 && r.width })
  if (calm() || document.hidden || !wins.length || !hero.animate || scrollY > innerHeight * .5) return swap(fn)
  const mid = wins.sort((a, b) => far(a) - far(b))[0]; function far(w) { const r = w.getBoundingClientRect(); return Math.hypot(r.left + r.width / 2 - innerWidth * .7, r.top + r.height / 2 - innerHeight * .5) }
  mid.classList.add('lit', 'chosen'); const r = mid.getBoundingClientRect(), b = hero.getBoundingClientRect(), light = document.createElement('div'), h = document.documentElement; light.className = 'light'; document.body.append(light); h.classList.add('flying')
  hero.style.transformOrigin = `${r.left + r.width / 2 - b.left}px ${r.top + r.height / 2 - b.top}px`; hero.style.willChange = 'transform'
  try {
    await wait(140); light.animate([{opacity: 0}, {opacity: 1}], {delay: 330, duration: 330, easing: 'ease-in', fill: 'both'})
    await Promise.race([hero.animate([{transform: 'none'}, {transform: 'scale(9)'}], {duration: 680, easing: 'cubic-bezier(.65,0,.9,.4)', fill: 'forwards'}).finished, wait(1100)])
    await fn()
  } finally { h.classList.remove('flying'); light.animate([{opacity: 1}, {opacity: 0}], {duration: 520, easing: 'ease-out', fill: 'both'}).finished.then(() => light.remove(), () => light.remove()); setTimeout(() => light.remove(), 900) }
}

// Windows on the front page light up as you scroll down to them.
export function whenSeen(nodes, cls = 'lit') {
  if (!('IntersectionObserver' in window)) return nodes.forEach(n => n.classList.add(cls))
  const o = new IntersectionObserver(l => { for (const e of l) if (e.isIntersecting) { e.target.classList.add(cls); o.unobserve(e.target) } }, {threshold: .35}); nodes.forEach(n => o.observe(n))
}
