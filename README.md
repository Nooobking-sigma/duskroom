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
| `js/owner.js` | Every owner command |
| `js/console.js` | Owner panel |
| `js/profile.js` | Profiles: picture, background, colours, effects |
| `js/mini.js` | Mini view window for when you're on another tab |
| `js/media.js` | Camera, mic, backgrounds, filters |
| `css/style.css` | Look and themes |

## Owner

Owner commands are signed with a private key that is **not** in this repository. Browsers check them with the public key in `js/config.js` and ignore everything else. The owner is always visible in a call and can ask for, but never switch on, someone's mic or camera.

In the panel, right-click a command to keep it under the star tab, and use the arrow button (or `/undo`) to take back the last change.

Never commit the owner key file. If it leaks, replace `OWNER_PUB` with a new public key.

## Limits

- Each person sends a copy of their video to everyone else, so about 8 cameras is comfortable.
- Mini view needs Chrome or Edge on a computer (Document Picture-in-Picture). Opening by itself also needs the browser's automatic picture-in-picture permission. Other browsers pop out one video instead.
- Some strict networks block direct connections. Adding a TURN server in `js/config.js` fixes that.
