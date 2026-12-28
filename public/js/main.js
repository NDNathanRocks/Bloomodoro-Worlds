import { World, THEME_INFO, AvatarPreview } from './world.js';
import { createConnection, store } from './net.js';
import { Sound, MOODS as SOUND_MOODS, LockScreen } from './audio.js';
import { THEMES, LANDMARKS, cleanAvatar, dayKey, streak, emptyStats } from './room.js';
import { levelInfo, COSMETICS, BADGES, isUnlocked, unlockHint, xpFor, rewardsFor, PUBLIC_WORLD_LEVEL, PUBLIC_WORLD_LIMIT } from './progression.js';

const APP = 'Bloomodoro Worlds';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const svg = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const ICONS = {
  back: svg('<path d="M15 18l-6-6 6-6"/>'),
  invite: svg('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>'),
  soundOn: svg('<path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>'),
  soundOff: svg('<path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M22 9l-6 6M16 9l6 6"/>'),
  menu: svg('<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>'),
  skip: svg('<path d="M5 4l10 8-10 8V4zM19 5v14"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>'),
  close: svg('<path d="M18 6L6 18M6 6l12 12"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
  more: svg('<path d="M12 5v14M5 12h14"/>'),
  board: svg('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>'),
};
const EMOJI = ['🌱', '🔥', '💛', '🍵', '🙌'];
const EMOTES = [['wave', 'Wave'], ['cheer', 'Cheer'], ['dance', 'Dance'], ['hug', 'Hug'], ['water', 'Water'], ['sleep', 'Nap']];
const MORE_EMOJI = ['✨', '💪', '🌸', '😴', '🥳', '🎧', '📚', '☕'];
const MOODS = ['', '😊', '😌', '🔥', '😵‍💫', '🥱', '🤓', '🎧'];
const ACCENTS = ['#6b4f3a', '#2f5d62', '#6d3b55', '#b4472c', '#3b4a7a', '#f2f2f2', '#5f9a45', '#2a211c'];
const STARTER_COLORS = COSMETICS.color.filter(c => c.level === 1).map(c => c.id);

const sound = new Sound();
const lock = new LockScreen();
let friendsData = { friends: [], requests: [] }, roundMarks = new Set(), lastXpShown = -1, lockTick = 0, coach = null;
let conn, world, state = null, me = null, myStats = emptyStats();
let lastPhase = null, unread = 0, wakeLock = null, installEvt = null, nearId = null;
let profile = loadProfile();

function loadProfile() {
  let p = null; try { p = JSON.parse(store.get('fg.profile')); } catch {}
  return { name: p?.name || '', avatar: cleanAvatar(p?.avatar || { color: STARTER_COLORS[Math.floor(Math.random() * STARTER_COLORS.length)], hat: 'leaf' }) };
}
function saveProfile() { store.set('fg.profile', JSON.stringify(profile)); }
const myLevel = () => levelInfo(myStats.xp || 0);

// ------------------------------------------------------------------ boot

async function boot() {
  for (const [id, ic] of [['leaveBtn', 'back'], ['soundBtn', 'soundOff'], ['menuBtn', 'menu'], ['skipBtn', 'skip'], ['timerSettingsBtn', 'gear'], ['feedClose', 'close'], ['moreBtn', 'more'], ['boardBtn', 'board'], ['boardClose', 'close']]) $(id).innerHTML = ICONS[ic];
  $('inviteBtn').innerHTML = ICONS.invite.replace('<svg', '<svg width="18" height="18"') + '<span>Invite</span>';
  try { world = makeWorld(); }
  catch (e) {
    // No WebGL here (old device, or graphics turned off): keep everything else working.
    console.warn('3D unavailable', e);
    world = new FlatWorld();
    document.body.classList.add('flat');
    $('scene').remove();
  }
  world.setTheme('meadow');
  world.setGarden({ plants: samplePlants(), totalMin: 130 }, true);
  sound.setMood(store.get('fg.mood') || 'world');
  conn = await createConnection();
  wireConnection();
  wireRoomUI();
  if ('serviceWorker' in navigator && conn.mode === 'live') navigator.serviceWorker.register('sw.js').catch(() => {});
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
  await conn.restore();
  if (conn.user) { myStats = { ...emptyStats(), ...conn.user.stats }; if (!profile.name) { profile.name = conn.user.name; if (conn.user.avatar) profile.avatar = cleanAvatar(conn.user.avatar); saveProfile(); } }
  $('loading').classList.add('gone');
  if (world instanceof FlatWorld) toast('This browser can’t show the 3D world, so you’re seeing the simple view. Everything else works.');
  const invited = roomFromUrl();
  if (conn.user && invited) return enterRoom(invited);
  showWelcome(invited);
}

// Stand-in for the 3D world when WebGL isn't available.
class FlatWorld {
  // a simple drawn flower stands in for the 3D world
  constructor() {
    this.controls = { autoRotate: false }; this.quietNext = false; this.phase = 'idle';
    this.el = document.createElement('div'); this.el.id = 'flatBloom';
    this.el.innerHTML = `<div class="fbGlow"></div><div class="fbHead">${Array.from({ length: 10 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}${Array.from({ length: 7 }, (_, i) => `<i class="in" style="--i:${i}"></i>`).join('')}<b></b></div><div class="fbStem"></div>`;
    $('stage').appendChild(this.el);
  }
  setTheme(t) { document.body.dataset.world = t; }
  setPhase(phase, progress) {
    if (phase !== this.phase) { if (this.phase === 'focus' && phase === 'break') this.fullBloom(); this.phase = phase; }
    this.el.style.setProperty('--open', phase === 'focus' ? progress : phase === 'break' ? 1 : 0.05);
  }
  bloomPulse() { this.el.classList.remove('pulse'); void this.el.offsetWidth; this.el.classList.add('pulse'); }
  fullBloom() { this.el.classList.remove('burst'); void this.el.offsetWidth; this.el.classList.add('burst'); }
  setGarden() {} setMembers() {} moveMember() {} emote() {} say() {} float() {} burst() {} burstAt() {}
  walkMe() {} focusOn() {} setShift() {} nearby() { return null; }
}

function makeWorld() {
  return new World($('scene'), $('overlay'), {
    onGroundTap: (x, z, fromKeys) => {
      if (!state) return;
      if (!fromKeys) world.walkMe(x, z);
      conn.act({ type: 'move', pos: [x, z] });
      hideWalkHint();
      coachEvent('move');
    },
    onAvatarTap: id => state && openMember(id),
  });
}

function samplePlants() {
  const kinds = ['tulip', 'sunflower', 'fern', 'mushroom', 'bush', 'lily', 'sapling'];
  return Array.from({ length: 12 }, (_, i) => { const a = i * 2.4, r = 2.2 + Math.sqrt(i / 12) * 5.4; return { id: 's' + i, kind: kinds[i % 7], x: Math.cos(a) * r, z: Math.sin(a) * r, g: 0.4 + (i % 3) * 0.3, color: STARTER_COLORS[i % 4] }; });
}

function roomFromUrl() {
  const m = location.pathname.match(/\/r\/([A-Za-z0-9]{4,12})$/);
  if (m) return m[1].toLowerCase();
  const q = new URLSearchParams(location.search).get('room');
  return q && /^[A-Za-z0-9]{4,12}$/.test(q) ? q.toLowerCase() : null;
}
function inviteLink(id) { return `${location.origin}${location.pathname}?room=${id}`; }
function greeting() { const h = new Date().getHours(); return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 22 ? 'Good evening' : 'Hello, night owl'; }

// ---------------------------------------------------------------- welcome
function showWelcome(invited) {
  $('room').hidden = true;
  $('welcome').hidden = false;
  world.setShift(0);
  world.setTheme('meadow');
  world.setMembers([], null);
  world.controls.autoRotate = true;
  $('demoNote').hidden = conn.mode !== 'demo';
  if (conn.user) return showLobby(invited);
  $('signin').hidden = false; $('lobby').hidden = true;
  $('guestName').value = profile.name || '';
  if (invited) $('lede').textContent = 'A friend invited you to their garden. Pick a name and hop in.';
  if (conn.config.googleClientId) setupGoogle(invited);
  $('guestForm').onsubmit = async e => {
    e.preventDefault();
    const name = $('guestName').value.trim().slice(0, 24) || 'Friend';
    profile.name = name; saveProfile();
    try { const u = await conn.signInGuest(name); myStats = { ...emptyStats(), ...u.stats }; sound.start(); invited ? enterRoom(invited) : showLobby(); }
    catch (err) { toast(err.message); }
  };
}

function setupGoogle(invited) {
  const go = () => {
    window.google.accounts.id.initialize({
      client_id: conn.config.googleClientId,
      callback: async res => {
        try {
          const u = await conn.signInGoogle(res.credential);
          myStats = { ...emptyStats(), ...u.stats };
          profile.name = profile.name || u.name;
          if (u.avatar) profile.avatar = cleanAvatar(u.avatar);
          saveProfile();
          invited ? enterRoom(invited) : showLobby();
        } catch (err) { toast(err.message); }
      },
    });
    window.google.accounts.id.renderButton($('gbtn'), { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: 300 });
    $('gbtn').hidden = false; $('orline').hidden = false;
  };
  if (window.google?.accounts) return go();
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = go;
  document.head.appendChild(s);
}

function showLobby(invited) {
  if (invited) return enterRoom(invited);
  $('signin').hidden = true; $('lobby').hidden = false;
  const lv = myLevel();
  $('helloLine').innerHTML = `${esc(greeting())}, <b>${esc(profile.name || conn.user.name)}</b>.`;
  $('lobbyLevel').innerHTML = `<span class="lvChip">Level ${lv.level} · ${esc(lv.title)}<em>${lv.into} / ${lv.need} XP</em></span><span class="xpBar"><i style="width:${Math.round(lv.pct * 100)}%"></i></span>`;
  $('signOut').onclick = () => { conn.signOut(); store.del('fg.profile'); profile = loadProfile(); myStats = emptyStats(); showWelcome(); };
  $('editAvatar1').onclick = () => openAvatar();
  $('journey1').onclick = () => openJourney();
  let pick = 'meadow';
  const renderWorlds = () => {
    $('worldPick').innerHTML = THEMES.map(t => `<button type="button" class="world w-${t}" data-t="${t}" aria-pressed="${t === pick}">${THEME_INFO[t].label}</button>`).join('');
    $('worldPick').querySelectorAll('button').forEach(b => b.onclick = () => { pick = b.dataset.t; world.setTheme(pick); renderWorlds(); });
  };
  renderWorlds();
  $('createForm').onsubmit = async e => {
    e.preventDefault();
    sound.start();
    try { enterRoom(await conn.create({ name: $('roomName').value.trim() || `${profile.name || 'Our'}'s garden`, theme: pick, isPublic: $('makePublic').checked })); }
    catch (err) { toast(err.message); }
  };
  $('joinForm').onsubmit = e => {
    e.preventDefault();
    const m = $('joinCode').value.trim().match(/(?:\/r\/|room=)?([A-Za-z0-9]{4,12})\/?$/);
    if (!m) return toast('That doesn’t look like an invite link.');
    sound.start();
    enterRoom(m[1].toLowerCase());
  };
  const canList = lv.level >= PUBLIC_WORLD_LEVEL;
  $('makePublic').disabled = !canList; $('makePublic').checked = false;
  $('publicLabel').textContent = canList ? `List it in community worlds so anyone can join (up to ${PUBLIC_WORLD_LIMIT})` : `Listing worlds for everyone opens at level ${PUBLIC_WORLD_LEVEL}`;
  renderTutorialBox();
  loadFriends();
  loadWorlds();
  const rec = conn.mode === 'live' ? (conn.user.rooms || []).slice().reverse() : [];
  const names = conn.user.roomNames || {};
  $('recent').innerHTML = rec.length ? '<p class="fine" style="width:100%">Jump back in</p>' + rec.map(r => `<button class="btn small" data-r="${esc(r)}">${esc(names[r] || r)}</button>`).join('') : '';
  $('recent').querySelectorAll('[data-r]').forEach(b => b.onclick = () => enterRoom(b.dataset.r));
  checkUnseen();
}

// ------------------------------------------------------------------ room
async function enterRoom(id) {
  try {
    world.quietNext = true;
    const r = await conn.join(id, { name: profile.name || conn.user?.name, avatar: profile.avatar });
    me = r.me;
    $('welcome').hidden = true; $('room').hidden = false;
    world.setShift(innerHeight > 560 ? 0.17 : 0.1);
    $('feedList').innerHTML = '';
    if (conn.mode === 'live') history.replaceState(null, '', `${location.pathname}?room=${id}`);
    world.controls.autoRotate = true;
    setTimeout(() => world.focusOn(me), 1200);
    if (store.get('fg.sound') !== 'off') { sound.setOn(true); updateSoundBtn(); }
    addFeed({ kind: 'system', text: conn.mode === 'demo' ? 'Preview garden: Juniper, Milo and Saffron are pretend friends, and rounds count 10x toward levels.' : 'Tip: share the invite link so friends can join you.' });
    renderLevel();
  } catch (err) {
    toast(err.message);
    if (conn.mode === 'live') history.replaceState(null, '', location.pathname);
    showWelcome();
  }
}

function wireConnection() {
  conn.on('state', s => applyState(s));
  conn.on('stats', s => { myStats = { ...emptyStats(), ...s }; renderLevel(); });
  conn.on('progress', p => onProgress(p));
  conn.on('friends', f => { friendsData = f; renderFriends(); });
  conn.on('friendRequest', f => toast(`${f.name} wants to be friends`, 'warm', { label: 'Accept', fn: () => conn.friend('accept', f.from) }));
  conn.on('move', mv => world.moveMember(mv.id, mv.pos));
  conn.on('fx', fx => handleFx(fx));
  conn.on('link', st => { $('linkDot').classList.toggle('off', st !== 'online'); $('linkDot').title = st === 'online' ? 'Connected' : 'Reconnecting…'; if (st === 'offline') toast('Lost connection. Reconnecting…'); });
  conn.on('fatal', msg => { toast(msg); conn.signOut(); showWelcome(); });
}

function applyState(s) {
  const prev = state;
  state = s;
  world.setTheme(s.theme);
  if (prev?.theme !== s.theme) sound.setTheme(s.theme);
  world.setGarden(s.garden);
  world.setMembers(s.members, me);
  $('roomTitle').textContent = s.name;
  $('roomWorld').textContent = `${THEME_INFO[s.theme].label} · ${dur(s.garden.totalMin)} grown`;
  const online = s.members.filter(m => m.online);
  $('faces').innerHTML = online.slice(0, 5).map(m => `<button class="face" data-id="${esc(m.id)}" data-status="${esc(m.status)}" style="background:${esc(m.avatar.color)}" title="${esc(m.name)}">${esc((m.name[0] || '?').toUpperCase())}</button>`).join('') + (online.length > 5 ? `<span class="face more">+${online.length - 5}</span>` : '');
  $('faces').querySelectorAll('[data-id]').forEach(b => b.onclick = () => openMember(b.dataset.id));
  $('boardBtn').hidden = !(s.official || s.isPublic);
  if (!$('boardPanel').hidden) renderBoard();
  if (s.phase !== lastPhase) {
    if (lastPhase === 'focus' && s.phase === 'break') lastRoundDoneAt = Date.now();
    roundMarks = new Set(); lastXpShown = -1;
    if (s.phase === 'focus') coachEvent('start');
    if (s.phase === 'idle') lock.stop();
    if (s.phase === 'focus') {
      requestWake();
      // everyone's intention floats up as the round begins
      for (const m of (prev?.members || s.members)) if (m.intent && m.online) world.say(m.id, m.intent, 'thought', 7000);
    } else releaseWake();
    lastPhase = s.phase;
  }
  const mine = s.members.find(m => m.id === me);
  if (mine && document.activeElement !== $('intentIn')) $('intentIn').value = mine.intent || '';
  renderTimer();
}

// --------------------------------------------------------------- timer
function timeLeft() {
  const len = (state.phase === 'break' ? (state.breakKind === 'long' ? state.settings.longMin : state.settings.shortMin) : state.settings.focusMin) * 60000;
  if (state.phase === 'idle') return { left: len, len };
  if (state.pausedLeft) return { left: state.pausedLeft, len };
  return { left: Math.max(0, state.endsAt - conn.serverNow()), len };
}
const dur = min => min < 60 ? `${Math.round(min)} min` : `${Math.round(min / 6) / 10}h`;
const fmt = ms => { const s = Math.ceil(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

function renderTimer() {
  if (!state) return;
  const { left, len } = timeLeft();
  const ph = state.phase, paused = !!state.pausedLeft;
  $('timerCard').dataset.phase = ph;
  $('clock').textContent = fmt(left);
  const progress = ph === 'idle' ? 0 : 1 - left / len;
  $('roundBar').style.width = (progress * 100).toFixed(1) + '%';
  world.setPhase(ph, ph === 'focus' ? progress : 0);
  $('phaseChip').textContent = ph === 'focus' ? (paused ? 'Paused' : 'Focusing together') : ph === 'break' ? (state.breakKind === 'long' ? 'Long break' : 'Short break') + (paused ? ', paused' : '') : 'Ready when you are';
  $('roundInfo').textContent = ph === 'idle' ? `${state.settings.focusMin} min` : `Round ${state.round}`;
  const focusing = state.members.filter(m => m.online && m.status === 'focusing').length;
  $('hint').textContent = ph === 'focus' ? (focusing > 1 ? `${focusing} of you are focusing. The bloom opens as you go.` : 'The bloom in the middle opens as you go.')
    : ph === 'break' ? 'Stretch, sip something, wander over to a friend.' : state.official ? 'This world starts the next round by itself.' : '';
  $('intentRow').hidden = ph !== 'idle';
  const isHost = state.hostId === me, official = !!state.official;
  const host = state.members.find(m => m.id === state.hostId);
  $('hostChip').textContent = official ? 'Community world' : isHost ? 'You’re the host' : host ? `Host: ${host.name}` : '';
  const btn = $('mainBtn');
  btn.className = 'btn big ' + (ph === 'break' ? 'break' : 'primary');
  btn.disabled = false;
  if (official) { btn.textContent = ph === 'break' ? 'Break time' : 'Focusing together'; btn.disabled = true; }
  else if (isHost) btn.textContent = ph === 'idle' ? 'Start focus' : paused ? 'Resume' : 'Pause';
  else if (ph === 'idle') { btn.textContent = `Waiting for ${host?.name || 'the host'}`; btn.disabled = true; }
  else if (paused) { btn.textContent = `Paused by ${state.pausedBy || 'the host'}`; btn.disabled = true; }
  else btn.textContent = 'Ask to pause';
  $('skipBtn').hidden = ph === 'idle' || !isHost;
  $('timerSettingsBtn').hidden = !isHost;
  // make a pause impossible to miss
  $('pausedBanner').hidden = !paused;
  if (paused) $('pausedBanner').textContent = `Paused by ${state.pausedBy || 'the host'} for everyone`;
  document.body.classList.toggle('isPaused', paused);
  $('clock').classList.toggle('final', ph === 'focus' && !paused && left < 10500 && left > 0);
  gamify(ph, paused, left, len, progress);
  updateLock(ph, paused, left, len);
  document.title = ph === 'idle' ? APP : `${fmt(left)} · ${ph === 'focus' ? 'Focus' : 'Break'}`;
  // gentle nearby interaction during breaks
  const near = ph !== 'focus' ? world.nearby() : null;
  if (near !== nearId) {
    nearId = near;
    const m = state.members.find(x => x.id === near);
    $('nearPill').hidden = !m;
    if (m) $('nearPill').innerHTML = `<button class="btn small" data-a="highfive">High five ${esc(m.name)}</button><button class="btn small" data-a="hug">Hug</button>`;
  }
}
setInterval(renderTimer, 250);
addEventListener('pointerdown', () => { if (sound.ctx?.state === 'suspended') sound.ctx.resume(); if (state && state.phase !== 'idle' && !lock.on && store.get('fg.lock') !== 'off') startLock(); });

// ---------------------------------------------------------- rewards
function gamify(ph, paused, left, len, progress) {
  const box = $('xpLive');
  if (ph !== 'focus') { box.hidden = true; return; }
  const mins = Math.floor((len - left) / 60000);
  const together = state.members.filter(m => m.online && m.status === 'focusing').length > 1;
  const xp = xpFor(mins, together ? 2 : 1);
  const roundsToday = Math.round((myStats.days?.[dayKey()] || 0) / Math.max(1, state.settings.focusMin));
  box.hidden = false;
  if (xp !== lastXpShown) {
    box.innerHTML = `<span class="xpNum">+${xp} XP</span>${together ? '<span class="chipX">x1.2 together</span>' : ''}${roundsToday ? `<span class="chipX">round ${roundsToday + 1} today</span>` : ''}`;
    if (lastXpShown >= 0 && xp > lastXpShown && !paused) { box.querySelector('.xpNum').classList.add('bump'); floatXp(xp - lastXpShown); }
    lastXpShown = xp;
  }
  if (paused) return;
  for (const [mark, text, emoji] of [[0.25, 'A quarter of the way', '🌱'], [0.5, 'Halfway there', '🌷'], [0.75, 'Almost there', '✨']]) {
    if (progress >= mark && !roundMarks.has(mark)) {
      roundMarks.add(mark);
      if (progress - mark < 0.05) { milestone(`${emoji} ${text}`); sound.chime(0.05, true); world.bloomPulse(mark === 0.75 ? 1.4 : 1); }
    }
  }
}
function floatXp(n) {
  const el = document.createElement('div'); el.className = 'xpFloat'; el.textContent = `+${n} XP`;
  $('timerCard').appendChild(el); setTimeout(() => el.remove(), 1600);
}
function milestone(text) {
  const m = $('milestone'); m.textContent = text; m.hidden = false;
  m.classList.remove('show'); void m.offsetWidth; m.classList.add('show');
  clearTimeout(m._t); m._t = setTimeout(() => (m.hidden = true), 2600);
}
function roundSummary(fx) {
  const mins = state?.settings.focusMin || 25;
  const together = (state?.members.filter(m => m.online).length || 1) > 1;
  const xp = xpFor(mins, together ? 2 : 1);
  const el = $('roundDone');
  // let the flower burst open first, then show what you earned
  setTimeout(() => {
    el.innerHTML = `<div class="rdCard"><div class="rdMark"><span></span></div><p class="rdKicker">Full bloom</p><h2>Round complete</h2><div class="rdXp">+<span id="rdNum">0</span> XP</div><p>A new sprout joined your garden${together ? ', with the together bonus' : ''}.</p></div>`;
    el.hidden = false; el.classList.remove('out');
    confetti(70);
    let n = 0; const step = Math.max(1, Math.round(xp / 30));
    const iv = setInterval(() => { n = Math.min(xp, n + step); const x = $('rdNum'); if (x) x.textContent = n; if (n >= xp) clearInterval(iv); }, 35);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => { el.hidden = true; }, 500); }, 3600);
  }, 1500);
}
function updateLock(ph, paused, left, len) {
  if (ph === 'idle' || !lock.on) return;
  if (Date.now() - lockTick < 1000) return;
  lockTick = Date.now();
  lock.update({ title: `${fmt(left)} left · ${paused ? 'Paused' : ph === 'focus' ? 'Focusing' : 'Break'}`, artist: `${state.name} · ${state.members.filter(m => m.online).length} here`, len, left, paused });
}
function startLock() {
  lock.start({
    pause: () => { if (state?.hostId === me) conn.act({ type: 'pause' }); else conn.act({ type: 'askPause' }); },
    play: () => { if (state?.hostId === me && state.pausedLeft) conn.act({ type: 'resume' }); },
  });
}

