import { World, THEME_INFO, AvatarPreview } from './world.js';
import { createConnection, store } from './net.js';
import { Sound } from './audio.js';
import { THEMES, LANDMARKS, cleanAvatar, dayKey, streak, emptyStats } from './room.js';
import { levelInfo, COSMETICS, BADGES, isUnlocked, unlockHint } from './progression.js';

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
};
const EMOJI = ['🌱', '🔥', '💛', '🍵', '🙌'];
const EMOTES = [['wave', 'Wave'], ['cheer', 'Cheer'], ['dance', 'Dance'], ['hug', 'Hug'], ['water', 'Water'], ['sleep', 'Nap']];
const MORE_EMOJI = ['✨', '💪', '🌸', '😴', '🥳', '🎧', '📚', '☕'];
const MOODS = ['', '😊', '😌', '🔥', '😵‍💫', '🥱', '🤓', '🎧'];
const ACCENTS = ['#6b4f3a', '#2f5d62', '#6d3b55', '#b4472c', '#3b4a7a', '#f2f2f2', '#5f9a45', '#2a211c'];
const STARTER_COLORS = COSMETICS.color.filter(c => c.level === 1).map(c => c.id);

const sound = new Sound();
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
  for (const [id, ic] of [['leaveBtn', 'back'], ['soundBtn', 'soundOff'], ['menuBtn', 'menu'], ['skipBtn', 'skip'], ['timerSettingsBtn', 'gear'], ['feedClose', 'close'], ['moreBtn', 'more']]) $(id).innerHTML = ICONS[ic];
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
  constructor() { this.controls = { autoRotate: false }; this.quietNext = false; }
  setTheme(t) { document.body.dataset.world = t; }
  setGarden() {} setMembers() {} moveMember() {} setPhase() {} emote() {} say() {} float() {} burst() {}
  walkMe() {} focusOn() {} setShift() {} nearby() { return null; }
}

