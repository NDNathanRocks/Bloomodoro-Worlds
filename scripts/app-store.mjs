// Talks to App Store Connect from GitHub Actions, where the keys live.
// Only prints results picked by hand below: never a key, a token, the team ID,
// or Apple's raw replies, because this repo and its logs are public.
//   node scripts/app-store.mjs register   makes sure the app's bundle ID exists
import crypto from 'node:crypto';

const APP_ID = 'com.bloomodoro.worlds', APP_NAME = 'Bloomodoro Worlds';
const WIDGET_ID = 'com.bloomodoro.worlds.live';

const need = name => { const v = (process.env[name] || '').trim(); if (!v) throw new Error(`The secret ${name} is missing or empty.`); return v; };

function token() {
  const enc = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const body = `${enc({ alg: 'ES256', kid: need('ASC_KEY_ID'), typ: 'JWT' })}.${enc({ iss: need('ASC_ISSUER_ID'), iat: now, exp: now + 600, aud: 'appstoreconnect-v1' })}`;
  let key;
  try { key = crypto.createPrivateKey(need('ASC_PRIVATE_KEY').replace(/\\n/g, '\n')); }
  catch { throw new Error('ASC_PRIVATE_KEY is not a readable key. Paste the whole .p8 file, with its BEGIN and END lines.'); }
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
const job = jobs[process.argv[2]];
if (!job) { console.error('Use: node scripts/app-store.mjs register'); process.exit(1); }
job().catch(e => { console.error(e.message); process.exit(1); });