// a small confetti burst drawn on a canvas over everything
function confetti(n = 120) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = $('confetti'), g = c.getContext('2d');
  c.width = innerWidth * devicePixelRatio; c.height = innerHeight * devicePixelRatio; g.scale(devicePixelRatio, devicePixelRatio);
  const colors = ['#e8826b', '#f2c46d', '#9cc49a', '#f4b6c2', '#a9cfd6', '#c9b8e0', '#fbe1e6'];
  const parts = Array.from({ length: n }, () => ({ x: innerWidth / 2 + (Math.random() - 0.5) * 120, y: innerHeight * 0.45, vx: (Math.random() - 0.5) * 9, vy: -Math.random() * 11 - 4, r: Math.random() * 6 + 4, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.3, c: colors[Math.floor(Math.random() * colors.length)], round: Math.random() < 0.4 }));
  let t = 0;
  const tick = () => {
    g.clearRect(0, 0, innerWidth, innerHeight); t++;
    for (const p of parts) { p.vy += 0.28; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va; g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c; g.globalAlpha = Math.max(0, 1 - t / 140); if (p.round) { g.beginPath(); g.arc(0, 0, p.r / 2, 0, 7); g.fill(); } else g.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); g.restore(); }
    if (t < 140) requestAnimationFrame(tick); else g.clearRect(0, 0, innerWidth, innerHeight);
  };
  tick();
}

