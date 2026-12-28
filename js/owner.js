// Owner commands. The buttons, the /command box and macros all run through here.
// This file is public, and that is fine: without the owner key, other people's browsers ignore everything it sends.
import {store, pick, shuffle, dur, clock, download, str} from '#util'
import {EFFECTS} from '#fx'
import {SOUND_NAMES, AMBIENCE, VOICES} from '#sounds'

export const THEMES = ['dusk', 'morning', 'midnight', 'forest', 'sea', 'rose', 'arcade', 'paper', 'ember', 'aurora', 'blossom', 'mint']
export const LAYOUTS = ['auto', 'grid', 'speaker', 'sidebar']
export const LOOKS = {flip: 'Upside down', mirror: 'Mirrored', gray: 'Black and white', sepia: 'Old photo', invert: 'Negative', blur: 'Blurred', pixel: 'Pixel grid', hue: 'Colour cycle', bright: 'Overexposed', dark: 'Lights off', spin: 'Spinning', wobble: 'Wobbling', bounce: 'Bouncing', float: 'Floating', shake: 'Shaking', glitch: 'Glitching', zoom: 'Zoomed in', stretch: 'Stretched', squish: 'Squished', round: 'Round window', tilt: 'Tilted', rainbow: 'Rainbow frame', gold: 'Gold frame', fire: 'Fire frame', ice: 'Ice frame', neon: 'Neon frame', tv: 'Old TV lines'}
const COLORS = {red: '#d4574e', orange: '#e58a3c', amber: '#ffc46b', yellow: '#f2d64b', green: '#6fae63', teal: '#4fa9a2', blue: '#5b8fc9', purple: '#9a78c2', pink: '#e08aa6', white: '#f6f0e2', black: '#14191b'}
const color = s => COLORS[s] || (/^#[0-9a-f]{6}$/i.test(s) ? s : null)
export const secs = s => { const m = /^(\d+(?:\.\d+)?)(s|m|h)?$/i.exec(s || ''); return m ? m[1] * {s: 1, m: 60, h: 3600}[(m[2] || 's').toLowerCase()] : null }
const BALL = ['Yes, clearly.', 'No chance.', 'Ask again after snacks.', 'It looks likely.', 'I would not bet on it.', 'Signs point to yes.', 'Only on a Tuesday.', 'Absolutely.', 'Very doubtful.', 'You already know the answer.']

const ASK = ['What’s the best thing you ate this week?', 'What would you do with an extra hour every day?', 'Which game could you play forever?', 'What’s a small thing that annoys you a lot?', 'If you could live anywhere for a year, where?', 'What’s the last thing that made you laugh?', 'Which song is stuck in your head?', 'What did you want to be when you were little?', 'What’s your most useless talent?', 'Morning or night?']
const DARE = ['show the nearest object to your left', 'talk like a robot for one minute', 'do your best animal sound', 'name five countries in five seconds', 'say the alphabet backwards, as far as you can', 'speak only in questions until your next turn', 'give the person who talks next a compliment', 'do your best villain laugh']

export const GROUPS = ['People', 'Room', 'Building', 'Say', 'Chat', 'Look', 'Voice and sound', 'Effects', 'Games', 'Tools']
export const COMMANDS = []
const cmd = (g, use, d, f, o = {}) => { const [n, ...rest] = use.split(' '); const names = n.split('|'); COMMANDS.push({g, n: names[0], al: names.slice(1), use: rest.join(' '), d, f, who: rest.some(r => r.includes('@who')) && !rest.includes('[@who]'), ...o}) }

export function makeOwner(x) {
  const {c, ui} = x, macros = store.get('macros', {party: 'theme arcade; disco on; confetti; sound tada', calm: 'disco off; theme dusk; clearfx; ambience rain', focus: 'muteall; lockchat; lockreact; layout speaker', reset: 'clearlooks; clearfx; unlockall; theme dusk; layout auto; ambience off; disco off; unbanner; untitle; unspotlight; unsolo'}), jobs = new Map(); let jobId = 0
  COMMANDS.length = 0
  const everyone = () => [{id: c.self, uid: c.uid, name: ui.myName(), me: true}, ...c.people().map(p => ({id: p.id, uid: p.uid, name: ui.nameOf(p), p}))]
  const others = () => everyone().filter(t => !t.me)
  const ids = t => t.map(p => p.id), names = t => t.length > 3 ? t.length + ' people' : t.map(p => p.me ? 'you' : p.name).join(', ')
  const rule = (t, k, v) => c.setPolicy(p => t.forEach(u => { (p.restrict[u.uid] ||= {})[k] = v }))
  const look = (t, k, v) => c.setPolicy(p => t.forEach(u => { (p.looks[u.uid] ||= {})[k] = v }))
  const set = (k, v) => c.setPolicy(p => { p[k] = v })
  const need = (v, m) => { if (!v) throw Error(m); return v }
  const onoff = (w, cur) => w === 'on' ? true : w === 'off' ? false : !cur

  // ---- People
  cmd('People', 'mute @who', 'Mute someone. They can unmute themselves', (a, t) => { c.command('force', {what: 'mic'}, ids(t)); return `Muted ${names(t)}` })
  cmd('People', 'muteall', 'Mute everyone except you', () => { c.command('force', {what: 'mic'}, ids(others())); return 'Muted everyone' })
  cmd('People', 'unmute|askmic @who', 'Ask someone to unmute (their mic only opens if they say yes)', (a, t) => { rule(t, 'mic', false); c.command('ask', {what: 'mic'}, ids(t)); return `Asked ${names(t)}` })
  cmd('People', 'askall', 'Ask everyone to unmute', () => { c.command('ask', {what: 'mic'}, ids(others())); return 'Asked everyone' })
  cmd('People', 'muteothers @who', 'Mute everyone except you and the people you pick', (a, t) => { c.command('force', {what: 'mic'}, ids(others().filter(o => !t.some(p => p.id === o.id)))); return `Only ${names(t)} left unmuted` })
  cmd('People', 'lockmic|silence @who', 'Mute someone and keep them muted', (a, t) => { rule(t, 'mic', true); return `${names(t)} can’t unmute` })
  cmd('People', 'unlockmic @who', 'Let someone use their mic again', (a, t) => { rule(t, 'mic', false); return `${names(t)} can unmute` })
  cmd('People', 'camoff @who', 'Turn off someone’s camera', (a, t) => { c.command('force', {what: 'cam'}, ids(t)); return `Camera off for ${names(t)}` })
  cmd('People', 'camoffall', 'Turn off every camera except yours', () => { c.command('force', {what: 'cam'}, ids(others())); return 'All cameras off' })
  cmd('People', 'askcam @who', 'Ask someone to turn on their camera', (a, t) => { rule(t, 'cam', false); c.command('ask', {what: 'cam'}, ids(t)); return `Asked ${names(t)}` })
  cmd('People', 'lockcam @who', 'Keep someone’s camera off', (a, t) => { rule(t, 'cam', true); return `${names(t)} can’t use their camera` })
  cmd('People', 'unlockcam @who', 'Allow their camera again', (a, t) => { rule(t, 'cam', false); return `${names(t)} can use their camera` })
  cmd('People', 'stopshare [@who]', 'Stop screen sharing, for one person or all', (a, t) => { c.command('force', {what: 'share'}, ids(t.length ? t : others())); return 'Stopped sharing' })
  cmd('People', 'noshare @who', 'Block someone from sharing their screen', (a, t) => { rule(t, 'share', true); return `${names(t)} can’t share` })
  cmd('People', 'allowshare @who', 'Let them share again', (a, t) => { rule(t, 'share', false); return `${names(t)} can share` })
  cmd('People', 'mutescreen @who', 'Mute the sound of their shared screen for everyone', (a, t) => { rule(t, 'ssound', true); return `Screen sound off for ${names(t)}` })
  cmd('People', 'unmutescreen @who', 'Let their shared screen be heard again', (a, t) => { rule(t, 'ssound', false); return `Screen sound on for ${names(t)}` })
  cmd('People', 'gag @who', 'Block someone from chat', (a, t) => { rule(t, 'chat', true); return `${names(t)} can’t chat` })
  cmd('People', 'ungag @who', 'Let them chat again', (a, t) => { rule(t, 'chat', false); return `${names(t)} can chat` })
  cmd('People', 'timeout @who [time]', 'No mic, camera or chat for a while. Default 60s', (a, t) => { const s = secs(a[0]) || 60; for (const k of ['mic', 'cam', 'chat']) rule(t, k, true); later(s, () => { for (const k of ['mic', 'cam', 'chat']) rule(t, k, false) }, `end timeout for ${names(t)}`); c.command('toast', {text: `You’re in a timeout for ${dur(s)}`}, ids(t)); return `${names(t)} timed out for ${dur(s)}` })
  cmd('People', 'pardon @who', 'Lift every limit on someone', (a, t) => { c.setPolicy(p => t.forEach(u => delete p.restrict[u.uid])); return `Cleared limits on ${names(t)}` })
  cmd('People', 'pardonall', 'Lift every personal limit in the room', () => { set('restrict', {}); return 'Cleared all limits' })
  cmd('People', 'warn @who [reason]', 'Show someone a warning on their screen', (a, t, r) => { c.command('warn', {text: r || 'Please follow the room rules.'}, ids(t)); return `Warned ${names(t)}` })
  cmd('People', 'kick @who [reason]', 'Remove someone. They can come back', (a, t, r) => { t = t.filter(p => !p.me); c.command('force', {what: 'leave', why: r || ''}, ids(t)); return `Removed ${names(t)}` })
  cmd('People', 'kickall', 'Remove everyone except you', () => { c.command('force', {what: 'leave', why: ''}, ids(others())); return 'Removed everyone' }, {sure: 1})
  cmd('People', 'ban @who [reason]', 'Remove someone and block them from this room', (a, t, r) => { t = t.filter(p => !p.me); c.setPolicy(p => { for (const u of t) if (!p.banned.some(b => b.id === u.uid)) p.banned.push({id: u.uid, name: u.name}); p.admitted = p.admitted.filter(i => !t.some(u => u.uid === i)) }); return `Banned ${names(t)}` })
  cmd('People', 'unban name', 'Unblock someone by name, or “all”', (a, t, r) => { const n = need(r, 'Who? Try /bans').toLowerCase(); c.setPolicy(p => { p.banned = n === 'all' ? [] : p.banned.filter(b => b.name.toLowerCase() !== n) }); return `Unbanned ${r}` })
  cmd('People', 'bans', 'List who is banned here', () => c.policy.banned.map(b => b.name).join(', ') || 'Nobody is banned')
  cmd('People', 'rename @who new name', 'Change the name everyone sees', (a, t, r) => { look(t, 'name', str(need(r, 'Type the new name too'), 32)); return `Renamed to ${r}` })
  cmd('People', 'unname [@who]', 'Give names back', (a, t) => { look(t.length ? t : everyone(), 'name', null); return 'Names restored' })
  cmd('People', 'poke @who', 'Buzz someone who isn’t paying attention', (a, t) => { c.command('poke', {}, ids(t)); return `Poked ${names(t)}` })
  cmd('People', 'lowerhand [@who]', 'Lower one hand, or all of them', (a, t) => { c.command('force', {what: 'hand'}, ids(t.length ? t : everyone())); return 'Hands lowered' })
  cmd('People', 'next', 'Call on the next raised hand and spotlight them', () => { const h = c.all().filter(p => p.st.hand).sort((p, q) => p.st.hand - q.st.hand)[0]; if (!h) return 'No hands are up'; const t = [{id: h.id, uid: h.uid, name: ui.nameOf(h)}]; set('spotlight', h.uid); c.command('force', {what: 'hand'}, [h.id]); c.command('ask', {what: 'mic'}, [h.id]); c.command('toast', {text: `${ui.nameOf(h)} has the floor`}); return `${names(t)} is up` })
  cmd('People', 'rejoin @who', 'Restart someone’s connection when they’re stuck', (a, t) => { c.command('force', {what: 'reload'}, ids(t.filter(p => !p.me))); return `Reconnecting ${names(t)}` })
  cmd('People', 'whois @who', 'Connection and device state of someone', (a, t) => t.map(u => u.p ? `${u.name}: here ${dur((Date.now() - u.p.joined) / 1000)}, mic ${u.p.st.mic ? 'on' : 'off'}, camera ${u.p.st.cam ? 'on' : 'off'}, ${u.p.rtt ?? '?'} ms, ${Math.round((u.p.loss || 0) * 100)}% lost` : 'That’s you').join('\n'))

  // ---- Room
  cmd('Room', 'lock', 'Nobody new can join', () => { c.setPolicy(p => { p.locked = true; p.admitted = [...new Set([...p.admitted, ...everyone().map(u => u.uid)])] }); return 'Room locked' })
  cmd('Room', 'unlock', 'Anyone with the link can join', () => { c.setPolicy(p => { p.locked = p.knock = false; p.maxp = 0 }); return 'Room open' })
  cmd('Room', 'knock [on|off]', 'New people wait until you let them in', a => { const v = onoff(a[0], c.policy.knock); c.setPolicy(p => { p.knock = v; if (v) p.admitted = [...new Set([...p.admitted, ...everyone().map(u => u.uid)])] }); return v ? 'New people now wait for you' : 'Waiting room off' })
  cmd('Room', 'admit [name|all]', 'Let waiting people in', (a, t, r) => { const w = c.waiting().filter(p => !r || r === 'all' || p.st.name.toLowerCase().startsWith(r.toLowerCase())); if (!w.length) return 'Nobody is waiting'; c.setPolicy(p => { p.admitted = [...new Set([...p.admitted, ...w.map(q => q.uid)])] }); return `Let in ${w.map(p => p.st.name).join(', ')}` })
  cmd('Room', 'deny name|all', 'Turn waiting people away', (a, t, r) => { const w = c.waiting().filter(p => r === 'all' || p.st.name.toLowerCase().startsWith(need(r, 'Who?').toLowerCase())); c.setPolicy(p => w.forEach(q => p.banned.push({id: q.uid, name: q.st.name}))); return `Turned away ${w.length}` })
  cmd('Room', 'max number', 'Lock the room once this many people are in. 0 removes the limit', a => { const n = parseInt(a[0]); if (!(n >= 0)) throw Error('Give a number, like /max 6'); set('maxp', n); return n ? `Room locks at ${n} people` : 'No limit' })
  cmd('Room', 'title text', 'Name this call', (a, t, r) => { set('title', str(need(r, 'Type a title'), 60)); return 'Title set' })
  cmd('Room', 'untitle', 'Remove the title', () => { set('title', ''); return 'Title removed' })
  cmd('Room', 'theme name', 'Change the colours for everyone: ' + THEMES.join(', '), a => { need(THEMES.includes(a[0]), 'Themes: ' + THEMES.join(', ')); set('theme', a[0]); return `Theme: ${a[0]}` }, {opts: THEMES})
  cmd('Room', 'accent color', 'Change the highlight colour for everyone', a => { set('accent', a[0] === 'off' ? '' : need(color(a[0]), 'Use a colour name or #rrggbb')); return 'Accent changed' }, {opts: [...Object.keys(COLORS), 'off']})
  cmd('Room', 'layout name', 'Set everyone’s layout: ' + LAYOUTS.join(', '), a => { need(LAYOUTS.includes(a[0]), 'Layouts: ' + LAYOUTS.join(', ')); set('layout', a[0]); return `Layout: ${a[0]}` }, {opts: LAYOUTS})
  cmd('Room', 'spotlight @who', 'Make someone big for everyone', (a, t) => { set('spotlight', t[0].uid); return `Spotlight on ${names([t[0]])}` })
  cmd('Room', 'unspotlight', 'Remove the spotlight', () => { set('spotlight', null); return 'Spotlight off' })
  cmd('Room', 'solo @who', 'Only these people can be heard (you always can)', (a, t) => { set('solo', t.map(u => u.uid)); return `Only ${names(t)} can be heard` })
  cmd('Room', 'unsolo', 'Everyone can be heard again', () => { set('solo', null); return 'Everyone can be heard' })
  cmd('Room', 'priority @who', 'Turn others down while this person talks', (a, t) => { set('priority', t[0].uid); return `${names([t[0]])} has priority` })
  cmd('Room', 'unpriority', 'Remove priority speaker', () => { set('priority', null); return 'Priority off' })
  cmd('Room', 'hide @who', 'Hide someone’s tile for everyone', (a, t) => { look(t, 'hidden', true); return `Hid ${names(t)}` })
  cmd('Room', 'show [@who]', 'Bring hidden tiles back', (a, t) => { look(t.length ? t : everyone(), 'hidden', false); return 'Shown' })
  for (const [k, n, d] of [['chatLock', 'chat', 'chat'], ['shareLock', 'share', 'screen sharing'], ['reactLock', 'react', 'reactions'], ['soundLock', 'sounds', 'the soundboard'], ['boardLock', 'board', 'whiteboard drawing'], ['fileLock', 'files', 'file sending'], ['pollLock', 'polls', 'making polls'], ['handLock', 'hands', 'raising hands'], ['nameLock', 'names', 'changing names'], ['micLock', 'mics', 'unmuting'], ['profLock', 'profiles', 'custom pictures and backgrounds'], ['gameLock', 'games', 'starting games'], ['watchLock', 'watch', 'changing the watch party'], ['floorLock', 'floors', 'changing floors']]) {
    cmd('Room', 'lock' + n, `Turn off ${d} for everyone but you`, () => { set(k, true); if (k === 'micLock') c.command('force', {what: 'mic'}, ids(others())); if (k === 'shareLock') c.command('force', {what: 'share'}, ids(others())); return `Locked ${d}` })
    cmd('Room', 'unlock' + n, `Allow ${d} again`, () => { set(k, false); return `Unlocked ${d}` })
  }
  cmd('Room', 'unlockall', 'Remove every room lock', () => { c.setPolicy(p => { for (const k in p) if (k.endsWith('Lock')) p[k] = false; p.locked = p.knock = false; p.slow = 0 }); return 'All locks removed' })
  cmd('Room', 'present [on|off]', 'Presentation mode: spotlight on you, nobody else can unmute or share', a => { const v = onoff(a[0], c.policy.micLock && c.policy.spotlight === c.uid); c.setPolicy(p => { p.micLock = p.shareLock = v; p.spotlight = v ? c.uid : null }); return v ? 'Presenting' : 'Presentation over' })
  cmd('Room', 'quality low|auto', 'Save everyone’s internet on big calls', a => { set('quality', a[0] === 'low' ? 'low' : ''); return a[0] === 'low' ? 'Low data mode' : 'Automatic quality' }, {opts: ['low', 'auto']})
  cmd('Room', 'endcall|end', 'End the call for everyone', () => { c.command('force', {what: 'leave', why: 'The call was ended.'}, ids(others())); setTimeout(() => ui.leave(), 700); return 'Ending the call' }, {sure: 1})

  // ---- Say
  cmd('Say', 'announce|shout text', 'Big message across everyone’s screen', (a, t, r) => { c.command('announce', {text: str(need(r, 'Type the message'), 160)}); return 'Announced' })
  cmd('Say', 'toast [@who] text', 'Small pop-up message', (a, t, r) => { c.command('toast', {text: str(need(r, 'Type the message'), 200)}, t.length ? ids(t) : null); return 'Sent' })
  cmd('Say', 'banner text', 'Strip at the top that stays up', (a, t, r) => { set('banner', str(need(r, 'Type the banner'), 140)); return 'Banner up' })
  cmd('Say', 'unbanner', 'Take the banner down', () => { set('banner', ''); return 'Banner down' })
  cmd('Say', 'tts|speak text', 'Read something out loud on everyone’s device', (a, t, r) => { c.command('say', {text: str(need(r, 'Type what to say'), 240)}); return 'Speaking' })
  cmd('Say', 'whisper @who text', 'Pop-up only they can see', (a, t, r) => { c.command('toast', {text: 'Owner: ' + str(need(r, 'Type the message'), 200)}, ids(t)); return `Whispered to ${names(t)}` })
  cmd('Say', 'countdown [time]', 'Big countdown. Default 10s', a => { const s = Math.min(600, secs(a[0]) || 10); c.command('countdown', {s}); return `Counting down from ${s}` })
  cmd('Say', 'timer time', 'Timer in the top bar for everyone, like 5m', a => { const s = need(secs(a[0]), 'Give a time, like /timer 5m'); set('timer', Date.now() + s * 1000); return `Timer: ${dur(s)}` })
  cmd('Say', 'addtime time', 'Add time to the running timer', a => { const s = need(secs(a[0]), 'Give a time, like /addtime 1m'); need(c.policy.timer, 'No timer is running'); c.setPolicy(p => { p.timer = Math.max(Date.now(), p.timer || 0) + s * 1000 }); return `Added ${dur(s)}` })
  cmd('Say', 'stopwatch [on|off]', 'Count up in the top bar for everyone', a => { const v = onoff(a[0], c.policy.sw); set('sw', v ? Date.now() : 0); return v ? 'Stopwatch running' : 'Stopwatch removed' })
  cmd('Say', 'stoptimer', 'Remove the timer', () => { set('timer', 0); return 'Timer removed' })

  // ---- Chat
  cmd('Chat', 'clearchat', 'Empty the chat for everyone', () => { c.command('clearchat'); return 'Chat cleared' })
  cmd('Chat', 'delete|purge [number]', 'Delete the last messages. Default 1', a => { const l = ui.lastMessages(parseInt(a[0]) || 1); c.command('delmsg', {ids: l}); return `Deleted ${l.length}` })
  cmd('Chat', 'purgeuser @who', 'Delete everything someone wrote', (a, t) => { c.command('deluser', {uids: t.map(u => u.uid)}); return `Deleted messages from ${names(t)}` })
  cmd('Chat', 'slow time', 'Wait time between messages. 0 turns it off', a => { const s = secs(a[0]) || 0; set('slow', s); return s ? `One message every ${dur(s)}` : 'Slow mode off' })
  cmd('Chat', 'pin text', 'Pin a message on top of the chat', (a, t, r) => { set('pinned', str(need(r, 'Type the message'), 300)); return 'Pinned' })
  cmd('Chat', 'unpin', 'Remove the pinned message', () => { set('pinned', ''); return 'Unpinned' })
  cmd('Chat', 'poll question | option | option', 'Start a poll', (a, t, r) => { const [q, ...o] = r.split('|').map(s => s.trim()).filter(Boolean); need(q && o.length > 1, 'Like: /poll Pizza? | Yes | No'); ui.newPoll(q, o); return 'Poll started' })
  cmd('Chat', 'endpoll', 'Close the newest poll', () => ui.endPoll() ? 'Poll closed' : 'No open poll')

  // ---- Look
  const toggleLook = (t, k, v) => c.setPolicy(p => t.forEach(u => { const l = p.looks[u.uid] ||= {}, s = new Set(l.css || []); (v ?? !s.has(k)) ? s.add(k) : s.delete(k); l.css = [...s] }))
  for (const [k, d] of Object.entries(LOOKS)) cmd('Look', `${k} @who [on|off]`, d, (a, t) => { toggleLook(t, k, a[0] === 'on' ? true : a[0] === 'off' ? false : undefined); return `${d}: ${names(t)}` }, {look: 1})
  cmd('Look', 'hat @who emoji', 'Put an emoji on top of their window', (a, t) => { look(t, 'hat', a[0] === 'off' ? '' : str(a[0] || '🎩', 8)); return 'Hat on' })
  cmd('Look', 'pfp @who emoji', 'Swap their picture for an emoji. “off” gives it back', (a, t) => { look(t, 'pfp', a[0] === 'off' ? '' : str(need(a[0], 'Type an emoji too'), 12)); return a[0] === 'off' ? 'Picture is back' : 'Picture swapped' })
  cmd('Look', 'bg @who color', 'Colour the background behind their picture. “off” undoes it', (a, t) => { look(t, 'bg', a[0] === 'off' ? '' : need(color(a[0]), 'Use a colour name or #rrggbb')); return 'Background changed' })
  cmd('Look', 'plain @who', 'Hide someone’s custom picture, background and bio', (a, t) => { look(t, 'plain', true); return `${names(t)} back to the plain look` })
  cmd('Look', 'unplain @who', 'Show their profile again', (a, t) => { look(t, 'plain', false); return `Profile shown for ${names(t)}` })
  cmd('Look', 'randomlook @who', 'Give someone a surprise look', (a, t) => { c.setPolicy(p => t.forEach(u => (p.looks[u.uid] ||= {}).css = [pick(Object.keys(LOOKS))])); return `Surprise for ${names(t)}` })
  cmd('Look', 'crown @who', 'Give someone a crown', (a, t) => { look(t, 'hat', '👑'); return `Crowned ${names(t)}` })
  cmd('Look', 'tag @who text', 'Little label next to their name', (a, t, r) => { look(t, 'tag', r === 'off' ? '' : str(need(r, 'Type the label'), 18)); return 'Tagged' })
  cmd('Look', 'color @who color', 'Colour their window', (a, t) => { look(t, 'color', a[0] === 'off' ? '' : need(color(a[0]), 'Use a colour name or #rrggbb')); return 'Coloured' })
  cmd('Look', 'scale @who size', 'Shrink or grow someone, 0.3 to 1.6', (a, t) => { look(t, 'size', Math.min(1.6, Math.max(.3, parseFloat(a[0]) || 1))); return 'Resized' })
  cmd('Look', 'tiny @who', 'Make someone tiny', (a, t) => { look(t, 'size', .45); return `${names(t)} is tiny` })
  cmd('Look', 'clearlook @who', 'Remove every look from someone', (a, t) => { c.setPolicy(p => t.forEach(u => delete p.looks[u.uid])); return `Reset ${names(t)}` })
  cmd('Look', 'clearlooks', 'Remove every look, hat, tag and voice', () => { set('looks', {}); return 'Everyone is back to normal' })

  // ---- Voice and sound
  cmd('Voice and sound', 'voice @who name', 'Change how someone sounds to others: ' + VOICES.join(', '), (a, t) => { need(VOICES.includes(a[0]), 'Voices: ' + VOICES.join(', ')); look(t, 'voice', a[0] === 'none' ? '' : a[0]); return `Voice: ${a[0]}` }, {opts: VOICES})
  cmd('Voice and sound', 'unvoice [@who]', 'Normal voices again', (a, t) => { look(t.length ? t : everyone(), 'voice', ''); return 'Voices back to normal' })
  cmd('Voice and sound', 'sound|play name', 'Play a sound for everyone', a => { need(SOUND_NAMES.includes(a[0]), 'Sounds: ' + SOUND_NAMES.join(', ')); c.command('sound', {n: a[0]}); return `Played ${a[0]}` }, {opts: SOUND_NAMES})
  for (const n of ['airhorn', 'applause', 'drumroll', 'rimshot', 'gong']) cmd('Voice and sound', n, `Play the ${n} for everyone`, () => { c.command('sound', {n}); return `Played ${n}` })
  cmd('Voice and sound', 'ambience name|off', 'Background sound for everyone: ' + AMBIENCE.join(', '), a => { need(AMBIENCE.includes(a[0]) || a[0] === 'off', 'Ambience: ' + AMBIENCE.join(', ') + ', off'); set('ambience', a[0] === 'off' ? '' : a[0]); return `Ambience: ${a[0]}` }, {opts: [...AMBIENCE, 'off']})

  // ---- Effects
  for (const n of EFFECTS) cmd('Effects', n, `${n[0].toUpperCase() + n.slice(1)} on every screen`, () => { c.command('fx', {n}); if (n === 'fireworks') c.command('sound', {n}); return 'Done' })
  cmd('Effects', 'emojirain|rain emoji', 'Rain any emoji on everyone', a => { c.command('fx', {n: 'emoji', e: str(a[0] || '🎉', 8)}); return 'Raining' })
  cmd('Effects', 'disco [on|off]', 'Coloured party lights', a => { const v = onoff(a[0], c.policy.disco); set('disco', v); return v ? 'Disco on' : 'Disco off' })
  cmd('Effects', 'earthquake|quake', 'Shake every screen for a moment', () => { c.command('body', {n: 'quake'}); c.command('sound', {n: 'thunder'}); return 'Shaking' })
  cmd('Effects', 'barrelroll', 'Everyone’s screen does one full turn', () => { c.command('body', {n: 'roll'}); return 'Rolling' })
  cmd('Effects', 'blackout [time]', 'Lights out for a moment. Default 3s', a => { c.command('blackout', {s: Math.min(30, secs(a[0]) || 3)}); return 'Lights out' })
  cmd('Effects', 'celebrate @who', 'Spotlight, confetti and applause for someone', (a, t) => { c.command('announce', {text: `Give it up for ${t[0].name}!`}); c.command('fx', {n: 'confetti'}); c.command('sound', {n: 'applause'}); return 'Celebrating' })
  cmd('Effects', 'clearfx', 'Stop every effect', () => { set('disco', false); c.command('clearfx'); return 'Effects stopped' })

  // ---- Games
  cmd('Games', 'roll [sides]', 'Roll a dice for everyone to see', a => { const n = Math.max(2, parseInt(a[0]) || 6), v = 1 + Math.floor(Math.random() * n); c.command('announce', {text: `🎲 ${v} out of ${n}`}); return `Rolled ${v}` })
  cmd('Games', 'coin', 'Flip a coin', () => { const v = pick(['Heads', 'Tails']); c.command('announce', {text: `🪙 ${v}`}); return v })
  cmd('Games', '8ball question', 'Ask the magic 8 ball', (a, t, r) => { const v = pick(BALL); c.command('announce', {text: `🎱 ${r ? r + ' ' : ''}${v}`.slice(0, 160)}); return v })
  cmd('Games', 'random|pick [options]', 'Pick a random person, or one of a | b | c', (a, t, r) => { const o = r.includes('|') ? r.split('|').map(s => s.trim()).filter(Boolean) : everyone().map(p => p.name); const v = pick(o); c.command('sound', {n: 'drumroll'}); setTimeout(() => c.command('announce', {text: v}), 2100); return `Picked ${v}` })
  cmd('Games', 'teams [number]', 'Split everyone into random teams. Default 2', a => { const n = Math.max(2, Math.min(8, parseInt(a[0]) || 2)), T = Array.from({length: n}, () => []), cs = ['red', 'blue', 'green', 'yellow', 'purple', 'orange', 'pink', 'teal']; shuffle(everyone()).forEach((p, i) => T[i % n].push(p)); c.setPolicy(p => T.forEach((l, i) => l.forEach(u => { const k = p.looks[u.uid] ||= {}; k.color = COLORS[cs[i]]; k.tag = cs[i] + ' team' }))); return T.map((l, i) => `${cs[i]}: ${l.map(p => p.name).join(', ')}`).join('\n') })
  cmd('Games', 'unteam', 'Remove the teams', () => { c.setPolicy(p => { for (const u in p.looks) { p.looks[u].color = ''; if (/ team$/.test(p.looks[u].tag || '')) p.looks[u].tag = '' } }); return 'Teams removed' })
  cmd('Games', 'order', 'Random speaking order', () => { const o = shuffle(everyone()).map((p, i) => `${i + 1}. ${p.name}`); set('pinned', 'Order: ' + o.join('  ')); return o.join('\n') })
  cmd('Games', 'swapnames', 'Shuffle everyone’s names around. /unname puts them back', () => { const e = everyone(); need(e.length > 1, 'You need at least two people'); const k = 1 + Math.floor(Math.random() * (e.length - 1)); c.setPolicy(p => e.forEach((u, i) => { (p.looks[u.uid] ||= {}).name = e[(i + k) % e.length].name })); return 'Names shuffled' })
  cmd('Games', 'winner', 'Drum roll, then crown a random person', () => { const o = others(), w = pick(o.length ? o : everyone()); c.command('sound', {n: 'drumroll'}); setTimeout(() => { if (c.dead) return; look([w], 'hat', '👑'); c.command('announce', {text: `🏆 ${w.name} wins!`}); c.command('fx', {n: 'confetti'}); c.command('sound', {n: 'tada'}) }, 2100); return `The winner is ${w.name}` })
  cmd('Games', 'duel @who', 'Two people roll a dice. Pick one to face you, or pick two', (a, t) => { const [x, y] = t.length > 1 ? t : [everyone()[0], t[0]]; need(x.id !== y.id, 'Pick someone else'); const i = 1 + Math.floor(Math.random() * 20); let j = 1 + Math.floor(Math.random() * 20); if (i === j) j = i === 20 ? 19 : i + 1; const s = `${x.name} ${i}, ${y.name} ${j}. ${i > j ? x.name : y.name} wins!`; c.command('announce', {text: '⚔️ ' + s}); return s })
  cmd('Games', 'slots', 'Pull the slot machine', () => { const s = [1, 2, 3].map(() => pick(['🍒', '🍋', '🔔', '⭐', '💎'])), n = new Set(s).size; c.command('announce', {text: s.join(' ') + (n === 1 ? ' Jackpot!' : n === 2 ? ' So close' : '')}); if (n === 1) c.command('fx', {n: 'money'}); return s.join(' ') })
  cmd('Games', 'question', 'Ask everyone a random question', () => { const q = pick(ASK); c.command('announce', {text: q}); return q })
  cmd('Games', 'dare [@who]', 'Give someone a small harmless dare', (a, t) => { const w = t[0] || pick(everyone()), q = `${w.name}: ${pick(DARE)}`; c.command('announce', {text: q}); return q })
  cmd('Games', 'chaos [time]', 'Everyone gets random looks for a while. Default 15s', a => { const s = Math.min(120, secs(a[0]) || 15), e = everyone(), K = Object.keys(LOOKS); c.setPolicy(p => e.forEach(u => (p.looks[u.uid] ||= {}).css = shuffle(K).slice(0, 2))); later(s, () => c.setPolicy(p => e.forEach(u => { if (p.looks[u.uid]) p.looks[u.uid].css = [] })), 'end chaos'); return `Chaos for ${dur(s)}` })
  cmd('Games', 'rps', 'Rock paper scissors for everyone at once', () => { c.command('rps'); return 'Everyone drew a hand' })
  cmd('Games', 'hotseat [time]', 'Spotlight moves to a random person every few seconds', a => { const s = Math.max(3, secs(a[0]) || 15), go = () => { const o = everyone().filter(p => p.uid !== c.policy.spotlight); if (o.length) set('spotlight', pick(o).uid) }; go(); every(s, go, 'hotseat'); return `Hot seat every ${s}s. /stopall ends it` })

  // ---- Tools
  function later(s, f, d) { const id = ++jobId, t = setTimeout(() => { jobs.delete(id); f() }, s * 1000); jobs.set(id, {d, stop: () => clearTimeout(t)}); return id }
  function every(s, f, d) { const id = ++jobId, t = setInterval(f, s * 1000); jobs.set(id, {d, stop: () => clearInterval(t)}); return id }
  // ---- The building
  const B = 'Building', FL = ['lobby', 'lounge', 'study', 'game', 'cinema', 'rooftop'], level = w => { const k = String(w || '').toLowerCase(), i = /^[1-6]$/.test(k) ? k - 1 : FL.findIndex(f => k && f.startsWith(k)); if (i < 0) throw Error('Floors: ' + FL.join(', ')); return i }
  cmd(B, 'floor @who name', 'Move someone to a floor: ' + FL.join(', '), (a, t) => { const f = level(a[0]); c.command('floor', {f}, ids(t)); return `Moved ${names(t)} to ${ui.floorName(f)}` }, {opts: FL})
  cmd(B, 'gather', 'Bring everyone to the floor you’re on', () => { c.command('floor', {f: c.st.floor || 0}, ids(others())); return 'Everyone is on their way' })
  cmd(B, 'scatter [floors]', 'Send people to random floors in even groups. Default 2', a => { const n = Math.max(2, Math.min(6, parseInt(a[0]) || 2)); shuffle(everyone()).forEach((p, i) => c.command('floor', {f: i % n}, [p.id])); return `Split over ${n} floors` })
  cmd(B, 'floorname floor new name', 'Rename a floor for this call', (a, t, r) => { const f = level(a[0]), n = str(r.split(' ').slice(1).join(' '), 24); c.setPolicy(p => { (p.floors ||= {})[f] = n }); return n ? `Renamed to ${n}` : 'Name is back to normal' })
  cmd(B, 'helper @who', 'Let someone mute people, lower hands and let people in, for this call only', (a, t) => { const l = t.filter(u => !u.me); c.setPolicy(p => { p.helpers = [...(p.helpers || []).filter(h => !l.some(u => u.id === h.id)), ...l.map(u => ({id: u.id, uid: u.uid}))].slice(-20) }); return l.length ? `${names(l)} can help now` : 'You already have every power' })
  cmd(B, 'unhelper [@who]', 'Take helper powers back, from one person or all', (a, t) => { c.setPolicy(p => { p.helpers = t.length ? (p.helpers || []).filter(h => !t.some(u => u.id === h.id)) : [] }); return 'Helper powers removed' })
  cmd(B, 'hallway [on|off]', 'Closer windows sound louder, for everyone', a => { const v = onoff(a[0], c.hall); c.command('hall', {on: v}); return v ? 'Hallway mode on' : 'Hallway mode off' })
  cmd(B, 'sky weather', 'Pick the sky for everyone: clear, rain, storm, snow, fog, aurora, fireflies, petals, off, or mine for each their own', a => { need(['clear', 'rain', 'storm', 'snow', 'fog', 'aurora', 'fireflies', 'petals', 'off', 'mine'].includes(a[0]), 'Sky: clear, rain, storm, snow, fog, aurora, fireflies, petals, off, mine'); set('sky', a[0] === 'mine' ? '' : a[0]); return `Sky: ${a[0]}` }, {opts: ['clear', 'rain', 'storm', 'snow', 'fog', 'aurora', 'fireflies', 'petals', 'off', 'mine']})
  cmd(B, 'watch link', 'Play a YouTube video for everyone on your floor', (a, t, r) => { ui.watch(need(r, 'Paste a YouTube link')); return 'Starting the video' })
  cmd(B, 'endwatch', 'Stop the watch party on your floor', () => { ui.endWatch(); return 'Stopped' })
  cmd(B, 'game name', 'Start a game on your floor: draw, trivia, chess, four', a => { need(['draw', 'trivia', 'chess', 'four'].includes(a[0]), 'Games: draw, trivia, chess, four'); ui.game(a[0]); return 'Game started' }, {opts: ['draw', 'trivia', 'chess', 'four']})
  cmd(B, 'endgame', 'End the game on your floor', () => { ui.endGame(); return 'Game over' })

  cmd('Tools', 'help [command]', 'List commands or explain one', a => { if (!a[0]) return COMMANDS.length + ' commands. Type / and keep typing to search, or use the tabs.'; const m = find(a[0].replace('/', '')); return m ? `/${m.n} ${m.use}\n${m.d}` : 'No such command' })
  cmd('Tools', 'after time command', 'Run a command later, like /after 5m /endcall', (a, t, r, raw) => { const m = /^(\S+)\s+(.+)$/.exec(raw), s = m && secs(m[1]); need(s, 'Like: /after 30s /confetti'); later(s, () => run(m[2], true), m[2]); return `In ${dur(s)}: ${m[2]}` }, {rawArgs: 1})
  cmd('Tools', 'every time command', 'Repeat a command until /stopall', (a, t, r, raw) => { const m = /^(\S+)\s+(.+)$/.exec(raw), s = m && secs(m[1]); need(s >= 3, 'At least 3s, like: /every 1m /airhorn'); every(s, () => run(m[2], true), m[2]); return `Every ${dur(s)}: ${m[2]}` }, {rawArgs: 1})
  cmd('Tools', 'undo', 'Take back your last change to rules, looks or locks', () => c.undo() ? 'Undone' : 'Nothing to undo')
  cmd('Tools', 'remind time text', 'Remind only you later, like /remind 10m wrap up', (a, t, r, raw) => { const m = /^(\S+)\s+(.+)$/.exec(raw), s = m && secs(m[1]); need(s, 'Like: /remind 10m wrap up'); later(s, () => { c.command('toast', {text: 'Reminder: ' + str(m[2], 180)}, [c.self]); c.command('sound', {n: 'ding'}, [c.self]) }, 'remind: ' + m[2]); return `I’ll remind you in ${dur(s)}` }, {rawArgs: 1})
  cmd('Tools', 'jobs', 'List what is scheduled', () => [...jobs].map(([i, j]) => `${i}: ${j.d}`).join('\n') || 'Nothing scheduled')
  cmd('Tools', 'stopall', 'Cancel everything scheduled or repeating', () => { const n = jobs.size; jobs.forEach(j => j.stop()); jobs.clear(); return `Stopped ${n}` })
  cmd('Tools', 'macro name = command; command', 'Save several commands under one name', (a, t, r, raw) => { const m = /^([\w-]+)\s*=\s*(.+)$/.exec(raw); need(m, 'Like: /macro hype = confetti; airhorn'); macros[m[1].toLowerCase()] = m[2]; store.set('macros', macros); x.refresh?.(); return `Saved. Run it with /run ${m[1]}` }, {rawArgs: 1})
  cmd('Tools', 'run name', 'Run a saved macro', a => { need(Object.hasOwn(macros, a[0]), 'Macros: ' + Object.keys(macros).join(', ')); for (const l of macros[a[0]].split(';')) if (!/^\s*\/?run\b/.test(l)) run(l, true); return `Ran ${a[0]}` }, {opts: () => Object.keys(macros)})
  cmd('Tools', 'delmacro name', 'Delete a macro', a => { delete macros[a[0]]; store.set('macros', macros); x.refresh?.(); return 'Deleted' }, {opts: () => Object.keys(macros)})
  cmd('Tools', 'macros', 'List your macros', () => Object.entries(macros).map(([k, v]) => `${k}: ${v}`).join('\n') || 'No macros')
  cmd('Tools', 'who|list', 'Everyone in the call', () => everyone().map(p => p.name + (p.me ? ' (you)' : '')).join(', '))
  cmd('Tools', 'stats', 'Call length, people and connection quality', () => { const p = c.all(); return `${dur((Date.now() - c.start) / 1000)} in, ${p.length + 1} people${p.length ? '\n' + p.map(q => `${ui.nameOf(q)}: ${q.rtt ?? '?'} ms, ${Math.round((q.loss || 0) * 100)}% lost`).join('\n') : ''}` })
  cmd('Tools', 'attendance', 'Download who joined and when', () => { download(new Blob([ui.attendance()], {type: 'text/csv'}), 'attendance.csv'); return 'Saved attendance.csv' })
  cmd('Tools', 'invite', 'Copy the link to this call', () => { ui.copyLink(); return 'Link copied' })
  cmd('Tools', 'updateall', 'Reload everyone onto the newest version of the site', () => { c.command('force', {what: 'reload'}, ids(others())); return 'Reloading everyone else' })
  cmd('Tools', 'resetroom', 'Remove every rule, ban, look and lock', () => { c.setPolicy(p => { for (const k in p) if (k !== 'seq') delete p[k]; Object.assign(p, {admitted: [], banned: [], restrict: {}, looks: {}}) }); return 'Room reset' }, {sure: 1})
  cmd('Tools', 'signout', 'Remove the owner key from this device', () => { ui.ownerOut(); return 'Signed out' }, {sure: 1})

  const find = n => COMMANDS.find(m => m.n === n || m.al.includes(n))
  const norm = s => s.toLowerCase().replace(/\s+/g, '')
  function targets(text) {
    const t = new Map(), all = everyone(); let bad
    text = text.replace(/(^|\s)@(?:"([^"]+)"|(\S+))/g, (m, sp, q, w) => {
      const n = norm(q || w); let f
      if (['all', 'everyone'].includes(n)) f = all; else if (n === 'others') f = others(); else if (n === 'me') f = [all[0]]; else if (n === 'random') f = [pick(all)]
      else if (n === 'muted') f = all.filter(p => p.p && !p.p.st.mic); else if (n === 'hands') f = all.filter(p => p.p?.st.hand)
      else { f = all.filter(p => p.id === (q || w)); if (!f.length) f = all.filter(p => norm(p.name) === n); if (!f.length) f = all.filter(p => norm(p.name).startsWith(n)).slice(0, 1); if (!f.length) bad = q || w }
      f.forEach(p => t.set(p.id, p)); return ' '
    })
    if (bad) throw Error(`Nobody here is called “${bad}”`)
    return [[...t.values()], text.replace(/\s+/g, ' ').trim()]
  }
  function run(line, quiet) {
    line = String(line).trim().replace(/^\//, ''); if (!line) return ''
    const [, n, raw = ''] = /^(\S+)\s*([\s\S]*)$/.exec(line), m = find(n.toLowerCase())
    let out, ok = true
    try {
      if (!m) { if (Object.hasOwn(macros, n)) return run('run ' + n, quiet); throw Error(`No command called /${n}`) }
      let t = [], text = raw; if (!m.rawArgs) [t, text] = targets(raw)
      if (m.who && !t.length) throw Error(`Who? Like: /${m.n} @name, or @all`)
      const a = m.rawArgs ? [] : text.split(' ').filter(Boolean); if (m.opts || m.look || a[0] === 'off') a[0] = a[0]?.toLowerCase()
      out = m.f(a, t, text, raw)
    } catch (e) { out = e.message; ok = false }
    x.log?.(line, out, ok); return out
  }
  return {run, find, everyone, macros, jobs, stop: () => { jobs.forEach(j => j.stop()); jobs.clear() }}
}
