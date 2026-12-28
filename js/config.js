// Settings for the whole site. Safe to edit straight on GitHub: the site updates itself after a commit.
export const NAME = 'Duskroom'
export const APP_ID = 'duskroom-calls-v1'

// Public half of the owner key. It can only CHECK owner commands, never make them.
// The private half lives in the owner's key file and must never be put in this repo.
export const OWNER_PUB = {"kty":"EC","crv":"P-256","x":"lc1YZ_zdJIYZg052mzY-8SYZfA1950xstfBt9u117Kw","y":"TWMg5rpheOn7AZ1aG4xNqUgRyYepfgTzChJsY4SBlVs"}

// Relays, for when two networks block a direct connection (some schools, offices and mobile networks).
// This one is a free public relay: https://turn.evan-brass.net. It is slow, so video sent through it is kept small. Media stays encrypted.
export const TURN = [{urls: ['turn:turn.evan-brass.net', 'turn:turn.evan-brass.net?transport=tcp', 'turns:turn.evan-brass.net:443?transport=tcp'], username: 'user', credential: 'password'}]
// Faster option: make a free Metered account (20 GB a month) and paste its credentials address here:
// 'https://YOURAPP.metered.live/api/v1/turn/credentials?apiKey=YOURKEY'
export const TURN_URL = ''

// A direct call sends your video to every person, so this is where a call starts to strain.
export const COMFORTABLE_SIZE = 8
export const MAX_FILE_MB = 50