function renderLevel() {
  const lv = myLevel();
  $('levelBtn').innerHTML = `<span class="lvRing" style="--p:${lv.pct}"><b>${lv.level}</b></span>`;
  $('levelBtn').title = `Level ${lv.level} · ${lv.title}`;
  const today = myStats.days?.[dayKey()] || 0, goal = myStats.goal || 100;
  $('goalFill').style.width = Math.min(100, (today / goal) * 100) + '%';
  $('goalText').textContent = `${Math.round(today)} / ${goal} min today`;
}

async function requestWake() { try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {} }
function releaseWake() { try { wakeLock?.release(); } catch {} wakeLock = null; }
document.addEventListener('visibilitychange', () => {
  if (!state) return;
  conn.act({ type: 'away', away: document.hidden });
  if (!document.hidden && state.phase === 'focus') requestWake();
});

// ------------------------------------------------------------------ fx
// small lists kept on this device
const jget = k => { try { const v = JSON.parse(store.get(k) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const jset = (k, v) => store.set(k, JSON.stringify(v));
// People you've muted stay muted for you on this device.
const muted = new Set(jget('fg.muted'));
const isMuted = id => muted.has(id);
function setMuted(id, on) { on ? muted.add(id) : muted.delete(id); jset('fg.muted', [...muted]); }
function nameOf(id) { return state?.members.find(m => m.id === id)?.name || 'Someone'; }

function handleFx(fx) {
  switch (fx.kind) {
    case 'system':
      addFeed(fx);
      if (fx.chime === 'done') { lastRoundDoneAt = Date.now(); sound.done(); for (const m of state?.members || []) if (m.online) world.float(m.id, '🌸'); notify('Round done', fx.text); if (state?.members.find(m => m.id === me)?.status !== 'away') roundSummary(fx); setTimeout(askReflection, 3600); coachEvent('done'); }
      if (fx.chime === 'start') { sound.start_(); if (document.hidden) notify(APP, fx.text); }
      break;
    case 'react': world.float(fx.from, fx.emoji); sound.pop(); if (fx.from === me) coachEvent('react'); break;
    case 'paused':
      addFeed(fx); sound.nudge();
      if (fx.from !== me) { toast(`${fx.name} paused the timer for everyone`, 'warm'); navigator.vibrate?.(80); notify('Timer paused', fx.text); }
      break;
    case 'resumed': addFeed(fx); if (fx.from !== me) { toast(`${fx.name} resumed the timer`); sound.start_(); } break;
    case 'denied': if (fx.to === me) toast(fx.text); break;
    case 'askPause':
      if (fx.to === me) { sound.nudge(); toast(`${fx.name} asked to pause`, 'warm', { label: 'Pause for all', fn: () => conn.act({ type: 'pause' }) }); notify(`${fx.name} asked to pause`, 'Tap to open the garden.'); }
      else if (fx.from === me) toast('Asked the host to pause');
      break;
    case 'post': if (isMuted(fx.from)) break; if (!$('boardPanel').hidden) renderBoard(); else if (fx.from !== me) toast(`${fx.name} posted on the board`); break;
    case 'emote':
      world.emote(fx.from, fx.emote);
      if (fx.emote === 'cheer') world.float(fx.from, '🎉');
      if (fx.emote === 'hug') world.float(fx.from, '🤗');
      if (fx.emote === 'sleep') world.say(fx.from, 'napping…', 'thought', 4000);
      break;
    case 'highfive':
      world.emote(fx.from, 'highfive'); world.emote(fx.to, 'highfive');
      world.float(fx.from, '🙌'); sound.chime(0.06, true);
      if (fx.to === me) toast(`${fx.name} gave you a high five`, 'warm', { label: 'High five back', fn: () => conn.act({ type: 'highfive', to: fx.from }) });
      break;
    case 'thought': if (isMuted(fx.from)) break; world.say(fx.from, fx.text, 'thought', 7000); addFeed({ kind: 'system', text: `${nameOf(fx.from)} is thinking: “${fx.text}”` }); break;
    case 'chat':
      if (isMuted(fx.from)) break;
      world.say(fx.from, fx.text, 'chat', 5000); addFeed(fx);
      if (fx.from !== me && $('feed').hidden) { unread++; $('chatBadge').hidden = false; $('chatBadge').textContent = unread; sound.pop(); }
      break;
    case 'nudge':
      if (fx.to === me) {
        sound.nudge(); navigator.vibrate?.([60, 40, 60]);
        $('timerCard').classList.remove('shake'); void $('timerCard').offsetWidth; $('timerCard').classList.add('shake');
        toast(`${fx.name} nudged you. You’ve got this.`, 'warm', { label: 'Nudge back', fn: () => conn.act({ type: 'nudge', to: fx.from }) });
        notify(`${fx.name} nudged you`, 'Come back and focus together.');
        world.float(me, '👉');
      } else if (fx.from === me) toast(`You nudged ${fx.toName}`);
      else addFeed({ kind: 'system', text: `${fx.name} nudged ${fx.toName}` });
      break;
    case 'cheerAll':
      for (const m of state.members) world.float(m.id, '🎉');
      addFeed({ kind: 'system', text: `${fx.name} cheered everyone on` });
      sound.chime();
      break;
    case 'levelup':
      world.emote(fx.from, 'levelup');
      if (fx.from === me) confetti(160);
      if (fx.from !== me) { addFeed({ kind: 'system', text: `${fx.name} reached level ${fx.level}` }); }
      break;
  }
}

const KIND_LABEL = { pet: 'Pet', hat: 'Headwear', extra: 'Accessory' };
// Put new things on straight away, so an unlock is something you can see.
function wearNew(items) {
  const a = { ...profile.avatar };
  for (const k of ['pet', 'hat', 'extra']) { const it = items.find(u => u.kind === k); if (it) a[k] = it.id; }
  profile.avatar = cleanAvatar(a, myLevel().level, myStats.badges || []); saveProfile();
  if (state) conn.act({ type: 'avatar', avatar: profile.avatar, name: profile.name });
  markSeen(items);
}
const seenKey = () => 'fg.seen.' + (conn.user?.id || 'demo');
function markSeen(items) { const seen = new Set(jget(seenKey())); items.forEach(i => seen.add(i.kind + ':' + i.id)); jset(seenKey(), [...seen]); }
// Anything unlocked that you haven't been shown yet (for example a new pet added to a milestone you already have).
function unseenUnlocks() {
  const seen = new Set(jget(seenKey())), lv = myLevel().level, badges = myStats.badges || [];
  const out = [];
  for (const [kind, list] of Object.entries(COSMETICS)) if (kind !== 'color') for (const c of list) if (c.id !== 'none' && (c.badge || c.level > 1) && isUnlocked(kind, c.id, lv, badges) && !seen.has(kind + ':' + c.id)) out.push({ kind, ...c });
  return out;
}
function showUnlocks(items, { title, sub, level, badges = [] }) {
  const rows = [
    ...badges.map(id => { const b = BADGES.find(x => x.id === id); if (!b) return ''; const r = rewardsFor(id); return `<li class="ul-badge"><span class="ulIcon">✦</span><div><b>${esc(b.label)}</b><small>${esc(b.text)}${r.length ? ` · unlocks ${esc(r.map(x => x.label).join(' and '))}` : ''}</small></div></li>`; }),
    ...items.map(u => `<li><span class="ulIcon">${u.kind === 'pet' ? '🐾' : u.kind === 'hat' ? '🎩' : '✿'}</span><div><b>${esc(u.label)}</b><small>${KIND_LABEL[u.kind] || 'Item'}</small></div></li>`),
  ].join('');
  dialog(`<div class="celebrate">${level ? `<div class="bigLv">${level}</div>` : '<div class="bigLv star">✦</div>'}
    <h2>${esc(title)}</h2><p>${esc(sub)}</p>
    <ul class="unlocks">${rows}</ul></div>
    <div class="dlgFoot">${items.length ? '<button class="btn" type="button" id="lookAv">See wardrobe</button><button class="btn primary" type="button" id="wearIt">Wear it now</button>' : '<button class="btn primary">Lovely</button>'}</div>`, b => {
    b.querySelector('#wearIt')?.addEventListener('click', () => { wearNew(items); dlg.close(); toast(`You're wearing your new ${items.length > 1 ? 'things' : items[0].label}. Change anytime in Your character.`, 'warm'); });
    b.querySelector('#lookAv')?.addEventListener('click', () => { markSeen(items); openAvatar(); });
  });
}

let lastRoundDoneAt = 0;
function onProgress(p) {
  // let the round's full bloom and summary play first
  const wait = lastRoundDoneAt + 5800 - Date.now();
  if (wait > 0) return setTimeout(() => onProgress(p), wait);
  renderLevel();
  if (p.bonus && p.toLevel === p.fromLevel) toast(`+${p.bonus} XP for finishing the tutorial`, 'warm');
  if (p.toLevel > p.fromLevel || p.unlocks.length || p.newBadges.length) {
    sound.done();
    if (p.toLevel > p.fromLevel) confetti(180);
    const lv = myLevel(), up = p.toLevel > p.fromLevel;
    showUnlocks(p.unlocks, {
      level: up ? lv.level : 0,
      title: up ? `Level ${lv.level}: ${lv.title}` : 'You earned a milestone',
      sub: p.unlocks.length ? 'Here’s what’s new for your character:' : up ? 'Your focus is paying off.' : 'Nice work.',
      badges: p.newBadges,
    });
    markSeen(p.unlocks);
  }
}
function checkUnseen() {
  const items = unseenUnlocks(); if (!items.length) return;
  setTimeout(() => {
    if (dlg.open) return;
    showUnlocks(items, { title: 'New in your wardrobe', sub: 'You’ve unlocked these with your milestones and levels:' });
    markSeen(items);
  }, 900);
}

function askReflection() {
  setTimeout(() => {
    document.querySelectorAll('.toast.reflect').forEach(x => x.remove());
    const t = document.createElement('div'); t.className = 'toast reflect';
    t.innerHTML = '<span>How did that round feel?</span><div class="row"><button class="btn small" data-f="great">Great</button><button class="btn small" data-f="okay">Okay</button><button class="btn small" data-f="meh">Meh</button></div>';
    t.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { conn.reflect(b.dataset.f); t.remove(); if (b.dataset.f === 'meh') toast('Thanks for being honest. A short walk can help.'); });
    $('toasts').appendChild(t);
    setTimeout(() => t.remove(), 12000);
  }, 1600);
}

function addFeed(fx) {
  const li = document.createElement('li');
  if (fx.kind === 'chat') { li.className = 'msg' + (fx.from === me ? ' mine' : ''); li.innerHTML = '<b></b><span></span>'; li.querySelector('b').textContent = fx.from === me ? 'You' : fx.name; li.querySelector('span').textContent = fx.text; }
  else { li.className = 'sys'; li.textContent = fx.text; }
  const list = $('feedList'); list.appendChild(li);
  while (list.children.length > 120) list.firstChild.remove();
  list.scrollTop = list.scrollHeight;
}

function notify(title, body) {
  if (!document.hidden || store.get('fg.notify') !== 'on' || !('Notification' in window) || Notification.permission !== 'granted') return;
  try { new Notification(title, { body, icon: 'icons/icon-192.png', tag: 'bloomodoro' }); } catch {}
}

function toast(text, kind = '', action = null) {
  const t = document.createElement('div'); t.className = 'toast ' + kind;
  const span = document.createElement('span'); span.textContent = text; t.appendChild(span);
  if (action) { const b = document.createElement('button'); b.className = 'btn small'; b.textContent = action.label; b.onclick = () => { action.fn(); t.remove(); }; t.appendChild(b); }
  $('toasts').appendChild(t);
  while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
  setTimeout(() => t.remove(), action ? 7000 : 3800);
}

let walkHintDone = false;
function hideWalkHint() { if (!walkHintDone) { walkHintDone = true; $('walkHint').classList.add('gone'); } }
setTimeout(hideWalkHint, 12000);

// --------------------------------------------------------------- room UI
function wireRoomUI() {
  $('emojiRow').innerHTML = EMOJI.map(e => `<button aria-label="Send ${e}">${e}</button>`).join('');
  $('emojiRow').querySelectorAll('button').forEach((b, i) => b.onclick = () => { sound.start(); conn.act({ type: 'react', emoji: EMOJI[i] }); b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); });
  $('tray').innerHTML = `<div class="emojis">${MORE_EMOJI.map(e => `<button data-x="${e}" aria-label="Send ${e}">${e}</button>`).join('')}</div>
    <div class="emotes">${EMOTES.map(([k, l]) => `<button class="btn" data-e="${k}">${l}</button>`).join('')}<button class="btn" id="thoughtBtn">Share a thought</button></div>`;
  $('tray').querySelectorAll('[data-x]').forEach(b => b.onclick = () => conn.act({ type: 'react', emoji: b.dataset.x }));
  $('tray').querySelectorAll('[data-e]').forEach(b => b.onclick = () => { conn.act({ type: 'emote', emote: b.dataset.e }); closeTray(); });
  $('thoughtBtn').onclick = () => { closeTray(); openThought(); };
  $('moreBtn').onclick = () => { $('tray').hidden = !$('tray').hidden; $('moreBtn').classList.toggle('on', !$('tray').hidden); };
  $('nearPill').onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a || !nearId) return; if (a === 'highfive') conn.act({ type: 'highfive', to: nearId }); else conn.act({ type: 'emote', emote: 'hug' }); };
  $('intentIn').onchange = () => conn.act({ type: 'intent', text: $('intentIn').value });
  $('intentIn').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('intentIn').blur(); $('mainBtn').click(); } };
  $('mainBtn').onclick = () => {
    sound.start();
    if (!state) return;
    if (state.official) return;
    if (state.hostId !== me) { if (state.phase !== 'idle' && !state.pausedLeft) conn.act({ type: 'askPause' }); return; }
    if (state.phase === 'idle') { if ($('intentIn').value.trim()) conn.act({ type: 'intent', text: $('intentIn').value }); conn.act({ type: 'start' }); startLock(); }
    else conn.act({ type: state.pausedLeft ? 'resume' : 'pause' });
    if ('Notification' in window && Notification.permission === 'default' && !store.get('fg.notify')) {
      Notification.requestPermission().then(p => store.set('fg.notify', p === 'granted' ? 'on' : 'off')).catch(() => {});
    }
  };
  $('skipBtn').onclick = () => confirmDlg('Skip ahead?', state.phase === 'focus' ? 'Skipping moves everyone to a break, and this round won’t grow the garden.' : 'This ends the break for everyone.', 'Skip', () => conn.act({ type: 'skip' }));
  $('timerSettingsBtn').onclick = openTimerSettings;
  $('inviteBtn').onclick = invite;
  $('leaveBtn').onclick = () => { conn.leave(); lock.stop(); endCoach(true); state = null; me = null; $('boardPanel').hidden = true; document.body.classList.remove('isPaused'); world.setMembers([], null); releaseWake(); if (conn.mode === 'live') history.replaceState(null, '', location.pathname); showWelcome(); };
  $('soundBtn').onclick = openSound;
  $('levelBtn').onclick = openJourney;
  $('goalChip').onclick = openJourney;
  $('menuBtn').onclick = openMenu;
  $('chatBtn').onclick = () => { $('boardPanel').hidden = true; $('feed').hidden = !$('feed').hidden; unread = 0; $('chatBadge').hidden = true; if (!$('feed').hidden) setTimeout(() => $('chatInput').focus(), 50); };
  $('feedClose').onclick = () => ($('feed').hidden = true);
  $('boardBtn').onclick = () => { $('boardPanel').hidden = !$('boardPanel').hidden; $('feed').hidden = true; renderBoard(); };
  $('boardClose').onclick = () => ($('boardPanel').hidden = true);
  $('postForm').onsubmit = e => { e.preventDefault(); const v = $('postInput').value.trim(); if (v) conn.act({ type: 'post', text: v }); $('postInput').value = ''; };
  $('coachNext').onclick = () => coachNext();
  $('coachSkip').onclick = () => { endCoach(); };
  $('chatForm').onsubmit = e => { e.preventDefault(); const v = $('chatInput').value.trim(); if (v) conn.act({ type: 'chat', text: v }); $('chatInput').value = ''; };
}

