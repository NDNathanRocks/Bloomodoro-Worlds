import { World, THEME_INFO, AvatarPreview, landmarkLabel } from './world.js';
import { createConnection, askServer, store, IN_APP, SERVER, SITE } from './net.js';
import { waiting } from './offline.js';
import { buzz, native, hasNative, Reminders, EggReminder, StreakReminder, wasLocked } from './native.js';
import { LiveRound, LIVE_STYLES } from './live.js';
import { LENGTHS, breaksFor, flowerBed, hoursMin, spaceBeside, mainAction, readLink, focusingNow } from './shell.js';
import { Sound, MOODS as SOUND_MOODS, LockScreen, recordMood } from './audio.js';
import { worldName } from './names.js';
import { picHtml, PIC_EMOJI, PIC_BG, qrCard, shareCanvas } from './social.js';
import { GAMES, startGame } from './arcade.js';
import { THEMES, LANDMARKS, WEEK_GOALS, cleanAvatar, dayKey, streak, emptyStats } from './room.js';
import { LOOT, LOOT_BY_ID, RARITY, RARITY_ORDER, rarityOdds, luckFor, dropChance, itemChance, owned } from './loot.js';
import { warming, readyAt, EGG_HOURS } from './eggs.js';
import { nestCard, nestHtml, nestNow, eggSvg } from './nest.js';
import { levelInfo, COSMETICS, BADGES, isUnlocked, unlockHint, xpFor, xpForLevel, rewardsFor, PUBLIC_WORLD_LEVEL, PUBLIC_WORLD_LIMIT, TAGS, questState, QUEST_XP, QUEST_BONUS } from './progression.js';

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
  share: svg('<path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>'),
  home: svg('<path d="M4 11l8-7 8 7v8a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 19z"/>'),
  worlds: svg('<circle cx="12" cy="12" r="8"/><path d="M4.5 14c4 2.500 11 2.500 15 0M12 4c-3 5-3 11 0 16"/>'),
  friends: svg('<circle cx="9" cy="9" r="4"/><path d="M2.500 20c.5-4 3-6 6.500-6s6 2 6.500 6M16 5.500a4 4 0 010 7M18 14.500c2 .8 3.200 2.600 3.500 5.500"/>'),
  you: svg('<path d="M12 21v-8M12 13c-5 0-7-3-7-7 4 0 7 2 7 7zM12 15c4 0 6.500-2.500 6.500-6-3.500 0-6.500 2-6.500 6z"/>'),
  play: svg('<path d="M7 5l12 7-12 7z"/>'),
  pause: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"><path d="M8 6v12M16 6v12"/></svg>',
  hand: svg('<path d="M7 12V6.500a1.500 1.500 0 013 0V11V4.500a1.500 1.500 0 013 0V11V5.500a1.500 1.500 0 013 0V12V8.500a1.500 1.500 0 013 0V14a7 7 0 01-7 7c-3 0-4.500-1.500-6-4l-2-3.500a1.500 1.500 0 012.500-1.500z"/>'),
  smile: svg('<circle cx="12" cy="12" r="8.500"/><path d="M8.500 14c1.500 2.500 5.500 2.500 7 0M9 9.500v.1M15 9.500v.1"/>'),
  chat: svg('<path d="M4 6.500A2.500 2.500 0 016.500 4h11A2.500 2.500 0 0120 6.500v7a2.500 2.500 0 01-2.500 2.500H11l-4.500 4V16A2.500 2.500 0 014 13.500z"/>'),
  shuffle: svg('<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>'),
};
const REACT_GROUPS = [
  ['Cheer', ['🙌', '🔥', '💪', '👏', '🎉', '🥳', '💯', '⭐']],
  ['Kind', ['💛', '🫶', '🤗', '🌸', '🌷', '💐', '💜', '🧡']],
  ['Calm', ['🍵', '☕', '😌', '😴', '🌙', '🎧', '🍀', '🌱']],
  ['Feels', ['😂', '😅', '🤯', '🧠', '🙏', '👋', '✨', '🌈']],
];
const THOUGHT_IDEAS = ['In the zone', 'Halfway there', 'Stuck, but trying', 'Need a coffee', 'Almost done!', 'Slow and steady today'];
const EMOTES = [['wave', 'Wave', '👋', 'Say hi'], ['cheer', 'Cheer', '📣', 'Hype the room'], ['dance', 'Dance', '💃', 'Victory wiggle'], ['hug', 'Hug', '🤗', 'Hug whoever’s near'], ['water', 'Water', '🪴', 'Water the garden'], ['sleep', 'Nap', '😴', 'Snooze it off']];
const MOODS = ['', '😊', '😌', '🔥', '😵‍💫', '🥱', '🤓', '🎧'];
const ACCENTS = ['#6b4f3a', '#2a211c', '#f2f2f2', '#e8304f', '#ff8a3c', '#ffc52e', '#4fb354', '#17a398', '#3f8cff', '#3b4a7a', '#8f5be8', '#ff7fb0'];
const STARTER_COLORS = COSMETICS.color.filter(c => c.level === 1).map(c => c.id);

const sound = new Sound();
const lock = new LockScreen();
addEventListener('pagehide', () => { if ((!state || state.phase === 'idle') && !pocketWanted()) lock.stop(); });
let friendsData = { friends: [], requests: [] }, roundMarks = new Set(), lastXpShown = -1, lockTick = 0, coach = null;
let conn, world, state = null, me = null, myStats = emptyStats();
let lastPhase = null, unread = 0, wakeLock = null, nearId = null;
let profile = loadProfile();

function loadProfile() {
  let p = null; try { p = JSON.parse(store.get('fg.profile')); } catch {}
  return { name: p?.name || '', avatar: cleanAvatar(p?.avatar || { color: STARTER_COLORS[Math.floor(Math.random() * STARTER_COLORS.length)], hat: 'leaf' }) };
}
function saveProfile() { store.set('fg.profile', JSON.stringify(profile)); }
const myLevel = () => levelInfo(myStats.xp || 0);

// ------------------------------------------------------------------ boot

async function boot() {
  for (const [id, ic] of [['leaveBtn', 'back'], ['menuBtn', 'menu'], ['chatBtn', 'chat'], ['feedClose', 'close'], ['boardBtn', 'board'], ['boardClose', 'close']]) $(id).insertAdjacentHTML('afterbegin', ICONS[ic]);
  document.querySelector('[data-sheet=react]').innerHTML = ICONS.smile;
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
  useMood(store.get('fg.mood') || 'world');
  conn = await createConnection({ onSlow: go => BloomLoading.slow(go) });
  wireConnection();
  wireRoomUI();
  applyCalm();
  world.setDim(BloomLook.isDark()); addEventListener('bloom:look', () => world.setDim(BloomLook.isDark()));
  if ('serviceWorker' in navigator && conn.mode === 'live' && !IN_APP) navigator.serviceWorker.register('sw.js').catch(() => {});
  watchForUpdates();
  await conn.restore();
  if (conn.user) { myStats = { ...emptyStats(), ...conn.user.stats }; if (!profile.name) { profile.name = conn.user.name; if (conn.user.avatar) profile.avatar = cleanAvatar(conn.user.avatar); saveProfile(); } }
  if (conn.user) syncBlocked(conn.user);
  BloomLoading.done();
  if (world instanceof FlatWorld) toast('This browser can’t show the 3D world, so you’re seeing the simple view. Everything else works.');
  // On the website the link is the address. The iPhone app is handed the one it was opened with.
  const opened = readLink(hasNative() ? await openedLink() : location.href), invited = opened.room || null;
  pendingFriend = opened.friend;
  if (pendingFriend) history.replaceState(null, '', location.pathname);
  if (conn.mode === 'offline') watchForServer();
  if (conn.user && conn.mode === 'live') bringOfflineRounds();
  const back = !invited && conn.user && conn.running?.(); // a round that was going when the app closed
  if (back || conn.user && invited && conn.mode !== 'offline') return enterRoom(back || invited);
  showWelcome(conn.mode === 'offline' ? null : invited);
}

// ------------------------------------------------------------- offline and back
// Starts again on the device alone. The pages are already here, so this takes a moment.
function goOffline() { try { sessionStorage.setItem('fg.goOffline', '1'); } catch {} location.reload(); }
const offlineAction = () => ({ label: 'Focus offline', fn: goOffline });
function watchForServer() {
  let busy = false, told = false;
  const look = async () => {
    if (busy || document.hidden || navigator.onLine === false) return;
    busy = true;
    try {
      if (await askServer(60000) === 'none') return;
      // Never in the middle of a round: it finishes here first.
      if (state && state.phase !== 'idle') { if (!told) { told = true; toast('You’re back online. Your friends return after this round.', 'warm'); } return; }
      if (state || dlg.open) { if (!told) { told = true; toast('You’re back online.', 'warm', { label: 'Reconnect', fn: () => location.reload() }, 15000); } return; }
      location.reload();
    } catch {} finally { busy = false; }
  };
  setInterval(look, 30000); addEventListener('online', () => setTimeout(look, 1200));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(look, 1500); });
}
async function bringOfflineRounds() {
  try {
    const r = await conn.sendOffline(); if (!r?.counted) return;
    toast(`Your offline focus is saved: ${dur(r.minutes)} in ${r.counted} round${r.counted > 1 ? 's' : ''} 🌱`, 'warm', null, 7000);
    loadMyWorlds();
    const best = (r.drops || []).sort((a, b) => RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity))[0];
    onProgress({ ...r.progress, drop: best, eggs: r.eggs });
  } catch (e) { console.warn('offline rounds wait for next time', e); }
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
  // keep the flower in the part of the screen the controls leave free
  setSpace(r) { this.el.style.left = r ? (r.l + r.r) / 2 + 'px' : ''; this.el.style.top = r ? r.t + (r.b - r.t) * 0.42 + 'px' : ''; }
  setGarden() {} setMembers() {} moveMember() {} emote() {} say() {} float() {} burst() {} burstAt() {}
  walkMe() {} focusOn() {} setDim() {} setCovered() {} nearby() { return null; }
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

const openedLink = async () => { try { return (await native('pendingLink')).url || ''; } catch { return ''; } };
// A link tapped while the app is already open.
addEventListener('bloomLink', async () => {
  if (!conn || !$('loading').classList.contains('gone')) return; // still starting: boot picks it up
  const { room, friend } = readLink(await openedLink());
  if (!room && !friend) return;
  if (conn.mode !== 'live') return toast('That link needs a connection. Try it again once you’re online.');
  if (friend) { if (!conn.user) { pendingFriend = friend; return showWelcome(); } const r = await conn.friendCode(friend); r?.ok ? (toast(`You and ${r.name} are friends now 🌱`, 'warm'), confetti(80), loadFriends()) : toast(r?.error || 'That friend link didn’t work.'); return; }
  if (!conn.user) return showWelcome(room);
  if (state?.id === room) return;
  if (dlg.open) dlg.close();
  if (state && state.phase === 'focus') return toast('You’re in a round. Join your friend’s world now?', 'warm', { label: 'Join', fn: () => { if (state) leaveNow(); enterRoom(room); } }, 20000);
  if (state) leaveNow();
  enterRoom(room);
});
function inviteLink(id) { return `${SITE}/?room=${id}`; }
function greeting() { const h = new Date().getHours(); return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 22 ? 'Good evening' : 'Hello, night owl'; }

// ---------------------------------------------------------------- welcome
function showWelcome(invited) {
  $('room').hidden = true;
  $('welcome').hidden = !!conn.user;
  $('lobby').hidden = true;
  world.setSpace(null); world.setCovered(false);
  world.setTheme('meadow');
  world.setMembers([], null);
  world.controls.autoRotate = !conn.user;
  $('demoNote').hidden = conn.mode !== 'demo';
  if (conn.user) return showLobby(invited);
  $('signin').hidden = false; lobbyOff();
  $('guestName').value = profile.name || '';
  const shownAt = Date.now();
  if (pendingFriend && !invited) conn.peek?.('', pendingFriend).then(w => { if (w?.friend && !$('signin').hidden) $('lede').textContent = `${w.friend} wants to be focus buddies. Pick a name and you’ll be friends right away.`; });
  if (invited) {
    $('lede').textContent = 'A friend invited you to their garden. Pick a name and hop in.';
    conn.peek?.(invited).then(w => {
      if (!w?.name || $('signin').hidden) return;
      if (THEMES.includes(w.theme)) world.setTheme(w.theme);
      const who = w.online > 1 ? `${w.online} people are there now` : w.online === 1 ? 'Someone is there now' : '';
      $('lede').textContent = `You’re invited to “${w.name}” in ${w.label}. ${who ? who + (w.focusing ? ', focusing. ' : '. ') : ''}Pick a name and hop in.`;
    });
  }
  if (conn.config.googleClientId && !IN_APP) setupGoogle(invited); // Google blocks its web button inside apps
  $('offlineNote').hidden = conn.mode !== 'offline';
  if (canSignIn()) {
    $('appSignin').hidden = $('orline').hidden = false;
    wireSignIn($('appSignin'), () => { sound.start(); invited ? enterRoom(invited) : showLobby(); });
  }
  $('haveCode').hidden = conn.mode !== 'live';
  $('haveCode').onclick = () => openRedeem(invited);
  $('guestForm').onsubmit = async e => {
    e.preventDefault();
    const name = $('guestName').value.trim().slice(0, 24) || 'Friend', btn = e.target.querySelector('[type=submit]');
    if (btn.disabled) return;
    profile.name = name; saveProfile(); btn.disabled = true;
    const slow = setTimeout(() => { btn.textContent = 'One moment…'; }, 600);
    try { const u = await conn.signInGuest(name, { ms: Date.now() - shownAt, website: $('guestSite').value }); myStats = { ...emptyStats(), ...u.stats }; sound.start(); invited ? enterRoom(invited) : showLobby(); }
    catch (err) { toast(err.message); }
    finally { clearTimeout(slow); btn.disabled = false; btn.textContent = 'Continue'; }
  };
}

// Apple and Google inside the iPhone app.
const canSignIn = () => IN_APP && hasNative() && conn.mode === 'live' && !!conn.config.apple;
function wireSignIn(box, done) {
  box.querySelectorAll('[data-with]').forEach(b => {
    if (b.dataset.with === 'google') b.hidden = !conn.config.googleIosClientId;
    b.onclick = async () => {
      b.disabled = true;
      try {
        const u = await conn.signInWith(b.dataset.with); if (!u) return;
        myStats = { ...emptyStats(), ...u.stats }; syncBlocked(u);
        if (u.name && u.name !== 'Friend') profile.name = u.name; else if (profile.name) conn.saveProfile({ name: profile.name }).catch(() => {}); else profile.name = u.name;
        if (u.avatar) profile.avatar = cleanAvatar(u.avatar);
        saveProfile(); buzz('success'); done(u);
      } catch (e) { toast(e.message); } finally { b.disabled = false; }
    };
  });
}

