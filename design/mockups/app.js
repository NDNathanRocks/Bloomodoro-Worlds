// The mockup runs over the app's real 3D world, so what you see behind the
// controls is what the phone will draw. Nothing here is saved or sent.
import * as THREE from 'three';
import { World } from './js/world.js';

const $ = id => document.getElementById(id), B = document.body;
const I = {
  home: '<path d="M4 11l8-7 8 7v8a1.5 1.5 0 01-1.5 1.500h-13A1.5 1.5 0 014 19z"/>',
  worlds: '<circle cx="12" cy="12" r="8"/><path d="M4.5 14c4 2.5 11 2.5 15 0M12 4c-3 5-3 11 0 16"/>',
  friends: '<circle cx="9" cy="9" r="4"/><path d="M2.5 20c.5-4 3-6 6.5-6s6 2 6.5 6M16 5.500a4 4 0 010 7M18 14.500c2 .8 3.2 2.6 3.5 5.5"/>',
  you: '<path d="M12 21v-8M12 13c-5 0-7-3-7-7 4 0 7 2 7 7zM12 15c4 0 6.5-2.5 6.5-6-3.5 0-6.5 2-6.5 6z"/>',
  play: '<path d="M7 5l12 7-12 7z"/>', pause: '<path d="M8 5v14M16 5v14" stroke-width="4.5"/>', skip: '<path d="M6 6l8 6-8 6zM18 6v12"/>',
  smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14c1.5 2.5 5.5 2.5 7 0M9 9.500v.1M15 9.500v.1"/>', chat: '<path d="M4 6.500A2.5 2.5 0 016.5 4h11A2.5 2.5 0 0120 6.500v7a2.5 2.5 0 01-2.5 2.500H11l-4.5 4V16A2.5 2.5 0 014 13.500z"/>',
  aim: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>', tag: '<path d="M4 4h8l8 8-8 8-8-8zM8 8v.1"/>', sound: '<path d="M4 10v4h4l5 4V6L8 10zM17 9c1.5 2 1.5 4 0 6"/>', shield: '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/>',
};
const svg = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const face = n => `<i class="face f${n}"></i>`;

// ---- the world ----
const world = new World($('scene'), $('overlay'), {});
world.setTheme('meadow');
const who = (id, name, pos, avatar) => ({ id, name, pos, avatar: { extra: 'none', pet: 'none', shape: 'round', face: 'happy', hat: 'leaf', accent: '#6b4f3a', aura: 'none', trail: 'none', ...avatar }, online: true, status: 'focusing', level: 1 });
const me = who('me', 'Sam', [-1.4, 2.9], { color: '#ffb3c7', pet: 'chick' });
const team = [me, who('a', 'Juniper', [1.05, 3.2], { color: '#9fd3c7', hat: 'flower', pet: 'cat', extra: 'scarf' }), who('b', 'Milo', [2.4, 1.6], { color: '#f6c177', hat: 'beanie', shape: 'tall' })];
const kinds = ['tulip', 'sunflower', 'fern', 'mushroom', 'bush', 'lily', 'sapling'], tint = ['#ffb3c7', '#ffd86b', '#c9b6ff', '#ff9d7a'];
// Planted in front and to the sides of the flower, so whoever tends them is never behind it.
world.setGarden({ totalMin: 400, plants: Array.from({ length: 20 }, (_, i) => { const side = i % 2 ? 1 : -1, k = i / 20; return { id: 'p' + i, kind: kinds[i % 7], x: side * (1.7 + (i % 5) * 0.62), z: 0.7 + k * 3.4, g: 0.35 + (i % 4) * 0.2, color: tint[i % 4] }; }).filter(p => team.every(m => Math.abs(p.x - m.pos[0]) > 0.95 || p.z < m.pos[1] - 1)) }, true);
// Trees and huts between the camera and the people would hide them, so they are left out.
for (const o of [...world.themeGroup.children, ...world.landmarks.values()]) if (o.isGroup && o.position.z > 4) o.visible = false;
world.controls.autoRotate = false; world.controls.minDistance = 4; world.controls.maxDistance = 60;

