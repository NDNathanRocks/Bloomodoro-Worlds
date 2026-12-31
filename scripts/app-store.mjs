// Talks to App Store Connect from GitHub Actions, where the keys live.
// Only prints results picked by hand below: never a key, a token, the team ID,
// or Apple's raw replies, because this repo and its logs are public.
//   node scripts/app-store.mjs register   makes sure the bundle IDs exist, with Sign in with Apple and links on
//   node scripts/app-store.mjs key FILE   writes the key file for Xcode
//   node scripts/app-store.mjs builds     lists the newest TestFlight builds
//   node scripts/app-store.mjs testers    lets everyone on the team test every build in TestFlight
//   node scripts/app-store.mjs link       makes the public TestFlight link and asks Apple to review the newest build
import crypto from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const APP_ID = 'com.bloomodoro.worlds', APP_NAME = 'Bloomodoro Worlds';
const WIDGET_ID = 'com.bloomodoro.worlds.live';

const need = name => { const v = (process.env[name] || '').trim(); if (!v) throw new Error(`The secret ${name} is missing or empty.`); return v; };

// Pasting a .p8 file often loses its line breaks or its first and last lines, so
// rebuild it from the part that matters. Errors describe its shape, never its text.
export function readKey(raw, name = 'ASC_PRIVATE_KEY') {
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
  throw new Error(`${name} is not a readable key (${/BEGIN/.test(raw) ? 'has' : 'no'} BEGIN line, ${/END/.test(raw) ? 'has' : 'no'} END line, ${size}, ${/^[A-Za-z0-9+/=]*$/.test(core) ? 'only' : 'not only'} key characters). Paste the whole .p8 file again.`);
}