function closeTray() { $('tray').hidden = true; $('moreBtn').classList.remove('on'); }

async function invite() {
  if (!state) return;
  const url = inviteLink(state.id);
  if (conn.mode === 'demo') return dialog(`<h2>Invite friends</h2><p>In the preview your friends are pretend. Once ${APP} is online, this shares a link like this one, and anyone who opens it joins your garden:</p><input readonly value="${esc(url)}"><div class="dlgFoot"><button class="btn primary">Got it</button></div>`);
  if (navigator.share) { try { await navigator.share({ title: 'Focus with me', text: `Come focus with me in ${state.name} 🌱`, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('Invite link copied. Send it to a friend.'); }
  catch { dialog(`<h2>Invite friends</h2><p>Send this link to anyone you want to focus with:</p><input readonly value="${esc(url)}" onfocus="this.select()"><div class="dlgFoot"><button class="btn primary">Done</button></div>`); }
}

// --------------------------------------------------------------- dialogs
const dlg = $('dlg');
let preview = null;
function dialog(html, onOpen) {
  preview?.dispose(); preview = null;
  $('dlgBody').innerHTML = html;
  if (!dlg.open) dlg.showModal();
  onOpen?.($('dlgBody'));
}
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
dlg.addEventListener('close', () => { preview?.dispose(); preview = null; });

function confirmDlg(title, text, label, fn) {
  dialog(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="dlgFoot"><button class="btn" value="no">Cancel</button><button class="btn primary" id="okBtn" type="button">${esc(label)}</button></div>`, b => b.querySelector('#okBtn').onclick = () => { fn(); dlg.close(); });
}

function openMember(id) {
  const m = state.members.find(x => x.id === id); if (!m) return;
  const isMe = id === me;
  const st = { focusing: 'Focusing', break: 'On a break', here: 'Hanging out', away: 'Stepped away' }[m.status] || 'Here';
  const pet = COSMETICS.pet.find(p => p.id === m.avatar.pet && p.id !== 'none');
  dialog(`<div class="member"><span class="face" style="background:${esc(m.avatar.color)}">${esc((m.name[0] || '?').toUpperCase())}</span><div><h2>${esc(m.name)}${isMe ? ' (you)' : ''}</h2><p style="margin:0">Level ${m.level || 1} · ${m.online ? st : 'Reconnecting'} · ${m.todayMin || 0} min today</p></div></div>
    ${m.intent ? `<p class="intentQuote">Working on: “${esc(m.intent)}”</p>` : ''}${pet ? `<p class="fine">Walking with ${esc(pet.label)}</p>` : ''}
    ${isMe ? `<div class="field">Your mood<div class="chips">${MOODS.map(x => `<button type="button" class="chip" data-m="${x}" aria-pressed="${x === (m.mood || '')}">${x || 'None'}</button>`).join('')}</div></div>
      <div class="dlgFoot"><button class="btn" type="button" id="dressBtn">Dress up</button><button class="btn primary">Done</button></div>`
    : `<div class="dlgFoot" style="justify-content:stretch"><button type="button" class="btn primary" id="nudgeBtn">Nudge to focus</button><button type="button" class="btn" id="hfBtn">High five</button><button type="button" class="btn" id="loveBtn">Send 💛</button></div>
      <div class="dlgFoot" style="justify-content:stretch">${friendsData.friends.some(f => f.id === id) ? '<span class="fine">You’re friends</span>' : '<button type="button" class="btn" id="friendBtn">Add friend</button>'}${state.hostId === me && m.online && !state.official ? '<button type="button" class="btn" id="hostBtn">Make host</button>' : ''}<button type="button" class="btn ghost" id="muteBtn">${isMuted(id) ? 'Unmute' : 'Mute'}</button></div>`}`, b => {
    if (isMe) {
      b.querySelectorAll('[data-m]').forEach(c => c.onclick = () => { conn.act({ type: 'mood', mood: c.dataset.m }); dlg.close(); });
      b.querySelector('#dressBtn').onclick = () => openAvatar();
    } else {
      b.querySelector('#nudgeBtn').onclick = () => { conn.act({ type: 'nudge', to: id }); dlg.close(); };
      b.querySelector('#hfBtn').onclick = () => { conn.act({ type: 'highfive', to: id }); dlg.close(); };
      b.querySelector('#loveBtn').onclick = () => { conn.act({ type: 'react', emoji: '💛' }); world.float(id, '💛'); dlg.close(); };
      b.querySelector('#friendBtn')?.addEventListener('click', () => { conn.friend('add', id); toast(`Friend request sent to ${m.name}`); dlg.close(); });
      b.querySelector('#muteBtn').onclick = () => { const on = !isMuted(id); setMuted(id, on); toast(on ? `${m.name} is muted for you. Their messages and posts won’t show.` : `${m.name} is unmuted.`); renderBoard(); dlg.close(); };
      b.querySelector('#hostBtn')?.addEventListener('click', () => confirmDlg(`Make ${m.name} the host?`, 'They’ll control the timer for everyone, and you won’t be able to change it.', 'Make host', () => conn.act({ type: 'transfer', to: id })));
    }
  });
}

function openThought() {
  dialog(`<h2>Share a thought</h2><p>It floats over your head for a little while.</p><input id="thoughtIn" maxlength="80" placeholder="Halfway through the draft…" autocomplete="off"><div class="dlgFoot"><button class="btn" value="no">Cancel</button><button class="btn primary" id="okBtn" type="button">Float it</button></div>`, b => {
    const go = () => { const v = b.querySelector('#thoughtIn').value.trim(); if (v) conn.act({ type: 'thought', text: v }); dlg.close(); };
    b.querySelector('#okBtn').onclick = go;
    b.querySelector('#thoughtIn').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); go(); } };
    setTimeout(() => b.querySelector('#thoughtIn').focus(), 50);
  });
}

function openAvatar() {
  const a = { ...profile.avatar };
  let name = profile.name || conn.user?.name || '';
  const lv = myLevel().level, badges = myStats.badges || [];
  const opt = (kind, c, label) => {
    const open = isUnlocked(kind, c.id, lv, badges);
    return `<button type="button" class="chip${open ? '' : ' locked'}" data-k="${kind}" data-v="${c.id}" aria-pressed="${c.id === a[kind]}" ${open ? '' : 'disabled'} title="${open ? '' : esc(unlockHint(c))}">${open ? '' : ICONS.lock}${esc(label ?? c.label)}${open ? '' : `<small>${esc(unlockHint(c))}</small>`}</button>`;
  };
  dialog(`<h2>Your character</h2>
    <div class="preview"><canvas id="pv"></canvas></div>
    <label class="field">Name<input id="avName" maxlength="24" value="${esc(name)}"></label>
    <div class="field">Colour<div class="swatches">${COSMETICS.color.map(c => { const open = isUnlocked('color', c.id, lv); return `<button type="button" class="sw${open ? '' : ' locked'}" data-k="color" data-v="${c.id}" style="background:${c.id}" aria-pressed="${c.id === a.color}" ${open ? '' : 'disabled'} aria-label="${open ? 'Colour' : 'Unlocks at level ' + c.level}" title="${open ? '' : 'Level ' + c.level}"></button>`; }).join('')}</div></div>
    <div class="field">Pet<div class="chips">${COSMETICS.pet.map(c => opt('pet', c)).join('')}</div></div>
    <div class="field">Headwear<div class="chips">${COSMETICS.hat.map(c => opt('hat', c)).join('')}</div></div>
    <div class="field">Accessory<div class="chips">${COSMETICS.extra.map(c => opt('extra', c)).join('')}</div></div>
    <div class="field">Trim<div class="swatches">${ACCENTS.map(c => `<button type="button" class="sw" data-k="accent" data-v="${c}" style="background:${c}" aria-pressed="${c === a.accent}" aria-label="Trim colour"></button>`).join('')}</div></div>
    <div class="field">Shape<div class="chips">${[['round', 'Round'], ['tall', 'Tall'], ['tiny', 'Tiny']].map(([k, l]) => `<button type="button" class="chip" data-k="shape" data-v="${k}" aria-pressed="${k === a.shape}">${l}</button>`).join('')}</div></div>
    <div class="field">Face<div class="chips">${[['happy', 'Happy'], ['sleepy', 'Sleepy'], ['wink', 'Wink'], ['cat', 'Whiskers']].map(([k, l]) => `<button type="button" class="chip" data-k="face" data-v="${k}" aria-pressed="${k === a.face}">${l}</button>`).join('')}</div></div>
    <div class="dlgFoot"><button class="btn" value="no">Cancel</button><button class="btn primary" type="button" id="saveAv">Save</button></div>`, b => {
    try { preview = new AvatarPreview(b.querySelector('#pv')); preview.set(a); } catch { b.querySelector('.preview').hidden = true; }
    b.querySelector('#avName').oninput = e => (name = e.target.value);
    b.querySelectorAll('[data-k]:not([disabled])').forEach(el => el.onclick = () => {
      a[el.dataset.k] = el.dataset.v;
      b.querySelectorAll(`[data-k="${el.dataset.k}"]`).forEach(x => x.setAttribute('aria-pressed', x === el));
      preview?.set(a); preview?.wave();
    });
    b.querySelector('#saveAv').onclick = () => {
      profile.avatar = cleanAvatar(a, lv, badges); profile.name = name.trim().slice(0, 24) || profile.name; saveProfile();
      if (state) conn.act({ type: 'avatar', avatar: profile.avatar, name: profile.name });
      else if (!$('lobby').hidden) showLobby();
      dlg.close();
    };
  });
}

function openTimerSettings() {
  const s = state.settings;
  dialog(`<h2>Timer</h2><p>You’re the host, so changes here apply to everyone in this garden.</p>
    <div class="chips">${[[25, 5, 'Classic'], [50, 10, 'Deep'], [15, 3, 'Quick'], [90, 15, 'Marathon']].map(([f, b, l]) => `<button type="button" class="chip" data-f="${f}" data-b="${b}">${l} ${f}/${b}</button>`).join('')}</div>
    <div class="grid2">
      <label class="field">Focus (min)<input id="fMin" type="number" inputmode="numeric" min="1" max="120" value="${s.focusMin}"></label>
      <label class="field">Short break<input id="sMin" type="number" inputmode="numeric" min="1" max="60" value="${s.shortMin}"></label>
      <label class="field">Long break<input id="lMin" type="number" inputmode="numeric" min="1" max="90" value="${s.longMin}"></label>
      <label class="field">Long break every<input id="rnd" type="number" inputmode="numeric" min="2" max="8" value="${s.roundsBeforeLong}"></label>
    </div>
    <label class="toggle"><input type="checkbox" id="autoNext" ${s.autoNext ? 'checked' : ''}> Start the next focus round after a break by itself</label>
    <div class="dlgFoot"><button class="btn" type="button" id="resetBtn">Reset timer</button><button class="btn primary" type="button" id="okBtn">Save</button></div>`, b => {
    b.querySelectorAll('[data-f]').forEach(c => c.onclick = () => { b.querySelector('#fMin').value = c.dataset.f; b.querySelector('#sMin').value = c.dataset.b; });
    b.querySelector('#okBtn').onclick = () => { conn.act({ type: 'settings', settings: { focusMin: b.querySelector('#fMin').value, shortMin: b.querySelector('#sMin').value, longMin: b.querySelector('#lMin').value, roundsBeforeLong: b.querySelector('#rnd').value, autoNext: b.querySelector('#autoNext').checked } }); dlg.close(); };
    b.querySelector('#resetBtn').onclick = () => confirmDlg('Reset the timer for everyone?', 'This stops the current round for everyone in the garden, and it won’t count toward anyone’s garden or XP.', 'Reset for everyone', () => conn.act({ type: 'reset' }));
  });
}

function openWorlds() {
  dialog(`<h2>Move to another world</h2><p>Your garden comes with you, and everyone moves together.</p><div class="worlds">${THEMES.map(t => `<button type="button" class="world w-${t}" data-t="${t}" aria-pressed="${t === state.theme}">${THEME_INFO[t].label}</button>`).join('')}</div><div class="dlgFoot"><button class="btn primary">Done</button></div>`, b => {
    b.querySelectorAll('[data-t]').forEach(x => x.onclick = () => { conn.act({ type: 'theme', theme: x.dataset.t }); dlg.close(); });
  });
}

function updateSoundBtn() { $('soundBtn').innerHTML = sound.on ? ICONS.soundOn : ICONS.soundOff; }
function openSound() {
  const L = sound.levels;
  dialog(`<h2>Sounds and music</h2><p>Pick a mood for your own corner. Only you hear it.</p>
    <label class="toggle"><input type="checkbox" id="sOn" ${sound.on ? 'checked' : ''}> Sounds on</label>
    <div class="moods">${SOUND_MOODS.map(m => `<button type="button" class="mood m-${m.id}" data-mood="${m.id}" aria-pressed="${m.id === sound.mood}"><b>${esc(m.label)}</b><span>${esc(m.text)}</span></button>`).join('')}</div>
    <label class="slider">Music<input type="range" min="0" max="1" step="0.05" value="${sound.musicVol}" id="musicVol"></label>
    <details class="mix"><summary>Fine-tune the mix</summary>
    ${[['ambience', 'World'], ['rain', 'Rain'], ['fire', 'Fireplace'], ['chimes', 'Chimes']].map(([k, l]) => `<label class="slider">${l}<input type="range" min="0" max="1" step="0.05" value="${L[k]}" data-k="${k}"></label>`).join('')}</details>
    <label class="toggle"><input type="checkbox" id="lockOn" ${store.get('fg.lock') !== 'off' ? 'checked' : ''}> Show the timer on my lock screen</label>
    <div class="dlgFoot"><button class="btn primary">Done</button></div>`, b => {
    const turnOn = () => { if (!sound.on) { sound.setOn(true); store.set('fg.sound', 'on'); b.querySelector('#sOn').checked = true; updateSoundBtn(); } };
    b.querySelector('#sOn').onchange = e => { sound.setOn(e.target.checked); store.set('fg.sound', e.target.checked ? 'on' : 'off'); updateSoundBtn(); sound.setTheme(state?.theme || 'meadow'); };
    b.querySelectorAll('[data-mood]').forEach(x => x.onclick = () => { turnOn(); sound.setMood(x.dataset.mood); store.set('fg.mood', x.dataset.mood); b.querySelectorAll('[data-mood]').forEach(y => y.setAttribute('aria-pressed', y === x)); b.querySelectorAll('[data-k]').forEach(r => (r.value = sound.levels[r.dataset.k])); });
    b.querySelector('#musicVol').oninput = e => { turnOn(); sound.setMusicVol(+e.target.value); };
    b.querySelectorAll('[data-k]').forEach(r => r.oninput = () => { turnOn(); sound.setLevel(r.dataset.k, +r.value); });
    b.querySelector('#lockOn').onchange = e => { store.set('fg.lock', e.target.checked ? 'on' : 'off'); if (e.target.checked && state && state.phase !== 'idle') startLock(); else lock.stop(); };
  });
}

// ------------------------------------------------------- board, friends, worlds
function renderBoard() {
  if (!state) return;
  $('boardTitle').textContent = state.official ? `${state.name} board` : 'Community board';
  $('boardPrompt').textContent = state.official?.prompt || 'Share a win or what you’re working on';
  $('postInput').placeholder = state.official?.prompt || 'Share a win or what you’re working on';
  const posts = (state.board || []).filter(p => !isMuted(p.uid));
  const reported = new Set(jget('fg.reported'));
  $('boardList').innerHTML = posts.length ? posts.map(p => {
    const mine = p.uid === me, canDel = mine || state.hostId === me;
    return `<li><div class="postHead"><b>${esc(p.name)}</b><span class="when">${ago(p.at)}</span></div><p>${esc(p.text)}</p>
      <div class="postFoot"><button type="button" class="cheer${p.cheers.includes(me) ? ' on' : ''}" data-id="${esc(p.id)}" aria-label="Cheer">🎉 ${p.cheers.length || ''}</button>
      ${canDel ? `<button type="button" class="postAct" data-del="${esc(p.id)}">${mine ? 'Delete' : 'Remove'}</button>` : reported.has(p.id) ? '<span class="postAct done">Reported</span>' : `<button type="button" class="postAct" data-rep="${esc(p.id)}">Report</button>`}</div></li>`;
  }).join('') : '<li class="empty">Nothing here yet. Be the first to share a small win.</li>';
  $('boardList').querySelectorAll('[data-id]').forEach(b => b.onclick = () => { conn.act({ type: 'cheerPost', id: b.dataset.id }); b.classList.add('on', 'pop'); });
  $('boardList').querySelectorAll('[data-del]').forEach(b => b.onclick = () => conn.act({ type: 'deletePost', id: b.dataset.del }));
  $('boardList').querySelectorAll('[data-rep]').forEach(b => b.onclick = () => confirmDlg('Report this post?', 'If a few people report it, it’s hidden for everyone. Please only report posts that are unkind, spam or unsafe.', 'Report', () => { conn.act({ type: 'reportPost', id: b.dataset.rep }); reported.add(b.dataset.rep); jset('fg.reported', [...reported].slice(-200)); renderBoard(); }));
}
function ago(t) { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`; }

async function loadFriends() { try { friendsData = await conn.friends(); } catch {} renderFriends(); }
function renderFriends() {
  const box = $('friendsBox'); if (!box || $('lobby').hidden) return;
  const { friends, requests } = friendsData;
  if (!friends.length && !requests.length) { box.innerHTML = `<h2>Friends</h2><p class="fine">Tap someone’s name in a world to add them as a friend. You’ll see when they’re online and can hop into their world.</p>`; return; }
  box.innerHTML = `<h2>Friends</h2>
    ${requests.map(r => `<div class="friend req"><span class="dot"></span><b>${esc(r.name)}</b><span class="fine">wants to be friends</span><button class="btn small primary" data-acc="${esc(r.id)}">Accept</button><button class="btn small" data-dec="${esc(r.id)}">Not now</button></div>`).join('')}
    ${friends.sort((a, b) => b.online - a.online).map(f => `<div class="friend"><span class="face" style="background:${esc(f.color)}">${esc((f.name[0] || '?').toUpperCase())}</span><div class="fInfo"><b>${esc(f.name)}</b><span class="fine">${f.online ? (f.roomName ? `In ${esc(f.roomName)}` : 'Online') : 'Away'} · level ${f.level}</span></div>${f.online && f.roomId ? `<button class="btn small" data-join="${esc(f.roomId)}">Join</button>` : ''}</div>`).join('')}`;
  box.querySelectorAll('[data-acc]').forEach(b => b.onclick = () => conn.friend('accept', b.dataset.acc));
  box.querySelectorAll('[data-dec]').forEach(b => b.onclick = () => conn.friend('decline', b.dataset.dec));
  box.querySelectorAll('[data-join]').forEach(b => b.onclick = () => enterRoom(b.dataset.join));
}

async function loadWorlds() {
  const box = $('worldsBox'); if (!box) return;
  const worlds = await conn.worlds();
  const locked = !myStats.tutorial;
  box.innerHTML = `<h2>Community worlds</h2>
    ${locked ? '<p class="fine lockNote">Finish the 1-minute tutorial above to unlock these.</p>' : ''}
    <div class="commWorlds${locked ? ' locked' : ''}">${worlds.map(w => `<button type="button" class="cw w-${esc(w.theme)}${w.online ? ' live' : ''}" data-w="${esc(w.id)}" ${locked ? 'disabled' : ''}><b>${esc(w.name)}</b><span>${esc(w.blurb || (w.by ? `A world by ${w.by}` : 'A world from the community'))}</span><small>${w.online ? `${w.online} here · ${w.focusing} focusing` : 'Quiet right now'}</small></button>`).join('')}</div>`;
  box.querySelectorAll('[data-w]').forEach(b => b.onclick = () => enterRoom(b.dataset.w));
}

// ------------------------------------------------------------ tutorial
function renderTutorialBox() {
  const box = $('tutorialBox');
  if (myStats.tutorial) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="tutCard"><b>Plant your first world</b><p>A one-minute warm-up: walk around, start a tiny round, and watch your garden grow. It unlocks community worlds.</p><button class="btn primary wide" id="tutStart">Start the tutorial</button></div>`;
  $('tutStart').onclick = async () => {
    sound.start();
    try { const id = await conn.create({ name: `${profile.name || 'My'}'s world`, theme: 'meadow', quick: true }); coach = { step: 0 }; await enterRoom(id); showCoach(); }
    catch (e) { toast(e.message); }
  };
}
const COACH = [
  { text: 'This little one is you. Tap the ground to walk around.', until: 'move' },
  { text: 'Type what you’re focusing on, then press Start focus. This warm-up round lasts just 1 minute.', until: 'start' },
  { text: 'While you focus, your character tends the garden and the bloom in the middle opens. Send a reaction from the bar below.', until: 'react' },
  { text: 'Lovely. Stay with it until the round ends to grow your first plant.', until: 'done' },
];
function showCoach() {
  if (!coach) return;
  const c = COACH[coach.step];
  if (!c) return endCoach();
  $('coach').hidden = false;
  $('coachStep').textContent = `${coach.step + 1} of ${COACH.length}`;
  $('coachText').textContent = c.text;
  $('coachNext').hidden = !!c.until && c.until !== 'move';
  $('coachNext').textContent = c.until === 'move' ? 'Skip this step' : 'Next';
  document.body.dataset.coach = c.until || '';
}
function coachNext() { if (!coach) return; coach.step++; showCoach(); }
function coachEvent(ev) {
  if (!coach) return;
  const i = COACH.findIndex((c, k) => k >= coach.step && c.until === ev);
  if (i >= 0) { coach.step = i + 1; showCoach(); }
}
function endCoach(quiet) {
  if (!coach) { $('coach').hidden = true; return; }
  const finished = coach.step >= COACH.length;
  coach = null; $('coach').hidden = true; delete document.body.dataset.coach;
  if (quiet) return;
  conn.tutorialDone();
  myStats.tutorial = true;
  // back to normal round lengths for the next time
  if (state?.hostId === me) conn.act({ type: 'settings', settings: { focusMin: 25, shortMin: 5, longMin: 15, roundsBeforeLong: 4, autoNext: false } });
  setTimeout(() => { milestone('🌍 Community worlds unlocked'); toast('Community worlds are open. Find Job Hunt HQ, Study Hall and Deep Work Den back on the start screen.', 'warm'); }, finished ? 4200 : 100);
}

function weekData() {
  const out = [], d = new Date();
  d.setDate(d.getDate() - 6);
  for (let i = 0; i < 7; i++) { const k = dayKey(d); out.push({ k, min: myStats.days?.[k] || 0, label: d.toLocaleDateString(undefined, { weekday: 'narrow' }), today: i === 6 }); d.setDate(d.getDate() + 1); }
  return out;
}

function openJourney() {
  const s = myStats, lv = myLevel(), wk = weekData(), max = Math.max(30, ...wk.map(w => w.min));
  const today = s.days?.[dayKey()] || 0, goal = s.goal || 100;
  const nextUnlock = ['pet', 'hat', 'extra'].flatMap(k => COSMETICS[k].filter(c => c.level && c.level > lv.level).map(c => ({ ...c, kind: k }))).sort((a, b) => a.level - b.level)[0];
  dialog(`<div class="journeyHead"><span class="lvRing big" style="--p:${lv.pct}"><b>${lv.level}</b></span><div><h2>${esc(lv.title)}</h2><p style="margin:0">${Math.round(lv.into)} of ${lv.need} XP to level ${lv.level + 1}${nextUnlock ? `. Next up at level ${nextUnlock.level}: ${esc(nextUnlock.label)}` : ''}</p></div></div>
    <div class="goalBox"><div class="row" style="justify-content:space-between"><b>Today</b><span>${Math.round(today)} of ${goal} min</span></div><div class="xpBar"><i style="width:${Math.min(100, (today / goal) * 100)}%"></i></div>
      <div class="chips" style="margin-top:8px">${[50, 100, 150, 200].map(g => `<button type="button" class="chip" data-g="${g}" aria-pressed="${g === goal}">${g} min goal</button>`).join('')}</div></div>
    <div class="statBig">
      <div><b>${streak(s)}</b><span>day streak (best ${s.best || 0})</span></div>
      <div><b>${dur(s.totalMin || 0)}</b><span>focused in total</span></div>
      <div><b>${s.sessions || 0}</b><span>rounds finished</span></div>
      <div><b>${s.plants || 0}</b><span>plants grown</span></div>
    </div>
    <div class="week">${wk.map(w => `<div class="${w.today ? 'today' : ''}"><i style="height:${Math.max(3, (w.min / max) * 100)}%" title="${w.min} min"></i>${esc(w.label)}</div>`).join('')}</div>
    <h3>Milestones</h3>
    <div class="badges">${BADGES.map(b => { const has = (s.badges || []).includes(b.id); return `<div class="badge${has ? ' got' : ''}"><b>${esc(b.label)}</b><span>${esc(b.text)}</span>${rewardsFor(b.id).length ? `<em>${has ? 'Unlocked' : 'Unlocks'} ${esc(rewardsFor(b.id).map(r => r.label).join(', '))}</em>` : ''}</div>`; }).join('')}</div>
    <div id="shareOut"></div>
    <div class="dlgFoot"><button class="btn" type="button" id="shareBtn">Share my card</button><button class="btn primary">Done</button></div>`, b => {
    b.querySelector('#shareBtn').onclick = () => shareCard(b.querySelector('#shareOut'));
    b.querySelectorAll('[data-g]').forEach(c => c.onclick = () => { conn.setGoal(+c.dataset.g); myStats.goal = +c.dataset.g; renderLevel(); openJourney(); });
  });
}

async function shareCard(out) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
  const g = c.getContext('2d'); const th = THEME_INFO[state?.theme || 'meadow'];
  const grad = g.createLinearGradient(0, 0, 0, 1350); grad.addColorStop(0, th.sky[2]); grad.addColorStop(0.55, th.sky[1]); grad.addColorStop(1, th.sky[0]);
  g.fillStyle = grad; g.fillRect(0, 0, 1080, 1350);
  g.fillStyle = th.ground; g.beginPath(); g.ellipse(540, 1260, 700, 220, 0, 0, Math.PI * 2); g.fill();
  await document.fonts?.ready;
  const s = myStats, lv = myLevel();
  g.fillStyle = 'rgba(255,249,240,.93)'; roundRect(g, 80, 150, 920, 900, 60); g.fill();
  g.fillStyle = '#3b2a22'; g.font = '600 72px Fredoka, sans-serif'; g.fillText(`Level ${lv.level} ${lv.title}`, 140, 270);
  g.fillStyle = '#7a6156'; g.font = '700 38px Nunito, sans-serif'; g.fillText(`${profile.name || 'Me'} on ${APP}`, 140, 330);
  const items = [[dur(s.totalMin || 0), 'focused'], [streak(s), 'day streak'], [s.sessions || 0, 'focus rounds'], [s.plants || 0, 'plants grown']];
  items.forEach(([v, l], i) => { const x = 140 + (i % 2) * 430, y = 490 + Math.floor(i / 2) * 220; g.fillStyle = '#e8694a'; g.font = '600 110px Fredoka, sans-serif'; g.fillText(String(v), x, y); g.fillStyle = '#7a6156'; g.font = '700 38px Nunito, sans-serif'; g.fillText(l, x, y + 56); });
  const wk = weekData(), max = Math.max(30, ...wk.map(w => w.min));
  wk.forEach((w, i) => { const h = Math.max(8, (w.min / max) * 150); g.fillStyle = w.today ? '#6aa84f' : '#f6b36b'; roundRect(g, 150 + i * 115, 1000 - h, 80, h, 16); g.fill(); });
  g.fillStyle = '#fff'; g.font = '600 46px Fredoka, sans-serif'; g.textAlign = 'center'; g.fillText(`${APP} · focus together, grow something`, 540, 1170);
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  const file = new File([blob], 'bloomodoro.png', { type: 'image/png' });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: `My ${APP} garden` }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  out.innerHTML = `<img class="shareImg" alt="Your focus stats card" src="${URL.createObjectURL(blob)}"><p class="fine">Press and hold (or right-click) the card to save or share it.</p>`;
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

function openMenu() {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  dialog(`<h2>${esc(state.name)}</h2><p>${esc(THEME_INFO[state.theme].label)} · ${state.garden.plants.length} plants · ${dur(state.garden.totalMin)} grown together</p>
    <div class="menuList">
      <button type="button" class="btn" id="mAvatar">Your character and pet</button>
      <button type="button" class="btn" id="mJourney">Your journey and stats</button>
      ${state.hostId === me && !state.official ? '<button type="button" class="btn" id="mWorld">Move to another world</button>' : ''}
      ${state.hostId === me && !state.official ? '<button type="button" class="btn" id="mTimer">Timer lengths</button>' : ''}
      <button type="button" class="btn" id="mCheer">Cheer everyone on</button>
      <button type="button" class="btn" id="mUnlocks">What the garden grows next</button>
      ${state.hostId === me && !state.official ? `<button type="button" class="btn" id="mRename">Rename this garden</button><button type="button" class="btn" id="mPublic" ${!state.isPublic && myLevel().level < PUBLIC_WORLD_LEVEL ? 'disabled' : ''}>${state.isPublic ? 'Make this world private' : myLevel().level < PUBLIC_WORLD_LEVEL ? `List for everyone (opens at level ${PUBLIC_WORLD_LEVEL})` : 'List this world in community worlds'}</button>` : ''}
      <button type="button" class="btn" id="mAlerts">Get alerts when I’m away</button>
      ${'Notification' in window ? `<button type="button" class="btn" id="mNotify">${store.get('fg.notify') === 'on' ? 'Turn off nudge alerts' : 'Alert me when nudged'}</button>` : ''}
      ${!standalone ? `<button type="button" class="btn" id="mInstall">Add to Home Screen</button>` : ''}
    </div><div class="dlgFoot"><button class="btn primary">Close</button></div>`, b => {
    b.querySelector('#mAvatar').onclick = openAvatar;
    b.querySelector('#mJourney').onclick = openJourney;
    b.querySelector('#mWorld')?.addEventListener('click', openWorlds);
    b.querySelector('#mTimer')?.addEventListener('click', openTimerSettings);
    b.querySelector('#mCheer').onclick = () => { conn.act({ type: 'cheerAll' }); dlg.close(); };
    b.querySelector('#mPublic')?.addEventListener('click', () => { conn.act({ type: 'public', value: !state.isPublic }); dlg.close(); });
    b.querySelector('#mAlerts').onclick = async () => { try { await conn.enablePush(); toast('Alerts on. You’ll hear about pauses, round ends and nudges while you’re away.'); } catch (e) { toast(e.message); } dlg.close(); };
    b.querySelector('#mRename')?.addEventListener('click', () => dialog(`<h2>Rename garden</h2><input id="rn" maxlength="40" value="${esc(state.name)}"><div class="dlgFoot"><button class="btn" value="no">Cancel</button><button class="btn primary" type="button" id="okBtn">Save</button></div>`, x => x.querySelector('#okBtn').onclick = () => { conn.act({ type: 'rename', name: x.querySelector('#rn').value }); dlg.close(); }));
    b.querySelector('#mNotify')?.addEventListener('click', async () => {
      if (store.get('fg.notify') === 'on') { store.set('fg.notify', 'off'); toast('Nudge alerts off'); }
      else { const p = await Notification.requestPermission().catch(() => 'denied'); store.set('fg.notify', p === 'granted' ? 'on' : 'off'); toast(p === 'granted' ? 'You’ll get an alert when someone nudges you.' : 'Alerts are blocked in this browser’s settings.'); }
      dlg.close();
    });
    b.querySelector('#mInstall')?.addEventListener('click', () => {
      if (installEvt) { installEvt.prompt(); installEvt = null; dlg.close(); return; }
      dialog(`<h2>Add to Home Screen</h2><p>${ios ? 'In Safari, tap the Share button, then “Add to Home Screen”.' : 'In Chrome, open the ⋮ menu and choose “Install app” or “Add to Home screen”.'} It then opens full screen like an app.</p><div class="dlgFoot"><button class="btn primary">Got it</button></div>`);
    });
    b.querySelector('#mUnlocks').onclick = () => dialog(`<h2>What the garden grows next</h2><p>Every person in a round counts toward these.</p><div class="menuList">${LANDMARKS.map(l => `<div class="btn" style="justify-content:space-between;cursor:default"><span>${esc(l.label)}</span><span style="color:${state.garden.totalMin >= l.at ? '#3fa58f' : '#7a6156'}">${state.garden.totalMin >= l.at ? 'Grown' : `${Math.max(0, l.at - Math.round(state.garden.totalMin))} min to go`}</span></div>`).join('')}</div><div class="dlgFoot"><button class="btn primary">Close</button></div>`);
  });
}

// start once everything above is defined
boot().catch(err => { console.error(err); $('loading').innerHTML = `<p>Something went wrong loading the garden. ${esc(err.message)}</p>`; });
