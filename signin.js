// Checks "Sign in with Apple" and hands back Apple's access when an account is deleted.
import crypto from 'node:crypto';
import { readKey } from './scripts/app-store.mjs';

const APPLE = 'https://appleid.apple.com';
const part = s => JSON.parse(Buffer.from(s, 'base64url').toString());
export const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');

let keys = [], keysAt = 0;
async function appleKey(kid, getKeys) {
  const find = () => keys.find(k => k.kid === kid);
  // Apple changes its keys now and then, so look again when one is unknown, but not on every try.
  if (!find() && Date.now() - keysAt > 60000 || Date.now() - keysAt > 24 * 3600000) { keysAt = Date.now(); keys = await getKeys(); }
  const jwk = find();
  if (!jwk) throw new Error('unknown key');
  return crypto.createPublicKey({ key: jwk, format: 'jwk' });
}
const fetchKeys = async () => (await (await fetch(APPLE + '/auth/keys', { signal: AbortSignal.timeout(10000) })).json()).keys;

// Returns Apple's ID for the person, or throws. `nonce` is the secret the app made for
// this one sign-in, so a token taken from somewhere else can't be used again here.
export async function verifyApple(token, { nonce, audience, getKeys = fetchKeys, now = Date.now() }) {
  const [h, p, sig, extra] = String(token || '').split('.');
  if (!sig || extra !== undefined) throw new Error('not a token');
  const head = part(h), body = part(p);
  if (head.alg !== 'RS256') throw new Error('wrong algorithm');
  if (!crypto.verify('RSA-SHA256', Buffer.from(`${h}.${p}`), await appleKey(head.kid, getKeys), Buffer.from(sig, 'base64url'))) throw new Error('bad signature');
  if (body.iss !== APPLE || body.aud !== audience) throw new Error('not for this app');
  if (!(body.exp * 1000 > now)) throw new Error('expired');
  if (!nonce || body.nonce !== sha256(String(nonce))) throw new Error('wrong nonce');
  if (!body.sub) throw new Error('no person');
  return body.sub;
}

// Optional: with a "Sign in with Apple" key, deleting an account also removes the app
// from the person's Apple Account. Apple asks for this.
export function appleAccess({ keyId, teamId, privateKey, clientId }) {
  if (!keyId || !teamId || !privateKey) return null;
  const key = readKey(privateKey, 'APPLE_SIGNIN_KEY');
  const secret = () => {
    const enc = o => Buffer.from(JSON.stringify(o)).toString('base64url'), now = Math.floor(Date.now() / 1000);
    const body = `${enc({ alg: 'ES256', kid: keyId })}.${enc({ iss: teamId, iat: now, exp: now + 300, aud: APPLE, sub: clientId })}`;
    return `${body}.${crypto.sign('sha256', Buffer.from(body), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
  };
  const send = (path, form) => fetch(APPLE + path, { method: 'POST', body: new URLSearchParams({ client_id: clientId, client_secret: secret(), ...form }), signal: AbortSignal.timeout(10000) });
  return {
    // Tries a made-up code. Apple only gets as far as refusing the code when the key itself is fine.
    async check() { return (await (await send('/auth/token', { grant_type: 'authorization_code', code: 'check' })).json()).error === 'invalid_grant'; },
    async keep(code) { const r = await send('/auth/token', { grant_type: 'authorization_code', code }); return r.ok ? (await r.json()).refresh_token || '' : ''; },
    async remove(token) { const r = await send('/auth/revoke', { token, token_type_hint: 'refresh_token' }); if (!r.ok) throw new Error('Apple answered ' + r.status); },
  };
}
