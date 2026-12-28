# Duskroom

Free group video calls in the browser. No time limit, no account, no download.

**Open it: https://nooobking-sigma.github.io/duskroom/**

Browsers connect straight to each other (encrypted WebRTC), so there is no call server to pay for. Public Nostr relays are only used to introduce people to each other, and those introductions are encrypted with the call code.

## Updating the site

Commit to `main`. GitHub Pages publishes the change by itself, usually within a minute or two. Open pages notice the new version within a minute: idle pages reload, and people in a call get a "Load now" button so nobody is cut off. There is no version number to change.

## Files

| Path | What it does |
| --- | --- |
| `js/config.js` | Name, owner public key, optional TURN servers, limits |
| `js/call.js` | Connecting, media, room rules |
| `js/room.js` | Call screen |
| `js/chat.js` | Chat: messages, search, voice messages, drawings, picture viewer |
| `js/together.js` | Photo booth, wheel, shared list, focus timer, questions, high fives |
| `js/tools.js` | Search everything, invites, ring light, volumes, connection, moving and zooming windows |
| `js/motion.js`, `js/facade.js` | Moving between screens, and the evening street on the front page |
| `js/extras.js` | Recording, pointing at a screen, pop-out video, captions, backgrounds panel |
| `js/floors.js` | The building: floors, doors, knocking |
| `js/arcade.js` | Eight more games, using the helpers in `games.js` |
| `js/plus.js` | Shared notes, agenda, scoreboard, mood check, cards, teams, countdown, party effects, drawing on a shared screen |
| `js/jam.js` | Piano and beat maker |
| `js/you.js` | On your own device: call history, kept messages, private notes, transcript, moments, leave timer |
| `js/menus.js` | The call menus and the list behind the search box |
| `js/watch.js` | Watch party (YouTube, kept in step) |
| `js/games.js`, `js/words.js` | Games, and the words and questions they use |
| `js/sky.js` | The sky behind the call |
| `js/saved.js` | Saved rooms, planned calls, QR code |
| `js/recap.js` | The downloadable call recap |
| `js/owner.js` | Every owner command |
| `js/console.js` | Owner panel |
| `js/profile.js` | Profiles: picture, background, colours, effects |
| `js/mini.js` | Mini view window for when you're on another tab |
| `js/media.js` | Camera, mic, backgrounds, filters |
| `css/style.css` | Themes, front page, lobby, call screen, movement |
| `css/looks.css` | Owner panel, owner looks, profiles, mini view |
| `css/more.css` | Sky, floors, watch party, games, saved rooms |
| `css/plus.css` | Everything from the December 28 update of 50 features |
| `css/new.css` | Chat, together, tools, settings, phone layout |

## Owner

Owner commands are signed with a private key that is **not** in this repository. Browsers check them with the public key in `js/config.js` and ignore everything else. The owner is always visible in a call and can ask for, but never switch on, someone's mic or camera.

In the panel, right-click a command to keep it under the star tab, and use the arrow button (or `/undo`) to take back the last change.

Never commit the owner key file. If it leaks, replace `OWNER_PUB` with a new public key.

Helpers: `/helper @name` lets someone mute people, lower hands and let people in. It is part of the signed room rules and only counts for that person's current connection.

## Floors

Everyone in a call keeps a small data link, but video, sound, chat, games and the whiteboard only go to people on the same floor. That is why a building can hold more people than one floor can.

## Limits

- Each person sends a copy of their video to everyone else, so about 8 cameras is comfortable.
- Mini view needs Chrome or Edge on a computer (Document Picture-in-Picture). Opening by itself also needs the browser's automatic picture-in-picture permission. Other browsers pop out one video instead.
- Some strict networks block direct connections. Those calls go through a free public relay (`TURN` in `js/config.js`), still encrypted, with small video. For a faster one, make a free Metered account and set `TURN_URL`.
- Closed doors are kept by the people inside: their browsers don't connect to anyone they haven't let in.