function makeWorld() {
  return new World($('scene'), $('overlay'), {
    onGroundTap: (x, z, fromKeys) => {
      if (!state) return;
      if (!fromKeys) world.walkMe(x, z);
      conn.act({ type: 'move', pos: [x, z] });
      hideWalkHint();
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
  $('lobbyLevel').innerHTML = `<span class="lvChip">Level ${lv.level} · ${esc(lv.title)}</span><span class="xpBar"><i style="width:${Math.round(lv.pct * 100)}%"></i></span>`;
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
    try { enterRoom(await conn.create({ name: $('roomName').value.trim() || `${profile.name || 'Our'}'s garden`, theme: pick })); }
    catch (err) { toast(err.message); }
  };
  $('joinForm').onsubmit = e => {
    e.preventDefault();
    const m = $('joinCode').value.trim().match(/(?:\/r\/|room=)?([A-Za-z0-9]{4,12})\/?$/);
    if (!m) return toast('That doesn’t look like an invite link.');
    sound.start();
    enterRoom(m[1].toLowerCase());
  };
  const rec = conn.mode === 'live' ? (conn.user.rooms || []).slice().reverse() : [];
  const names = conn.user.roomNames || {};
  $('recent').innerHTML = rec.length ? '<p class="fine" style="width:100%">Jump back in</p>' + rec.map(r => `<button class="btn small" data-r="${esc(r)}">${esc(names[r] || r)}</button>`).join('') : '';
  $('recent').querySelectorAll('[data-r]').forEach(b => b.onclick = () => enterRoom(b.dataset.r));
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
  if (s.phase !== lastPhase) {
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
    : ph === 'break' ? 'Stretch, sip something, wander over to a friend.' : '';
  $('intentRow').hidden = ph !== 'idle';
  const btn = $('mainBtn');
  btn.className = 'btn big ' + (ph === 'break' ? 'break' : 'primary');
  btn.textContent = ph === 'idle' ? 'Start focus' : paused ? 'Resume' : 'Pause';
  $('skipBtn').hidden = ph === 'idle';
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
addEventListener('pointerdown', () => { if (sound.ctx?.state === 'suspended') sound.ctx.resume(); });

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
function nameOf(id) { return state?.members.find(m => m.id === id)?.name || 'Someone'; }

function handleFx(fx) {
  switch (fx.kind) {
    case 'system':
      addFeed(fx);
      if (fx.chime === 'done') { sound.done(); for (const m of state?.members || []) if (m.online) world.float(m.id, '🌸'); notify('Round done', fx.text); askReflection(); }
      if (fx.chime === 'start') { sound.start_(); if (document.hidden) notify(APP, fx.text); }
      break;
    case 'react': world.float(fx.from, fx.emoji); sound.pop(); break;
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
    case 'thought': world.say(fx.from, fx.text, 'thought', 7000); addFeed({ kind: 'system', text: `${nameOf(fx.from)} is thinking: “${fx.text}”` }); break;
    case 'chat':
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
      if (fx.from !== me) { addFeed({ kind: 'system', text: `${fx.name} reached level ${fx.level}` }); }
      break;
  }
}

function onProgress(p) {
  renderLevel();
  if (p.toLevel > p.fromLevel || p.unlocks.length || p.newBadges.length) {
    sound.done();
    const lv = myLevel();
    const unl = p.unlocks.map(u => `<li><b>${esc(u.label)}</b><span>${u.kind === 'pet' ? 'New friend' : u.kind === 'hat' ? 'Headwear' : 'Accessory'}</span></li>`).join('');
    const badges = p.newBadges.map(id => BADGES.find(b => b.id === id)).filter(Boolean).map(b => `<li><b>${esc(b.label)}</b><span>Milestone</span></li>`).join('');
    dialog(`<div class="celebrate"><div class="bigLv">${lv.level}</div>
      <h2>${p.toLevel > p.fromLevel ? `Level ${lv.level}: ${esc(lv.title)}` : 'Something new grew'}</h2>
      <p>${p.toLevel > p.fromLevel ? 'Your focus is paying off. Here’s what you unlocked:' : 'You reached a milestone.'}</p>
      <ul class="unlocks">${unl}${badges}</ul></div>
      <div class="dlgFoot">${p.unlocks.length ? '<button class="btn" type="button" id="tryOn">Try it on</button>' : ''}<button class="btn primary">Lovely</button></div>`, b => b.querySelector('#tryOn')?.addEventListener('click', openAvatar));
  }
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
  $('emojiRow').querySelectorAll('button').forEach((b, i) => b.onclick = () => { sound.start(); conn.act({ type: 'react', emoji: EMOJI[i] }); });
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
    if (state.phase === 'idle') { if ($('intentIn').value.trim()) conn.act({ type: 'intent', text: $('intentIn').value }); conn.act({ type: 'start' }); }
    else conn.act({ type: state.pausedLeft ? 'resume' : 'pause' });
    if ('Notification' in window && Notification.permission === 'default' && !store.get('fg.notify')) {
      Notification.requestPermission().then(p => store.set('fg.notify', p === 'granted' ? 'on' : 'off')).catch(() => {});
    }
  };
  $('skipBtn').onclick = () => confirmDlg('Skip ahead?', state.phase === 'focus' ? 'Skipping moves everyone to a break, and this round won’t grow the garden.' : 'This ends the break for everyone.', 'Skip', () => conn.act({ type: 'skip' }));
  $('timerSettingsBtn').onclick = openTimerSettings;
  $('inviteBtn').onclick = invite;
  $('leaveBtn').onclick = () => { conn.leave(); state = null; me = null; world.setMembers([], null); releaseWake(); if (conn.mode === 'live') history.replaceState(null, '', location.pathname); showWelcome(); };
  $('soundBtn').onclick = openSound;
  $('levelBtn').onclick = openJourney;
  $('goalChip').onclick = openJourney;
  $('menuBtn').onclick = openMenu;
  $('chatBtn').onclick = () => { $('feed').hidden = !$('feed').hidden; unread = 0; $('chatBadge').hidden = true; if (!$('feed').hidden) setTimeout(() => $('chatInput').focus(), 50); };
  $('feedClose').onclick = () => ($('feed').hidden = true);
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
    : `<div class="dlgFoot" style="justify-content:stretch"><button type="button" class="btn primary" id="nudgeBtn">Nudge to focus</button><button type="button" class="btn" id="hfBtn">High five</button><button type="button" class="btn" id="loveBtn">Send 💛</button></div>`}`, b => {
    if (isMe) {
      b.querySelectorAll('[data-m]').forEach(c => c.onclick = () => { conn.act({ type: 'mood', mood: c.dataset.m }); dlg.close(); });
      b.querySelector('#dressBtn').onclick = () => openAvatar();
    } else {
      b.querySelector('#nudgeBtn').onclick = () => { conn.act({ type: 'nudge', to: id }); dlg.close(); };
      b.querySelector('#hfBtn').onclick = () => { conn.act({ type: 'highfive', to: id }); dlg.close(); };
      b.querySelector('#loveBtn').onclick = () => { conn.act({ type: 'react', emoji: '💛' }); world.float(id, '💛'); dlg.close(); };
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
  dialog(`<h2>Timer</h2><p>Changes apply to everyone in this garden.</p>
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
    b.querySelector('#resetBtn').onclick = () => { conn.act({ type: 'reset' }); dlg.close(); };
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
  dialog(`<h2>Cozy sounds</h2><p>Mix your own corner. Only you hear these.</p>
    <label class="toggle"><input type="checkbox" id="sOn" ${sound.on ? 'checked' : ''}> Sounds on</label>
    ${[['ambience', 'World'], ['rain', 'Rain'], ['fire', 'Fireplace'], ['chimes', 'Chimes']].map(([k, l]) => `<label class="slider">${l}<input type="range" min="0" max="1" step="0.05" value="${L[k]}" data-k="${k}"></label>`).join('')}
    <div class="dlgFoot"><button class="btn primary">Done</button></div>`, b => {
    b.querySelector('#sOn').onchange = e => { sound.setOn(e.target.checked); store.set('fg.sound', e.target.checked ? 'on' : 'off'); updateSoundBtn(); sound.setTheme(state?.theme || 'meadow'); };
    b.querySelectorAll('[data-k]').forEach(r => r.oninput = () => { if (!sound.on) { sound.setOn(true); b.querySelector('#sOn').checked = true; updateSoundBtn(); } sound.setLevel(r.dataset.k, +r.value); });
  });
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
    <div class="badges">${BADGES.map(b => { const has = (s.badges || []).includes(b.id); return `<div class="badge${has ? ' got' : ''}"><b>${esc(b.label)}</b><span>${esc(b.text)}</span></div>`; }).join('')}</div>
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
      <button type="button" class="btn" id="mWorld">Move to another world</button>
      <button type="button" class="btn" id="mTimer">Timer lengths</button>
      <button type="button" class="btn" id="mCheer">Cheer everyone on</button>
      <button type="button" class="btn" id="mUnlocks">What the garden grows next</button>
      <button type="button" class="btn" id="mRename">Rename this garden</button>
      ${'Notification' in window ? `<button type="button" class="btn" id="mNotify">${store.get('fg.notify') === 'on' ? 'Turn off nudge alerts' : 'Alert me when nudged'}</button>` : ''}
      ${!standalone ? `<button type="button" class="btn" id="mInstall">Add to Home Screen</button>` : ''}
    </div><div class="dlgFoot"><button class="btn primary">Close</button></div>`, b => {
    b.querySelector('#mAvatar').onclick = openAvatar;
    b.querySelector('#mJourney').onclick = openJourney;
    b.querySelector('#mWorld').onclick = openWorlds;
    b.querySelector('#mTimer').onclick = openTimerSettings;
    b.querySelector('#mCheer').onclick = () => { conn.act({ type: 'cheerAll' }); dlg.close(); };
    b.querySelector('#mRename').onclick = () => dialog(`<h2>Rename garden</h2><input id="rn" maxlength="40" value="${esc(state.name)}"><div class="dlgFoot"><button class="btn" value="no">Cancel</button><button class="btn primary" type="button" id="okBtn">Save</button></div>`, x => x.querySelector('#okBtn').onclick = () => { conn.act({ type: 'rename', name: x.querySelector('#rn').value }); dlg.close(); });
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