// Bring your account over from another device.
function openRedeem(invited, preset = '') {
  dialog(`<h2>Use a code</h2><p>On the device where you already play, open <b>Profile and settings</b>, then <b>Use on another device</b>. Type the code it shows here.</p>
    <input id="rdCode" class="codeIn" maxlength="7" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" placeholder="ABC123" value="${esc(preset)}" aria-label="Code">
    <div class="dlgFoot"><button class="btn" value="no">Cancel</button><button class="btn primary" type="button" id="rdGo">Continue</button></div>`, b => {
    const inp = b.querySelector('#rdCode'), go = b.querySelector('#rdGo');
    setTimeout(() => inp.focus(), 60);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go.click(); } });
    go.onclick = async () => {
      go.disabled = true; go.textContent = 'Checking…';
      try {
        const u = await conn.redeem(inp.value);
        myStats = { ...emptyStats(), ...u.stats };
        profile.name = u.name; if (u.avatar) profile.avatar = cleanAvatar(u.avatar); saveProfile();
        dlg.close(); toast(`Welcome back, ${u.name} 🌱`, 'warm'); sound.start();
        invited ? enterRoom(invited) : showLobby();
      } catch (err) { toast(err.message); go.disabled = false; go.textContent = 'Continue'; }
    };
  });
}
async function openLinkCode() {
  let d; try { d = await conn.linkCode(); } catch (err) { return toast(err.message); }
  const pretty = d.code.slice(0, 3) + ' ' + d.code.slice(3);
  dialog(`<h2>Use on another device</h2><p>On your other phone or computer, tap <b>Already playing on another device?</b> on the start screen and type this code.</p>
    <div class="bigCode" aria-label="Code ${esc(d.code.split('').join(' '))}">${esc(pretty)}</div>
    <p class="fine">It works once and lasts 10 minutes. Anyone with the code can open your account, so only type it in yourself.</p>
    <div class="dlgFoot"><button class="btn primary">Done</button></div>`);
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
  $('welcome').hidden = true; $('lobby').hidden = false;
  if (pendingFriend) { const code = pendingFriend; pendingFriend = ''; conn.friendCode(code).then(r => { if (r?.ok) { toast(`You and ${r.name} are friends now 🌱`, 'warm'); confetti(80); loadFriends(); } else if (r?.error) toast(r.error); }); }
  $('homeLevel').onclick = () => openJourney();
  $('myQrBtn').onclick = openMyQR;
  $('goBtn').onclick = $('fullRound').onclick = startFocusing;
  $('newWorldBtn').onclick = () => showNewWorld($('newWorld').hidden);
  showNewWorld(false);
  let pick = 'meadow', suggested = worldName(pick);
  const suggest = () => { suggested = worldName(pick); $('roomName').placeholder = suggested; };
  const renderWorlds = () => {
    $('worldPick').innerHTML = THEMES.map(t => `<button type="button" class="world w-${t}" data-t="${t}" aria-pressed="${t === pick}"><span>${THEME_INFO[t].label}</span></button>`).join('');
    $('worldPick').querySelectorAll('button').forEach(b => b.onclick = () => { pick = b.dataset.t; renderWorlds(); suggest(); });
  };
  renderWorlds(); suggest();
  $('nameDice').onclick = () => { $('roomName').value = ''; suggest(); };
  let planting = false;
  $('createForm').onsubmit = async e => {
    e.preventDefault();
    if (planting) return; // one tap, one world
    planting = true;
    const btn = $('createForm').querySelector('button[type=submit], .primary'); const label = btn?.textContent;
    if (btn) { btn.disabled = true; btn.textContent = 'Planting…'; }
    sound.start();
    try { await enterRoom(await conn.create({ name: $('roomName').value.trim() || suggested, theme: pick, isPublic: $('makePublic').checked })); $('roomName').value = ''; suggest(); }
    catch (err) { toast(err.message); }
    finally { planting = false; if (btn) { btn.disabled = false; btn.textContent = label; } }
  };
  $('joinForm').onsubmit = e => {
    e.preventDefault();
    const raw = $('joinCode').value.trim();
    // a friend's add-me link works here too
    const fr = raw.match(/[?&]friend=([^&#\s]+)/);
    if (fr) { conn.friendCode(decodeURIComponent(fr[1])).then(r => { if (r?.ok) { toast(`You and ${r.name} are friends now 🌱`, 'warm'); confetti(80); loadFriends(); $('joinCode').value = ''; } else toast(r?.error || 'That friend link didn’t work.'); }); return; }
    const m = raw.match(/(?:\/r\/|room=)?([A-Za-z0-9]{4,12})\/?$/);
    if (!m) return toast('That doesn’t look like an invite link.');
    sound.start();
    enterRoom(m[1].toLowerCase());
  };
  const canList = myLevel().level >= PUBLIC_WORLD_LEVEL;
  $('makePublic').disabled = !canList; $('makePublic').checked = false;
  $('publicLabel').textContent = canList ? `List it in community worlds so anyone can join (up to ${PUBLIC_WORLD_LIMIT})` : `Listing worlds for everyone opens at level ${PUBLIC_WORLD_LEVEL}`;
  renderTutorialBox();
  renderQuests();
  renderHome();
  showTab('home');
  loadFriends();
  clearInterval(friendsTimer); friendsTimer = setInterval(() => { if (!$('lobby').hidden && !document.hidden) loadFriends(); }, 60000);
  loadWorlds();
  loadMyWorlds();
  checkUnseen();
  maybeShowNews();
}

function lobbyOff() { $('lobby').hidden = true; setCharacter(false); world.setCovered(false); document.body.classList.remove('covered'); }
function showNewWorld(on) { $('newWorld').hidden = !on; $('newWorldBtn').textContent = on ? 'Close' : 'New world'; $('newWorldBtn').setAttribute('aria-expanded', on); if (!on) return; $('panel').scrollTop = 0; }

// The four tabs. Home sits over your world; the others are full pages on a phone.
const TABS = [['home', 'Home'], ['worlds', 'Worlds'], ['friends', 'Friends'], ['you', 'You']];
let tab = 'home';
function showTab(t) {
  tab = t; $('lobby').dataset.tab = t;
  $('tabs').innerHTML = TABS.map(([k, l]) => `<button type="button" data-tab="${k}"${k === t ? ' aria-current="page"' : ''}>${ICONS[k]}${l}${k === 'friends' && friendsData.requests?.length ? '<i class="dot"></i>' : ''}</button>`).join('');
  $('tabs').querySelectorAll('button').forEach(b => b.onclick = () => { showTab(b.dataset.tab); $('tabs').querySelector('[aria-current]')?.focus({ preventScroll: true }); });
  document.querySelectorAll('.page').forEach(p => (p.hidden = p.dataset.page !== t));
  $('panel').scrollTop = 0;
  if (t === 'you') renderYou(); else setCharacter(false);
  fitWorld(true);
}
// The world you'd go straight back to: the one you were in last.
const lastWorld = () => myWorldsList[0];
let roundLen = 0;
function renderHome() {
  if ($('lobby').hidden) return;
  const w = lastWorld(), lv = myLevel(), st = streak(myStats), lens = LENGTHS[conn.mode] || LENGTHS.live;
  if (!lens.includes(roundLen)) roundLen = lens.includes(+store.get('fg.len')) ? +store.get('fg.len') : conn.mode === 'demo' ? lens[0] : 25;
  const name = profile.name || conn.user.name, unsent = waiting(store).filter(x => !x.broke).length;
  $('offNote').hidden = conn.mode !== 'offline';
  $('offText').textContent = unsent ? `You’re offline. ${unsent} round${unsent > 1 ? 's' : ''} saved here, ready to send when you’re back.` : 'You’re offline. Focus as usual, and your rounds are saved for when you’re back.';
  $('homeTitle').textContent = w ? w.name : `${greeting()}, ${name}`;
  $('homeSub').textContent = w ? `${greeting()}, ${name}` : myStats.sessions ? 'Ready when you are' : 'Your first round plants your first flower';
  $('homeLevel').innerHTML = `<span class="lvRing" style="--p:${lv.pct}"><b>${lv.level}</b></span>${st ? `🔥 ${st} day${st > 1 ? 's' : ''}` : esc(lv.title)}`;
  const fresh = isNew();
  $('lens').hidden = fresh; $('fullRound').hidden = !fresh; $('bedBox').hidden = $('questsBox').hidden = fresh;
  if (fresh) $('homeSub').textContent = 'One minute is all it takes to plant your first flower';
  if (!$('goBtn').disabled) $('goBtn').innerHTML = ICONS.play + (fresh ? 'Plant your first flower' : 'Start focusing');
  const wk = !fresh && w?.week; $('weekBox').innerHTML = wk && !w.official ? `<button type="button" class="weekRow" id="weekRow"><span>This week in ${esc(w.name)}<em>${wk.hit ? 'Goal reached 🌸' : `${hoursMin(wk.min)} of ${hoursMin(wk.goal)}`}</em></span><span class="nestBar"><i style="width:${Math.min(100, wk.min / wk.goal * 100)}%"></i></span></button>` : '';
  $('weekRow')?.addEventListener('click', () => openWeek(w));
  $('lens').innerHTML = lens.map(n => `<button type="button" aria-pressed="${n === roundLen}" data-len="${n}">${n} min</button>`).join('');
  $('lens').querySelectorAll('button').forEach(b => b.onclick = () => { roundLen = +b.dataset.len; store.set('fg.len', roundLen); renderHome(); $('lens').querySelector('[aria-pressed=true]').focus({ preventScroll: true }); });
  const today = myStats.days?.[dayKey()] || 0, goal = myStats.goal || 100, bed = flowerBed(today, goal, 25);
  $('bedBox').innerHTML = `<h2>Today${today >= goal ? ', goal reached' : ''} <small>${Math.round(today)} of ${goal} min</small></h2><div class="bed" role="img" aria-label="${bed.filter(x => x === 1).length} of ${bed.length} flowers open">${bed.map((g, i) => sprout(g, i)).join('')}</div>`;
  renderNest();
  if (state) return; // already in a world, which has its own picture (joining sends fresh stats while Home is still open)
  world.setTheme(w?.theme || 'meadow');
  world.setMembers([{ id: 'home', name, avatar: profile.avatar, online: true, status: 'here', level: lv.level, pos: [-1.5, 2.9] }], 'home');
  const mine = world.avatars?.get('home'); if (mine) { mine.manual = true; mine.target?.set(-1.5, 2.9); }
}
// One spot in the bed: bare soil, a shoot that gets taller, then an open flower.
const PETALS = ['#ff8fab', '#ffc83d', '#a48be0', '#ff9d7a', '#6db4ea', '#ff8fab'];
function sprout(g, i) {
  if (!g) return '<svg viewBox="0 0 60 62" aria-hidden="true"><ellipse cx="30" cy="61" rx="15" ry="6" fill="#a9784d"/></svg>';
  const top = 46 - g * 26, c = PETALS[i % PETALS.length];
  return `<svg class="up" viewBox="0 0 60 62" aria-hidden="true"><path d="M30 62V${top}" stroke="#3b9566" stroke-width="4" stroke-linecap="round"/>${g > .4 ? '<path d="M30 50c-12 0-15-7-15-13 9 0 15 5 15 13zM30 44c11 0 14-6 14-12-8 0-14 4-14 12z" fill="#4da374"/>' : ''}${g === 1 ? [0, 72, 144, 216, 288].map(a => `<ellipse cx="30" cy="11" rx="6.5" ry="8.500" fill="${c}" transform="rotate(${a} 30 19)"/>`).join('') + `<circle cx="30" cy="19" r="5" fill="${c === '#ffc83d' ? '#8a5a2b' : '#ffe08a'}"/>` : `<path d="M30 ${top + 2}c-7 0-10-5-10-9 6 0 10 3 10 9zM30 ${top + 2}c7 0 10-5 10-9-6 0-10 3-10 9z" fill="#7cc79b"/>`}</svg>`;
}
// Someone who has never finished a round.
const isNew = () => !myStats.tutorial && !myStats.sessions;
// Their first tap starts a one-minute round in their own new world. Short, so they see
// a flower open and find an egg before anything asks more of them.
async function firstRound() {
  const btn = $('goBtn'); if (btn.disabled) return;
  sound.start(); btn.disabled = true; btn.textContent = 'Planting your world…';
  try {
    const id = await conn.create({ name: worldName('meadow'), theme: 'meadow', quick: true });
    coach = { step: 0 }; await enterRoom(id);
    if (state?.phase === 'idle') conn.act({ type: 'start' });
    showCoach();
  } catch (e) { coach = null; toast(e.message, '', conn.mode === 'live' ? offlineAction() : null); }
  finally { btn.disabled = false; renderHome(); }
}
// One tap from Home to a running round, in the world you were in last.
async function startFocusing(e) {
  const btn = $('goBtn'); if (btn.disabled) return;
  if (isNew() && e?.currentTarget === btn) return firstRound();
  sound.start(); btn.disabled = true; btn.textContent = 'Opening your world…';
  try {
    if (!myWorldsList.length) await loadMyWorlds();
    const w = lastWorld(), id = w?.id || await conn.create({ name: worldName('meadow'), theme: 'meadow', isPublic: false });
    await enterRoom(id);
    if (!state || state.phase !== 'idle') return; // a round is already running there, so you've joined it
    // Nobody is here to start it: the world makes you the host within a moment.
    const away = () => state && !state.members.some(m => m.id === state.hostId && m.online);
    for (let i = 0; i < 12 && away(); i++) await new Promise(r => setTimeout(r, 250));
    if (!state || state.phase !== 'idle') return;
    if (state.hostId !== me) return toast(`${nameOf(state.hostId)} starts the rounds here. Say what you’re working on while you wait.`);
    // Someone else's timer is left alone; on your own, the length you picked is used.
    if (state.members.filter(m => m.online).length < 2 && state.settings.focusMin !== roundLen) conn.act({ type: 'settings', settings: { ...state.settings, focusMin: roundLen, ...breaksFor(roundLen) } });
    conn.act({ type: 'start' }); startLock(); askReminders();
  } catch (e) { toast(e.message, '', conn.mode === 'live' ? offlineAction() : null); }
  finally { btn.disabled = false; renderHome(); }
}

// ------------------------------------------------------------------ you
let character = null;
function setCharacter(on) {
  character?.dispose(); character = null;
  if (!on || !$('youCanvas') || document.body.classList.contains('flat')) return;
  try { character = new AvatarPreview($('youCanvas')); character.set(profile.avatar); $('youCanvas').onclick = () => character?.wave(); } catch (e) { console.warn('preview', e); }
}
function renderYou() {
  const lv = myLevel(), st = streak(myStats), wk = weekData(), max = Math.max(30, ...wk.map(w => w.min)), found = LOOT.filter(x => owned(myStats).includes(x.id)).length;
  const nextItem = ['pet', 'hat', 'extra'].flatMap(k => COSMETICS[k].filter(c => c.level > lv.level).map(c => ({ ...c, kind: k }))).sort((a, b) => a.level - b.level)[0], goal = wish();
  const badge = BADGES.find(b => !(myStats.badges || []).includes(b.id));
  const L = FOCUS_LEVELS.find(x => x[0] === focusLevel), look = BloomLook.choice();
  const row = (id, icon, label, value) => `<button type="button" class="opt" data-set="${id}"><i>${icon}</i><span>${label}</span><em>${esc(value)}</em></button>`;
  $('youBox').innerHTML = `<div class="youTop"><canvas id="youCanvas" aria-label="Your character"></canvas>${st ? `<span class="streakChip">🔥 ${st}-day streak</span>` : ''}</div>
    <div class="youName"><div><h1>${esc(profile.name || conn.user.name)}</h1><p>Level ${lv.level}, ${esc(lv.title)}. ${lv.need - lv.into} XP to go</p><span class="xpBar"><i style="width:${Math.round(lv.pct * 100)}%"></i></span></div></div>
    <div class="row"><button type="button" class="btn accent wide" id="editAvatar1">Change character</button><button type="button" class="btn wide" id="journey1">My journey</button></div>
    <h2>This week <small>${hoursMin(wk.reduce((a, w) => a + w.min, 0))}</small></h2>
    <div class="week">${wk.map(w => `<div class="${w.today ? 'today' : ''}"><i style="height:${Math.max(4, w.min / max * 100)}%" title="${Math.round(w.min)} min"></i>${esc(w.label)}</div>`).join('')}</div>
    <h2>Next to unlock</h2>
    ${goal ? `<button type="button" class="goalCard" data-try="${goal.kind}:${esc(goal.id)}">${LOOT_BY_ID[goal.id] ? lootIcon(goal.item) : `<span class="goalIc"${goal.kind === 'color' ? ` style="background:${esc(goal.id)}"` : ''}>${ITEM_ICON[goal.kind]?.[goal.id] || ''}</span>`}<span><small>Your goal</small><b>${esc(goal.item.label)}</b><small>${esc(howTo(goal.kind, goal.item))}</small></span></button>` : ''}
    <div class="nextUp">${nextItem ? `<button type="button" data-try="${nextItem.kind}:${nextItem.id}"><b>${esc(nextItem.kind === 'pet' ? 'The egg of ' + nextItem.label : nextItem.label)}</b><small>Reach level ${nextItem.level}. Tap to preview</small></button>` : ''}${badge ? `<div><b>${esc(badge.label)}</b><small>${esc(badge.text)}</small></div>` : ''}<button type="button" data-try="aura:"><b>${found} of ${LOOT.length} treasures</b><small>See them all and pick a goal</small></button></div>
    <h2>Look</h2>
    <div class="lookPick" role="group" aria-label="Look">${[['light', 'Light'], ['dark', 'Dark'], ['auto', 'Match device']].map(([k, l]) => `<button type="button" data-look="${k}" aria-pressed="${k === look}"><i></i>${l}</button>`).join('')}</div>
    <h2>Settings</h2>
    <div class="setList">${IN_APP ? row('live', '🌸', 'Lock screen flower', LIVE_STYLES.find(x => x[0] === liveStyle())[1]) : ''}${row('focus', L[1], 'Focus', L[2])}${row('sound', '🎵', 'Sound', sound.on ? SOUND_MOODS.find(m => m.id === sound.mood)?.label || 'On' : 'Off')}${row('profile', '🪪', 'Name and picture', '')}${row('privacy', '🛡️', 'Privacy and safety', '')}${row('account', '🔑', 'Account', { google: 'Google', apple: 'Apple' }[conn.user.account] || 'Guest')}</div>`;
  $('editAvatar1').onclick = () => openAvatar();
  $('journey1').onclick = () => openJourney();
  $('youBox').querySelectorAll('[data-try]').forEach(b => b.onclick = () => openAvatar(...b.dataset.try.split(':')));
  $('youBox').querySelectorAll('[data-look]').forEach(b => b.onclick = () => { BloomLook.set(b.dataset.look); $('youBox').querySelectorAll('[data-look]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  $('youBox').querySelectorAll('[data-set]').forEach(b => b.onclick = () => b.dataset.set === 'live' ? openLiveStyle() : openSettings(b.dataset.set));
  setCharacter(true);
}
const liveStyle = () => LIVE_STYLES.some(x => x[0] === store.get('fg.live')) ? store.get('fg.live') : LIVE_STYLES[0][0];
function openLiveStyle() {
  dialog(`<h2>On your lock screen</h2><p>Pick what grows on your lock screen and in the Dynamic Island while you focus.</p>
    <div class="levels">${LIVE_STYLES.map(([k, l, d, i]) => `<button type="button" class="lvCard" data-l="${k}" aria-pressed="${k === liveStyle()}"><span class="lvIcon">${i}</span><b>${l}</b><small>${d}</small></button>`).join('')}</div>
    <div class="dlgFoot"><button class="btn primary">Done</button></div>`, b => b.querySelectorAll('[data-l]').forEach(x => x.onclick = () => { store.set('fg.live', x.dataset.l); live.style = x.dataset.l; b.querySelectorAll('[data-l]').forEach(y => y.setAttribute('aria-pressed', y === x)); if (tab === 'you' && !$('lobby').hidden) renderYou(); }));
}

// Tell the world which part of the screen the controls leave free.
function fitWorld(snap = false) {
  const view = { w: innerWidth, h: innerHeight }, box = el => el && !el.hidden && el.getClientRects().length ? el.getBoundingClientRect() : null;
  if (!$('lobby').hidden) {
    const p = box($('panel')), covered = tab !== 'home' && (view.h > view.w || !p || p.width > view.w * 0.7);
    document.body.classList.toggle('covered', tab !== 'home'); world.setCovered(covered);
    if (!covered) world.setSpace(spaceBeside(view, [p], view.w > view.h ? 0 : (box(document.querySelector('.hello > div'))?.bottom || 0)), snap);
  } else if (!$('room').hidden) {
    const faded = $('room').classList.contains('faded');
    world.setSpace(spaceBeside(view, faded && view.w > view.h ? [] : [box($('timerCard')), box($('sheet')), box($('feed'))], faded ? 16 : 66), snap);
  }
}
addEventListener('resize', () => fitWorld(true));
if (typeof ResizeObserver === 'function') { const ro = new ResizeObserver(() => fitWorld()); for (const id of ['panel', 'timerCard', 'sheet', 'feed']) ro.observe($(id)); }

// ------------------------------------------------------------------ room
async function enterRoom(id) {
  try {
    world.quietNext = true;
    me = conn.user?.id || null; // known before the first picture of the world arrives
    const r = await conn.join(id, { name: profile.name || conn.user?.name, avatar: profile.avatar, strict, tag: myTag, locked: await wasLocked() });
    me = r.me;
    if (arcadeOn) conn.act({ type: 'arcade', on: true });
    renderModes();
    $('welcome').hidden = true; lobbyOff(); $('room').hidden = false;
    $('roundDone').hidden = true; $('timerCard').classList.remove('isDone');
    setBar('slim'); closeSheet(); $('feed').hidden = true;
    $('feedList').innerHTML = '';
    if (conn.mode === 'live') history.replaceState(null, '', `${location.pathname}?room=${id}`);
    world.controls.autoRotate = false;
    world.focusOn(me); fitWorld(true);
    if (store.get('fg.sound') !== 'off') { sound.setOn(true); updateSoundBtn(); syncPocket(); }
    addFeed({ kind: 'system', text: conn.mode === 'demo' ? 'Preview garden: Juniper, Milo and Saffron are pretend friends, and rounds count 10x toward levels.' : conn.mode === 'offline' ? 'You’re offline, so it’s just you and your garden. This round counts all the same.' : 'Tip: share the invite link so friends can join you.' });
    renderLevel();
    autoCalm();
  } catch (err) {
    toast(err.message); state = null; me = null;
    if (conn.mode === 'live') history.replaceState(null, '', location.pathname);
    showWelcome();
  }
}

let lostT = 0, leaveNow = () => {};
function wireConnection() {
  conn.on('state', s => applyState(s));
  conn.on('stats', s => { myStats = { ...emptyStats(), ...s }; renderLevel(); if (!$('lobby').hidden) { renderQuests(); renderHome(); } });
  conn.on('progress', p => onProgress(p));
  conn.on('friends', f => { friendsData = f; renderFriends(); });
  conn.on('friendRequest', f => f.added ? (toast(`${f.name} scanned your code. You’re friends now 🌱`, 'warm'), loadFriends()) : toast(`${f.name} wants to be friends`, 'warm', { label: 'Accept', fn: () => conn.friend('accept', f.from) }));
  conn.on('move', mv => world.moveMember(mv.id, mv.pos));
  conn.on('fx', fx => handleFx(fx));
  conn.on('link', st => { $('linkDot').classList.toggle('off', st !== 'online'); $('linkDot').title = st === 'online' ? 'Connected' : 'Reconnecting…'; clearTimeout(lostT); if (st !== 'offline') return; toast('Lost connection. Reconnecting…');
    // A running round is kept on the server. Otherwise, offer to carry on without it.
    lostT = setTimeout(() => { if (conn.mode === 'live' && !conn.socket?.connected && (!state || state.phase === 'idle')) toast('Still no connection. You can focus offline, and it’s saved for later.', 'warm', offlineAction(), 20000); }, 9000); });
  conn.on('friendInvite', f => { sound.nudge?.(); buzz('medium', [60, 40, 60]); toast(`${f.name} invited you to ${f.roomName} 🌱`, 'warm', f.roomId === state?.id ? null : { label: 'Join', fn: () => enterRoom(f.roomId) }, 20000); });
  conn.on('friendPing', f => toast(`${f.name} wants to focus with you 🌱`, 'warm', f.roomId ? { label: 'Join', fn: () => enterRoom(f.roomId) } : null));
  conn.on('strictLost', d => toast(`You left ${d.roomName} for more than 30 seconds in strict mode, so that round won’t count and a plant wilted there. Finish a strict round to bring it back.`, 'warm', null, 9000));
  conn.on('kicked', k => { toast(k.text || 'You were removed from this world.'); leaveNow(); });
  conn.on('fatal', msg => { toast(msg); conn.signOut(); showWelcome(); });
}

function applyState(s) {
  const prev = state;
  state = s;
  world.setTheme(s.theme);
  world.setGolden?.(s.round % 4 === 0 && s.phase !== 'idle');
  if (prev?.theme !== s.theme) { sound.setTheme(s.theme); syncPocketSoon(); }
  world.setGarden(s.garden);
  world.setMembers(s.members, me);
  $('roomTitle').textContent = s.name;
  $('roomWorld').textContent = `${THEME_INFO[s.theme].label} · ${dur(s.garden.totalMin)} grown`;
  const online = s.members.filter(m => m.online);
  $('faces').innerHTML = online.length > 1 ? online.slice(0, 3).map(m => `<span class="face hasPic" data-status="${esc(m.status)}">${picHtml(m, 34)}</span>`).join('') : '';
  $('peopleText').textContent = online.length > 1 ? `${online.length} here` : 'Invite';
  $('peopleBtn').setAttribute('aria-label', online.length > 1 ? `${online.length} people here` : 'Invite friends');
  $('boardBtn').hidden = !(s.official || s.isPublic);
  if (!$('boardPanel').hidden) renderBoard();
  if (s.phase !== lastPhase) {
    if (lastPhase === 'focus' && s.phase === 'break') { lastRoundDoneAt = Date.now(); buzz('success', [40, 60, 80]); askForReview(); }
    else if (lastPhase && s.phase === 'focus') buzz('medium', 40);
    if (s.phase === 'focus') { brokeRound = false; hiddenAt = document.hidden ? Date.now() : 0; }
    roundMarks = new Set(); lastXpShown = -1;
    if (s.phase === 'focus') coachEvent('start');
    if (s.phase === 'idle' && !pocketWanted()) lock.stop();
    if (s.phase === 'focus') {
      requestWake();
      // everyone's intention floats up as the round begins
      for (const m of (prev?.members || s.members)) if (m.intent && m.online) world.say(m.id, m.intent, 'thought', 7000);
    } else releaseWake();
    if (s.phase === 'focus') endDone();
    lastPhase = s.phase;
    wakeBar();
  }
  const mine = s.members.find(m => m.id === me);
  if (s.phase === 'focus') { if (mine?.broke && !brokeRound && prev?.id === s.id) lostStrict(); brokeRound = !!mine?.broke; }
  renderAim(mine);
  syncArcade();
  if (sheetOpen === 'aim' && !document.activeElement?.closest?.('#sheet')) renderSheet();
  renderTimer();
}

// --------------------------------------------------------------- timer
function timeLeft() {
  const len = (state.phase === 'break' ? (state.breakKind === 'long' ? state.settings.longMin : state.settings.shortMin) : state.roundMin || state.settings.focusMin) * 60000;
  if (state.phase === 'idle') return { left: len, len };
  if (state.pausedLeft) return { left: state.pausedLeft, len };
  return { left: Math.max(0, state.endsAt - conn.serverNow()), len };
}
const live = new LiveRound(); live.style = liveStyle();
// "Round done" and "break's over" from the phone itself, so they come even when the app is closed.
const reminders = new Reminders();
const remindersOn = () => store.get('fg.remind') !== 'off';
async function askReminders() {
  if (!hasNative() || !remindersOn()) return false;
  try {
    const { granted } = await native('askReminders');
    if (granted) reminders.key = ''; // set again, now that it's allowed
    return granted;
  } catch { return false; }
}
// Apple shows its rating card a few times a year at most. Ask after a good moment, once people know the app.
function askForReview() {
  if (!hasNative() || conn.mode === 'demo' || ![5, 25, 80].includes((myStats.sessions || 0) + 1)) return;
  setTimeout(() => { if (state?.phase === 'break') native('review').catch(() => {}); }, 45000);
}
const dur = min => min < 60 ? `${Math.round(min)} min` : `${Math.round(min / 6) / 10}h`;
const fmt = ms => { const s = Math.ceil(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

let lastRound = { min: 0, vow: false };
function renderTimer() {
  if (!state) return;
  if (state.phase === 'focus') { const m = state.members.find(x => x.id === me); lastRound = { min: state.roundMin, vow: !!m?.vow }; }
  const { left, len } = timeLeft();
  const ph = state.phase, paused = !!state.pausedLeft;
  $('timerCard').dataset.phase = $('room').dataset.phase = ph;
  $('clock').textContent = fmt(left);
  const progress = ph === 'idle' ? 0 : 1 - left / len;
  $('roundBar').style.width = (progress * 100).toFixed(1) + '%';
  world.setPhase(ph, ph === 'focus' ? progress : 0);
  const withMe = state.members.filter(m => m.online).length - 1;
  const mine = state.members.find(m => m.id === me), vow = ph === 'focus' && !!mine?.vow && !mine.broke;
  $('phaseChip').textContent = $('linkDot').classList.contains('off') ? 'Reconnecting…' : paused ? 'Paused' : mine?.broke && ph === 'focus' ? 'Won’t count' : ph === 'focus' ? (vow ? '🔒 ' : '') + (withMe > 0 ? `Focusing with ${withMe}` : 'Focusing') : ph === 'break' ? (state.breakKind === 'long' ? 'Long break' : 'Short break') : `${state.settings.shortMin} min break after`;
  const endsAt = ph !== 'idle' && !paused ? new Date(Date.now() + left).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?([AP])M/i, (_, x) => x.toLowerCase() + 'm') : '';
  $('roundInfo').textContent = ph === 'idle' ? `${state.settings.focusMin} / ${state.settings.shortMin} min` : `Round ${state.round}${endsAt ? ` · ends ${endsAt}` : ''}`;
  const focusing = state.members.filter(m => m.online && m.status === 'focusing').length;
  watchStrict(vow && !paused, left);
  $('hint').textContent = ph === 'focus' ? (mine?.broke ? 'Your plant wilted, so this round won’t count. Stay with the next strict one to bring it back.' : vow ? `🔒 Strict until the round ends. Up to 30 seconds away is fine${hasNative() ? ', and so is locking your phone' : ''}.` : focusing > 1 ? `${focusing} of you are focusing. The bloom opens as you go.` : 'The bloom in the middle opens as you go.')
    : ph === 'break' ? 'Stretch, sip something, wander over to a friend.' : state.official ? 'This world starts the next round by itself.' : '';
  const isHost = state.hostId === me, official = !!state.official;
  const host = state.members.find(m => m.id === state.hostId);
  $('hostChip').textContent = official ? 'Community' : isHost ? '👑 Host' : host ? `👑 ${host.name}` : '';
  $('hostChip').title = official ? 'Community world: it runs its own timer' : isHost ? 'You’re the host' : host ? `${host.name} is the host` : '';
  const act = mainAction({ phase: ph, paused, isHost, official, hostName: host?.name || 'The host', pausedBy: state.pausedBy });
  const btn = $('mainBtn'), key = act.icon + act.label;
  if (btn.dataset.key !== key) {
    btn.dataset.key = key; btn.disabled = !act.on; btn.setAttribute('aria-label', act.label);
    btn.className = `round main${act.text ? ' words' : ''}${act.icon === 'play' ? ' solid' : ''}`;
    btn.innerHTML = (ICONS[act.icon] || '') + (act.text ? act.label : '');
  }
  if (!act.on && !official) $('hint').textContent = act.label;
  $('skipBtn').hidden = ph === 'idle' || !isHost;
  $('skipBtn').textContent = ph === 'break' ? 'End the break' : 'Skip to break';
  $('timerSettingsBtn').hidden = !isHost;
  $('timerSettingsBtn').innerHTML = `<i>⏱️</i><span>Round length</span><em>${state.settings.focusMin} min, then ${state.settings.shortMin}</em>`;
  // make a pause impossible to miss
  $('pausedBanner').hidden = !paused;
  if (paused) $('pausedBanner').textContent = withMe > 0 ? `Paused by ${state.pausedBy || 'the host'} for everyone` : 'Paused. Your flower waits for you.';
  document.body.classList.toggle('isPaused', paused);
  $('clock').classList.toggle('final', ph === 'focus' && !paused && left < 10500 && left > 0);
  gamify(ph, paused, left, len, progress);
  updateLock(ph, paused, left, len);
  live.update(state, { left, len });
  if (hasNative()) reminders.update(state, left, remindersOn());
  $('fsBtn').hidden = ph !== 'focus';
  renderFocusScreen();
  maybeFade();
  tickArcade();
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
addEventListener('pointerdown', () => {
  if (sound.ctx?.state === 'suspended') sound.ctx.resume();
  if (pocketWanted() && pocketUrl && !lock.playing()) lock.play();
  if (state && state.phase !== 'idle' && !lock.on && store.get('fg.lock') !== 'off') startLock();
});

// ---------------------------------------------------------- rewards
function gamify(ph, paused, left, len, progress) {
  const box = $('xpLive');
  if (ph !== 'focus') { box.hidden = true; return; }
  const mins = Math.floor((len - left) / 60000);
  const together = state.members.filter(m => m.online && m.status === 'focusing').length > 1;
  const mine = state.members.find(m => m.id === me);
  const xp = mine?.broke ? 0 : xpFor(mins, together ? 2 : 1);
  const roundsToday = Math.round((myStats.days?.[dayKey()] || 0) / Math.max(1, state.settings.focusMin));
  box.hidden = !(xp > 0 || together || roundsToday);
  if (xp !== lastXpShown) {
    box.innerHTML = `${xp > 0 ? `<span class="xpNum">+${xp} XP</span>` : ''}${mine?.vow && !mine.broke ? '<span class="chipX">🔒 strict</span>' : ''}${together ? '<span class="chipX">x1.2 together</span>' : ''}${roundsToday ? `<span class="chipX">round ${roundsToday + 1} today</span>` : ''}`;
    if (lastXpShown >= 0 && xp > lastXpShown && !paused) { box.querySelector('.xpNum')?.classList.add('bump'); floatXp(xp - lastXpShown); }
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
// The round is over: say what grew, in place of the timer, so the open flower stays in view.
let doneTimer = 0;
function endDone() { clearTimeout(doneTimer); $('roundDone').hidden = true; $('timerCard').classList.remove('isDone'); }
function showDone(html, ms) {
  const el = $('roundDone');
  closeSheet(); $('feed').hidden = true; setBar('slim'); wakeBar();
  el.innerHTML = html; el.hidden = false; $('timerCard').classList.add('isDone');
  el.querySelector('#rdRest').onclick = endDone;
  clearTimeout(doneTimer); doneTimer = setTimeout(endDone, ms);
  return el;
}
function roundSummary(fx) {
  const mins = lastRound.min || state?.settings.focusMin || 25;
  const together = (state?.members.filter(m => m.online).length || 1) > 1;
  const kept = lastRound.vow && !brokeRound, xp = xpFor(mins, together ? 2 : 1), wilted = brokeRound;
  // let the flower burst open first, then show what you earned
  setTimeout(() => {
    if (state?.phase !== 'break') return;
    if (wilted) return showDone(`<h2>Your sprout wilted</h2><p>You were away for more than 30 seconds, so this round didn’t count for you.${together ? ' The garden still grew for everyone else.' : ''} Finish a strict round and your plant stands up again.</p><div class="rdBtns"><button type="button" class="go" id="rdRest">Take a break</button></div>`, 20000);
    const kind = state.garden.plants.filter(p => !p.wilted).at(-1)?.kind, host = state.hostId === me && !state.official;
    const el = showDone(`<h2>Round done</h2><span class="rdXp">+<span id="rdNum">0</span> XP${together ? ' together' : ''}</span><p>${kept ? '🔒 Strict, start to finish. ' : ''}${mins} minute${mins === 1 ? '' : 's'}, and a new ${kind ? esc(kind) : 'sprout'} in your garden</p>
      <div class="feel"><span>How was it?</span><button type="button" data-f="great" aria-label="Great">😄</button><button type="button" data-f="okay" aria-label="Okay">🙂</button><button type="button" data-f="meh" aria-label="Meh">😕</button></div>
      <div class="rdBtns"><button type="button" class="go" id="rdRest">Take a break</button>${host ? '<button type="button" class="btn" id="rdAgain">Go again</button>' : ''}</div>`, 25000);
    el.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { conn.reflect(b.dataset.f); el.querySelector('.feel').innerHTML = `<span>${b.dataset.f === 'meh' ? 'Thanks for being honest. A short walk can help.' : 'Lovely. Noted.'}</span>`; });
    el.querySelector('#rdAgain')?.addEventListener('click', () => { endDone(); conn.act({ type: 'skip' }); if (state?.phase === 'idle') conn.act({ type: 'start' }); });
    confetti(70);
    let n = 0; const step = Math.max(1, Math.round(xp / 30));
    const iv = setInterval(() => { n = Math.min(xp, n + step); const x = $('rdNum'); if (x) x.textContent = n; if (n >= xp || !x) clearInterval(iv); }, 35);
  }, 1500);
}
function updateLock(ph, paused, left, len) {
  if (!lock.on) return;
  if (Date.now() - lockTick < 1000) return;
  lockTick = Date.now();
  if (ph === 'idle') return lock.update({ title: SOUND_MOODS.find(m => m.id === sound.mood)?.label || 'Bloomodoro', artist: state ? state.name : 'Bloomodoro Worlds', len: 0, left: 0, paused: false });
  lock.update({ title: `${fmt(left)} left · ${paused ? 'Paused' : ph === 'focus' ? 'Focusing' : 'Break'}`, artist: `${state.name} · ${state.members.filter(m => m.online).length} here`, len, left, paused });
}
function startLock() {
  lock.start(pocketWanted() && pocketUrl ? pocketUrl : undefined, {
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
  const today = myStats.days?.[dayKey()] || 0, goal = myStats.goal || 100;
  $('goalFill').style.width = Math.min(100, (today / goal) * 100) + '%';
  $('goalText').textContent = `Level ${lv.level}. ${Math.round(today)} of ${goal} min today`;
}

async function requestWake() { try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {} }
function releaseWake() { try { wakeLock?.release(); } catch {} wakeLock = null; }
document.addEventListener('visibilitychange', () => {
  if (!state) return;
  if (document.hidden) { hiddenAt = Date.now(); conn.act({ type: 'away', away: true }); }
  else welcomeStrict();
  if (!document.hidden && state.phase === 'focus') requestWake();
  if (!document.hidden) setTimeout(welcomeBack, 450);
});
// If the round finished while you were away (or on the dim focus screen),
// play the bloom again when you come back so you don't miss it.
let bloomMissed = false;
function welcomeBack() {
  if (!state || document.hidden || !$('focusScreen').hidden) return;
  if (bloomMissed && state.phase === 'break') { bloomMissed = false; world.replayBloom(); milestone('🌸 Your flower opened'); sound.chime?.(0.06, true); }
  else if (state.phase === 'focus') world.bloomPulse(0.7);
}

// ------------------------------------------------------------------ fx
// small lists kept on this device
const jget = (k, d = []) => { try { const v = JSON.parse(store.get(k) || 'null'); return v && typeof v === 'object' && Array.isArray(v) === Array.isArray(d) ? v : d; } catch { return d; } };
const jset = (k, v) => store.set(k, JSON.stringify(v));
// People you've blocked. The account keeps the list, and this device keeps a copy.
const muted = new Set(jget('fg.muted'));
const isMuted = id => muted.has(id);
function setMuted(id, on, name) {
  on ? muted.add(id) : muted.delete(id); jset('fg.muted', [...muted]);
  const names = jget('fg.mutedNames', {}); if (on) names[id] = name || names[id] || 'Someone'; else delete names[id]; jset('fg.mutedNames', names);
  if (conn.block) conn.block(id, on).then(() => on && loadFriends()).catch(e => toast(e.message));
  else if (state) conn.act({ type: 'block', to: id, on });
}
function syncBlocked(u) {
  if (!Array.isArray(u.blocked) || conn.mode !== 'live') return;
  // Blocks made on this device before the account kept them are added to it.
  for (const id of muted) if (!u.blocked.some(x => x.id === id)) conn.block(id, true).catch(() => {});
  const names = jget('fg.mutedNames', {}); for (const x of u.blocked) { muted.add(x.id); names[x.id] = x.name; }
  jset('fg.muted', [...muted]); jset('fg.mutedNames', names);
}
function nameOf(id) { return state?.members.find(m => m.id === id)?.name || 'Someone'; }

function handleFx(fx) {
  switch (fx.kind) {
    case 'system':
      addFeed(fx);
      if (fx.chime === 'done') { lastRoundDoneAt = Date.now(); if (document.hidden || !$('focusScreen').hidden) bloomMissed = true; sound.done(); for (const m of state?.members || []) if (m.online) world.float(m.id, '🌸'); notify('Round done', fx.text); if (state?.members.find(m => m.id === me)?.status !== 'away') roundSummary(fx); coachEvent('done'); }
      if (fx.chime === 'start') { sound.start_(); if (document.hidden) notify(APP, fx.text); }
      break;
    case 'react': if (isMuted(fx.from)) break; world.float(fx.from, fx.emoji); sound.pop(); if (fx.from === me) coachEvent('react'); break;
    case 'paused':
      addFeed(fx); sound.nudge();
      if (fx.from !== me) { toast(`${fx.name} paused the timer for everyone`, 'warm'); buzz('medium', 80); notify('Timer paused', fx.text); }
      break;
    case 'drop': { if (fx.from === me || isMuted(fx.from)) break; const it = LOOT_BY_ID[fx.item]; if (!it) break; world.float(fx.from, '✨'); toast(`${fx.name} found a ${RARITY[fx.rarity].label} ${it.label}!`, 'warm'); break; }
    case 'resumed': addFeed(fx); if (fx.from !== me) { toast(`${fx.name} resumed the timer`); sound.start_(); } break;
    case 'denied': if (fx.to === me) toast(fx.text); break;
    case 'gscore': if (gameView && fx.gid === gameView.gid) { gameView.live[fx.from] = fx.score; renderArcBoard(); } break;
    case 'reported': if (fx.to === me) toast(`Thanks for telling us. ${fx.name} is blocked for you, and the report was sent.`); break;
    case 'reportHost': if (fx.to === me) toast(`${fx.name} was reported by someone here${fx.count > 1 ? ` (${fx.count} reports)` : ''}.`, 'warm', { label: 'Remove them', fn: () => conn.act({ type: 'kick', to: fx.uid }) }); break;
    case 'weekGoal': milestone('🌸 This week’s goal reached'); confetti(160); sound.chime(); addFeed({ kind: 'system', text: `Together you reached this week’s goal of ${hoursMin(fx.goal)}.` }); break;
    case 'wilted': break; // the world itself says who broke their promise (see lostStrict)
    case 'askPause':
      if (fx.to === me) { sound.nudge(); toast(`${fx.name} asked to pause`, 'warm', { label: 'Pause for all', fn: () => conn.act({ type: 'pause' }) }); notify(`${fx.name} asked to pause`, 'Tap to open the garden.'); }
      else if (fx.from === me) toast('Asked the host to pause');
      break;
    case 'post': if (isMuted(fx.from)) break; if (!$('boardPanel').hidden) renderBoard(); else if (fx.from !== me) toast(`${fx.name} posted on the board`); break;
    case 'emote':
      if (isMuted(fx.from)) break;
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
        sound.nudge(); buzz('medium', [60, 40, 60]);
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
  for (const [kind, list] of Object.entries(COSMETICS)) if (kind !== 'color' && kind !== 'pet') for (const c of list) if (c.id !== 'none' && (c.badge || c.level > 1) && isUnlocked(kind, c.id, lv, badges) && !seen.has(kind + ':' + c.id)) out.push({ kind, ...c });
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
  // Treasure and level-ups come after that card is closed, never on top of it.
  // This news can get here a moment before the round is marked done, so it always waits a little first.
  if (!p.held) { p.held = true; return setTimeout(() => onProgress(p), 2600); }
  if (Date.now() - lastRoundDoneAt < 2500 || !$('roundDone').hidden) return setTimeout(() => onProgress(p), 600);
  if (p.drop && !p.dropShown) { p.dropShown = true; return showDrop(p.drop, () => onProgress(p)); }
  // Whoever skips the one-minute start and finishes a real round knows the way too.
  if (!myStats.tutorial && !coach && myStats.sessions) { conn.tutorialDone(); myStats.tutorial = true; }
  if (p.eggs?.length) { const e = p.eggs.shift(); return showEgg(e, () => onProgress(p)); }
  renderLevel();
  if (p.bonus && p.toLevel === p.fromLevel) toast(`+${p.bonus} XP for finishing the tutorial`, 'warm');
  if (p.quests?.fresh?.length) {
    const names = questState(myStats, conn.user?.id || '', dayKey()).filter(q => p.quests.fresh.includes(q.id)).map(q => q.label);
    milestone(p.quests.all ? '✦ All of today’s quests done' : '✓ Quest complete'); sound.chime();
    toast(`${names.join(' and ') || 'Quest done'}: +${p.quests.xp} XP${p.quests.all ? ', with the all-three bonus' : ''}`, 'warm');
    renderQuests();
  }
  if (p.toLevel > p.fromLevel || p.unlocks.length || p.newBadges.length) {
    // The very first round already brought an egg. One more card on top would be too much, so the
    // new clothes wait until the next visit home.
    if (myStats.sessions <= 1 && p.eggs) { if (p.toLevel > p.fromLevel) toast(`Level ${myLevel().level}! New things are waiting in your wardrobe.`, 'warm'); return; }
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

function toast(text, kind = '', action = null, ms = 0) {
  const t = document.createElement('div'); t.className = 'toast ' + kind;
  const span = document.createElement('span'); span.textContent = text; t.appendChild(span);
  if (action) { const b = document.createElement('button'); b.className = 'btn small'; b.textContent = action.label; b.onclick = () => { action.fn(); t.remove(); }; t.appendChild(b); }
  $('toasts').appendChild(t);
  while ($('toasts').children.length > 3) $('toasts').firstChild.remove();
  setTimeout(() => t.remove(), ms || (action ? 7000 : 3800));
}

let walkHintDone = false;
function hideWalkHint() { if (!walkHintDone) { walkHintDone = true; $('walkHint').classList.add('gone'); } }
setTimeout(hideWalkHint, 12000);

// --------------------------------------------------------------- room UI
function wireRoomUI() {
  document.querySelectorAll('[data-sheet]').forEach(b => b.onclick = () => { sound.start(); openSheet(b.dataset.sheet); });
  $('aimLine').onclick = () => openSheet('aim');
  document.addEventListener('pointerdown', e => { if (sheetOpen && !e.target.closest('#sheet') && !e.target.closest('[data-sheet]') && !e.target.closest('#aimLine') && !e.target.closest('dialog')) closeSheet(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheetOpen) closeSheet(); });
  $('nearPill').onclick = e => { const a = e.target.closest('[data-a]')?.dataset.a; if (!a || !nearId) return; if (a === 'highfive') conn.act({ type: 'highfive', to: nearId }); else conn.act({ type: 'emote', emote: 'hug' }); };
  $('mainBtn').onclick = () => {
    sound.start();
    if (!state) return;
    if (state.official) return;
    if (state.hostId !== me) { if (state.phase !== 'idle' && !state.pausedLeft) conn.act({ type: 'askPause' }); return; }
    if (state.phase === 'idle') { closeSheet(); conn.act({ type: 'start' }); startLock(); askReminders(); }
    else conn.act({ type: state.pausedLeft ? 'resume' : 'pause' });
    if ('Notification' in window && Notification.permission === 'default' && !store.get('fg.notify')) {
      Notification.requestPermission().then(p => store.set('fg.notify', p === 'granted' ? 'on' : 'off')).catch(() => {});
    }
  };
  $('skipBtn').onclick = () => confirmDlg('Skip ahead?', state.phase === 'focus' ? 'Skipping moves everyone to a break, and this round won’t grow the garden.' : 'This ends the break for everyone.', 'Skip', () => conn.act({ type: 'skip' }));
  $('timerSettingsBtn').onclick = openTimerSettings;
  $('peopleBtn').onclick = () => state && (state.members.filter(m => m.online).length > 1 ? openPeople() : invite());
  wireBar();
  const leave = () => { watchStrict(false); conn.leave(); if (!pocketWanted()) lock.stop(); endCoach(true); state = null; me = null; live.update(null, {}); if (hasNative()) reminders.update(null, 0); $('boardPanel').hidden = true; document.body.classList.remove('isPaused'); world.setMembers([], null); releaseWake(); if (conn.mode === 'live') history.replaceState(null, '', location.pathname); showWelcome(); };
  $('leaveBtn').onclick = () => {
    const m = state?.members.find(x => x.id === me);
    if (state?.phase === 'focus' && !state.pausedLeft && m?.vow && !m.broke) return confirmDlg('Leave a strict round?', 'If you’re not back within 30 seconds, this round won’t count and a plant wilts in this garden.', 'Leave', leave);
    leave();
  };
  leaveNow = leave;
  $('soundBtn').onclick = openSound;
  $('goalChip').onclick = openJourney;
  $('tagChip').onclick = openTags;
  $('strictChip').onclick = openStrict;
  $('breatheBtn').onclick = openBreathe;
  $('arcadeBtn').onclick = () => { arcadeOn = !arcadeOn; store.set('fg.arcade', arcadeOn ? 'on' : 'off'); conn.act({ type: 'arcade', on: arcadeOn }); sound.start(); syncArcade(); };
  $('arcClose').innerHTML = ICONS.close;
  $('arcClose').onclick = () => { arcadeOn = false; store.set('fg.arcade', 'off'); conn.act({ type: 'arcade', on: false }); closeGame(); syncArcade(); };
  $('fsBtn').onclick = e => { e.stopPropagation(); setTimeout(enterFocusScreen, 0); };
  $('fsYes').onclick = () => { checkAt = 0; lastActive = Date.now(); $('fsCheck').hidden = true; exitFocusScreen(); toast('Nice. Keep going.', 'warm'); };
  $('brClose').onclick = () => { $('breathe').hidden = true; clearTimeout(breatheTimer); };
  renderModes(); updateSoundBtn();
  $('menuBtn').onclick = openMenu;
  $('roomInfo').onclick = () => (state?.hostId === me && !state.official ? openRename() : openMenu());
  $('chatBtn').onclick = () => { closeSheet(); $('boardPanel').hidden = true; $('feed').hidden = !$('feed').hidden; unread = 0; $('chatBadge').hidden = true; $('chatBtn').setAttribute('aria-expanded', !$('feed').hidden); setBar('slim'); if (!$('feed').hidden) { $('feedList').scrollTop = 1e6; if (!coarse) setTimeout(() => $('chatInput').focus(), 50); } };
  $('feedClose').onclick = () => { $('feed').hidden = true; $('chatBtn').setAttribute('aria-expanded', false); };
  $('boardBtn').onclick = () => { $('boardPanel').hidden = !$('boardPanel').hidden; $('feed').hidden = true; renderBoard(); };
  $('boardClose').onclick = () => ($('boardPanel').hidden = true);
  $('postForm').onsubmit = e => { e.preventDefault(); const v = $('postInput').value.trim(); if (v) conn.act({ type: 'post', text: v }); $('postInput').value = ''; };
  $('coachNext').onclick = () => coachNext();
  $('coachSkip').onclick = () => { endCoach(); };
  $('chatForm').onsubmit = e => { e.preventDefault(); const v = $('chatInput').value.trim(); if (v) conn.act({ type: 'chat', text: v }); $('chatInput').value = ''; };
}

// ------------------------------------------------ the timer bar
// Slim most of the time. It opens with a tap or a swipe up, and after a few quiet
// seconds of focus only the time is left, so your garden has the whole screen.
let quietSince = Date.now();
const FADE_AFTER = +(store.get('fg.fadeMs') || 7000);
function setBar(mode) {
  $('room').dataset.mode = mode;
  $('grabBtn').setAttribute('aria-expanded', mode === 'open'); $('grabBtn').setAttribute('aria-label', mode === 'open' ? 'Fewer timer options' : 'More timer options');
  if (mode === 'open') { closeSheet(); $('feed').hidden = true; }
  wakeBar();
}
function wakeBar() { quietSince = Date.now(); if ($('room').classList.contains('faded')) { $('room').classList.remove('faded'); fitWorld(); } }
function maybeFade() {
  if ($('room').classList.contains('faded')) return;
  if (state.phase !== 'focus' || state.pausedLeft || store.get('fg.fade') === 'off' || $('room').dataset.mode === 'open' || sheetOpen || !$('feed').hidden || !$('boardPanel').hidden || dlg.open || coach || !$('roundDone').hidden || $('bottom').contains(document.activeElement) && document.activeElement.matches(':focus-visible')) { quietSince = Date.now(); return; }
  if (Date.now() - quietSince > FADE_AFTER) { $('room').classList.add('faded'); fitWorld(); }
}
function wireBar() {
  let from = null, swiped = false;
  for (const id of ['grabBtn', 'clockBtn']) {
    $(id).addEventListener('pointerdown', e => { from = e.clientY; swiped = false; });
    $(id).onclick = () => { if (!swiped) setBar($('room').dataset.mode === 'open' ? 'slim' : 'open'); swiped = false; };
  }
  addEventListener('pointerup', e => { if (from != null && Math.abs(e.clientY - from) > 22) { swiped = true; setBar(e.clientY < from ? 'open' : 'slim'); setTimeout(() => (swiped = false), 60); } from = null; });
  addEventListener('pointercancel', () => (from = null));
  // The first touch brings the controls back and does nothing else, so nobody walks off by accident.
  let woke = false;
  addEventListener('pointerdown', e => { if ($('room').classList.contains('faded')) { woke = true; e.stopPropagation(); wakeBar(); } else quietSince = Date.now(); }, true);
  addEventListener('click', e => { if (woke) { woke = false; e.stopPropagation(); e.preventDefault(); } }, true);
  addEventListener('keydown', wakeBar, true);
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 2) wakeBar(); });
}
function openPeople() {
  const st = m => m.intent && !isMuted(m.id) ? m.intent : ({ focusing: 'Focusing', break: 'On a break', here: 'Hanging out', away: m.phoneLocked ? 'Focusing with the phone locked' : 'Stepped away' }[m.status] || 'Here');
  dialog(`<h2>${esc(state.name)}</h2><div class="stack">${state.members.filter(m => m.online).map(m => `<button type="button" class="mRow friend" data-id="${esc(m.id)}">${picHtml(m, 40)}<span class="mTx"><b>${esc(m.name)}${m.id === me ? ' (you)' : ''}${m.id === state.hostId && !state.official ? ' 👑' : ''}</b><small>${esc(st(m))}</small></span><span class="mGo">›</span></button>`).join('')}</div>
    <div class="dlgFoot"><button class="btn">Close</button><button type="button" class="btn primary" id="pplInvite">Invite friends</button></div>`, b => {
    b.querySelectorAll('[data-id]').forEach(x => x.onclick = () => openMember(x.dataset.id));
    b.querySelector('#pplInvite').onclick = () => invite();
  });
}

// ------------------------------------------------ react, emote, thought, aim
let sheetOpen = '', reactGroup = 0;
const recentReacts = () => jget('fg.recent').filter(e => REACT_GROUPS.some(g => g[1].includes(e))).slice(0, 8);
function openSheet(kind) {
  if (sheetOpen === kind) return closeSheet();
  sheetOpen = kind; $('feed').hidden = true; setBarSlim();
  renderSheet();
  $('sheet').hidden = false;
  document.querySelectorAll('[data-sheet]').forEach(b => b.setAttribute('aria-expanded', b.dataset.sheet === kind));
  if (kind === 'thought' || kind === 'aim') setTimeout(() => $('sheet').querySelector('input')?.focus({ preventScroll: true }), 60);
}
const setBarSlim = () => { $('room').dataset.mode = 'slim'; $('grabBtn').setAttribute('aria-expanded', false); wakeBar(); };
function closeSheet() { sheetOpen = ''; $('sheet').hidden = true; document.querySelectorAll('[data-sheet]').forEach(b => b.setAttribute('aria-expanded', 'false')); }
function sendReact(e, btn) {
  conn.act({ type: 'react', emoji: e });
  jset('fg.recent', [e, ...jget('fg.recent').filter(x => x !== e)].slice(0, 8));
  if (btn) { btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop'); }
}
function renderSheet() {
  const el = $('sheet'), kind = sheetOpen; if (!kind) return;
  el.dataset.k = kind;
  const pickKind = () => `<div class="kinds">${[['react', 'Reactions'], ['emote', 'Moves'], ['thought', 'Thought']].map(([k, l]) => `<button type="button" data-kind="${k}" aria-pressed="${k === kind}">${l}</button>`).join('')}</div>`;
  const title = t => `<div class="shHead"><b>${t}</b><button type="button" class="icon" id="shClose" aria-label="Close">${ICONS.close}</button></div>`;
  if (kind === 'react') {
    const rec = recentReacts();
    const groups = rec.length ? [['Recent', rec], ...REACT_GROUPS] : REACT_GROUPS;
    reactGroup = Math.min(reactGroup, groups.length - 1);
    el.innerHTML = pickKind() + `<div class="reactGrid">${groups[reactGroup][1].map(e => `<button type="button" data-x="${e}" aria-label="Send ${e}">${e}</button>`).join('')}</div><div class="kinds">${groups.map(([n], i) => `<button type="button" data-g="${i}" aria-pressed="${i === reactGroup}">${n}</button>`).join('')}</div>`;
    el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { reactGroup = +b.dataset.g; renderSheet(); });
    el.querySelectorAll('[data-x]').forEach(b => b.onclick = () => sendReact(b.dataset.x, b));
  } else if (kind === 'emote') {
    const near = nearId && state?.members.find(m => m.id === nearId);
    el.innerHTML = pickKind()
      + `<div class="emoteGrid">${near ? `<button type="button" class="emoteTile hf" data-hf="1"><span>🙌</span><b>High five</b><small>${esc(near.name)} is next to you</small></button>` : ''}${EMOTES.map(([k, l, i, d]) => `<button type="button" class="emoteTile" data-e="${k}"><span>${i}</span><b>${l}</b><small>${d}</small></button>`).join('')}</div>`;
    el.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { conn.act({ type: 'emote', emote: b.dataset.e }); closeSheet(); });
    el.querySelector('[data-hf]')?.addEventListener('click', () => { conn.act({ type: 'highfive', to: nearId }); closeSheet(); });
  } else if (kind === 'thought') {
    el.innerHTML = pickKind()
      + `<form class="thoughtForm" id="thForm"><input id="thIn" maxlength="80" placeholder="What’s on your mind?" autocomplete="off" enterkeyhint="send"><button class="btn primary">Float it</button></form>
      <div class="chips">${THOUGHT_IDEAS.map(t => `<button type="button" class="chip" data-t="${esc(t)}">${esc(t)}</button>`).join('')}</div>`;
    const go = v => { v = v.trim(); if (!v) return; conn.act({ type: 'thought', text: v }); closeSheet(); };
    el.querySelector('#thForm').onsubmit = e => { e.preventDefault(); go(el.querySelector('#thIn').value); };
    el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => go(b.dataset.t));
  } else if (kind === 'aim') {
    const mine = state?.members.find(m => m.id === me);
    const others = (state?.members || []).filter(m => m.id !== me && m.online && m.intent && !isMuted(m.id));
    el.innerHTML = title('What are you working on?')
      + `<form class="thoughtForm" id="aimForm"><input id="aimIn" maxlength="60" value="${esc(mine?.intent || '')}" placeholder="Finish the intro section" autocomplete="off" enterkeyhint="done"><button class="btn primary">Set</button></form>
      <div class="tagStrip">${TAGS.map(t => `<button type="button" class="chip" data-tag="${t.id}" aria-pressed="${t.id === myTag}">${t.icon} ${esc(t.label)}</button>`).join('')}</div>
      ${others.length ? `<div class="aims"><small>What everyone’s working on</small>${others.slice(0, 6).map(m => `<div class="aimRow"><span class="face" style="background:${esc(m.avatar.color)}">${esc((m.name[0] || '?').toUpperCase())}</span><b>${esc(m.name)}</b><span>${esc(m.intent)}</span></div>`).join('')}</div>` : ''}`;
    el.querySelector('#aimForm').onsubmit = e => { e.preventDefault(); conn.act({ type: 'intent', text: el.querySelector('#aimIn').value }); closeSheet(); toast(el.querySelector('#aimIn').value.trim() ? 'Aim set. It floats up when the round starts.' : 'Aim cleared.'); };
    el.querySelectorAll('[data-tag]').forEach(b => b.onclick = () => { setTag(b.dataset.tag === myTag ? '' : b.dataset.tag); el.querySelectorAll('[data-tag]').forEach(x => x.setAttribute('aria-pressed', x.dataset.tag === myTag)); });
  }
  el.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => { sheetOpen = b.dataset.kind; renderSheet(); });
  if (el.querySelector('#shClose')) el.querySelector('#shClose').onclick = closeSheet;
}
function renderAim(mine) {
  const t = TAGS.find(x => x.id === myTag);
  $('aimLine').innerHTML = mine?.intent ? `<span class="aIcon">🎯</span><span class="aText">${esc(mine.intent)}</span>${t ? `<span class="aTag">${t.icon} ${esc(t.label)}</span>` : ''}` : `<span class="aIcon">🎯</span><span class="aText muted">What are you working on?</span>${t ? `<span class="aTag">${t.icon} ${esc(t.label)}</span>` : ''}`;
}

async function invite() {
  if (!state) return;
  const url = inviteLink(state.id);
  if (conn.mode === 'offline') return toast('You’re offline. You can invite friends once you’re connected.');
  if (conn.mode === 'demo') return dialog(`<h2>Invite friends</h2><p>In the preview your friends are pretend. Once ${APP} is online, this shares a link like this one, and anyone who opens it joins your garden:</p><input readonly value="${esc(url)}"><div class="dlgFoot"><button class="btn primary">Got it</button></div>`);
  const card = await worldCard();
  dialog(`<h2>Invite friends</h2><div id="invFriends" class="invFriends"></div><p>Or have them scan the code with their phone camera, or send the link.</p><img class="qrImg" src="${card.toDataURL('image/png')}" alt="QR code to join ${esc(state.name)}">
    ${navigator.share ? '<button class="btn primary wide sendLink" type="button" id="invSend">Send the link</button>' : ''}
    <div class="copyRow"><input readonly value="${esc(url)}" id="invUrl"><button class="btn" type="button" id="invCopy">Copy</button></div>
    <div class="dlgFoot"><button class="btn" type="button" id="invShare">Share the card</button><button class="btn${navigator.share ? '' : ' primary'}">Done</button></div>`, b => {
    b.querySelector('#invSend')?.addEventListener('click', async () => { try { await navigator.share({ title: `Focus with me in ${state.name}`, text: `come lock in with me in ${state.name} 🌸`, url }); } catch {} });
    renderInviteFriends(b.querySelector('#invFriends'));
    b.querySelector('#invCopy').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('Invite link copied.'); } catch { b.querySelector('#invUrl').select(); } };
    b.querySelector('#invShare').onclick = async () => { const r = await shareCanvas(card, `${state.name.replace(/[^\w ]+/g, '').trim() || 'world'} invite.png`, `Come focus with me in ${state.name} 🌱`, url); if (r === 'saved') toast('Saved the card to your downloads.'); };
  });
}

// Friends you can invite straight into this world, with a notification.
async function renderInviteFriends(box) {
  if (!box) return;
  let fl = friendsData;
  try { fl = await conn.friends(); friendsData = fl; } catch {}
  const friends = (fl.friends || []).slice().sort((a, b) => b.online - a.online || (b.seen || 0) - (a.seen || 0));
  if (!friends.length) { box.innerHTML = `<p class="fine">Add friends with your friend code (Profile and settings) and you can invite them here with one tap.</p>`; return; }
  box.innerHTML = `<div class="invList">${friends.slice(0, 8).map(f => {
    const here = f.online && f.roomId === state?.id;
    const status = here ? 'Here with you' : f.online ? (f.roomName ? `In ${esc(f.roomName)}` : 'Online now') : f.seen ? `Last here ${ago(f.seen)}` : 'Away';
    return `<div class="friend${f.online ? ' on' : ''}">${picHtml(f, 34)}<div class="fInfo"><b>${esc(f.name)}</b><span class="fine">${status}</span></div>${here ? '' : `<button class="btn small primary" type="button" data-inv="${esc(f.id)}">Invite</button>`}</div>`;
  }).join('')}</div>`;
  box.querySelectorAll('[data-inv]').forEach(btn => btn.onclick = async () => {
    btn.disabled = true; btn.textContent = 'Sending…';
    const r = await conn.inviteFriend(btn.dataset.inv);
    if (r?.error) { toast(r.error); btn.disabled = false; btn.textContent = 'Invite'; return; }
    btn.textContent = 'Invited ✓'; btn.classList.remove('primary');
  });
}

// ------------------------------------------------------------ break games
let arcadeOn = store.get('fg.arcade') === 'on', gameView = null;
function syncArcade() {
  if (!state) return;
  const a = state.arcade || {}, g = a.game, brk = state.phase === 'break';
  $('arcadeRow').hidden = !brk;
  const n = (a.players || []).length, inIt = (a.players || []).includes(me);
  $('arcadeBtn').innerHTML = inIt ? '🎮 You’re in' : '🎮 Break games';
  $('arcadeBtn').classList.toggle('on', inIt);
  $('arcadeInfo').textContent = g && !g.results ? `${GAMES[g.kind].label}${g.players.includes(me) ? '' : ` · ${g.players.map(id => g.names[id]).slice(0, 2).join(' and ')} playing`}` : n ? `${n} in${inIt ? ' · next game in a moment' : ''}` : 'Short games with everyone here';
  const mine = g && g.players.includes(me) && inIt;
  if (mine && (!gameView || gameView.gid !== g.id)) openGame(g);
  if (gameView && (!g || g.id !== gameView.gid)) closeGame(!brk ? 'Break’s over. Back to focus 🌱' : '');
  if (gameView && g) { gameView.g = g; if (g.kind === 'four') gameView.inst?.set(g); if (g.results && !gameView.shownResults) showResults(g); renderArcBoard(); }
}
function openGame(g) {
  closeGame();
  const info = GAMES[g.kind];
  gameView = { gid: g.id, g, kind: g.kind, inst: null, score: 0, sent: 0, finalSent: false, live: {}, shownResults: false };
  $('arcIcon').textContent = info.icon; $('arcTitle').textContent = info.label; $('arcHow').textContent = info.how;
  $('arcade').hidden = false; $('arcade').dataset.k = g.kind; document.body.classList.add('arcOn');
  $('arcOver').hidden = false; $('arcScore').textContent = '';
  const cv = $('arcCanvas'); cv.getContext('2d').clearRect(0, 0, cv.width, cv.height);
  if (g.kind === 'four') { gameView.inst = startGame('four', cv, { me, onMove: col => conn.act({ type: 'g4', gid: g.id, col }) }); gameView.inst.set(g); }
  renderArcBoard();
}
function closeGame(msg) {
  if (!gameView) return;
  gameView.inst?.stop(); gameView = null;
  $('arcade').hidden = true; document.body.classList.remove('arcOn');
  if (msg) toast(msg, 'warm');
}
function tickArcade() {
  const v = gameView; if (!v || !state) return;
  const g = v.g, now = conn.serverNow();
  if (g.results) return;
  if (now < g.startsAt) { const n = Math.ceil((g.startsAt - now) / 1000); if (v.count !== n) { v.count = n; $('arcOver').hidden = false; $('arcOver').innerHTML = `<div class="arcCount">${n}</div><p>${esc(GAMES[g.kind].how)}</p>`; if (n <= 3) sound.pop(); } $('arcTime').textContent = 'Get ready'; return; }
  if (!$('arcOver').hidden && !v.waiting) { $('arcOver').hidden = true; if (g.kind !== 'four') { const cv = $('arcCanvas'); v.inst = startGame(g.kind, cv, { seed: g.seed, theme: state.theme, onScore: s => { v.score = s; $('arcScore').textContent = `Score ${s}`; } }); sound.chime(0.06, true); } }
  if (g.kind === 'four') {
    const mineTurn = g.turn === me;
    $('arcTime').textContent = g.win ? '' : mineTurn ? `Your turn · ${Math.max(0, Math.ceil((g.turnEnds - now) / 1000))}s` : `${g.names[g.turn] || 'Their'}’s turn`;
    $('arcScore').innerHTML = g.players.map((id, i) => `<span class="dot4 d${i + 1}"></span>${esc(id === me ? 'You' : g.names[id])}`).join(' ');
    return;
  }
  $('arcTime').textContent = `${Math.max(0, Math.ceil((g.endsAt - now) / 1000))}s left`;
  if (v.score !== v.sent && Date.now() - (v.sentAt || 0) > 900) { v.sent = v.score; v.sentAt = Date.now(); conn.act({ type: 'gscore', gid: g.id, score: v.score }); }
  if (now >= g.endsAt && !v.finalSent) {
    v.finalSent = true; v.inst?.stop(); conn.act({ type: 'gscore', gid: g.id, score: v.score, final: true });
    v.waiting = true; $('arcOver').hidden = false; $('arcOver').innerHTML = `<div class="arcCount small">Time!</div><p>You scored ${v.score}. Waiting for everyone…</p>`;
  }
}
function renderArcBoard() {
  const v = gameView; if (!v) return;
  const g = v.g;
  if (g.kind === 'four') { $('arcBoard').innerHTML = ''; return; }
  const rows = g.players.map(id => ({ id, name: id === me ? 'You' : g.names[id], score: id === me ? v.score : (v.live[id] ?? g.scores[id] ?? 0) })).sort((a, b) => b.score - a.score);
  $('arcBoard').innerHTML = rows.length > 1 ? rows.map((r, i) => `<span class="arcChip${r.id === me ? ' me' : ''}">${i === 0 && r.score ? '👑 ' : ''}${esc(r.name)} <b>${r.score}</b></span>`).join('') + `<span class="arcChip team">Team <b>${rows.reduce((a, r) => a + r.score, 0)}</b></span>` : '';
}
function showResults(g) {
  const v = gameView; v.shownResults = true; v.inst?.stop();
  const R = g.results, won = R.winner === me;
  const solo = R.ranked.length === 1;
  $('arcOver').hidden = false;
  $('arcOver').innerHTML = `<div class="arcResults"><div class="arcTrophy">${g.kind === 'four' ? (R.winner ? (won ? '🏆' : '🤝') : '🤝') : solo ? '🌟' : won ? '🏆' : '🎉'}</div>
    <h3>${g.kind === 'four' ? (R.winner ? (won ? 'You win!' : `${esc(g.names[R.winner])} wins!`) : 'It’s a draw') : solo ? `You scored ${R.ranked[0].score}` : won ? 'You win!' : R.winner ? `${esc(g.names[R.winner])} wins!` : 'Tied at the top!'}</h3>
    ${!solo && g.kind !== 'four' ? `<ol>${R.ranked.map(r => `<li${r.id === me ? ' class="me"' : ''}><span>${esc(r.id === me ? 'You' : r.name)}</span><b>${r.score}</b></li>`).join('')}</ol><p class="fine">Together you scored ${R.team}.</p>` : ''}
    <p class="fine">${state.endsAt - conn.serverNow() > 25000 ? 'Next game starting soon.' : 'Back to focus soon.'}</p></div>`;
  if (won || solo) confetti(60);
}

// ------------------------------------------------------- profile, settings, QR cards
let pendingFriend = '';
const myPicData = () => ({ name: profile.name || conn.user?.name || '', avatar: profile.avatar, pic: conn.user?.pic, picture: conn.user?.picture });
const THEME_EMBLEM = { meadow: '🌸', frost: '❄️', dunes: '🌙', tide: '🐚', neon: '🌆', reef: '🐠', arcane: '🔮', ember: '🌋', beat: '🎧', gym: '💪' };
const THEME_COL = { meadow: ['#f39fb0', '#a7c98d'], frost: ['#7a83c8', '#d8e2f0'], dunes: ['#d98670', '#f4b98a'], tide: ['#3f9fc6', '#bff0ea'], neon: ['#b04fd8', '#7af5ff'], reef: ['#1f8fb0', '#ffb0a0'], arcane: ['#7a5cc8', '#e4d8ff'], ember: ['#d8502a', '#ffb347'], beat: ['#d8408e', '#ffd34d'], gym: ['#e0833a', '#7fb3e8'] };
async function worldCard() {
  const [c, a] = THEME_COL[state.theme] || THEME_COL.meadow;
  return qrCard({ url: inviteLink(state.id), title: state.name, sub: `Come focus with me in ${THEME_INFO[state.theme]?.label || 'Bloomodoro'}`, color: c, accent: a, emblem: THEME_EMBLEM[state.theme] || '🌸' });
}
async function openMyQR() {
  if (conn.mode !== 'live' || !conn.user?.friendCode) return toast(conn.mode === 'offline' ? 'You’re offline. Your friend code is back once you’re connected.' : 'Friend codes work in the live app.');
  const url = `${SITE}/?friend=${encodeURIComponent(conn.user.friendCode)}`;
  const me = myPicData();
  const card = await qrCard({ url, title: `Be friends with ${me.name}`, sub: 'Scan to add me on Bloomodoro', color: profile.avatar?.color || '#c8674a', accent: profile.avatar?.accent || '#f3b6a0', person: me });
  dialog(`<h2>Your friend code</h2><p>When a friend scans this with their phone camera, you’re friends straight away. Only share it with people you know.</p><img class="qrImg" src="${card.toDataURL('image/png')}" alt="Your friend QR code">
    <div class="dlgFoot"><button class="btn" type="button" id="qrShare">Share or save</button><button class="btn primary">Done</button></div>`, b => {
    b.querySelector('#qrShare').onclick = async () => { const r = await shareCanvas(card, 'bloomodoro-friend-code.png', 'Add me on Bloomodoro 🌱', url); if (r === 'saved') toast('Saved the card to your downloads.'); };
  });
}
function openSettings(tab = 'profile') {
  if (!conn.user) return;
  const u = conn.user;
  let pic = { ...(u.pic || { kind: 'char' }) }, name = profile.name || u.name, about = u.about || '';
  const priv = { friendReq: 'everyone', showOnline: true, ...(u.privacy || {}) };
  const tabs = [['profile', 'Profile'], ['look', 'Look'], ['focus', 'Focus'], ['sound', 'Sound'], ['privacy', 'Privacy'], ['account', 'Account']];
  const lv = myLevel();
  const toggle = (id, on, label) => `<label class="toggle"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}> ${label}</label>`;
  const body = () => {
    if (tab === 'profile') return `<div class="profHead">${picHtml({ avatar: profile.avatar, pic, picture: u.picture }, 84)}<div><b>${esc(name)}</b><span class="fine">Level ${lv.level} · ${esc(lv.title)}</span></div></div>
      <div class="field">Picture<div class="picPick">
        <button type="button" class="picOpt" data-kind="char" aria-pressed="${pic.kind === 'char'}">${picHtml({ avatar: profile.avatar, pic: { kind: 'char' } }, 44)}<small>My character</small></button>
        ${u.picture ? `<button type="button" class="picOpt" data-kind="google" aria-pressed="${pic.kind === 'google'}">${picHtml({ pic: { kind: 'google' }, picture: u.picture }, 44)}<small>Google photo</small></button>` : ''}
        ${PIC_EMOJI.map(e => `<button type="button" class="picOpt em" data-emoji="${e}" aria-pressed="${pic.kind === 'emoji' && pic.emoji === e}">${picHtml({ pic: { kind: 'emoji', emoji: e, bg: pic.bg || PIC_BG[0] } }, 44)}</button>`).join('')}
      </div></div>
      ${pic.kind === 'emoji' ? `<div class="field">Sticker colour<div class="swatches">${PIC_BG.map(c => `<button type="button" class="sw" data-bg="${c}" style="background:${c}" aria-pressed="${c === pic.bg}" aria-label="Background colour"></button>`).join('')}</div></div>` : ''}
      <label class="field">Name<input id="stName" maxlength="24" value="${esc(name)}" autocomplete="nickname"></label>
      <label class="field"><span>About you <span class="fieldHint">optional, everyone in your worlds sees it</span></span><input id="stAbout" maxlength="60" value="${esc(about)}" placeholder="Studying for finals, one bloom at a time"></label>
      <div class="row wrap"><button type="button" class="btn" id="stAvatar">Dress up my character</button><button type="button" class="btn" id="stQr">▦ My friend code</button></div>`;
    if (tab === 'look') return `<div class="field">Colours<div class="lookPick">${[['light', 'Light'], ['dark', 'Dark'], ['auto', 'Match device']].map(([k, l]) => `<button type="button" data-look="${k}" aria-pressed="${k === BloomLook.choice()}"><i></i>${l}</button>`).join('')}</div></div>
      ${toggle('stFade', store.get('fg.fade') !== 'off', 'Hide the controls after a few quiet seconds of focus')}
      ${toggle('stCalm', store.get('fg.calm') === 'on', 'Calmer visuals (fewer effects, easier on older phones)')}
      ${IN_APP ? '<button type="button" class="btn" id="stLive">Lock screen flower</button>' : ''}`;
    if (tab === 'focus') return `<div class="field">Focus level<div class="chips">${FOCUS_LEVELS.map(([k, i, l]) => `<button type="button" class="chip" data-lv="${k}" aria-pressed="${k === focusLevel}">${i} ${l}</button>`).join('')}</div></div>
      <p class="fine">${esc(FOCUS_LEVELS.find(x => x[0] === focusLevel)[3])}</p>
      <div class="field">Usual focus tag<div class="chips">${TAGS.map(t => `<button type="button" class="chip" data-tag="${t.id}" aria-pressed="${t.id === myTag}">${t.icon} ${esc(t.label)}</button>`).join('')}</div></div>
      <div class="field">Daily goal<div class="chips">${[50, 100, 150, 200].map(g => `<button type="button" class="chip" data-g="${g}" aria-pressed="${g === (myStats.goal || 100)}">${g} min</button>`).join('')}</div></div>`;
    if (tab === 'sound') return `${toggle('stSound', sound.on, 'Sounds on')}
      ${toggle('stPocket', (store.get('fg.pocket') || (coarse ? 'on' : 'off')) === 'on', 'Keep playing when my screen is off')}
      ${toggle('stLock', store.get('fg.lock') !== 'off', 'Show the timer on my lock screen')}
      ${hasNative() ? toggle('stRemind', remindersOn(), 'Tell me when a round or break ends') + toggle('stStreak', streakNoteOn(), 'Evening note when my streak needs a round') + toggle('stHaptics', store.get('fg.haptics') !== 'off', 'Gentle taps I can feel') : ''}
      ${'Notification' in window ? toggle('stNotify', store.get('fg.notify') === 'on', 'Alert me when someone nudges me') : ''}
      <button type="button" class="btn" id="stMoods">Pick a sound mood</button>`;
    if (tab === 'privacy') return `<div class="field">Who can send you friend requests<div class="chips">${[['everyone', 'Anyone'], ['shared', 'People in my worlds'], ['nobody', 'Nobody']].map(([k, l]) => `<button type="button" class="chip" data-fr="${k}" aria-pressed="${k === priv.friendReq}">${l}</button>`).join('')}</div></div>
      <p class="fine">Anyone you show your friend code to can still add you.</p>
      ${toggle('stOnline', priv.showOnline, 'Let friends see when I’m online and which world I’m in')}
      <button type="button" class="btn" id="stSafety">Blocked people and safety</button>`;
    const how = { google: 'Google', apple: 'Apple' }[u.account], link = (page, label) => `<a class="btn" href="${esc(SITE)}/${page}.html" target="_blank" rel="noopener">${label}</a>`;
    return `<p>${how ? `You’re signed in with ${how}, so your progress is saved to your account.` : conn.mode === 'offline' ? 'You’re offline. Your rounds are saved on this device until you’re back.' : canSignIn() ? 'You’re playing as a guest. Sign in to keep your garden safe if you change or lose your phone. Your progress comes along.' : 'You’re playing as a guest. To play on another phone or computer, use a one-time code below, or sign in on the start screen.'}</p>
      ${!how && canSignIn() ? `<div id="stSignin" class="menuList">${$('appSignin').innerHTML}</div>` : ''}
      <div class="menuList">${conn.mode === 'live' ? '<button type="button" class="btn" id="stLink">Use on another device</button>' : ''}${conn.config.support ? `<a class="btn" href="mailto:${esc(conn.config.support)}">Contact support</a>` : ''}${link('privacy', 'Privacy policy')}${link('terms', 'Terms')}
      <button type="button" class="btn" id="stOut">Sign out</button><button type="button" class="btn danger" id="stDelete">Delete my account</button></div>`;
  };
  const html = () => `<div class="settings"><h2>Profile and settings</h2><div class="avTabs stTabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${k === tab}">${l}</button>`).join('')}</div><div id="stBody">${body()}</div>
    <div class="dlgFoot"><button class="btn" value="no">Close</button>${tab === 'profile' || tab === 'privacy' ? '<button class="btn primary" type="button" id="stSave">Save</button>' : ''}</div></div>`;
  const save = async () => {
    try {
      const user = await conn.saveProfile({ name, about, pic, privacy: priv });
      profile.name = user.name; saveProfile();
      if (state) conn.act({ type: 'avatar', avatar: profile.avatar, name: user.name });
      toast('Saved.'); dlg.close(); refreshHome();
    } catch (e) { toast(e.message); }
  };
  const wire = b => {
    const at = b.querySelector('.stTabs [aria-selected=true]'), bar = at?.parentElement; if (bar) bar.scrollLeft = at.offsetLeft - bar.offsetLeft - (bar.clientWidth - at.offsetWidth) / 2;
    b.querySelectorAll('[data-tab]').forEach(x => x.onclick = () => { capture(b); tab = x.dataset.tab; $('dlgBody').innerHTML = html(); wire($('dlgBody')); });
    b.querySelectorAll('[data-kind]').forEach(x => x.onclick = () => { capture(b); pic = { kind: x.dataset.kind }; rerender(); });
    b.querySelectorAll('[data-emoji]').forEach(x => x.onclick = () => { capture(b); pic = { kind: 'emoji', emoji: x.dataset.emoji, bg: pic.bg || PIC_BG[0] }; rerender(); });
    b.querySelectorAll('[data-bg]').forEach(x => x.onclick = () => { capture(b); pic = { ...pic, bg: x.dataset.bg }; rerender(); });
    b.querySelector('#stAvatar')?.addEventListener('click', () => openAvatar());
    b.querySelector('#stQr')?.addEventListener('click', openMyQR);
    b.querySelectorAll('[data-lv]').forEach(x => x.onclick = () => { setFocusLevel(x.dataset.lv); rerender(); });
    b.querySelectorAll('[data-tag]').forEach(x => x.onclick = () => { setTag(x.dataset.tag === myTag ? '' : x.dataset.tag); rerender(); });
    b.querySelectorAll('[data-g]').forEach(x => x.onclick = () => { conn.setGoal(+x.dataset.g); myStats.goal = +x.dataset.g; renderLevel(); rerender(); });
    b.querySelectorAll('[data-look]').forEach(x => x.onclick = () => { BloomLook.set(x.dataset.look); rerender(); });
    b.querySelector('#stFade')?.addEventListener('change', e => store.set('fg.fade', e.target.checked ? 'on' : 'off'));
    b.querySelector('#stLive')?.addEventListener('click', openLiveStyle);
    b.querySelector('#stCalm')?.addEventListener('change', e => { store.set('fg.calm', e.target.checked ? 'on' : 'off'); applyCalm(); });
    b.querySelector('#stSound')?.addEventListener('change', e => { sound.setOn(e.target.checked); store.set('fg.sound', e.target.checked ? 'on' : 'off'); updateSoundBtn(); syncPocket(); });
    b.querySelector('#stPocket')?.addEventListener('change', e => { store.set('fg.pocket', e.target.checked ? 'on' : 'off'); syncPocket(); });
    b.querySelector('#stLock')?.addEventListener('change', e => store.set('fg.lock', e.target.checked ? 'on' : 'off'));
    b.querySelector('#stNotify')?.addEventListener('change', async e => { if (e.target.checked) { const p = await Notification.requestPermission().catch(() => 'denied'); store.set('fg.notify', p === 'granted' ? 'on' : 'off'); if (p !== 'granted') { e.target.checked = false; toast('Alerts are blocked in this browser’s settings.'); } } else store.set('fg.notify', 'off'); });
    b.querySelector('#stRemind')?.addEventListener('change', async e => { store.set('fg.remind', e.target.checked ? 'on' : 'off'); if (e.target.checked && !await askReminders()) { e.target.checked = false; store.set('fg.remind', 'off'); toast('Turn on notifications for Bloomodoro in the iPhone’s Settings first.'); } });
    b.querySelector('#stStreak')?.addEventListener('change', async e => { store.set('fg.streakNote', e.target.checked ? 'on' : 'off'); if (e.target.checked && !remindersOn()) store.set('fg.remind', 'on'); if (e.target.checked && !await askReminders()) { e.target.checked = false; store.set('fg.streakNote', 'off'); toast('Turn on notifications for Bloomodoro in iPhone Settings first'); } renderNest(); });
    b.querySelector('#stHaptics')?.addEventListener('change', e => { store.set('fg.haptics', e.target.checked ? 'on' : 'off'); buzz('medium'); });
    b.querySelector('#stMoods')?.addEventListener('click', openSound);
    b.querySelectorAll('[data-fr]').forEach(x => x.onclick = () => { priv.friendReq = x.dataset.fr; rerender(); });
    b.querySelector('#stOnline')?.addEventListener('change', e => (priv.showOnline = e.target.checked));
    b.querySelector('#stSafety')?.addEventListener('click', openSafety);
    if (b.querySelector('#stSignin')) wireSignIn(b.querySelector('#stSignin'), u => { dlg.close(); toast(`Signed in. Your garden is safe, ${u.name} 🌱`, 'warm'); refreshHome(); });
    b.querySelector('#stLink')?.addEventListener('click', () => openLinkCode());
    b.querySelector('#stOut')?.addEventListener('click', () => {
      const lose = conn.mode === 'offline' ? 'You’re offline, so rounds that aren’t sent yet would be lost.' : u.account === 'guest' || !u.account ? 'You’re a guest, so this garden can’t be opened again after you sign out.' : '';
      const out = () => { dlg.close(); if (state) $('leaveBtn').click(); conn.signOut(); store.del('fg.profile'); profile = loadProfile(); myStats = emptyStats(); showWelcome(); };
      lose ? confirmDlg('Sign out?', lose, 'Sign out', out) : out();
    });
    b.querySelector('#stDelete')?.addEventListener('click', () => confirmDlg('Delete your account?', 'This removes your name, character, progress, friends and posts for good, right away. Worlds you share with others stay for them, without your name.', 'Delete for good', async () => {
      try { await conn.deleteAccount(); store.del('fg.profile'); profile = loadProfile(); myStats = emptyStats(); if (state) $('leaveBtn').click(); showWelcome(); toast('Your account is deleted.'); } catch (e) { toast(e.message); }
    }));
    b.querySelector('#stSave')?.addEventListener('click', () => { capture(b); save(); });
  };
  const capture = b => { const n = b.querySelector('#stName'), a = b.querySelector('#stAbout'); if (n) name = n.value.trim() || name; if (a) about = a.value.trim(); };
  const rerender = () => { $('dlgBody').innerHTML = html(); wire($('dlgBody')); };
  dialog(html(), wire);
}
// The first time someone opens a world, watch the frame rate for a few seconds.
// If the phone struggles, switch on calmer visuals for them (once; Settings can undo it).
function autoCalm() {
  if (store.get('fg.calm') != null || store.get('fg.calmChecked') || !world.perfCheck) return;
  world.perfCheck();
  setTimeout(() => {
    if (store.get('fg.calm') != null || document.hidden || !$('focusScreen').hidden) return;
    store.set('fg.calmChecked', '1');
    if (world.slow()) { store.set('fg.calm', 'on'); applyCalm(); toast('I switched on calmer visuals so everything runs smoothly. You can change this in Settings.', 'warm'); }
  }, 12000);
}
function applyCalm() {
  const on = store.get('fg.calm') === 'on';
  document.body.classList.toggle('calm', on);
  world.setCalm?.(on);
}

// --------------------------------------------------------------- dialogs
const dlg = $('dlg');
let preview = null;
function dialog(html, onOpen) {
  preview?.dispose(); preview = null; setCharacter(false);
  $('dlgBody').innerHTML = html;
  if (!dlg.open) dlg.showModal();
  // don't open on a ringed button; keyboard users still tab in from the top
  if (document.activeElement?.tagName === 'BUTTON' && dlg.contains(document.activeElement)) { const f = dlg.querySelector('.dlgInner'); if (f) { f.tabIndex = -1; f.focus({ preventScroll: true }); } else document.activeElement.blur(); }
  onOpen?.($('dlgBody'));
}
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
dlg.addEventListener('close', () => { preview?.dispose(); preview = null; if (tab === 'you' && !$('lobby').hidden) renderYou(); });
// After a change to your name, picture or character, wherever you are on Home.
function refreshHome() { if ($('lobby').hidden) return; renderHome(); renderFriends(); if (tab === 'you') renderYou(); }

function confirmDlg(title, text, label, fn) {
  dialog(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="dlgFoot"><button class="btn" value="no">Cancel</button><button class="btn primary" id="okBtn" type="button">${esc(label)}</button></div>`, b => b.querySelector('#okBtn').onclick = () => { fn(); dlg.close(); });
}

function openMember(id) {
  const m = state.members.find(x => x.id === id); if (!m) return;
  const isMe = id === me;
  const st = { focusing: 'Focusing', break: 'On a break', here: 'Hanging out', away: m.phoneLocked ? 'Focusing with the phone locked' : 'Stepped away' }[m.status] || 'Here';
  const pet = COSMETICS.pet.find(p => p.id === m.avatar.pet && p.id !== 'none');
  dialog(`<div class="member">${picHtml(m, 56)}<div><h2>${esc(m.name)}${isMe ? ' (you)' : ''}</h2><p style="margin:0">Level ${m.level || 1} · ${m.online ? st : 'Reconnecting'} · ${m.todayMin || 0} min today</p>${m.about && !isMuted(id) ? `<p class="about">${esc(m.about)}</p>` : ''}</div></div>
    ${m.intent ? `<p class="intentQuote">Working on: “${esc(m.intent)}”</p>` : ''}${pet ? `<p class="fine">Walking with ${esc(pet.label)}</p>` : ''}
    ${isMe ? `<div class="field">Your mood<div class="chips">${MOODS.map(x => `<button type="button" class="chip" data-m="${x}" aria-pressed="${x === (m.mood || '')}">${x || 'None'}</button>`).join('')}</div></div>
      <div class="dlgFoot"><button class="btn" type="button" id="myProfile">Profile</button><button class="btn" type="button" id="dressBtn">Dress up</button><button class="btn primary">Done</button></div>`
    : `<div class="dlgFoot" style="justify-content:stretch"><button type="button" class="btn primary" id="nudgeBtn">Nudge to focus</button><button type="button" class="btn" id="hfBtn">High five</button><button type="button" class="btn" id="loveBtn">Send 💛</button></div>
      <div class="dlgFoot" style="justify-content:stretch">${friendsData.friends.some(f => f.id === id) ? '<span class="fine">You’re friends</span>' : '<button type="button" class="btn" id="friendBtn">Add friend</button>'}${state.hostId === me && m.online && !state.official ? '<button type="button" class="btn" id="hostBtn">Make host</button>' : ''}</div>
      <div class="safeRow"><button type="button" class="btn ghost small" id="muteBtn">${isMuted(id) ? 'Unblock' : 'Block'}</button><button type="button" class="btn ghost small" id="reportBtn">Report</button>${state.hostId === me && !state.official ? '<button type="button" class="btn ghost small danger" id="kickBtn">Remove</button>' : ''}</div>`}`, b => {
    if (isMe) {
      b.querySelectorAll('[data-m]').forEach(c => c.onclick = () => { conn.act({ type: 'mood', mood: c.dataset.m }); dlg.close(); });
      b.querySelector('#dressBtn').onclick = () => openAvatar();
      b.querySelector('#myProfile').onclick = () => openSettings();
    } else {
      b.querySelector('#nudgeBtn').onclick = () => { conn.act({ type: 'nudge', to: id }); dlg.close(); };
      b.querySelector('#hfBtn').onclick = () => { conn.act({ type: 'highfive', to: id }); dlg.close(); };
      b.querySelector('#loveBtn').onclick = () => { conn.act({ type: 'react', emoji: '💛' }); world.float(id, '💛'); dlg.close(); };
      b.querySelector('#friendBtn')?.addEventListener('click', () => { conn.friend('add', id); toast(`Friend request sent to ${m.name}`); dlg.close(); });
      b.querySelector('#muteBtn').onclick = () => { const on = !isMuted(id); setMuted(id, on, m.name); toast(on ? `${m.name} is blocked. You won’t see their messages, reactions or posts, and they can’t nudge you.` : `${m.name} is unblocked.`); renderBoard(); dlg.close(); };
      b.querySelector('#reportBtn').onclick = () => openReport(m);
      b.querySelector('#kickBtn')?.addEventListener('click', () => dialog(`<h2>Remove ${esc(m.name)}?</h2><p>They leave the world right away.</p>
        <div class="menuList"><button type="button" class="btn" id="k10">Remove for 10 minutes</button><button type="button" class="btn danger" id="kBan">Remove and ban from this world</button></div><div class="dlgFoot"><button class="btn primary">Cancel</button></div>`, x => {
        x.querySelector('#k10').onclick = () => { conn.act({ type: 'kick', to: id }); dlg.close(); toast(`${m.name} was removed for 10 minutes.`); };
        x.querySelector('#kBan').onclick = () => { conn.act({ type: 'ban', to: id }); dlg.close(); toast(`${m.name} is banned from this world. You can undo it in Safety.`); };
      }));
      b.querySelector('#hostBtn')?.addEventListener('click', () => confirmDlg(`Make ${m.name} the host?`, 'They’ll control the timer for everyone, and you won’t be able to change it.', 'Make host', () => conn.act({ type: 'transfer', to: id })));
    }
  });
}

const REPORT_WHY = [['spam', 'Spam or a bot'], ['mean', 'Mean, bullying or harassing'], ['unsafe', 'Sexual, hateful or unsafe'], ['name', 'Bad name or avatar'], ['other', 'Something else']];
function openReport(m) {
  dialog(`<h2>Report ${esc(m.name)}</h2><p>Reports are private. ${esc(m.name)} is blocked for you straight away, the host and the Bloomodoro team hear about it, and when several people report the same person they’re removed for an hour.</p>
    <div class="menuList">${REPORT_WHY.map(([k, l]) => `<button type="button" class="btn" data-why="${k}">${l}</button>`).join('')}</div>
    <p class="fine">If someone is in danger, contact local emergency services.</p><div class="dlgFoot"><button class="btn primary">Cancel</button></div>`, b => {
    b.querySelectorAll('[data-why]').forEach(x => x.onclick = () => { conn.act({ type: 'report', to: m.id, why: x.dataset.why }); setMuted(m.id, true, m.name); renderBoard(); dlg.close(); });
  });
}
function openSafety() {
  const host = !!state && state.hostId === me && !state.official;
  const names = jget('fg.mutedNames', {}), blocked = [...muted];
  dialog(`<h2>Safety</h2><p>Bloomodoro filters slurs, threats, put-downs and spam, slows down floods of messages, and keeps links and contact details out of community worlds.</p>
    ${host ? `<label class="toggle"><input type="checkbox" id="lockOn" ${state.locked ? 'checked' : ''}> Lock this world (only people who’ve been here can come back)</label>
      ${(state.banned || []).length ? `<h3>Removed from this world</h3><div class="menuList">${state.banned.map(x => `<div class="btn listRow"><span>${esc(x.name)}</span><button type="button" class="btn small" data-unban="${esc(x.id)}">Let back in</button></div>`).join('')}</div>` : ''}` : ''}
    <h3>People you’ve blocked</h3>${blocked.length ? `<div class="menuList">${blocked.map(id => `<div class="btn listRow"><span>${esc(names[id] || 'Someone')}</span><button type="button" class="btn small" data-unblock="${esc(id)}">Unblock</button></div>`).join('')}</div>` : '<p class="fine">Nobody. Tap someone’s character or their post to block or report them.</p>'}
    ${conn.config.support ? `<p class="fine">Something we should know? Write to <a href="mailto:${esc(conn.config.support)}">${esc(conn.config.support)}</a>. We look at every report within a day.</p>` : '<p class="fine">We look at every report within a day.</p>'}
    <div class="dlgFoot"><button class="btn primary">Done</button></div>`, b => {
    b.querySelector('#lockOn')?.addEventListener('change', e => conn.act({ type: 'lock', on: e.target.checked }));
    b.querySelectorAll('[data-unban]').forEach(x => x.onclick = () => { conn.act({ type: 'unban', to: x.dataset.unban }); x.closest('.listRow').remove(); });
    b.querySelectorAll('[data-unblock]').forEach(x => x.onclick = () => { setMuted(x.dataset.unblock, false); x.closest('.listRow').remove(); renderBoard(); });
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

const ITEM_ICON = {
  hat: { none: '○', leaf: '🌱', beanie: '🧶', flower: '🌸', cap: '🧢', cat: '🐱', bunny: '🐰', mushroom: '🍄', beret: '🎨', wizard: '🪄', laurel: '🌿', halo: '😇', crown: '👑' },
  extra: { none: '○', glasses: '👓', backpack: '🎒', flowerpin: '🌼', scarf: '🧣', cape: '🦸', headphones: '🎧' },
  pet: { none: '○', chick: '🐤', cat: '🐈', bunny: '🐇', fox: '🦊', sprite: '✨', owl: '🦉', turtle: '🐢', dragon: '🐉', hedgehog: '🦔', frog: '🐸', duck: '🦆', penguin: '🐧', koala: '🐨', piglet: '🐷', axolotl: '🦎', redpanda: '🐾', phoenix: '🔥', moonwhale: '🐋' },
};

// ---- collectibles ----
const LOOT_SYMBOL = { stars: '🌟', sparks: '✨', bubbles: '🫧', flames: '🔥', rings: '💫', rainbow: '🌈', orbs: '✨' };
function lootIcon(item) {
  const c = item.look.c, bg = c.length > 1 ? `conic-gradient(from 0deg, ${[...c, c[0]].join(',')})` : `radial-gradient(circle, #fff 0 18%, ${c[0]} 60%)`;
  const sym = item.look.fx === 'emoji' ? item.look.e : LOOT_SYMBOL[item.look.fx] || (item.kind === 'aura' ? '😇' : '💨');
  return `<span class="lootIc${item.kind === 'trail' ? ' trail' : ''}" style="--bg:${bg}"><i>${sym}</i></span>`;
}
function oddsHtml() {
  const rows = [15, 25, 50, 90].map(m => { const o = rarityOdds(luckFor({ minutes: m })), ch = dropChance(m);
    return `<tr><th>${m} min</th><td>${Math.round(ch * 100)}%</td>${RARITY_ORDER.slice(1).map(k => `<td>${(ch * o[k] * 100).toFixed(o[k] * ch < 0.1 ? 1 : 0)}%</td>`).join('')}</tr>`; }).join('');
  return `<details class="odds"><summary>See the drop odds</summary>
    <table><tr><th>Round</th><th>Any drop</th>${RARITY_ORDER.slice(1).map(k => `<th style="color:${RARITY[k].color}">${RARITY[k].label}</th>`).join('')}</tr>${rows}</table>
    <p class="fine">Focusing with friends adds up to 30% luck, strict mode adds 20%. Every 12 drops without an Epic, the next one is Epic or better. Repeats turn into XP: ${RARITY_ORDER.map(k => `${RARITY[k].label} ${RARITY[k].dupXp}`).join(', ')}. Each world hides its own Epic and Legendary pieces, found only there.</p></details>`;
}
// A little capsule that shakes, glows in the rarity colour, then pops open.
const dropQueue = [];
function showDrop(drop, then) {
  if (document.getElementById('dropFx')) return dropQueue.push(() => showDrop(drop, then));
  const item = LOOT_BY_ID[drop.id]; if (!item) return then?.();
  const r = RARITY[drop.rarity], tier = RARITY_ORDER.indexOf(drop.rarity), wanted = store.get('fg.wish') === `${item.kind}:${item.id}`;
  if (wanted) store.set('fg.wish', '');
  const el = document.createElement('div'); el.id = 'dropFx'; el.className = 'dropFx'; el.style.setProperty('--rc', r.color);
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', `You found ${item.label}`);
  el.innerHTML = `<div class="dfRays"></div><div class="dfCap t${tier}"><span></span></div>
    <div class="dfCard"><div class="dfRar">${r.label}</div>${lootIcon(item)}<h2>${esc(item.label)}</h2>
      <p>${item.kind === 'aura' ? 'Aura' : 'Trail'}${item.world ? ` · only found in ${esc(THEME_INFO[item.world]?.label || '')}` : ''}</p>
      <div class="dfTag">${drop.dup ? `Repeat · +${drop.xp} XP` : wanted ? '★ The one you wanted!' : 'New for your collection'}</div>
      <div class="dfBtns">${drop.dup ? '' : '<button type="button" class="btn primary" id="dfWear">Wear it</button>'}<button type="button" class="btn${drop.dup ? ' primary' : ''}" id="dfOk">${drop.dup ? 'Nice' : 'Later'}</button></div></div>`;
  document.body.appendChild(el);
  const shakes = 2 + Math.min(3, tier);
  buzz('light', 30);
  for (let i = 0; i < shakes; i++) setTimeout(() => { sound.pop(); el.querySelector('.dfCap').style.setProperty('--glow', (i + 1) / shakes); }, 380 * i + 200);
  setTimeout(() => {
    el.classList.add('open'); sound.done(); buzz(tier >= 3 ? 'success' : 'medium', tier >= 3 ? [60, 40, 120] : 50);
    if (tier >= 2 || wanted) confetti(tier >= 3 || wanted ? 220 : 90);
  }, 380 * shakes + 350);
  const close = () => { el.classList.add('out'); setTimeout(() => { el.remove(); then?.(); const next = dropQueue.shift(); if (next) setTimeout(next, 400); }, 300); };
  el.querySelector('#dfOk').onclick = close;
  el.querySelector('#dfWear')?.addEventListener('click', () => {
    profile.avatar = cleanAvatar({ ...profile.avatar, [item.kind]: item.id }, null, [], null); saveProfile();
    if (state) conn.act({ type: 'avatar', avatar: profile.avatar, name: profile.name });
    toast(`Wearing ${item.label}`, 'warm'); close();
  });
}

// ---- eggs and the nest ----
const eggAlert = new EggReminder(), streakNote = new StreakReminder();
const streakNoteOn = () => remindersOn() && store.get('fg.streakNote') !== 'off';
let toldEgg = '';
function renderNest() {
  if (!conn?.user) return;
  const now = conn.serverNow(), e = warming(myStats), ready = e && now >= readyAt(e);
  if (hasNative()) eggAlert.update(e, e ? readyAt(e) : 0, now, remindersOn());
  if (hasNative()) streakNote.update(myStats, streak(myStats), Date.now(), dayKey(), streakNoteOn());
  if (!$('lobby').hidden) { $('nestBox').innerHTML = nestCard(myStats, now); $('nestCard').onclick = () => ready ? hatch(e) : openNest(); }
  // Never in the middle of a round: the break is soon enough.
  else if (ready && toldEgg !== e.id && state?.phase !== 'focus' && !dlg.open && !document.getElementById('dropFx') && $('roundDone').hidden) { toldEgg = e.id; toast('Your egg is ready to hatch', 'warm', { label: 'Hatch', fn: () => hatch(e) }, 12000); }
}
setInterval(() => { if (!document.hidden) renderNest(); }, 10000);
function openNest() {
  dialog(`${nestHtml(myStats, conn.serverNow())}<div class="dlgFoot"><button class="btn" type="button" id="seePets">See all pets</button><button class="btn primary">Done</button></div>`, b => {
    b.querySelector('#seePets').onclick = () => openAvatar('pet');
    b.querySelector('#hatchBtn')?.addEventListener('click', () => hatch(warming(myStats)));
    b.querySelectorAll('[data-next]').forEach(x => x.onclick = async () => { x.disabled = true; try { await conn.egg('next', x.dataset.next); openNest(); } catch (e) { toast(e.message); x.disabled = false; } });
  });
}
let hatching = false;
async function hatch(egg) {
  if (hatching || !egg) return;
  hatching = true;
  try { const r = await conn.egg('hatch', egg.id); if (dlg.open) dlg.close(); showHatch(r, () => onProgress({ held: true, bonus: 0, unlocks: [], newBadges: [], ...r.progress })); }
  catch (e) { toast(e.message); }
  finally { hatching = false; renderNest(); }
}
// One full-screen moment at a time, whether it's treasure, a new egg or a hatching.
function moment(rarity, label, html, then) {
  const el = document.createElement('div'); el.id = 'dropFx'; el.className = 'dropFx'; el.style.setProperty('--rc', RARITY[rarity].color);
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', label); el.innerHTML = html;
  document.body.appendChild(el);
  return { el, close: () => { el.classList.add('out'); setTimeout(() => { el.remove(); then?.(); const next = dropQueue.shift(); if (next) setTimeout(next, 400); }, 300); } };
}
function showEgg(egg, then) {
  if (document.getElementById('dropFx')) return dropQueue.push(() => showEgg(egg, then));
  const r = RARITY[egg.rarity], pet = egg.pet && COSMETICS.pet.find(p => p.id === egg.pet);
  const { el, close } = moment(egg.rarity, `You found a ${r.label} egg`, `<div class="dfRays"></div><div class="dfCard"><div class="dfRar">${r.label}</div><div class="eggDrop">${eggSvg(egg.rarity)}</div><h2>${pet ? esc('The egg of ' + pet.label) : 'You found an egg'}</h2>
    <p>${egg.start ? `It’s warming in your nest and hatches in ${EGG_HOURS[egg.rarity]} hours.` : `Your nest is busy, so it waits its turn. Then it needs ${EGG_HOURS[egg.rarity]} hours.`}</p><div class="dfBtns"><button type="button" class="btn primary" id="dfOk">Lovely</button></div></div>`, then);
  requestAnimationFrame(() => el.classList.add('open')); sound.done(); buzz('medium', 50);
  el.querySelector('#dfOk').onclick = close; el.querySelector('#dfOk').focus({ preventScroll: true });
}
function showHatch({ hatched: h }, then) {
  if (document.getElementById('dropFx')) return dropQueue.push(() => showHatch({ hatched: h }, then));
  const pet = COSMETICS.pet.find(p => p.id === h.pet), r = RARITY[h.rarity], big = RARITY_ORDER.indexOf(h.rarity) >= 2;
  const { el, close } = moment(h.rarity, `${pet.label} hatched`, `<div class="dfRays"></div><div class="hatchEgg">${eggSvg(h.rarity)}</div>
    <div class="dfCard"><div class="dfRar">${r.label}</div><canvas id="petPv" aria-hidden="true"></canvas><h2>${esc(pet.label)}</h2><p>${h.dup ? `They’re with you already, so this one gives ${h.xp} XP.` : 'Just hatched, and already fond of you.'}</p>
      <div class="dfBtns">${h.dup ? '' : '<button type="button" class="btn primary" id="dfWear">Walk together</button>'}<button type="button" class="btn${h.dup ? ' primary' : ''}" id="dfOk">${h.dup ? 'Nice' : 'Later'}</button></div></div>`, () => { pv?.dispose(); then?.(); });
  let pv = null; const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, step = calm ? 120 : 650;
  for (let i = 1; i <= 3; i++) setTimeout(() => { el.querySelector('.hatchEgg').innerHTML = eggSvg(h.rarity, i); sound.pop(); buzz('light', 30); }, step * i);
  setTimeout(() => {
    el.classList.add('open'); sound.done(); buzz('success', [60, 40, 120]); confetti(big ? 220 : 110);
    try { pv = new AvatarPreview(el.querySelector('#petPv')); pv.showPet(h.pet); } catch { el.querySelector('#petPv').outerHTML = `<span class="petIcon">${ITEM_ICON.pet[h.pet]}</span>`; }
    (el.querySelector('#dfWear') || el.querySelector('#dfOk')).focus({ preventScroll: true });
  }, step * 4);
  el.querySelector('#dfOk').onclick = close;
  el.querySelector('#dfWear')?.addEventListener('click', () => { wearNew([{ kind: 'pet', id: h.pet }]); if (!state) refreshHome(); toast(`${pet.label} is following you now.`, 'warm'); close(); });
}

// Something you've picked to work toward. It's only a reminder: it never changes the odds.
const itemOf = (kind, id) => LOOT_BY_ID[id] || COSMETICS[kind]?.find(c => c.id === id);
const hasItem = (kind, id) => id !== 'none' && (LOOT_BY_ID[id] || kind === 'pet') ? owned(myStats).includes(id) : isUnlocked(kind, id, myLevel().level, myStats.badges || []);
function wish() {
  const [kind, id] = (store.get('fg.wish') || '').split(':'), item = itemOf(kind, id);
  return item && !hasItem(kind, id) ? { kind, id, item } : null;
}
const oneIn = p => p >= 0.095 ? `1 in ${Math.round(1 / p)}` : `1 in ${Math.round(1 / p / 5) * 5}`;
// How to get it, in one or two short lines.
function howTo(kind, item) {
  if (kind === 'pet' && !item.level && !item.badge) return `Hides in ${RARITY[item.egg].label} eggs, which hatch in ${EGG_HOURS[item.egg]} hours. Any round of 10 minutes or more can bring an egg.`;
  if (item.rarity) return `${RARITY[item.rarity].label} drop${item.world ? `, only in ${THEME_INFO[item.world]?.label}` : ''}. About ${oneIn(itemChance(item, 25))} rounds of 25 min, or ${oneIn(itemChance(item, 50))} of 50 min.`;
  if (item.badge) return `${BADGES.find(b => b.id === item.badge)?.text || 'Earn a milestone'}.${kind === 'pet' ? ' Then its egg arrives.' : ''}`;
  return `${kind === 'pet' ? 'Its egg arrives at' : 'Reach'} level ${item.level}. ${Math.max(0, Math.ceil(xpForLevel(item.level) - (myStats.xp || 0)))} XP to go.`;
}

const SHAPES = [['round', 'Round', '🫧'], ['tall', 'Tall', '🥚'], ['tiny', 'Tiny', '🫘'], ['chonky', 'Chonky', '🍙'], ['bear', 'Bear', '🐻'], ['kitty', 'Kitty', '🐱'], ['bunbun', 'Bunny', '🐰'], ['dino', 'Dino', '🦖'], ['dragon', 'Dragon', '🐲'], ['sprout', 'Sprout', '🌱']];
const FACES = [['happy', 'Happy', '◡'], ['sleepy', 'Sleepy', '‿'], ['wink', 'Wink', ';)'], ['cat', 'Whiskers', 'ω']];
let avTab = 'look';
function openAvatar(tab, tryId) {
  if (tab) avTab = tab === 'color' ? 'look' : tab;
  const a = { ...profile.avatar };
  let trying = null; // a locked item you're only looking at: it's never saved
  let name = profile.name || conn.user?.name || '';
  const lv = myLevel().level, badges = myStats.badges || [], xp = myStats.xp || 0;
  const lockText = c => c.egg && !c.level && !c.badge ? `In ${RARITY[c.egg].label} eggs` : c.badge ? (BADGES.find(b => b.id === c.badge)?.text || 'Earn a milestone') : `Level ${c.level} · ${Math.max(0, xpForLevel(c.level) - xp)} XP to go`;
  const tile = (kind, c) => {
    const open = hasItem(kind, c.id), on = a[kind] === c.id;
    const pct = !open && !c.badge && c.level ? Math.min(100, Math.round(xp / xpForLevel(c.level) * 100)) : 0;
    return `<button type="button" class="tile${on ? ' on' : ''}${open ? '' : ' locked'}" data-k="${kind}" data-v="${c.id}" ${open ? '' : `data-locked aria-label="Preview ${esc(c.label)}, locked. ${esc(lockText(c))}"`}>
      <span class="tIcon">${ITEM_ICON[kind]?.[c.id] || '✿'}</span><span class="tName">${esc(c.id === 'none' ? 'None' : c.label)}</span>
      ${open ? (c.level > 1 || c.badge || c.egg ? `<span class="tNew">${kind === 'pet' ? 'Hatched' : 'Unlocked'}</span>` : '') : `<span class="tLock">${ICONS.lock}${esc(lockText(c))}</span>${pct ? `<span class="tProg"><i style="width:${pct}%"></i></span>` : ''}`}</button>`;
  };
  const count = kind => COSMETICS[kind].filter(c => c.id !== 'none' && hasItem(kind, c.id)).length;
  const mine = owned(myStats), have = kind => LOOT.filter(x => x.kind === kind && mine.includes(x.id)).length;
  const tabs = [['look', 'Look', ''], ['hat', 'Hats', count('hat')], ['extra', 'Extras', count('extra')], ['pet', 'Pets', count('pet')], ['aura', 'Auras', have('aura')], ['trail', 'Trails', have('trail')]];
  const lootBody = kind => {
    const list = LOOT.filter(x => x.kind === kind).sort((x, y) => RARITY_ORDER.indexOf(x.rarity) - RARITY_ORDER.indexOf(y.rarity) || (x.world ? 1 : 0) - (y.world ? 1 : 0));
    const none = `<button type="button" class="tile${!a[kind] || a[kind] === 'none' ? ' on' : ''}" data-k="${kind}" data-v="none"><span class="tIcon">○</span><span class="tName">None</span></button>`;
    const n = (myStats.loot?.items || {});
    return `<p class="tabHint">${kind === 'aura' ? 'Auras glow around you.' : 'Trails follow your steps.'} They drop at random after focus rounds, and longer rounds find rarer ones. <b>${have(kind)} of ${list.length}</b> found. Tap any of them to see it on you.</p>
      ${oddsHtml()}
      <div class="tiles">${none}${list.map(x => { const got = mine.includes(x.id), on = a[kind] === x.id, r = RARITY[x.rarity];
        return `<button type="button" class="tile loot${on ? ' on' : ''}${got ? '' : ' locked'}" style="--rc:${r.color}" data-k="${kind}" data-v="${x.id}" ${got ? '' : `data-locked aria-label="Preview ${esc(x.label)}, ${r.label}, not found yet"`}>
          ${lootIcon(x)}<span class="tName">${esc(x.label)}</span><span class="tRar">${r.label}${got && n[x.id] > 1 ? ` · ×${n[x.id]}` : ''}</span>
          ${x.world ? `<span class="tWorld">Only in ${esc(THEME_INFO[x.world]?.label || x.world)}</span>` : ''}</button>`; }).join('')}</div>`;
  };
  // A color from before the new set stays yours to keep.
  const colors = COSMETICS.color.some(c => c.id === a.color) ? COSMETICS.color : [{ id: a.color, label: 'Your color', mine: true }, ...COSMETICS.color];
  const body = () => avTab === 'look' ? `
      <label class="field">Name<input id="avName" maxlength="24" value="${esc(name)}" autocomplete="nickname"></label>
      <div class="field">Color<div class="swatches">${colors.map(c => { const open = c.mine || isUnlocked('color', c.id, lv); return `<button type="button" class="sw${open ? '' : ' locked'}" data-k="color" data-v="${c.id}" style="background:${c.id}" aria-pressed="${c.id === a.color}" ${open ? '' : 'data-locked'} aria-label="${esc(c.label)}${open ? '' : `, opens at level ${c.level}`}" title="${esc(c.label)}${open ? '' : `, level ${c.level}`}">${open ? '' : ICONS.lock}</button>`; }).join('')}</div></div>
      <div class="field">Trim<div class="swatches">${ACCENTS.map(c => `<button type="button" class="sw" data-k="accent" data-v="${c}" style="background:${c}" aria-pressed="${c === a.accent}" aria-label="Trim color"></button>`).join('')}</div></div>
      <div class="field">Body<div class="seg bodies">${SHAPES.map(([k, l, i]) => `<button type="button" data-k="shape" data-v="${k}" aria-pressed="${k === a.shape}"><span>${i}</span>${l}</button>`).join('')}</div></div>
      <div class="field">Face<div class="seg">${FACES.map(([k, l, i]) => `<button type="button" data-k="face" data-v="${k}" aria-pressed="${k === a.face}"><span>${i}</span>${l}</button>`).join('')}</div></div>`
    : avTab === 'aura' || avTab === 'trail' ? lootBody(avTab)
    : `<p class="tabHint">${avTab === 'pet' ? 'Pets hatch from eggs, then follow you around the garden and curl up while you focus. Tap any of them to meet them.' : avTab === 'hat' ? 'Tap any hat to see it on you, even locked ones.' : 'Tap any of them to see it on you, even locked ones.'}</p>${avTab === 'pet' ? nestCard(myStats, conn.serverNow()) : ''}<div class="tiles">${COSMETICS[avTab].map(c => tile(avTab, c)).join('')}</div>`;
  dialog(`<div class="avEditor">
    <div class="avTop"><div class="preview"><canvas id="pv"></canvas></div>
      <div class="tryBar" id="tryBar" role="status" hidden></div>
      <div class="avBar"><button type="button" class="icon round" id="avShuffle" aria-label="Surprise me" title="Surprise me">${ICONS.shuffle}</button>
      <div class="avTabs" role="tablist">${tabs.map(([k, l, n]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${k === avTab}">${l}${n ? `<small>${n}</small>` : ''}</button>`).join('')}</div></div></div>
    <div class="avBody" id="avBody">${body()}</div>
    <div class="dlgFoot avFoot"><button class="btn" value="no">Cancel</button><button class="btn primary" type="button" id="saveAv">Save</button></div></div>`, b => {
    try { preview = new AvatarPreview(b.querySelector('#pv')); preview.set(a); } catch { b.querySelector('.preview').hidden = true; }
    const bar = b.querySelector('#tryBar');
    const mark = () => b.querySelectorAll('#avBody [data-k]').forEach(x => x.classList.toggle('trying', !!trying && x.dataset.k === trying.kind && x.dataset.v === trying.id));
    const endTry = () => { if (!trying) return; trying = null; bar.hidden = true; mark(); preview?.set(a); };
    const tryOn = (kind, id) => {
      const item = itemOf(kind, id); if (!item) return;
      trying = { kind, id }; mark(); buzz('light', 15);
      preview?.set({ ...a, [kind]: id }); preview?.wave();
      const w = wish(), on = w?.kind === kind && w.id === id;
      bar.innerHTML = `<div><b>${esc(item.label)}</b><small>${esc(howTo(kind, item))}</small></div><button type="button" class="btn small${on ? '' : ' accent'}" aria-pressed="${on}">${on ? '★ Your goal' : '☆ Make it my goal'}</button>`;
      bar.hidden = false;
      bar.querySelector('button').onclick = () => { store.set('fg.wish', on ? '' : `${kind}:${id}`); if (!on) toast(`${item.label} is your goal. You’ll see it under You.`, 'warm'); tryOn(kind, id); };
    };
    const wire = () => {
      b.querySelector('#nestCard')?.addEventListener('click', () => openNest());
      b.querySelector('#avName')?.addEventListener('input', e => (name = e.target.value));
      b.querySelectorAll('#avBody [data-k]').forEach(el => el.onclick = () => {
        if (el.dataset.locked !== undefined) return tryOn(el.dataset.k, el.dataset.v);
        endTry();
        a[el.dataset.k] = el.dataset.v;
        b.querySelectorAll(`#avBody [data-k="${el.dataset.k}"]`).forEach(x => { x.setAttribute('aria-pressed', x === el); x.classList.toggle('on', x === el); });
        preview?.set(a); preview?.wave();
      });
    };
    wire();
    if (tryId) { tryOn(tab, tryId); requestAnimationFrame(() => b.querySelector('#avBody .trying')?.scrollIntoView({ block: 'center' })); }
    b.querySelectorAll('[data-tab]').forEach(t => t.onclick = () => {
      endTry(); avTab = t.dataset.tab;
      b.querySelectorAll('[data-tab]').forEach(x => x.setAttribute('aria-selected', x === t));
      b.querySelector('#avBody').innerHTML = body(); wire();
    });
    b.querySelector('#avShuffle').onclick = () => {
      endTry();
      const pick = (kind, list) => { const ok = list.filter(c => hasItem(kind, c.id)); return ok[Math.floor(Math.random() * ok.length)]?.id; };
      for (const k of ['hat', 'extra', 'pet', 'color']) { const v = pick(k, COSMETICS[k]); if (v) a[k] = v; }
      a.accent = ACCENTS[Math.floor(Math.random() * ACCENTS.length)];
      a.shape = SHAPES[Math.floor(Math.random() * 3)][0]; a.face = FACES[Math.floor(Math.random() * 4)][0];
      preview?.set(a); preview?.wave();
      b.querySelector('#avBody').innerHTML = body(); wire();
    };
    b.querySelector('#saveAv').onclick = () => {
      profile.avatar = cleanAvatar(a, lv, badges, conn.user ? mine : null); profile.name = name.trim().slice(0, 24) || profile.name; saveProfile();
      if (state) conn.act({ type: 'avatar', avatar: profile.avatar, name: profile.name });
      else refreshHome();
      dlg.close(); toast('Looking good.');
    };
  });
}