// Frame the flower and the people in whatever space the controls leave free.
function free() {
  const W = innerWidth, H = innerHeight, r = id => $(id).getBoundingClientRect(), wide = W > H;
  if (B.dataset.view === 'home') return wide ? { l: r('panel').right, t: 0, r: W, b: H } : { l: 0, t: r('sub').bottom, r: W, b: r('panel').top };
  const bar = r('bar'), tray = getComputedStyle($('tray')).display === 'none' ? bar : r('tray');
  if (wide) return { l: 0, t: 0, r: B.dataset.mode === 'faded' ? W : bar.left, b: H };
  return { l: 0, t: B.dataset.mode === 'faded' ? 20 : 60, r: W, b: Math.min(bar.top, tray.top) };
}
world.resize = function () {
  const W = innerWidth, H = innerHeight, f = free(), cam = this.camera, home = B.dataset.view === 'home';
  const pts = [[-1.6, 4.3, 0], [1.6, 4.3, 0], [0, 4.7, 0]];
  for (const m of home ? [me] : team) for (const dx of [-0.75, 0.75]) pts.push([m.pos[0] + dx, 2.3, m.pos[1]], [m.pos[0] + dx, -0.1, m.pos[1]]);
  this.renderer.setSize(W, H, false);
  cam.aspect = W / H; cam.fov = W < 600 ? 52 : 42; cam.clearViewOffset();
  // Step back until the flower and everyone fit the free space, then centre them in it.
  let box;
  for (let d = 6; d < 40; d += 0.25) {
    cam.position.copy(new THREE.Vector3(0, 0.38, 1).normalize().multiplyScalar(d)).add(this.controls.target);
    cam.lookAt(this.controls.target); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const q = pts.map(p => new THREE.Vector3(...p).project(cam)), x = q.map(v => (v.x + 1) * W / 2), y = q.map(v => (1 - v.y) * H / 2);
    box = { l: Math.min(...x), r: Math.max(...x), t: Math.min(...y), b: Math.max(...y) };
    if (box.r - box.l < f.r - f.l - 20 && box.b - box.t < f.b - f.t - 20) break;
  }
  cam.setViewOffset(W, H, (box.l + box.r - f.l - f.r) / 2, (box.t + box.b - f.t - f.b) / 2, W, H);
};
world.controls.target.set(0, 1.2, 0);

// ---- home and the other tabs ----
const sprout = g => `<svg viewBox="0 0 60 62" aria-hidden="true"><path d="M30 62V${46 - g * 26}" stroke="#2f7d59" stroke-width="4" stroke-linecap="round"/>${g ? `<path d="M30 48c-12 0-15-7-15-13 9 0 15 5 15 13zM30 42c11 0 14-6 14-12-8 0-14 4-14 12z" fill="#4da374"/>` : '<path d="M30 48c-6 0-8-4-8-7 5 0 8 3 8 7z" fill="#a7d8b9"/>'}${g > .9 ? [0, 72, 144, 216, 288].map(a => `<ellipse cx="30" cy="11" rx="6" ry="8" fill="#ff8fab" transform="rotate(${a} 30 19)"/>`).join('') + '<circle cx="30" cy="19" r="5" fill="#ffc83d"/>' : ''}</svg>`;
const friend = (n, name, what, btn, cls = '') => `<div class="row">${face(n)}<div><b>${name}</b><small>${what}</small></div><button class="pill ${cls}" ${cls ? 'data-go="timer"' : ''}>${btn}</button></div>`;
const scene = (img, name, sub) => `<button class="scene" data-go="timer"><i style="background-image:url(og/${img}.jpg)"></i><b>${name}</b><small>${sub}</small></button>`;
let len = 25;
const tabs = {
  home: () => `<div><button class="go" data-go="timer">${svg('play')}Start focusing</button><div class="lens" role="group" aria-label="Round length">${[15, 25, 50].map(n => `<button aria-pressed="${n === len}" data-len="${n}">${n} min</button>`).join('')}</div>
    <h2>Today, 2 of 4 rounds</h2><div class="bed">${[1, 1, 0, 0].map(sprout).join('')}</div></div>
    <div><h2>Focusing now</h2>${friend(1, 'Juniper', 'Frost Hollow, 12 min left', 'Join', 'leaf')}${friend(2, 'Milo', 'Study Hall, on a break', 'Join', 'leaf')}</div>`,
  worlds: () => `<div class="page"><div class="head"><h1>Worlds</h1><button class="pill">New world</button></div><div class="scenes">${scene('meadow', 'Clover Garden', '6 h 40 min grown')}${scene('frost', 'Night shift', '2 h 5 min grown')}</div><h2>Open to everyone</h2><div class="scenes">${scene('dunes', 'Job Hunt HQ', '4 focusing')}${scene('reef', 'Study Hall', '7 focusing')}${scene('tide', 'Deep Work Den', '2 focusing')}${scene('dragon', "Dragon's Roost", 'Opens at level 5')}</div></div>`,
  friends: () => `<div class="page"><div class="head"><h1>Friends</h1><button class="pill">Add a friend</button></div><h2>Focusing now</h2>${friend(1, 'Juniper', 'Frost Hollow, 12 min left', 'Join', 'leaf')}${friend(2, 'Milo', 'Study Hall, on a break', 'Join', 'leaf')}<h2>Not here right now</h2>${friend(3, 'Saffron', 'Focused 3 h this week', 'Nudge')}${friend(4, 'Theo', 'Last here yesterday', 'Nudge')}</div>`,
  you: () => `<div class="page"><div class="me">${face(0)}<div style="flex:1"><h1 style="font-size:30px;font-weight:800;line-height:1.1">Sam</h1><p>Level 6, 80 XP to level 7</p><div class="track"><i style="width:68%"></i></div></div></div><button class="pill">Change character and pet</button><h2>This week, 5 h 10 min</h2><div class="week">${[45, 70, 25, 95, 60, 30, 50].map((h, i) => `<div class="${i === 6 ? 'now' : ''}"><i style="height:${h}px"></i>${'MTWTFSS'[i]}</div>`).join('')}</div><h2>Next to unlock</h2><div class="row"><div><b>Pebble the fox</b><small>Reach level 7</small></div></div><div class="row"><div><b>Moonspell Academy</b><small>Finish 3 more rounds with friends</small></div></div><h2>Settings</h2>${['Lock screen and widgets', 'Sound', 'Privacy and safety', 'Account'].map(s => `<button class="opt"><span>${s}</span></button>`).join('')}</div>`,
};
const names = { home: 'Home', worlds: 'Worlds', friends: 'Friends', you: 'You' };

