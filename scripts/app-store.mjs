// Talks to App Store Connect from GitHub Actions, where the keys live.
// Only prints results picked by hand below: never a key, a token, the team ID,
// or Apple's raw replies, because this repo and its logs are public.
//   node scripts/app-store.mjs register   makes sure the app's bundle ID exists
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';

const APP_ID = 'com.bloomodoro.worlds', APP_NAME = 'Bloomodoro Worlds';
const WIDGET_ID = 'com.bloomodoro.worlds.live';

const need = name => { const v = (process.env[name] || '').trim(); if (!v) throw new Error(`The secret ${name} is missing or empty.`); return v; };

// Pasting a .p8 file often loses its line breaks or its first and last lines, so
// rebuild it from the part that matters. Errors describe its shape, never its text.
export function readKey(raw) {
  const text = raw.replace(/\\[rn]/g, '\n');
  const core = text.replace(/-*\s*(BEGIN|END)[A-Z ]*KEY\s*-*/g, '').replace(/[\s"']/g, '');
  const tries = [core];
  // the whole file encoded once more
  const inner = Buffer.from(core, 'base64').toString('latin1');
  if (inner.includes('PRIVATE KEY')) tries.push(inner.replace(/-----[A-Z ]+-----/g, '').replace(/\s/g, ''));
  for (const t of tries) {
    try { return crypto.createPrivateKey({ key: Buffer.from(t, 'base64'), format: 'der', type: 'pkcs8' }); } catch {}
  }
  const size = core.length < 150 ? 'too short' : core.length > 300 ? 'too long' : 'about the right length';
  throw new Error(`ASC_PRIVATE_KEY is not a readable key (${/BEGIN/.test(raw) ? 'has' : 'no'} BEGIN line, ${/END/.test(raw) ? 'has' : 'no'} END line, ${size}, ${/^[A-Za-z0-9+/=]*$/.test(core) ? 'only' : 'not only'} key characters). Paste the whole .p8 file again.`);
}

function token() {
  const enc = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const body = `${enc({ alg: 'ES256', kid: need('ASC_KEY_ID'), typ: 'JWT' })}.${enc({ iss: need('ASC_ISSUER_ID'), iat: now, exp: now + 600, aud: 'appstoreconnect-v1' })}`;
  const key = readKey(need('ASC_PRIVATE_KEY'));
  return `${body}.${crypto.sign('sha256', Buffer.from(body), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}

async function apple(path, body) {
  const res = await fetch('https://api.appstoreconnect.apple.com/v1/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: 'Bearer ' + token(), 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Apple said no (${res.status}): ${(data.errors || []).map(e => `${e.code}, ${e.title}`).join('; ') || 'no reason given'}`);
  return data;
}

// Apple's filter also returns longer IDs that start the same, so match exactly.
const findId = async id => (await apple(`bundleIds?filter[identifier]=${id}&limit=200`)).data.find(b => b.attributes.identifier === id);

async function register() {
  let found = await findId(APP_ID);
  if (found) console.log(`${APP_ID}: already registered`);
  else {
    await apple('bundleIds', { data: { type: 'bundleIds', attributes: { identifier: APP_ID, name: APP_NAME, platform: 'IOS' } } });
    found = await findId(APP_ID);
    if (!found) throw new Error(`${APP_ID} was sent to Apple but is not in the list yet.`);
    console.log(`${APP_ID}: registered now`);
  }
  console.log(`APPLE_TEAM_ID matches this account: ${found.attributes.seedId === need('APPLE_TEAM_ID') ? 'yes' : 'NO'}`);
  console.log(`${WIDGET_ID} (lock screen part): ${await findId(WIDGET_ID) ? 'registered' : 'not registered yet'}`);
  const apps = (await apple(`apps?filter[bundleId]=${APP_ID}`)).data.filter(a => a.attributes.bundleId === APP_ID);
  console.log(`App in App Store Connect: ${apps.length ? 'exists' : 'not created yet'}`);
}

const jobs = { register };
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const job = jobs[process.argv[2]];
  if (!job) { console.error('Use: node scripts/app-store.mjs register'); process.exit(1); }
  job().catch(e => { console.error(e.message); process.exit(1); });
}