function openTimerSettings() {
  const s = { ...state.settings };
  const PRESETS = [['classic', 'Classic', '🍅', 25, 5, 15], ['deep', 'Deep work', '🌊', 50, 10, 20], ['quick', 'Sprint', '⚡', 15, 3, 10], ['marathon', 'Marathon', '🏔️', 90, 15, 30]];
  const FIELDS = [['focusMin', 'Focus', 1, 120, 5], ['shortMin', 'Break', 1, 60, 1], ['longMin', 'Long break', 1, 90, 5], ['roundsBeforeLong', 'Long break every', 2, 8, 1]];
  const which = () => PRESETS.find(p => p[3] === s.focusMin && p[4] === s.shortMin)?.[0] || '';
  const summary = () => `${s.focusMin} min focus, then a ${s.shortMin} min break. Every ${s.roundsBeforeLong} rounds, a ${s.longMin} min break.`;
  const html = () => `<h2>Timer</h2><p class="fine">You’re the host, so this changes the timer for everyone here.</p>
    <div class="presets">${PRESETS.map(([id, l, ic, f, b]) => `<button type="button" class="preset${which() === id ? ' on' : ''}" data-p="${id}"><span class="pIc">${ic}</span><b>${l}</b><small>${f} / ${b} min</small></button>`).join('')}</div>
    <div class="steppers">${FIELDS.map(([k, l, mn, mx, st]) => `<div class="stepper"><span class="sLabel">${l}</span><div class="sCtl"><button type="button" class="sBtn" data-k="${k}" data-d="-${st}" aria-label="Less ${l.toLowerCase()}">−</button><b id="v-${k}">${s[k]}${k === 'roundsBeforeLong' ? '' : '<small> min</small>'}</b><button type="button" class="sBtn" data-k="${k}" data-d="${st}" aria-label="More ${l.toLowerCase()}">+</button></div></div>`).join('')}</div>
    <p class="tSummary" id="tSummary">${esc(summary())}</p>
    <label class="switch"><input type="checkbox" id="autoNext" ${s.autoNext ? 'checked' : ''}><span class="knob"></span><span>Start the next round by itself after a break</span></label>
    <div class="dlgFoot"><button class="btn ghost" type="button" id="resetBtn">Reset round</button><button class="btn primary" type="button" id="okBtn">Save timer</button></div>`;
  const wire = b => {
    const refresh = () => { for (const [k] of FIELDS) b.querySelector('#v-' + k).innerHTML = `${s[k]}${k === 'roundsBeforeLong' ? '' : '<small> min</small>'}`; b.querySelector('#tSummary').textContent = summary(); b.querySelectorAll('[data-p]').forEach(x => x.classList.toggle('on', x.dataset.p === which())); };
    b.querySelectorAll('[data-p]').forEach(c => c.onclick = () => { const p = PRESETS.find(x => x[0] === c.dataset.p); Object.assign(s, { focusMin: p[3], shortMin: p[4], longMin: p[5] }); refresh(); });
    b.querySelectorAll('.sBtn').forEach(c => c.onclick = () => { const f = FIELDS.find(x => x[0] === c.dataset.k); const d = +c.dataset.d; let v = s[f[0]] + d; if (f[0] === 'focusMin' && s.focusMin < 5 && d > 0) v = 5; if (f[0] === 'focusMin' && v < 5 && d < 0) v = Math.max(1, s.focusMin - 1); s[f[0]] = Math.max(f[2], Math.min(f[3], v)); refresh(); });
    b.querySelector('#okBtn').onclick = () => { conn.act({ type: 'settings', settings: { ...s, autoNext: b.querySelector('#autoNext').checked } }); dlg.close(); toast('Timer saved for everyone 🌱'); };
    b.querySelector('#resetBtn').onclick = () => confirmDlg('Reset the round for everyone?', 'This stops the current round for everyone in the garden, and it won’t count toward anyone’s garden or XP.', 'Reset for everyone', () => conn.act({ type: 'reset' }));
  };
  dialog(html(), wire);
}

