import {el, store, toast, $} from '#util'
import {me, devices, openMic, setCam, setMic} from '#media'
import {play, audio} from '#sounds'
import {isOwner, installOwner, removeOwner} from '#key'
import {THEMES} from '#owner'
import {canMini} from '#mini'
import {setTheme} from '#app'
import {micTest} from '#tools'

export const problem = (k, w) => {
  const n = k === 'mic' ? 'microphone' : 'camera'
  if (k === 'backdrop') return 'Backgrounds couldn’t load. Check your connection and try again.'
  return {blocked: `Your browser is blocking the ${n}. Allow it from the icon in the address bar, then try again.`, missing: `No ${n} found. You can still join and listen.`, busy: `Another app is using your ${n}. Close it, then try again.`, lost: `Your ${n} was disconnected.`}[w] || `The ${n} didn’t start. Try again, or pick another one.`
}
export const select = (label, opts, value, onpick) => { const s = el('select', {onchange: () => onpick(s.value)}, opts.map(([v, t]) => el('option', {value: v}, t))); s.value = value; if (s.selectedIndex < 0) s.selectedIndex = 0; return el('label.field', {}, el('span', {}, label), s) }
export const toggle = (label, on, f) => { const i = el('input', {type: 'checkbox', checked: on, onchange: () => f(i.checked)}); return el('label.switch', {}, el('span', {}, label), i) }
export async function devicePick(done, sink) {
  const d = await devices(), of = k => d.filter(x => x.kind === k && x.deviceId).map((x, i) => [x.deviceId, x.label || `${{audioinput: 'Microphone', videoinput: 'Camera', audiooutput: 'Speaker'}[k]} ${i + 1}`]), out = []
  const mics = of('audioinput'), cams = of('videoinput'), spk = of('audiooutput')
  if (mics.length) out.push(select('Microphone', mics, me.micId, async v => { me.micId = v; store.set('micId', v); await openMic(); setMic(me.mic); done?.() }))
  if (cams.length) out.push(select('Camera', cams, me.camId, async v => { me.camId = v; store.set('camId', v); if (me.cam) await setCam(true); done?.() }))
  if (sink && spk.length && 'setSinkId' in HTMLMediaElement.prototype) out.push(select('Speaker', spk, store.get('sink', ''), sink))
  return out
}
const SHAPES = {soft: 'Soft', square: 'Square', arch: 'Arched', round: 'Round'}, cap = t => t[0].toUpperCase() + t.slice(1)
export async function openSettings(call, hooks = {}, start = 'look') {
  if ($('dialog.settings')) return
  const d = el('dialog.settings', {onclose: () => setTimeout(() => d.remove(), 260), onclick: e => { if (e.target === d) d.close() }}), own = el('div'), page = el('div.spage'), tabs = el('div.stabs', {role: 'tablist'})
  const key = el('textarea', {rows: 2, placeholder: 'Paste your owner key', spellcheck: false, 'aria-label': 'Owner key'})
  const tryKey = async t => { if (await installOwner(t)) { toast('Owner key works on this device', {ic: 'crown'}); hooks.owner?.(); paintOwn() } else toast('That isn’t the owner key for this site', {kind: 'bad'}) }
  const file = el('input', {type: 'file', accept: '.txt', hidden: true, onchange: async () => file.files[0] && tryKey(await file.files[0].text())})
  const paintOwn = () => own.replaceChildren(...(isOwner() ? [el('p', {}, 'Owner key is active on this device.'), el('button', {onclick: async () => { await removeOwner(); hooks.ownerOut?.(); paintOwn() }}, 'Remove key')] : [el('p', {}, 'For the person who runs this site. Your key stays on this device.'), key, el('div.row', {}, el('button', {onclick: () => tryKey(key.value)}, 'Use key'), el('button', {onclick: () => file.click()}, 'Choose key file'), file)]))
  paintOwn()
  const redo = () => hooks.theme ? hooks.theme() : setTheme()
  const P = {
    async look() {
      const themes = el('div.themes'), shapes = el('div.shapes'), acc = el('input', {type: 'color', value: store.get('accent', '') || '#ffc46b', 'aria-label': 'Your own accent colour', oninput: () => { store.set('accent', acc.value); redo(); paint() }})
      const paint = () => {
        themes.replaceChildren(...THEMES.map(t => el('button.theme' + (store.get('theme', 'dusk') === t ? '.on' : ''), {'data-theme': t, 'aria-pressed': String(store.get('theme', 'dusk') === t), onclick: () => { store.set('theme', t); redo(); paint() }}, el('span.tsky', {}, el('i'), el('i'), el('i')), el('span', {}, cap(t)))))
        shapes.replaceChildren(...Object.entries(SHAPES).map(([k, t]) => el('button.shape.s-' + k + (store.get('shape', 'soft') === k ? '.on' : ''), {'aria-pressed': String(store.get('shape', 'soft') === k), onclick: () => { store.set('shape', k); redo(); paint() }}, el('i'), t))); clear.hidden = !store.get('accent', '')
      }, clear = el('button.link', {onclick: () => { store.del('accent'); redo(); paint() }}, 'Use the theme’s own'); paint()
      return [el('section', {}, el('h3', {}, 'Colours'), themes), el('section', {}, el('div.pcolor', {}, el('label', {}, acc, el('span', {}, 'Your own accent colour')), clear)), el('section', {}, el('h3', {}, 'Window shape'), shapes)]
    },
    async sound() { const test = el('button', {icon: 'mic', onclick: () => micTest(test, call?.sink)}, 'Test my mic'); return [el('section', {}, await devicePick(null, call ? v => call.setSink(v) : null), el('div.row', {}, test, el('button', {icon: 'volume-2', onclick: () => { audio(); play('ding') }}, 'Test speaker'))), el('section', {},
      toggle('Reduce background noise', me.noise, async v => { me.noise = v; store.set('noise', v); if (call) { await openMic(); setMic(me.mic) } }), toggle('HD camera', me.hd, async v => { me.hd = v; store.set('hd', v); if (call && me.cam) await setCam(true) }), toggle('Mirror my own video', me.mirror, v => { me.mirror = v; store.set('mirror', v); hooks.change?.() }), toggle('Use less data', store.get('lowdata', false), v => { store.set('lowdata', v); call?.tune() }), call ? toggle('Audio only (don’t receive cameras)', call.st.saver, v => call.update({saver: v})) : null)] },
    async call() { return [el('section', {}, toggle('Hide the controls when I stop moving', store.get('hide', false), v => store.set('hide', v)), canMini ? toggle('Mini view when I switch tabs', store.get('mini', true), v => { store.set('mini', v); hooks.mini?.(v) }) : null, toggle('Tell me when I talk while muted', store.get('mutedTip', true), v => store.set('mutedTip', v)), toggle('Read new messages out loud', store.get('readout', false), v => store.set('readout', v)), el('label.field', {}, el('span', {}, 'Language you speak, for captions'), Object.assign(el('select', {onchange: e => store.set('capLang', e.target.value)}, [['', 'Same as my browser'], ['ar', 'العربية'], ['zh-CN', '中文'], ['nl-NL', 'Nederlands'], ['en-GB', 'English (UK)'], ['en-US', 'English (US)'], ['fr-FR', 'Français'], ['de-DE', 'Deutsch'], ['hi-IN', 'हिन्दी'], ['it-IT', 'Italiano'], ['ja-JP', '日本語'], ['ko-KR', '한국어'], ['pl-PL', 'Polski'], ['pt-BR', 'Português'], ['ru-RU', 'Русский'], ['es-ES', 'Español'], ['tr-TR', 'Türkçe'], ['uk-UA', 'Українська'], ['ur-PK', 'اردو']].map(([v, t]) => el('option', {value: v}, t))), {value: store.get('capLang', '')})), select('Caption size', [['1', 'Normal'], ['1.35', 'Large'], ['1.8', 'Very large']], String(store.get('capSize', 1)), v => { store.set('capSize', +v); document.documentElement.style.setProperty('--cap', v) }), toggle('Join and chat sounds', store.get('sfx', true), v => store.set('sfx', v)))] },
    async owner() { return [el('section', {}, own)] }
  }
  const go = async k => { [...tabs.children].forEach(b => { const on = b.dataset.t === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)) }); const n = await P[k](); page.replaceChildren(...n); page.scrollTop = 0; if (!matchMedia('(prefers-reduced-motion: reduce)').matches) page.animate([{opacity: 0, transform: 'translateY(8px)'}, {opacity: 1, transform: 'none'}], {duration: 240, easing: 'cubic-bezier(.22,1,.36,1)'}) }
  tabs.append(...[['look', 'palette', 'Look'], ['sound', 'mic', 'Sound and video'], ['call', 'sliders-horizontal', 'In a call'], ['owner', 'crown', 'Site owner']].map(([k, ic, t]) => el('button', {role: 'tab', 'data-t': k, icon: ic, onclick: () => go(k)}, el('span', {}, t))))
  d.append(el('div.dlg-head', {}, el('h2', {}, 'Settings'), el('button.quiet', {icon: 'x', 'aria-label': 'Close', onclick: () => d.close()})), el('div.sbox', {}, tabs, page))
  document.body.append(d); await go(start); d.tabIndex = -1; d.showModal(); d.focus()
}
