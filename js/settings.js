import {el, store, toast, $} from '#util'
import {me, devices, openMic, setCam, setMic} from '#media'
import {play, audio} from '#sounds'
import {isOwner, installOwner, removeOwner} from '#key'
import {THEMES} from '#owner'
import {canMini} from '#mini'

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
export async function openSettings(call, hooks = {}) {
  $('dialog.settings')?.remove()
  const d = el('dialog.settings', {onclose: () => d.remove(), onclick: e => { if (e.target === d) d.close() }}), own = el('div')
  const key = el('textarea', {rows: 2, placeholder: 'Paste your owner key', spellcheck: false, 'aria-label': 'Owner key'})
  const tryKey = async t => { if (await installOwner(t)) { toast('Owner key works on this device', {ic: 'crown'}); hooks.owner?.(); paintOwn() } else toast('That isn’t the owner key for this site', {kind: 'bad'}) }
  const file = el('input', {type: 'file', accept: '.txt', hidden: true, onchange: async () => file.files[0] && tryKey(await file.files[0].text())})
  const paintOwn = () => own.replaceChildren(...(isOwner() ? [el('p', {}, 'Owner key is active on this device.'), el('button', {onclick: async () => { await removeOwner(); hooks.ownerOut?.(); paintOwn() }}, 'Remove key')] : [key, el('div.row', {}, el('button', {onclick: () => tryKey(key.value)}, 'Use key'), el('button', {onclick: () => file.click()}, 'Choose key file'), file)]))
  paintOwn()
  d.append(el('div.dlg-head', {}, el('h2', {}, 'Settings'), el('button.quiet', {icon: 'x', 'aria-label': 'Close', onclick: () => d.close()})),
    el('div.dlg-body', {},
      call ? el('section', {}, await devicePick(null, v => call.setSink(v)), el('button', {onclick: () => { audio(); play('ding') }}, 'Test speaker')) : null,
      el('section', {},
        toggle('Reduce background noise', me.noise, async v => { me.noise = v; store.set('noise', v); if (call) { await openMic(); setMic(me.mic) } }),
        toggle('HD camera', me.hd, async v => { me.hd = v; store.set('hd', v); if (call && me.cam) await setCam(true) }),
        toggle('Mirror my own video', me.mirror, v => { me.mirror = v; store.set('mirror', v); hooks.change?.() }),
        toggle('Use less data', store.get('lowdata', false), v => { store.set('lowdata', v); call?.tune() }),
        call ? toggle('Audio only (don’t receive cameras)', call.st.saver, v => call.update({saver: v})) : null,
        canMini ? toggle('Mini view when I switch tabs', store.get('mini', true), v => { store.set('mini', v); hooks.mini?.(v) }) : null,
        toggle('Tell me when I talk while muted', store.get('mutedTip', true), v => store.set('mutedTip', v)),
        toggle('Join and chat sounds', store.get('sfx', true), v => store.set('sfx', v)),
        select('Colours', THEMES.map(t => [t, t[0].toUpperCase() + t.slice(1)]), store.get('theme', 'dusk'), v => { store.set('theme', v); hooks.theme ? hooks.theme() : document.documentElement.dataset.theme = v })),
      el('section', {}, el('h3', {}, 'Keyboard'), el('p.keys', {}, [['M', 'mute'], ['V', 'camera'], ['H', 'raise hand'], ['C', 'chat'], ['P', 'people'], ['B', 'whiteboard'], ['F', 'floors'], ['G', 'games'], ['W', 'watch party'], ['L', 'be right back'], ['Hold Space', 'talk while muted']].map(([k, t]) => el('span', {}, el('kbd', {}, k), ' ' + t)))),
      el('details', {}, el('summary', {}, 'Site owner'), own)))
  document.body.append(d); d.showModal()
}