function openWorlds() {
  dialog(`<h2>Move to another world</h2><p>Your garden comes with you, and everyone moves together.</p><div class="worlds">${THEMES.map(t => `<button type="button" class="world w-${t}" data-t="${t}" aria-pressed="${t === state.theme}">${THEME_INFO[t].label}</button>`).join('')}</div><div class="dlgFoot"><button class="btn primary">Done</button></div>`, b => {
    b.querySelectorAll('[data-t]').forEach(x => x.onclick = () => { conn.act({ type: 'theme', theme: x.dataset.t }); dlg.close(); });
  });
}

function updateSoundBtn() { $('soundBtn').innerHTML = `<i>🎵</i><span>Sound</span><em>${sound.on ? esc(SOUND_MOODS.find(m => m.id === sound.mood)?.label || 'On') : 'Off'}</em>`; }
// Your own mix for each sound mood, kept on this device.
const mixes = () => { try { return JSON.parse(store.get('fg.mix') || '{}'); } catch { return {}; } };
function useMood(id) {
  const m = mixes()[id] || null;
  sound.setMood(id, m);
  if (m?.music != null) sound.setMusicVol(m.music); else sound.setMusicVol(0.6);
}
function saveMix() { const all = mixes(); all[sound.mood] = { ...sound.levels, music: sound.musicVol }; store.set('fg.mix', JSON.stringify(all)); }
function openSound() {
  const MIX = [['music', '🎵', 'Music'], ['ambience', '🌿', 'World sounds'], ['rain', '🌧️', 'Rain and hiss'], ['texture', '📻', 'Vinyl crackle'], ['fire', '🔥', 'Fireplace'], ['chimes', '🎐', 'Chimes and dings'], ['noise', '🟫', 'Brown noise']];
  const visible = () => MIX.filter(([k]) => (k !== 'texture' || sound.music === 'lofi') && (k !== 'noise' || sound.music === 'brown') && (k !== 'music' || (sound.music && sound.music !== 'brown')));
  const val = k => k === 'music' ? sound.musicVol : (sound.levels[k] ?? 0);
  const mixHtml = () => { const cur = SOUND_MOODS.find(m => m.id === sound.mood); return `<div class="mixHead"><b>Your mix for ${esc(cur?.label || '')}</b><button type="button" class="link" id="mixReset">Reset</button></div>${visible().map(([k, ic, l]) => `<label class="slider mixRow"><span>${ic} ${l}</span><input type="range" min="0" max="1" step="0.05" value="${val(k)}" data-k="${k}"><em>${val(k) < 0.02 ? 'Off' : Math.round(val(k) * 100) + '%'}</em></label>`).join('')}`; };
  dialog(`<h2>Sounds and music</h2><p>Pick a mood for your own corner, then mix it how you like. Only you hear it.</p>
    <label class="toggle"><input type="checkbox" id="sOn" ${sound.on ? 'checked' : ''}> Sounds on</label>
    <div class="moods">${SOUND_MOODS.map(m => `<button type="button" class="mood m-${m.id}" data-mood="${m.id}" aria-pressed="${m.id === sound.mood}"><b>${esc(m.label)}</b><span>${esc(m.text)}</span></button>`).join('')}</div>
    <div class="mixBox" id="mixBox">${mixHtml()}</div>
    <label class="toggle"><input type="checkbox" id="pocketOn" ${(store.get('fg.pocket') || (coarse ? 'on' : 'off')) === 'on' ? 'checked' : ''}> Keep playing when my screen is off</label>
    <label class="toggle"><input type="checkbox" id="lockOn" ${store.get('fg.lock') !== 'off' ? 'checked' : ''}> Show the timer on my lock screen</label>
    <div class="dlgFoot"><button class="btn primary">Done</button></div>`, b => {
    const turnOn = () => { if (!sound.on) { sound.setOn(true); store.set('fg.sound', 'on'); b.querySelector('#sOn').checked = true; updateSoundBtn(); } };
    const wireMix = () => {
      const box = b.querySelector('#mixBox');
      box.querySelectorAll('[data-k]').forEach(r => r.oninput = () => {
        turnOn(); const k = r.dataset.k, v = +r.value;
        if (k === 'music') sound.setMusicVol(v); else sound.setLevel(k, v);
        r.nextElementSibling.textContent = v < 0.02 ? 'Off' : Math.round(v * 100) + '%';
        saveMix(); syncPocketSoon();
      });
      box.querySelector('#mixReset').onclick = () => { const all = mixes(); delete all[sound.mood]; store.set('fg.mix', JSON.stringify(all)); useMood(sound.mood); box.innerHTML = mixHtml(); wireMix(); syncPocketSoon(); };
    };
    wireMix();
    b.querySelector('#sOn').onchange = e => { sound.setOn(e.target.checked); store.set('fg.sound', e.target.checked ? 'on' : 'off'); updateSoundBtn(); sound.setTheme(state?.theme || 'meadow'); syncPocket(); };
    b.querySelector('#pocketOn').onchange = e => { store.set('fg.pocket', e.target.checked ? 'on' : 'off'); syncPocket(); if (e.target.checked) toast('Your mood keeps playing when the screen is off.'); };
    b.querySelectorAll('[data-mood]').forEach(x => x.onclick = () => { turnOn(); useMood(x.dataset.mood); store.set('fg.mood', x.dataset.mood); updateSoundBtn(); syncPocket(); b.querySelectorAll('[data-mood]').forEach(y => y.setAttribute('aria-pressed', y === x)); b.querySelector('#mixBox').innerHTML = mixHtml(); wireMix(); });
    b.querySelector('#lockOn').onchange = e => { store.set('fg.lock', e.target.checked ? 'on' : 'off'); if (e.target.checked && state && state.phase !== 'idle') startLock(); else lock.stop(); };
  });
}

