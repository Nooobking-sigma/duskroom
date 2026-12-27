// The owner key. Everyone's browser holds the public half and checks each owner claim with it.
// Only someone with the private key file can sign, so editing this site's code in your browser gives you nothing over others.
import {OWNER_PUB} from '#config'
const ALG = {name: 'ECDSA', namedCurve: 'P-256'}, SIG = {name: 'ECDSA', hash: 'SHA-256'}, enc = new TextEncoder()
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const un64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
let pub, priv = null
const getPub = () => pub ||= crypto.subtle.importKey('jwk', OWNER_PUB, ALG, false, ['verify'])
export async function verify(text, sig) { try { return typeof sig === 'string' && await crypto.subtle.verify(SIG, await getPub(), un64(sig), enc.encode(text)) } catch { return false } }
export const sign = async text => b64(await crypto.subtle.sign(SIG, priv, enc.encode(text)))
export const isOwner = () => !!priv
const idb = (mode, f) => new Promise((ok, no) => { const r = indexedDB.open('duskroom', 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onerror = () => no(r.error); r.onsuccess = () => { const q = f(r.result.transaction('k', mode).objectStore('k')); q.onsuccess = () => { ok(q.result); r.result.close() }; q.onerror = () => no(q.error) } })
const works = async k => { priv = k; const t = 'check' + Math.random(); const ok = await verify(t, await sign(t)); if (!ok) priv = null; return ok }
export async function loadOwner() { try { const k = await idb('readonly', s => s.get('owner')); if (k) await works(k) } catch {} return !!priv }
export async function installOwner(text) {
  const m = String(text).match(/duskroom-owner-([\w-]{100,})/); if (!m) return false
  try { const k = await crypto.subtle.importKey('pkcs8', un64(m[1]), ALG, false, ['sign']); if (!await works(k)) return false; await idb('readwrite', s => s.put(k, 'owner')); return true } catch { priv = null; return false }
}
export async function removeOwner() { priv = null; try { await idb('readwrite', s => s.delete('owner')) } catch {} }