function token() {
  const enc = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const body = `${enc({ alg: 'ES256', kid: need('ASC_KEY_ID'), typ: 'JWT' })}.${enc({ iss: need('ASC_ISSUER_ID'), iat: now, exp: now + 600, aud: 'appstoreconnect-v1' })}`;
  const key = readKey(need('ASC_PRIVATE_KEY'));
  return `${body}.${crypto.sign('sha256', Buffer.from(body), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
}

async function apple(path, body, method = body ? 'POST' : 'GET') {
  const res = await fetch('https://api.appstoreconnect.apple.com/v1/' + path, {
    method,
    headers: { authorization: 'Bearer ' + token(), 'content-type': 'application/json' },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  const data = await res.json().catch(() => ({}));
  // Which box is wrong, never what is in it.
  const box = e => e.source?.pointer ? ` (${e.source.pointer})` : '';
  if (!res.ok) throw new Error(`Apple said no (${res.status}): ${(data.errors || []).map(e => `${e.code}, ${e.title}${box(e)}`).join('; ') || 'no reason given'}`);
  return data;
}

// Apple's filter also returns longer IDs that start the same, so match exactly.
const findId = async id => (await apple(`bundleIds?filter[identifier]=${id}&limit=200`)).data.find(b => b.attributes.identifier === id);

async function ensureId(id, name) {
  const found = await findId(id);
  if (found) { console.log(`${id}: already registered`); return found; }
  await apple('bundleIds', { data: { type: 'bundleIds', attributes: { identifier: id, name, platform: 'IOS' } } });
  const made = await findId(id);
  if (!made) throw new Error(`${id} was sent to Apple but is not in the list yet.`);
  console.log(`${id}: registered now`);
  return made;
}
const findApp = async () => (await apple(`apps?filter[bundleId]=${APP_ID}`)).data.find(a => a.attributes.bundleId === APP_ID);

async function register() {
  const app = await ensureId(APP_ID, APP_NAME);
  await ensureId(WIDGET_ID, 'Bloomodoro Lock Screen');
  console.log(`APPLE_TEAM_ID matches this account: ${app.attributes.seedId === need('APPLE_TEAM_ID') ? 'yes' : 'NO'}`);
  const has = async () => (await apple(`bundleIds/${app.id}/bundleIdCapabilities`)).data.some(c => c.attributes.capabilityType === 'APPLE_ID_AUTH');
  if (!await has()) {
    await apple('bundleIdCapabilities', { data: { type: 'bundleIdCapabilities',
      attributes: { capabilityType: 'APPLE_ID_AUTH', settings: [{ key: 'APPLE_ID_AUTH_APP_CONSENT', options: [{ key: 'PRIMARY_APP_CONSENT' }] }] },
      relationships: { bundleId: { data: { type: 'bundleIds', id: app.id } } } } });
  }
  // Lets invite links open the app.
  const links = async () => (await apple(`bundleIds/${app.id}/bundleIdCapabilities`)).data.some(c => c.attributes.capabilityType === 'ASSOCIATED_DOMAINS');
  if (!await links()) await apple('bundleIdCapabilities', { data: { type: 'bundleIdCapabilities', attributes: { capabilityType: 'ASSOCIATED_DOMAINS', settings: [] }, relationships: { bundleId: { data: { type: 'bundleIds', id: app.id } } } } });
  console.log(`Links that open the app: ${await links() ? 'on' : 'OFF'}`);
  console.log(`Sign in with Apple: ${await has() ? 'on' : 'OFF'}`);
  console.log(`App in App Store Connect: ${await findApp() ? 'exists' : 'not created yet'}`);
}

async function builds() {
  const app = await findApp();
  if (!app) throw new Error('The app is not in App Store Connect yet.');
  const { data } = await apple(`builds?filter[app]=${app.id}&sort=-uploadedDate&limit=5`);
  if (!data.length) console.log('Build: none yet');
  for (const b of data) console.log(`Build ${b.attributes.version}: ${b.attributes.processingState}, uploaded ${b.attributes.uploadedDate}`);
}

// TestFlight only shows a build to people who were added as testers. Names and email
// addresses are never printed.
async function testers() {
  const app = await findApp();
  if (!app) throw new Error('The app is not in App Store Connect yet.');
  let group = (await apple(`apps/${app.id}/betaGroups?limit=200`)).data.find(g => g.attributes.isInternalGroup);
  if (!group) {
    group = (await apple('betaGroups', { data: { type: 'betaGroups', attributes: { name: 'Team', isInternalGroup: true, hasAccessToAllBuilds: true }, relationships: { app: { data: { type: 'apps', id: app.id } } } } })).data;
    console.log('Internal testing group: made now');
  } else console.log('Internal testing group: already there');
  console.log(`The group gets every build: ${group.attributes.hasAccessToAllBuilds ? 'yes' : 'NO'}`);
  // Everyone who joined the team in App Store Connect may test, the owner included.
  const list = async () => (await apple(`betaGroups/${group.id}/betaTesters?limit=200`)).data;
  const users = (await apple('users?limit=200')).data, low = x => (x || '').toLowerCase();
  for (const { attributes: { username: email, firstName, lastName, roles = [] } } of users) {
    if ((await list()).some(t => low(t.attributes.email) === low(email))) continue;
    const who = roles.includes('ACCOUNT_HOLDER') ? 'Account owner' : `Team member (${roles.join(', ')})`;
    try {
      await apple('betaTesters', { data: { type: 'betaTesters', attributes: { email, firstName, lastName }, relationships: { betaGroups: { data: [{ type: 'betaGroups', id: group.id }] } } } });
      console.log(`${who}: added now`);
    } catch (e) { console.log(`${who}: not added. ${e.message}`); }
  }
  // Only counts, so nobody is named in the public log.
  const states = (await list()).map(x => x.attributes.state || 'unknown').sort().join(', ');
  const waiting = (await apple('userInvitations?limit=200')).data;
  console.log(`Team: ${users.length} joined, ${waiting.length} invited but not joined${waiting.length ? ` (${waiting.filter(w => new Date(w.attributes.expirationDate) < new Date()).length} expired)` : ''}`);
  console.log(`Testers in the group: ${states}`);
  const { data } = await apple(`builds?filter[app]=${app.id}&sort=-uploadedDate&limit=2`);
  for (const b of data) console.log(`Build ${b.attributes.version} for the team: ${(await apple(`builds/${b.id}/buildBetaDetail`)).data?.attributes.internalBuildState}`);
}

// A link anyone can use to test. It works once Apple has reviewed a build for outside testers.
const ABOUT = 'Bloomodoro Worlds is a cozy focus timer. Pick a tiny world, focus on your own or with friends, and every round you finish plants something new.';
const TRY = 'Type any name and press Continue. No account is needed. Start a round, lock the phone and see if the alert comes. Then invite a friend into your world and focus together. Rounds also work in airplane mode.';
async function link() {
  const app = await findApp(), lang = app.attributes.primaryLocale;
  const build = (await apple(`builds?filter[app]=${app.id}&filter[processingState]=VALID&filter[expired]=false&sort=-uploadedDate&limit=1`)).data[0];
  if (!build) throw new Error('There is no finished build yet.');
  // The support address is already public on the privacy page.
  const email = (await (await fetch('https://bloomodoro-worlds.onrender.com/privacy.html', { signal: AbortSignal.timeout(90000) })).text()).match(/mailto:([^"?]+)/)?.[1];
  if (!email) throw new Error('The privacy page has no support address.');
  // Fills in a text for the app or a build, unless the owner already wrote one.
  const write = async (type, parent, id, fields) => {
    const all = (await apple(`${parent}s/${id}/${type}?limit=50`)).data, old = all.find(x => x.attributes.locale === lang);
    const missing = Object.fromEntries(Object.entries(fields).filter(([k]) => !old?.attributes[k]));
    if (!old) await apple(type, { data: { type, attributes: { locale: lang, ...fields }, relationships: { [parent]: { data: { type: parent + 's', id } } } } });
    else if (Object.keys(missing).length) await apple(`${type}/${old.id}`, { data: { type, id: old.id, attributes: missing } }, 'PATCH');
  };
  await write('betaAppLocalizations', 'app', app.id, { description: ABOUT, feedbackEmail: email, privacyPolicyUrl: 'https://bloomodoro-worlds.onrender.com/privacy.html' });
  await write('betaBuildLocalizations', 'build', build.id, { whatsNew: TRY });
  const review = (await apple(`apps/${app.id}/betaAppReviewDetail`)).data;
  // Which boxes are filled in on the Test Information page, never what is in them.
  const filled = o => Object.entries(o).map(([k, v]) => `${k} ${v === null || v === '' ? 'EMPTY' : 'ok'}`).join(', ');
  for (const x of (await apple(`apps/${app.id}/betaAppLocalizations?limit=50`)).data) console.log(`Test Information, ${x.attributes.locale}${x.attributes.locale === lang ? ' (main language)' : ''}: ${filled(x.attributes)}`);
  console.log(`Review contact: ${filled(review.attributes)}`);
  // Apple takes the notes only together with someone to contact, and only the owner can say who.
  const empty = ['contactFirstName', 'contactLastName', 'contactPhone', 'contactEmail'].filter(k => !review.attributes[k]);
  if (!empty.length && !review.attributes.notes) await apple(`betaAppReviewDetails/${review.id}`, { data: { type: 'betaAppReviewDetails', id: review.id, attributes: { demoAccountRequired: false, notes: 'No account is needed: type any name and press Continue. People can report and block each other from a character or a post, and delete their account under You, Account.' } } }, 'PATCH');

  let group = (await apple(`apps/${app.id}/betaGroups?limit=200`)).data.find(g => !g.attributes.isInternalGroup);
  if (!group) group = (await apple('betaGroups', { data: { type: 'betaGroups', attributes: { name: 'Friends', publicLinkEnabled: true, feedbackEnabled: true }, relationships: { app: { data: { type: 'apps', id: app.id } } } } })).data;
  if (!group.attributes.publicLink) group = (await apple(`betaGroups/${group.id}`, { data: { type: 'betaGroups', id: group.id, attributes: { publicLinkEnabled: true } } }, 'PATCH')).data;
  console.log(`Public link: ${group.attributes.publicLink || 'not made yet'}`);

  if (empty.length) return console.log(`Not sent to Apple yet. The owner still has to fill in under Test Information: ${empty.join(', ')}`);
  await apple(`betaGroups/${group.id}/relationships/builds`, { data: [{ type: 'builds', id: build.id }] });
  const state = async () => (await apple(`builds/${build.id}/buildBetaDetail`)).data.attributes.externalBuildState;
  if (await state() === 'READY_FOR_BETA_SUBMISSION') await apple('betaAppReviewSubmissions', { data: { type: 'betaAppReviewSubmissions', relationships: { build: { data: { type: 'builds', id: build.id } } } } });
  console.log(`Build ${build.attributes.version} for everyone: ${await state()}`);
}

// Writes the key in the layout Xcode expects, readable only by this user.
async function key() {
  if (!process.argv[3]) throw new Error('Say where to write the key.');
  writeFileSync(process.argv[3], readKey(need('ASC_PRIVATE_KEY')).export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
}

const jobs = { register, builds, testers, link, key };
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const job = jobs[process.argv[2]];
  if (!job) { console.error('Use: node scripts/app-store.mjs register|builds|testers|link|key'); process.exit(1); }
  job().catch(e => { console.error(e.message); process.exit(1); });
}