// ------------------------------------------------------- strict mode, tags, breathing
const FOCUS_LEVELS = [
  ['gentle', '🌿', 'Gentle', 'No checks. Come and go as you like.'],
  ['steady', '🌙', 'Steady', 'The screen stays on and fades into a calm focus screen. After 30 minutes with no taps, I check in, and pause if you’ve gone.'],
  ['strict', '🔒', 'Strict', 'Put the phone down. If you’re away from Bloomodoro for more than 30 seconds at a time, the round doesn’t count and a plant in your garden wilts until you finish a strict round.'],
];
let focusLevel = store.get('fg.focus') || (store.get('fg.strict') === 'on' ? 'strict' : 'gentle');
let strict = focusLevel === 'strict', myTag = store.get('fg.tag') || '', hiddenAt = 0, brokeRound = false;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function renderModes() {
  const t = TAGS.find(x => x.id === myTag), L = FOCUS_LEVELS.find(x => x[0] === focusLevel);
  $('tagChip').innerHTML = `<i>${t ? t.icon : '🏷️'}</i><span>Tag</span><em>${t ? esc(t.label) : 'None'}</em>`;
  $('strictChip').innerHTML = `<i>${L[1]}</i><span>Focus level</span><em>${L[2]}</em>`;
}
// Tells the iPhone when a strict round is running, so it can nudge you 15 seconds after you
// leave, and knows a locked phone from another app.
let watchKey = '';
function watchStrict(on, left = 0) {
  if (!hasNative()) return;
  const key = on ? `${state.id}|${state.endsAt}` : '';
  if (key === watchKey) return;
  watchKey = key;
  native('strictWatch', { on, seconds: Math.max(0, left / 1000), room: state?.id || '', url: conn.mode === 'live' ? SERVER + '/api/locked' : '', token: conn.token || '' }).catch(() => {});
}
// You're back. Say so to the world, and how it went.
async function welcomeStrict() {
  const since = hiddenAt, secs = Math.round((Date.now() - since) / 1000); hiddenAt = 0;
  const mine = state.members.find(m => m.id === me), vow = state.phase === 'focus' && mine?.vow && !mine.broke, locked = await wasLocked();
  if (!state) return;
  conn.act({ type: 'away', away: false, locked });
  if (!vow || !since || secs < 2 || secs > 30 && !locked) return; // too long: the world answers, and lostStrict says it
  toast(locked ? 'Your phone was locked, so all of that counted.' : `Welcome back after ${secs}s. Up to 30 seconds is fine.`, 'warm');
}
function lostStrict() {
  sound.nudge(); buzz('warning', 120);
  toast('That was more than 30 seconds away, so this round won’t count, and a plant wilted. Your next strict round brings it back.', 'warm', null, 8000);
}
function setFocusLevel(lv) {
  const was = strict;
  focusLevel = lv; strict = lv === 'strict'; store.set('fg.focus', lv);
  if (state) conn.act({ type: 'strict', on: strict });
  // A round keeps the promise it began with, apart from its first minute.
  if (was !== strict && state?.phase === 'focus') setTimeout(() => { const m = state?.members.find(x => x.id === me); if (state?.phase === 'focus' && m && !!m.vow !== strict) toast(strict ? 'Strict starts with your next round. This one was already going.' : 'This round stays strict until it ends. The next one won’t be.', 'warm', null, 6000); }, 700);
  if (strict && !isIOS() && document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
  if (lv !== 'gentle') requestWake();
  lastActive = Date.now();
  renderModes();
}
const setStrict = on => setFocusLevel(on ? 'strict' : 'gentle');
function openStrict() {
  let pickLv = focusLevel;
  const body = () => `<h2>How focused?</h2><p>Pick how much Bloomodoro holds you to it. You can change this any time.</p>
    <div class="levels">${FOCUS_LEVELS.map(([k, i, l, d]) => `<button type="button" class="lvCard" data-lv="${k}" aria-pressed="${k === pickLv}"><span class="lvIcon">${i}</span><b>${l}</b><small>${d}</small></button>`).join('')}</div>
    ${pickLv === 'strict' ? `<p class="fine">Strict rounds have 20% more treasure luck, and five of them earn the Laurel crown. You can switch it on or off during the first minute of a round. After that it holds until the end.${hasNative() ? ' Locking your phone is fine if it has a passcode: that’s how the app can tell.' : isIOS() ? ' In Safari a locked phone looks the same as leaving, so keep the screen on. The iPhone app can tell the difference.' : ''}${isIOS() ? ' To block other apps completely, use Guided Access in Settings › Accessibility.' : ''}</p>` : ''}
    <div class="dlgFoot"><button class="btn" value="no">Cancel</button><button class="btn primary" type="button" id="lvSave">Use ${FOCUS_LEVELS.find(x => x[0] === pickLv)[2]}</button></div>`;
  dialog(body(), function wire(b) {
    b.querySelectorAll('[data-lv]').forEach(x => x.onclick = () => { pickLv = x.dataset.lv; $('dlgBody').innerHTML = body(); wire($('dlgBody')); });
    b.querySelector('#lvSave').onclick = () => {
      setFocusLevel(pickLv); dlg.close();
      toast(pickLv === 'gentle' ? 'Gentle focus. No checks.' : pickLv === 'steady' ? 'Steady focus. The screen stays on and fades into a focus screen.' : 'Strict focus. Put the phone down and let it grow.', 'warm');
    };
  });
}

// --------------------------------------- focus screen and the 30-minute check-in
const IDLE_LIMIT = +(store.get('fg.idleMs') || 30 * 60000), FS_AFTER = +(store.get('fg.fsMs') || 20000), CHECK_WAIT = 120000;
let lastActive = Date.now(), checkAt = 0, markedAway = false;
function enterFocusScreen() {
  if (!state || state.phase !== 'focus') return;
  closeSheet(); $('focusScreen').hidden = false; document.body.classList.add('fsOn'); world.setThrottle?.(true); renderFocusScreen(); requestWake();
}
function exitFocusScreen() { const was = !$('focusScreen').hidden; world.setThrottle?.(false); $('focusScreen').hidden = true; $('fsCheck').hidden = true; document.body.classList.remove('fsOn'); if (was) setTimeout(welcomeBack, 300); }
function renderFocusScreen() {
  if ($('focusScreen').hidden || !state) return;
  const { left, len } = timeLeft();
  $('fsClock').textContent = fmt(left);
  $('fsBar').style.width = ((1 - left / len) * 100).toFixed(1) + '%';
  const mine = state.members.find(m => m.id === me), n = state.members.filter(m => m.online && m.status === 'focusing').length;
  $('fsAim').textContent = mine?.intent ? `🎯 ${mine.intent}` : '';
  $('fsPhase').textContent = (mine?.vow && !mine.broke && !state.pausedLeft ? '🔒 ' : '') + (state.pausedLeft ? 'Paused' : n > 1 ? `Focusing with ${n - 1} other${n > 2 ? 's' : ''}` : 'Focusing');
}
function startCheck() {
  checkAt = Date.now();
  enterFocusScreen(); $('fsCheck').hidden = false;
  $('fsCheckText').textContent = `No taps for ${Math.round(IDLE_LIMIT / 60000)} minutes. Tap below within 2 minutes to keep this round going.`;
  sound.nudge(); buzz('warning', [80, 60, 80]); notify('Still focusing?', 'Tap to keep your round going.');
}
function autoPause() {
  checkAt = 0; lastActive = Date.now(); exitFocusScreen();
  const others = state.members.filter(m => m.online && m.id !== me).length;
  if (state.hostId === me && !others && !state.official) { conn.act({ type: 'pause' }); toast('I paused the round after 30 minutes with no activity. Resume when you’re back.', 'warm'); }
  else { conn.act({ type: 'away', away: true }); markedAway = true; toast('You were marked away after 30 minutes with no taps. Tap anywhere when you’re back.', 'warm'); }
}
for (const ev of ['pointerdown', 'keydown', 'wheel']) addEventListener(ev, e => {
  lastActive = Date.now();
  if (markedAway && state) { markedAway = false; conn.act({ type: 'away', away: false }); }
  if (!$('focusScreen').hidden && $('fsCheck').hidden && !e.target.closest?.('#fsCheck')) { exitFocusScreen(); e.stopPropagation(); e.preventDefault?.(); }
}, { capture: true });
setInterval(() => {
  if (!state || state.phase !== 'focus' || state.pausedLeft || focusLevel === 'gentle') { if (!$('focusScreen').hidden && (!state || state.phase !== 'focus')) exitFocusScreen(); checkAt = 0; return; }
  const idle = Date.now() - lastActive;
  if (idle > FS_AFTER && $('focusScreen').hidden && !dlg.open && !sheetOpen && $('feed').hidden && $('boardPanel').hidden && !document.hidden && $('coach').hidden) enterFocusScreen();
  // In strict mode, not touching the phone is the whole idea.
  if (idle > IDLE_LIMIT && !checkAt && !state.members.find(m => m.id === me)?.vow) startCheck();
  if (checkAt && Date.now() - checkAt > CHECK_WAIT) autoPause();
}, 2000);
addEventListener('beforeunload', e => { if (state?.phase === 'focus' && state.members.find(m => m.id === me)?.vow) { e.preventDefault(); e.returnValue = ''; } });

function setTag(id) { myTag = id; store.set('fg.tag', id); if (state) conn.act({ type: 'tag', tag: id }); renderModes(); if (state) renderAim(state.members.find(m => m.id === me)); }
function openTags() {
  dialog(`<h2>What are you focusing on?</h2><p>Your tagged time adds up in Your journey, so you can see where it goes.</p>
    <div class="tagGrid">${TAGS.map(t => `<button type="button" class="tagBtn" data-t="${t.id}" aria-pressed="${t.id === myTag}"><span>${t.icon}</span>${esc(t.label)}</button>`).join('')}</div>
    <div class="dlgFoot"><button class="btn" type="button" id="tagNone">No tag</button><button class="btn primary">Done</button></div>`, b => {
    b.querySelectorAll('[data-t]').forEach(x => x.onclick = () => { setTag(x.dataset.t); dlg.close(); });
    b.querySelector('#tagNone').onclick = () => { setTag(''); dlg.close(); };
  });
}

let breatheTimer = 0;
function openBreathe() {
  const el = $('breathe'), c = el.querySelector('.brCircle');
  el.hidden = false; clearTimeout(breatheTimer);
  const steps = [['Breathe in', 4, 'in'], ['Hold', 4, 'hold'], ['Breathe out', 6, 'out']];
  let i = 0, cycles = 0;
  const next = () => {
    if (el.hidden) return;
    const [text, secs, cls] = steps[i % 3];
    $('brText').textContent = text; c.style.transitionDuration = secs + 's'; c.dataset.s = cls;
    i++; if (i % 3 === 0) cycles++;
    if (cycles >= 5) { breatheTimer = setTimeout(() => { $('brText').textContent = 'Nice. Back to it when the break ends.'; c.dataset.s = 'out'; }, secs * 1000); return; }
    breatheTimer = setTimeout(next, secs * 1000);
  };
  c.dataset.s = 'out'; requestAnimationFrame(() => requestAnimationFrame(next));
}

// --------------------------------------------------------------- quests
function renderQuests() {
  const box = $('questsBox'); if (!box || !conn.user) return;
  const qs = questState(myStats, conn.user.id, dayKey());
  const done = qs.filter(q => q.done).length;
  box.innerHTML = `<h2>Today’s quests</h2><div class="quests">${qs.map(q => `<div class="quest${q.done ? ' done' : ''}"><span class="qCheck">${q.done ? '✓' : ''}</span><div class="qBody"><b>${esc(q.label)}</b><span class="qBar"><i style="width:${Math.round(q.cur / q.goal * 100)}%"></i></span></div><small>${q.done ? `+${QUEST_XP} XP` : `${q.cur} / ${q.goal}`}</small></div>`).join('')}</div>
    <p class="fine">${done === qs.length ? 'All done for today. New quests tomorrow.' : `Each one is +${QUEST_XP} XP, and finishing all three adds ${QUEST_BONUS} more.`}</p>`;
}

// ------------------------------------------------------- app updates
// A tab can stay open for days, so check now and then whether a
// newer version is live, and offer a one-tap refresh (never mid-round).
async function refreshApp() {
  try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update(); } catch {}
  try { const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); } catch {}
  location.reload();
}
let updateShown = false;
function watchForUpdates() {
  if (IN_APP || conn.mode !== 'live' || !conn.config?.build) return; // the app updates through the App Store
  const check = async () => {
    if (updateShown || document.hidden) return;
    try {
      const c = await (await fetch(SERVER + '/api/config', { cache: 'no-store' })).json();
      if (!c.build || c.build === conn.config.build) return;
      if (state?.phase === 'focus' && !state.pausedLeft) return; // wait for the break
      updateShown = true;
      toast('A fresh version of Bloomodoro is ready.', 'warm', { label: 'Refresh', fn: refreshApp }, 30000);
      setTimeout(() => { updateShown = false; }, 10 * 60000);
    } catch {}
  };
  setInterval(check, 5 * 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(check, 1500); });
}

