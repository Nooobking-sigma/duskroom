// Settings for the whole site. Safe to edit straight on GitHub: the site updates itself after a commit.
export const NAME = 'Duskroom'
export const APP_ID = 'duskroom-calls-v1'

// Public half of the owner key. It can only CHECK owner commands, never make them.
// The private half lives in the owner's key file and must never be put in this repo.
export const OWNER_PUB = {"kty":"EC","crv":"P-256","x":"lc1YZ_zdJIYZg052mzY-8SYZfA1950xstfBt9u117Kw","y":"TWMg5rpheOn7AZ1aG4xNqUgRyYepfgTzChJsY4SBlVs"}

// Helps two strict networks connect. Leave empty for direct calls only.
// Example: [{urls: 'turn:example.com:3478', username: 'me', credential: 'secret'}]
export const TURN = []

// A direct call sends your video to every person, so this is where a call starts to strain.
export const COMFORTABLE_SIZE = 8
export const MAX_FILE_MB = 50
