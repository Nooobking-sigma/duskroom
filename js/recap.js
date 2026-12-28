// The call recap: one web page with everything that was said, decided and drawn. Built and kept on this device only.
// It is put together from text nodes, so nothing people typed can run as code in the file.
import {el, clock, dur} from '#util'
const CSS = 'body{font:16px/1.55 system-ui,sans-serif;max-width:820px;margin:40px auto;padding:0 20px;color:#1b3139;background:#f6f3ea}h1{font:400 38px/1.1 Georgia,serif;margin-bottom:6px}h2{font:400 24px Georgia,serif;margin:40px 0 10px;border-top:1px solid #cfc9b8;padding-top:22px}p{margin:5px 0;overflow-wrap:anywhere}time{color:#66777a;font-size:13px;margin-right:9px;font-variant-numeric:tabular-nums}img{max-width:100%;border-radius:8px;background:#fff}table{border-collapse:collapse;width:100%}td,th{text-align:left;padding:7px 10px 7px 0;border-bottom:1px solid #ddd7c6}.bar{height:9px;border-radius:5px;background:#e08b2c}.dim{color:#66777a}'
export function buildRecap(d) {
  const sec = (t, k) => k.length ? [el('h2', {}, t), ...k] : [], line = (t, who, x) => el('p', {}, el('time', {}, clock(t)), who ? el('b', {}, who + ': ') : null, x), most = Math.max(1, ...d.talk.map(t => t[1]))
  const body = el('body', {}, el('h1', {}, d.title), el('p.dim', {}, `${new Date(d.start).toLocaleString([], {dateStyle: 'full', timeStyle: 'short'})}, ${dur((Date.now() - d.start) / 1000)} long`),
    ...sec('Who was here', [el('table', {}, el('tbody', {}, el('tr', {}, ['Name', 'Came', 'Left', 'Talked'].map(h => el('th', {}, h))), ...d.people.map(p => el('tr', {}, el('td', {}, p.name), el('td', {}, clock(p.a)), el('td', {}, p.b ? clock(p.b) : 'Stayed'), el('td', {}, dur((d.talk.find(t => t[0] === p.name)?.[1] || 0) / 1000))))))]),
    ...sec('Who talked', d.talk.filter(t => t[1] > 1500).map(([n, ms]) => el('div', {}, el('p', {}, `${n}, ${dur(ms / 1000)}`), el('div.bar', {style: `width:${Math.round(ms / most * 100)}%`})))),
    ...sec('Polls', d.polls.map(p => el('div', {}, el('p', {}, el('b', {}, p.q)), ...p.o.map(([o, v]) => el('p', {}, `${v} for ${o}`))))),
    ...sec('Moments', (d.moments || []).map(m => line(m[0], '', m[1]))), ...sec('Agenda', (d.agenda || []).map(t => el('p', {}, t))), ...sec('Shared notes', d.notes ? [el('p', {style: 'white-space:pre-wrap'}, d.notes)] : []), ...sec('Scores', (d.scores || []).map(t => el('p', {}, t))), ...sec('Games', d.games.map(g => line(g[0], '', g[1]))), ...sec('Whiteboard', d.boards.map(u => el('img', {src: u, alt: 'Whiteboard'}))),
    ...sec('What was said', d.said.map(s => line(s[0], s[1], s[2]))), ...sec('Chat', d.chat.map(m => line(m[0], m[1], m[2]))),
    el('p.dim', {style: 'margin-top:44px'}, 'Said lines come only from people who turned their captions on. Private messages are left out.'))
  const head = el('head', {}, el('meta', {charset: 'utf-8'}), el('title', {}, d.title), el('style', {}, CSS)); const h = document.createElement('html'); h.lang = 'en'; h.append(head, body); return new Blob(['<!doctype html>\n' + h.outerHTML], {type: 'text/html'})
}