// ------------------------------------------------------- what's new, once per update
const NEWS_ID = 'n10';
function maybeShowNews() {
  // only for people who have already played, so first-timers just see the tutorial
  if (store.get('fg.news') === NEWS_ID || !(myStats.sessions > 0)) { store.set('fg.news', NEWS_ID); return; }
  setTimeout(() => {
    if (dlg.open || $('lobby').hidden) return;
    store.set('fg.news', NEWS_ID);
    dialog(`<h2>New in Bloomodoro 🌸</h2>
      <ul class="news">
        <li><span>🥚</span><div><b>Pets hatch from eggs</b>Focus rounds can bring an egg. It warms in your nest for real hours, and ten new pets are hiding in them. The pets you have stay yours.</div></li>
        <li><span>🔒</span><div><b>A stricter Strict mode</b>More than 30 seconds away and a plant wilts until your next strict round. Locking your iPhone is fine.</div></li>
        <li><span>🗓️</span><div><b>A weekly goal for each world</b>Everyone’s focus adds up. Hosts pick the goal under More.</div></li>
        <li><span>👒</span><div><b>Try before you earn</b>Tap any locked hat, pet, aura or trail to see it on you, and pick one as your goal.</div></li>
        <li><span>🎨</span><div><b>Brighter colors</b>24 new colors for your character, under You.</div></li>
        <li><span>🏡</span><div><b>A calmer Home</b>One button starts a round in your last world. Worlds, friends and you each have their own tab.</div></li>
      </ul>
      <div class="dlgFoot"><button class="btn primary">Nice</button></div>`);
  }, 900);
}