// ---- the timer ----
const T = '10:24', act = (n, label, mode, cls = '') => `<button class="round ${cls}" aria-label="${label}" ${mode ? `data-mode="${mode}"` : ''}>${svg(n)}</button>`;
let paused = false;
const pauseBtn = () => `<button class="round main" data-pause aria-label="${paused ? 'Resume' : 'Pause'}">${svg(paused ? 'play' : 'pause')}</button>`;
const slim = () => `<button class="grab" data-mode="open" aria-label="More timer options"></button><div class="slim"><button class="time" data-mode="open">${T}</button>${act('smile', 'React', B.dataset.mode === 'react' ? 'slim' : 'react')}${act('chat', 'Chat', B.dataset.mode === 'chat' ? 'slim' : 'chat')}${pauseBtn()}</div><div class="line"><i></i></div>`;
const bars = {
  slim, react: slim, chat: slim,
  open: () => `<button class="grab" data-mode="slim" aria-label="Fewer timer options"></button><div class="open"><div class="big"><span class="time">${T}</span><div class="acts">${act('skip', 'Skip to break')}${pauseBtn()}</div></div><div class="line"><i></i></div>${[['aim', 'Aim', 'Finish chapter 4'], ['tag', 'Tag', 'Study'], ['sound', 'Sound', 'Rainy cabin'], ['shield', 'Focus level', 'Gentle']].map(([i, a, b]) => `<button class="opt">${svg(i)}<span>${a}</span><em>${b}</em></button>`).join('')}</div>`,
  faded: () => `<button class="ghost" data-mode="slim" aria-label="${T} left. Show controls">${T}<i></i></button>`,
  done: () => `<div class="fin"><h1>Round done</h1><p>25 minutes, and a new tulip in your garden</p><div><button class="go" data-mode="slim">Take a break</button><button class="pill" data-mode="slim">Go again</button></div></div>`,
};
const kindsOf = { Cheer: '🙌🔥💪👏🎉⭐', Kind: '💛🫶🌸🍵🌈✨', Calm: '🌱🌙☁️🕯️🍃🐌' };
let kind = 'Cheer';
const trays = {
  react: () => `<div class="stick">${[...new Intl.Segmenter().segment(kindsOf[kind])].map(s => `<button data-emoji="${s.segment}">${s.segment}</button>`).join('')}</div><div class="kinds">${Object.keys(kindsOf).map(k => `<button aria-pressed="${k === kind}" data-kind="${k}">${k}</button>`).join('')}</div>`,
  chat: () => `<ul class="talk"><li>${face(1)}<span><b>Juniper</b> tea is ready, chapter 4 here I come</span></li><li>${face(2)}<span><b>Milo</b> see you at the break!</span></li><li class="mine"><span>almost done with mine</span></li></ul><form class="send"><input aria-label="Message" placeholder="Say something kind"><button class="pill leaf">Send</button></form>`,
};