// ------------------------------------------- pocket audio (keeps playing with the screen off)
let pocketKey = '', pocketUrl = null, pocketJob = 0;
const coarse = matchMedia('(pointer: coarse)').matches;
const pocketWanted = () => sound.on && (store.get('fg.pocket') || (coarse ? 'on' : 'off')) === 'on';
lock.onchange = () => sound.setRecorded(!!pocketUrl && lock.playing() && lock.el.src === pocketUrl);
async function syncPocket() {
  if (!pocketWanted()) {
    if (lock.el && lock.el.src === pocketUrl) { if (state && state.phase !== 'idle' && store.get('fg.lock') !== 'off') lock.setSource(null); else lock.stop(); }
    sound.setRecorded(false); return;
  }
  const theme = sound.forceTheme || sound.theme || 'meadow';
  const key = `${sound.mood}|${theme}|${sound.musicVol.toFixed(2)}|${JSON.stringify(sound.levels)}`;
  if (key !== pocketKey || !pocketUrl) {
    pocketKey = key; const job = ++pocketJob;
    let url = null;
    try { url = await recordMood({ mood: sound.mood, theme, musicVol: sound.musicVol, levels: sound.levels }); } catch (e) { console.warn('pocket', e); }
    if (job !== pocketJob || !url) return;
    const old = pocketUrl; pocketUrl = url;
    if (old) setTimeout(() => URL.revokeObjectURL(old), 4000);
  }
  if (!pocketWanted()) return;
  lock.setSource(pocketUrl);
  if (!lock.playing()) lock.play();
}
let pocketVolT = 0;
const syncPocketSoon = () => { clearTimeout(pocketVolT); pocketVolT = setTimeout(syncPocket, 700); };

// ------------------------------------------------------- board, friends, worlds
function renderBoard() {
  if (!state) return;
  $('boardTitle').textContent = state.official ? `${state.name} board` : 'Community board';
  $('boardPrompt').textContent = state.official?.prompt || 'Share a win or what you’re working on';
  $('postInput').placeholder = state.official?.prompt || 'Share a win or what you’re working on';
  const posts = (state.board || []).filter(p => !isMuted(p.uid) && !jget('fg.reported').includes(p.id));
  const reported = new Set(jget('fg.reported'));
  $('boardList').innerHTML = posts.length ? posts.map(p => {
    const mine = p.uid === me, canDel = mine || state.hostId === me;
    return `<li><div class="postHead"><b>${esc(p.name)}</b><span class="when">${ago(p.at)}</span></div><p>${esc(p.text)}</p>
      <div class="postFoot"><button type="button" class="cheer${p.cheers.includes(me) ? ' on' : ''}" data-id="${esc(p.id)}" aria-label="Cheer">🎉 ${p.cheers.length || ''}</button>
      ${canDel ? `<button type="button" class="postAct" data-del="${esc(p.id)}">${mine ? 'Delete' : 'Remove'}</button>` : `<button type="button" class="postAct" data-rep="${esc(p.id)}">Report</button><button type="button" class="postAct" data-block="${esc(p.uid)}" data-name="${esc(p.name)}">Block</button>`}</div></li>`;
  }).join('') : '<li class="empty">Nothing here yet. Be the first to share a small win.</li>';
  $('boardList').querySelectorAll('[data-id]').forEach(b => b.onclick = () => { conn.act({ type: 'cheerPost', id: b.dataset.id }); b.classList.add('on', 'pop'); });
  $('boardList').querySelectorAll('[data-del]').forEach(b => b.onclick = () => conn.act({ type: 'deletePost', id: b.dataset.del }));
  $('boardList').querySelectorAll('[data-block]').forEach(b => b.onclick = () => confirmDlg(`Block ${b.dataset.name}?`, 'You won’t see their posts or messages, and they can’t nudge, invite or add you. You can undo it in Safety.', 'Block', () => { setMuted(b.dataset.block, true, b.dataset.name); renderBoard(); }));
  $('boardList').querySelectorAll('[data-rep]').forEach(b => b.onclick = () => confirmDlg('Report this post?', 'It’s hidden for you right away, and we take a look. If a few people report it, it’s hidden for everyone.', 'Report', () => { conn.act({ type: 'reportPost', id: b.dataset.rep }); reported.add(b.dataset.rep); jset('fg.reported', [...reported].slice(-200)); renderBoard(); }));
}
function ago(t) { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`; }

let friendsTimer = 0;
async function loadFriends() { try { friendsData = await conn.friends(); } catch {} renderFriends(); }
function renderFriends() {
  const box = $('friendsBox'); if (!box || $('lobby').hidden) return;
  $('tabs').querySelector('.dot')?.remove(); if (friendsData.requests.length) $('tabs').querySelector('[data-tab=friends]')?.insertAdjacentHTML('beforeend', '<i class="dot"></i>');
  const { friends, requests } = friendsData;
  // friends focusing right now, up top, one tap to join them
  const live = focusingNow(friends, conn.serverNow()), busy = live.filter(f => f.left), ln = $('liveNow');
  if (ln) { ln.hidden = !live.length;
  ln.innerHTML = (live.length ? `<h2>${busy.length ? 'Focusing now' : 'Friends in their worlds'}</h2>` : '') + live.slice(0, 3).map(f => `<div class="liveRow${f.left ? '' : ' idle'}"><span class="livePic">${picHtml(f, 44)}<i></i></span><div><b>${esc(f.name)}</b><span>${esc(f.text)}</span></div><button class="btn small primary" type="button" data-live="${esc(f.roomId)}">Join</button></div>`).join('') + (live.length > 3 ? `<p class="fine">and ${live.length - 3} more under Friends</p>` : '');
  ln.querySelectorAll('[data-live]').forEach(b => b.onclick = () => { sound.start(); enterRoom(b.dataset.live); }); }
  if (!friends.length && !requests.length) { box.innerHTML = '<div class="empty"><b>Focus is easier together</b><p>Show a friend your code and have them scan it with their camera. Or tap someone’s name in a world to add them.</p><button class="btn primary" type="button" id="firstQr">Show my friend code</button></div>'; $('firstQr').onclick = openMyQR; return; }
  const wk = Date.now() - 7 * 86400000;
  const myWeek = Math.round(Object.entries(myStats.days || {}).filter(([k]) => new Date(k + 'T12:00:00').getTime() > wk).reduce((a, [, v]) => a + v, 0));
  const board = [...friends.map(f => ({ ...f, week: f.week || 0, streak: f.streak || 0 })), { ...myPicData(), name: 'You', week: myWeek, streak: streak(myStats), me: true }].sort((a, b) => b.week - a.week).slice(0, 6);
  const hm = m => m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
  box.innerHTML = `${friends.length ? `<div class="leader"><div class="leaderHead"><b>This week</b><span class="fine">focus time</span></div>${board.map((r, i) => `<div class="lRow${r.me ? ' me' : ''}"><span class="lRank">${['🥇', '🥈', '🥉'][i] || i + 1}</span>${picHtml(r, 26)}<b>${esc(r.name)}</b>${r.streak > 1 ? `<span class="lStreak">🔥${r.streak}</span>` : ''}<span class="lMin">${hm(r.week)}</span></div>`).join('')}</div>` : ''}
    <h2>${requests.length ? 'Wants to be friends' : 'Your friends'}</h2>
    ${requests.map(r => `<div class="friend req"><span class="dot"></span><b>${esc(r.name)}</b><span class="fine">wants to be friends</span><button class="btn small primary" data-acc="${esc(r.id)}">Accept</button><button class="btn small" data-dec="${esc(r.id)}">Not now</button></div>`).join('')}
    ${friends.sort((a, b) => b.online - a.online || (b.seen || 0) - (a.seen || 0)).map(f => {
      const quiet = !(f.online && f.roomId); // anyone not already in a world can get a ping
      const pinged = f.pinged && Date.now() - f.pinged < 3 * 3600000;
      const status = f.online ? (f.roomName ? `${f.focusing ? 'Focusing in' : 'In'} ${esc(f.roomName)}` : 'Online now') : f.seen ? `Last here ${ago(f.seen)}` : 'Away';
      return `<div class="friend${f.online ? ' on' : ''}">${picHtml(f, 44)}<div class="fInfo"><b>${esc(f.name)}</b><span class="fine">${status}, level ${f.level}</span></div>${f.online && f.roomId ? `<button class="btn small primary" data-join="${esc(f.roomId)}">Join</button>` : quiet ? `<button class="btn small pingBtn${pinged ? ' done' : ''}" data-ping="${esc(f.id)}" ${pinged ? 'disabled' : ''}>${pinged ? 'Pinged' : '👋 Ping'}</button>` : ''}</div>`;
    }).join('')}`;
  box.querySelectorAll('[data-acc]').forEach(b => b.onclick = () => conn.friend('accept', b.dataset.acc));
  box.querySelectorAll('[data-ping]').forEach(b => b.onclick = async () => {
    b.disabled = true; b.textContent = 'Sending…';
    const r = await conn.pingFriend(b.dataset.ping);
    if (r?.error) { toast(r.error); b.disabled = false; b.textContent = '👋 Ping'; return; }
    b.textContent = 'Pinged'; b.classList.add('done'); toast(`Pinged ${r?.name || 'your friend'} 👋`, 'warm');
    const f = friendsData.friends.find(x => x.id === b.dataset.ping); if (f) f.pinged = Date.now();
  });
  box.querySelectorAll('[data-dec]').forEach(b => b.onclick = () => conn.friend('decline', b.dataset.dec));
  box.querySelectorAll('[data-join]').forEach(b => b.onclick = () => enterRoom(b.dataset.join));
}

// Your worlds: every garden you've planted or joined, to keep growing it.
const GROWTH = [[0, 'Seedling'], [60, 'Sprouting'], [240, 'Blooming'], [720, 'Lush'], [1500, 'Ancient']];
let myWorldsList = [], showAllWorlds = false;
async function loadMyWorlds() {
  const box = $('myWorldsBox'); if (!box) return;
  const list = await conn.myWorlds();
  if (list === null) { box.innerHTML = myWorldsList.length ? box.innerHTML : ''; return; } // offline: keep what's shown
  myWorldsList = list;
  renderMyWorlds(); renderHome();
}
function renderMyWorlds() {
  const box = $('myWorldsBox'), list = myWorldsList;
  if (!list.length) { box.innerHTML = ''; return; }
  const stage = m => GROWTH.filter(([at]) => m >= at).pop()[1];
  const next = m => { const n = LANDMARKS.find(l => l.at > m); return n ? `${n.at - m} min to the next landmark` : 'Every landmark grown'; };
  const shown = showAllWorlds ? list : list.slice(0, 6);
  const empty = list.filter(w => !w.sessions && !w.online).length;
  box.innerHTML = `<div class="secHead"><h2>Your worlds</h2><button class="btn small ghost" id="tidyWorlds" type="button">${empty > 1 ? `Tidy up (${empty} empty)` : 'Manage'}</button></div>
    <div class="scenes">${shown.map(w => `<div class="sceneWrap"><button type="button" class="scene w-${esc(w.theme)}" data-r="${esc(w.id)}">
      <span class="art">${w.online ? `<span class="mwLive">${w.online} here</span>` : ''}</span><b>${esc(w.name)}</b><small>${stage(w.totalMin)}, ${hoursMin(w.totalMin)} grown</small><small>${esc(next(w.totalMin))}</small></button>
      <button type="button" class="mwMore" data-more="${esc(w.id)}" aria-label="Options for ${esc(w.name)}"><span>⋯</span></button></div>`).join('')}</div>
    ${list.length > 6 ? `<button class="btn small ghost wide" id="moreWorlds" type="button">${showAllWorlds ? 'Show fewer' : `Show all ${list.length}`}</button>` : ''}`;
  box.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { sound.start(); enterRoom(b.dataset.r); });
  box.querySelectorAll('[data-more]').forEach(b => b.onclick = () => worldOptions(list.find(w => w.id === b.dataset.more)));
  $('tidyWorlds').onclick = () => openTidy();
  if ($('moreWorlds')) $('moreWorlds').onclick = () => { showAllWorlds = !showAllWorlds; renderMyWorlds(); };
}
function worldOptions(w) {
  if (!w) return;
  dialog(`<h2>${esc(w.name)}</h2><p class="fine">${esc(THEME_INFO[w.theme]?.label || '')} · ${dur(w.totalMin)} grown · ${w.sessions} round${w.sessions === 1 ? '' : 's'}${w.mine ? ' · you host it' : ''}</p>
    ${w.mine ? `<label class="field"><span>Name</span><div class="nameRow"><input id="wName" maxlength="40" value="${esc(w.name)}"><button type="button" class="btn icon" id="wDice" aria-label="Suggest a name">🎲</button></div></label>` : ''}
    <div class="stack">
      ${w.mine ? '<button class="btn primary wide" id="wSave" type="button">Save name</button>' : ''}
      <button class="btn wide" id="wHide" type="button">Take it off my list</button>
      ${w.mine ? '<button class="btn danger wide" id="wDel" type="button">Delete this world for everyone</button>' : ''}
    </div>`, b => {
    const act = async (action, body, done) => { try { const r = await conn.manageWorld(action, body); done?.(r); await loadMyWorlds(); } catch (e) { toast(e.message); } };
    b.querySelector('#wDice')?.addEventListener('click', () => { b.querySelector('#wName').value = worldName(w.theme); });
    b.querySelector('#wSave')?.addEventListener('click', () => act('rename', { id: w.id, name: b.querySelector('#wName').value.trim() }, r => { dlg.close(); toast(`Renamed to ${r.name}`); }));
    b.querySelector('#wHide').onclick = () => act('hide', { id: w.id }, () => { dlg.close(); toast('Taken off your list. The invite link still works.'); });
    b.querySelector('#wDel')?.addEventListener('click', () => confirmDlg('Delete this world?', `${w.name} and its garden will be gone for everyone, and its invite link will stop working. This can’t be undone.`, 'Delete world', () => act('delete', { id: w.id }, () => toast('World deleted.'))));
  });
}
function openTidy() {
  const list = myWorldsList;
  const pre = new Set(list.filter(w => !w.sessions && !w.online).map(w => w.id));
  dialog(`<h2>Tidy up your worlds</h2><p class="fine">Ticked worlds come off your list. Worlds you host that never finished a round are deleted; the rest keep their gardens and invite links.</p>
    <div class="tidyList">${list.map(w => `<label class="tidyRow"><input type="checkbox" value="${esc(w.id)}" ${pre.has(w.id) ? 'checked' : ''}><span class="tidyDot w-${esc(w.theme)}"></span><span><b>${esc(w.name)}</b><small>${w.sessions ? `${dur(w.totalMin)} grown` : 'No rounds yet'}${w.at ? ` · ${ago(w.at)}` : ''}</small></span></label>`).join('')}</div>
    <div class="dlgFoot"><button class="btn" value="no">Cancel</button><button class="btn primary" id="tidyGo" type="button">Remove ticked</button></div>`, b => {
    b.querySelector('#tidyGo').onclick = async () => {
      const ids = [...b.querySelectorAll('input:checked')].map(x => x.value);
      if (!ids.length) return dlg.close();
      const btn = b.querySelector('#tidyGo'); btn.disabled = true; btn.textContent = 'Tidying…';
      try {
        for (const w of list.filter(w => ids.includes(w.id) && w.mine && !w.sessions && !w.online)) await conn.manageWorld('delete', { id: w.id }).catch(() => {});
        await conn.manageWorld('hide', { ids });
        dlg.close(); toast(`Removed ${ids.length} world${ids.length === 1 ? '' : 's'} from your list.`);
      } catch (e) { toast(e.message); btn.disabled = false; btn.textContent = 'Remove ticked'; }
      loadMyWorlds();
    };
  });
}
async function loadWorlds() {
  const box = $('worldsBox'); if (!box) return;
  const worlds = await conn.worlds();
  const locked = isNew();
  box.innerHTML = `<h2>Open to everyone</h2>
    ${locked ? '<p class="fine lockNote">These open after your first round. One minute is enough.</p>' : ''}
    <div class="scenes">${worlds.map(w => `<button type="button" class="scene w-${esc(w.theme)}" data-w="${esc(w.id)}" ${locked ? 'disabled' : ''}><span class="art">${w.online ? `<span class="mwLive">${w.focusing ? `${w.focusing} focusing` : `${w.online} here`}</span>` : ''}</span><b>${esc(w.name)}</b><small>${esc(w.blurb || (w.by ? `A world by ${w.by}` : 'A world from the community'))}</small></button>`).join('')}</div>`;
  box.querySelectorAll('[data-w]').forEach(b => b.onclick = () => enterRoom(b.dataset.w));
}

// ------------------------------------------------------------ tutorial
function renderTutorialBox() {
  const box = $('tutorialBox'); box.innerHTML = '';
}
const COACH = [
  { text: 'This little one is you, and your first minute has started. Tap the ground to walk around.', until: 'move' },
  { text: 'The big flower opens while you focus. Tap the smile below to cheer yourself on.', until: 'react' },
  { text: 'Now just stay until the clock runs out. Something is waiting for you at the end.', until: 'done' },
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
  if (finished) setTimeout(() => toast('Rounds here are 25 minutes from now on. Community worlds are open too, under Worlds.', 'warm', null, 6000), 9000);
}

function weekData() {
  const out = [], d = new Date();
  d.setDate(d.getDate() - 6);
  for (let i = 0; i < 7; i++) { const k = dayKey(d); out.push({ k, min: myStats.days?.[k] || 0, label: d.toLocaleDateString(undefined, { weekday: 'narrow' }), today: i === 6 }); d.setDate(d.getDate() + 1); }
  return out;
}

function tagRows(s) {
  const rows = TAGS.map(t => ({ ...t, min: s.tags?.[t.id] || 0 })).filter(t => t.min > 0).sort((a, b) => b.min - a.min);
  if (!rows.length) return '<h3>Where your time goes</h3><p class="fine">Tag a round (swipe the timer up, then Tag) to see where your focus goes.</p>';
  const top = rows[0].min;
  return `<h3>Where your time goes</h3><div class="tagRows">${rows.map(t => `<div class="tagRow"><span>${t.icon} ${esc(t.label)}</span><span class="tagBar"><i style="width:${Math.max(4, t.min / top * 100)}%"></i></span><b>${dur(t.min)}</b></div>`).join('')}</div>`;
}
function openJourney() {
  const s = myStats, lv = myLevel(), wk = weekData(), max = Math.max(30, ...wk.map(w => w.min));
  const today = s.days?.[dayKey()] || 0, goal = s.goal || 100;
  const nextUnlock = ['pet', 'hat', 'extra'].flatMap(k => COSMETICS[k].filter(c => c.level && c.level > lv.level).map(c => ({ ...c, kind: k }))).sort((a, b) => a.level - b.level)[0];
  dialog(`<div class="journeyHead"><span class="lvRing big" style="--p:${lv.pct}"><b>${lv.level}</b></span><div><h2>${esc(lv.title)}</h2><p style="margin:0">${Math.round(lv.into)} of ${lv.need} XP to level ${lv.level + 1}${nextUnlock ? `. Next up at level ${nextUnlock.level}: ${esc(nextUnlock.kind === 'pet' ? 'the egg of ' + nextUnlock.label : nextUnlock.label)}` : ''}</p></div></div>
    <div class="goalBox"><div class="row" style="justify-content:space-between"><b>Today</b><span>${Math.round(today)} of ${goal} min</span></div><div class="xpBar"><i style="width:${Math.min(100, (today / goal) * 100)}%"></i></div>
      <div class="chips" style="margin-top:8px">${[50, 100, 150, 200].map(g => `<button type="button" class="chip" data-g="${g}" aria-pressed="${g === goal}">${g} min goal</button>`).join('')}</div></div>
    <div class="statBig">
      <div><b>${streak(s)}</b><span>day streak (best ${s.best || 0}). One day off a week is fine.</span></div>
      <div><b>${dur(s.totalMin || 0)}</b><span>focused in total</span></div>
      <div><b>${s.sessions || 0}</b><span>rounds finished</span></div>
      <div><b>${s.plants || 0}</b><span>plants grown</span></div>
    </div>
    <div class="week">${wk.map(w => `<div class="${w.today ? 'today' : ''}"><i style="height:${Math.max(3, (w.min / max) * 100)}%" title="${w.min} min"></i>${esc(w.label)}</div>`).join('')}</div>
    ${tagRows(s)}
    ${s.strictRounds ? `<p class="fine">🔒 ${s.strictRounds} round${s.strictRounds === 1 ? '' : 's'} finished in strict mode.</p>` : ''}
    <h3>Milestones</h3>
    <div class="badges">${BADGES.map(b => { const has = (s.badges || []).includes(b.id); return `<div class="badge${has ? ' got' : ''}"><b>${esc(b.label)}</b><span>${esc(b.text)}</span>${rewardsFor(b.id).length ? `<em>${has ? 'Unlocked' : 'Unlocks'} ${esc(rewardsFor(b.id).map(r => r.label).join(', '))}</em>` : ''}</div>`; }).join('')}</div>
    <div id="shareOut"></div>
    <div class="dlgFoot"><button class="btn" type="button" id="shareBtn">Share my card</button><button class="btn primary">Done</button></div>`, b => {
    b.querySelector('#shareBtn').onclick = () => shareCard(b.querySelector('#shareOut'));
    b.querySelectorAll('[data-g]').forEach(c => c.onclick = () => { conn.setGoal(+c.dataset.g); myStats.goal = +c.dataset.g; renderLevel(); openJourney(); });
  });
}

async function shareCard(out) {
  // A story-sized card (1080 x 1920) with your actual world behind your stats.
  const W = 1080, H = 1920;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'); const theme = state?.theme || 'meadow', th = THEME_INFO[theme];
  const grad = g.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, th.sky[2]); grad.addColorStop(0.5, th.sky[1]); grad.addColorStop(1, th.sky[0]);
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  try { // the world itself, drawn right after a fresh render so the picture isn't blank
    if (world.renderer && !document.body.classList.contains('flat')) {
      world.renderer.render(world.scene, world.camera);
      const src = world.renderer.domElement, k = Math.max(W / src.width, (H * 0.72) / src.height);
      g.drawImage(src, (W - src.width * k) / 2, 0, src.width * k, src.height * k);
      const fade = g.createLinearGradient(0, H * 0.45, 0, H * 0.72); fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, th.sky[0]);
      g.fillStyle = fade; g.fillRect(0, H * 0.45, W, H * 0.3); g.fillStyle = th.sky[0]; g.fillRect(0, H * 0.72, W, H * 0.28);
    }
  } catch {}
  await document.fonts?.load('600 80px Fraunces'); await document.fonts?.load('700 40px Rounded');
  const s = myStats, lv = myLevel(), serif = 'Fraunces, Georgia, serif', sans = 'Rounded, system-ui, sans-serif';
  // brand pill
  g.font = `600 44px ${serif}`; const bw = g.measureText('Bloomodoro Worlds').width + 140;
  g.fillStyle = 'rgba(255,249,240,.92)'; roundRect(g, (W - bw) / 2, 90, bw, 100, 50); g.fill();
  g.fillStyle = '#f3a9b5'; g.beginPath(); g.arc((W - bw) / 2 + 62, 140, 24, 0, 7); g.fill(); g.fillStyle = '#ffe08a'; g.beginPath(); g.arc((W - bw) / 2 + 62, 140, 9, 0, 7); g.fill();
  g.fillStyle = '#2b2420'; g.textBaseline = 'middle'; g.fillText('Bloomodoro Worlds', (W - bw) / 2 + 104, 143); g.textBaseline = 'alphabetic';
  // stats card
  const cx = 70, cy = 1000, cw = W - 140, ch = 800;
  g.fillStyle = 'rgba(255,249,240,.95)'; roundRect(g, cx, cy, cw, ch, 64); g.fill();
  g.fillStyle = '#2b2420'; g.font = `600 70px ${serif}`; g.fillText(profile.name || conn.user?.name || 'Me', cx + 64, cy + 120);
  g.fillStyle = '#6f9a62'; g.font = `600 36px ${sans}`; g.fillText(`Level ${lv.level} · ${lv.title}`, cx + 64, cy + 178);
  const items = [[dur(s.totalMin || 0), 'focused'], [`${streak(s)}🔥`, 'day streak'], [s.sessions || 0, 'rounds'], [s.plants || 0, 'plants grown']];
  items.forEach(([v, l], i) => { const x = cx + 64 + (i % 2) * 470, y = cy + 330 + Math.floor(i / 2) * 190; g.fillStyle = '#c8674a'; g.font = `600 96px ${serif}`; g.fillText(String(v), x, y); g.fillStyle = '#7a6156'; g.font = `500 34px ${sans}`; g.fillText(l, x, y + 50); });
  const wk = weekData(), max = Math.max(30, ...wk.map(w => w.min));
  wk.forEach((w, i) => { const h = Math.max(10, (w.min / max) * 120); g.fillStyle = w.today ? '#6f9a62' : '#f3b6a0'; roundRect(g, cx + 64 + i * 118, cy + 720 - h, 84, h, Math.min(18, h / 2)); g.fill(); });
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `600 44px ${sans}`; g.fillText('focus with me 🌱', W / 2, 1860 - 10);
  g.globalAlpha = 0.85; g.font = `500 32px ${sans}`; g.fillText(new URL(SITE).host, W / 2, 1905 - 10); g.globalAlpha = 1; g.textAlign = 'left';
  const blob = await new Promise(r => c.toBlob(r, 'image/png'));
  const file = new File([blob], 'bloomodoro.png', { type: 'image/png' });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: `My ${APP} garden`, text: `Focus with me on ${APP} 🌱`, url: location.origin }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  out.innerHTML = `<img class="shareImg" alt="Your focus stats card" src="${URL.createObjectURL(blob)}"><p class="fine">Press and hold (or right-click) the card to save or share it.</p>`;
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

function openRename() {
  if (!state || state.hostId !== me || state.official) return;
  dialog(`<h2>Rename this garden</h2><p class="fine">Everyone here sees the new name.</p>
    <div class="nameRow"><input id="rn" maxlength="40" value="${esc(state.name)}" aria-label="Garden name"><button type="button" class="btn icon" id="rnDice" aria-label="Suggest a name">🎲</button></div>
    <div class="dlgFoot"><button class="btn" value="no">Cancel</button><button class="btn primary" type="button" id="okBtn">Save name</button></div>`, x => {
    const inp = x.querySelector('#rn'); setTimeout(() => { inp.focus(); inp.select(); }, 50);
    x.querySelector('#rnDice').onclick = () => { inp.value = worldName(state.theme); };
    const save = () => { const v = inp.value.trim(); if (!v) return toast('Give it a name first.'); if (v !== state.name) conn.act({ type: 'rename', name: v }); dlg.close(); };
    x.querySelector('#okBtn').onclick = save;
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
  });
}

function openWeek(w) {
  const g = w.week, host = state?.id === w.id && state.hostId === me && !state.official;
  dialog(`<h2>This week’s goal</h2><p>Everyone’s focus in ${esc(w.name)} adds up. It starts over every Monday.</p>
    <div class="nestBig"><b>${hoursMin(g.min)} of ${hoursMin(g.goal)}</b><p>${g.hit ? 'Goal reached 🌸' : `${hoursMin(Math.max(1, g.goal - g.min))} to go`}${g.won ? ` · reached ${g.won} time${g.won === 1 ? '' : 's'}` : ''}</p><span class="nestBar"><i style="width:${Math.min(100, g.min / g.goal * 100)}%"></i></span></div>
    ${host ? `<div class="field">Goal for everyone here<div class="chips">${WEEK_GOALS.map(x => `<button type="button" class="chip" data-w="${x}" aria-pressed="${x === g.goal}">${hoursMin(x)}</button>`).join('')}</div></div>` : state?.id === w.id ? '<p class="fine">The host picks the goal.</p>' : w.mine ? '<p class="fine">Open the world to change the goal, under More.</p>' : ''}
    <div class="dlgFoot"><button class="btn primary">Done</button></div>`, b => b.querySelectorAll('[data-w]').forEach(x => x.onclick = () => { const goal = +x.dataset.w; conn.act({ type: 'weekGoal', min: goal }); openWeek({ ...w, week: { ...g, goal, hit: g.min >= goal } }); }));
}
function openMenu() {
  const host = state.hostId === me && !state.official;
  const row = (id, icon, label, sub = '', extra = '') => `<button type="button" class="mRow" id="${id}" ${extra}><span class="mIc">${icon}</span><span class="mTx"><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span><span class="mGo">›</span></button>`;
  dialog(`<div class="menuHead"><h2>${esc(state.name)}</h2><p class="fine">${esc(THEME_INFO[state.theme].label)} · ${state.garden.plants.length} plants · ${dur(state.garden.totalMin)} grown together</p></div>
    <div class="mGroup"><span class="mHead">This garden</span>
      ${host ? row('mRename', '✏️', 'Rename', 'Give it a name everyone sees') : ''}
      ${host ? row('mTimer', '⏱️', 'Timer', `${state.settings.focusMin} min focus · ${state.settings.shortMin} min break`) : ''}
      ${host ? row('mWorld', '🌍', 'Move to another world', 'Your garden comes along') : ''}
      ${state.official ? '' : row('mWeek', '🗓️', 'This week’s goal', state.garden.week.hit ? 'Reached 🌸' : `${hoursMin(state.garden.week.min)} of ${hoursMin(state.garden.week.goal)} together`)}
      ${row('mUnlocks', '🌱', 'What grows next', 'Landmarks your focus unlocks')}
      ${row('mInvite', '💌', 'Invite friends', 'Send a friend a notification to join')}
      ${row('mCheer', '📣', 'Cheer everyone on')}
      ${host ? row('mPublic', state.isPublic ? '🔒' : '🌐', state.isPublic ? 'Make private' : 'List in community worlds', !state.isPublic && myLevel().level < PUBLIC_WORLD_LEVEL ? `Opens at level ${PUBLIC_WORLD_LEVEL}` : '', !state.isPublic && myLevel().level < PUBLIC_WORLD_LEVEL ? 'disabled' : '') : ''}
      ${row('mSafety', '🛡️', 'Safety', state.locked ? 'Locked to people who’ve been here' : 'Block, report, lock the world')}
    </div>
    <div class="mGroup"><span class="mHead">You</span>
      ${row('mSettings', '⚙️', 'Profile and settings')}
      ${row('mAvatar', '🧸', 'Character and pet')}
      ${row('mJourney', '📈', 'Journey and stats')}
      ${hasNative() ? '' : row('mAlerts', '🔔', 'Alerts while I’m away', 'Round ends, pauses and pings')}
    </div>
    <div class="dlgFoot"><button class="btn primary">Done</button></div>`, b => {
    const on = (id, fn) => b.querySelector('#' + id)?.addEventListener('click', fn);
    on('mAvatar', () => openAvatar());
    on('mSettings', () => openSettings());
    on('mSafety', openSafety);
    on('mJourney', openJourney);
    on('mWorld', openWorlds);
    on('mTimer', openTimerSettings);
    on('mWeek', () => openWeek({ id: state.id, name: state.name, week: state.garden.week, mine: state.hostId === me }));
    on('mRename', openRename);
    on('mCheer', () => { conn.act({ type: 'cheerAll' }); dlg.close(); });
    on('mPublic', () => { conn.act({ type: 'public', value: !state.isPublic }); dlg.close(); });
    on('mAlerts', async () => { try { await conn.enablePush(); toast('Alerts on. You’ll hear about pauses, round ends and pings while you’re away.'); } catch (e) { toast(e.message); } dlg.close(); });
    on('mInvite', () => invite());
    on('mUnlocks', () => dialog(`<h2>What grows next</h2><p class="fine">Every person in a round counts toward these.</p><div class="tidyList">${LANDMARKS.map(l => { const done = state.garden.totalMin >= l.at; return `<div class="tidyRow" style="cursor:default"><span>${done ? '✅' : '🌱'}</span><span></span><span><b>${esc(landmarkLabel(state.theme, l))}</b><small>${done ? 'Grown' : `${Math.max(0, l.at - Math.round(state.garden.totalMin))} min to go`}</small></span></div>`; }).join('')}</div><div class="dlgFoot"><button class="btn primary">Close</button></div>`));
  });
}

// start once everything above is defined
// Friendly handling for anything that slips through.
let lastOops = 0;
addEventListener('unhandledrejection', e => {
  console.error(e.reason);
  if (Date.now() - lastOops < 15000 || !$('loading').classList.contains('gone')) return;
  lastOops = Date.now();
  const msg = e.reason?.message || '';
  toast(/reach|connection|network|fetch|load failed/i.test(msg) ? 'Can’t reach Bloomodoro right now. It will keep trying.' : 'Something didn’t work just then. Please try that again.');
});
addEventListener('offline', () => toast('You’re offline. Your round keeps going and you’ll reconnect when you’re back.'));
addEventListener('online', () => { conn?.socket?.connected || conn?.socket?.connect?.(); });

boot().catch(err => {
  console.error(err);
  BloomLoading.fail('The garden didn’t load this time.', 'Try again', () => location.reload());
});