let idle;
function draw() {
  const { view, tab, mode } = B.dataset;
  $('tabs').innerHTML = Object.keys(tabs).map(k => `<button data-tab="${k}" ${k === tab ? 'aria-current="page"' : ''}>${svg(k)}${names[k]}</button>`).join('');
  $('panel').innerHTML = tabs[tab](); $('panel').scrollTop = 0;
  $('bar').innerHTML = (bars[mode] || slim)(); $('tray').innerHTML = trays[mode]?.() || '';
  world.setMembers(view === 'home' ? [me] : team, 'me');
  if (view === 'home') world.setPhase('idle', 0);
  else if (mode === 'done') { if (world.phase !== 'focus') world.setPhase('focus', 1); world.setPhase('break', 0); world.bloomCamT = 0; }
  else world.setPhase('focus', 0.58);
  for (const a of world.avatars.values()) a.manual = true; // hold still, for comparing screens
  world.resize();
  const talk = document.querySelector('.talk'); if (talk) talk.scrollTop = talk.scrollHeight;
  clearTimeout(idle);
  if (view === 'timer' && mode === 'slim' && !paused && !fixed) idle = setTimeout(() => go({ mode: 'faded' }), 6000);
}
let fixed = false;
function go(to) { Object.assign(B.dataset, to); draw(); parent !== self && parent.postMessage({ bloom: B.dataset.view === 'home' ? B.dataset.tab : B.dataset.mode }, '*'); }
function show(name) { if (tabs[name]) go({ view: 'home', tab: name, mode: 'slim' }); else if (bars[name]) { paused = false; go({ view: 'timer', mode: name }); } }

addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  fixed = false;
  const d = b.dataset;
  if (d.len) { len = +d.len; draw(); } else if (d.kind) { kind = d.kind; draw(); }
  else if (d.emoji) world.float('me', d.emoji);
  else if ('pause' in d) { paused = !paused; draw(); }
  else if (d.go === 'timer') { paused = false; go({ view: 'timer', mode: 'slim' }); }
  else if (d.go === 'home') go({ view: 'home', tab: d.tab || 'home' });
  else if (d.mode) go({ mode: d.mode });
  else if (d.tab) go({ tab: d.tab });
});
addEventListener('submit', e => { e.preventDefault(); const i = e.target.querySelector('input'); if (i.value.trim()) world.say('me', i.value.trim(), 'chat', 5000); i.value = ''; });
let y0 = null;
$('bar').addEventListener('pointerdown', e => { y0 = e.clientY; });
addEventListener('pointerup', e => { if (y0 != null && Math.abs(e.clientY - y0) > 24) { const up = e.clientY < y0; if (up && B.dataset.mode === 'slim') go({ mode: 'open' }); if (!up && B.dataset.mode === 'open') go({ mode: 'slim' }); } y0 = null; });
addEventListener('resize', () => world.resize());
addEventListener('message', e => {
  if (e.source !== parent || !e.data) return;
  if (e.data.insets) for (const [k, v] of Object.entries(e.data.insets)) if (/^[tblr]$/.test(k)) B.style.setProperty('--inset-' + k, (+v || 0) + 'px');
  if (typeof e.data.show === 'string') { fixed = true; show(e.data.show); }
});
Object.assign(B.dataset, { view: 'home', tab: 'home', mode: 'slim' });
draw();
document.fonts?.ready.then(() => world.resize());
const start = location.hash.slice(1); if (start) { fixed = true; show(start); }
if (parent !== self) parent.postMessage({ ready: true }, '*');
// For checking screenshots: where everyone is on screen, and the space left for them.
self.mockCheck = () => ({ free: free(), people: [...world.avatars].map(([id, a]) => { const p = a.group.position, q = y => { const v = world.project(new THREE.Vector3(p.x, y, p.z)); return [Math.round(v.x), Math.round(v.y)]; }; return { id, head: q(1.7), feet: q(0) }; }) });
