import { buzz } from './native.js';
// Break-time arcade: short, cozy games everyone in a world plays at once.
// Each game runs on the player's own device from a shared seed, so everyone
// gets the same course, and only the score goes to the server.

export const GAMES = {
  flap: { label: 'Petal Flap', icon: '🪽', how: 'Tap to flutter up. Slip through the gaps.', dur: 45000 },
  maze: { label: 'Maze Dash', icon: '🧭', how: 'Swipe or use the arrows to reach the bloom. Clear as many mazes as you can.', dur: 50000 },
  memory: { label: 'Pair Up', icon: '🃏', how: 'Flip two cards at a time and find the pairs.', dur: 50000 },
  catch: { label: 'Petal Catch', icon: '🧺', how: 'Slide to catch the good things. Dodge the bugs.', dur: 40000 },
  fish: { label: 'Reel It In', icon: '🎣', how: 'Tap when the hook is in the glowing zone.', dur: 40000, worlds: ['reef', 'tide'] },
  wire: { label: 'Power Up', icon: '⚡', how: 'Tap tiles to turn them until every wire lights up.', dur: 60000, worlds: ['neon'] },
  rhythm: { label: 'Beat Tap', icon: '🥁', how: 'Tap a lane as each note hits the line.', dur: 40000, worlds: ['beat'] },
  reps: { label: 'Rep Rush', icon: '🏋️', how: 'Tap when the bar is full to lift. Keep a steady rhythm for bonus reps.', dur: 35000, worlds: ['gym'] },
  four: { label: 'Four in a Row', icon: '🔴', how: 'Take turns dropping pieces. Get four in a line to win.', dur: 90000, duel: true },
};

const SKIN = {
  meadow: { hero: '🐝', good: ['🌸', '🍓', '🌼'], bad: ['🐛', '🐌'], cards: ['🌸', '🌷', '🍓', '🐝', '🦋', '🍄', '🌻', '🍀'], bg: ['#fde3d3', '#cfe6b8'], wall: '#7fae5f' },
  frost: { hero: '🐧', good: ['❄️', '☕', '🧣'], bad: ['🧊'], cards: ['❄️', '⛄', '🧣', '🐧', '🦊', '🌲', '☕', '⭐'], bg: ['#2b3560', '#4a3f74'], wall: '#dfe8f2' },
  dunes: { hero: '🦋', good: ['🌙', '🌵', '🍑'], bad: ['🦂'], cards: ['🌙', '🌵', '🐪', '🦂', '🍑', '⭐', '🏜️', '🪔'], bg: ['#f4b98a', '#d9776a'], wall: '#b9774d' },
  tide: { hero: '🐠', good: ['🐚', '⭐', '🍍'], bad: ['🦀'], cards: ['🐚', '🐠', '🦀', '🌴', '🍍', '⭐', '🐬', '🏝️'], bg: ['#bff0ea', '#3f86c6'], wall: '#f1dfb0' },
  neon: { hero: '🛸', good: ['⚡', '💾', '🔋'], bad: ['🦠'], cards: ['⚡', '💾', '🔋', '🛸', '🤖', '🎮', '💿', '📡'], bg: ['#1b1245', '#05060f'], wall: '#ff4fd8' },
  reef: { hero: '🐡', good: ['🐚', '🦪', '⭐'], bad: ['🦑'], cards: ['🐚', '🐡', '🐙', '🦀', '🐠', '🪸', '🐢', '🦪'], bg: ['#0d6f8a', '#04213f'], wall: '#ff9e7a' },
  arcane: { hero: '🦉', good: ['⭐', '🔮', '🕯️'], bad: ['🦇'], cards: ['🔮', '🕯️', '📜', '🦉', '🧪', '⭐', '🌙', '🍄'], bg: ['#24183f', '#0b0818'], wall: '#8f6bff' },
  ember: { hero: '🔥', good: ['💎', '🌋', '⭐'], bad: ['💀'], cards: ['🔥', '🌋', '💎', '🐉', '⚔️', '🛡️', '👑', '⭐'], bg: ['#2b0a0a', '#0d0405'], wall: '#ff5a1f' },
  beat: { hero: '🎵', good: ['🎧', '💿', '🎤'], bad: ['🔇'], cards: ['🎧', '🎤', '💿', '🎹', '🎸', '🥁', '🎺', '📻'], bg: ['#8a3a8e', '#1d1240'], wall: '#ffd34d' },
  dragon: { hero: '🐉', good: ['🥚', '💎', '🪙'], bad: ['🗡️'], cards: ['🐉', '🥚', '💎', '🪙', '🏰', '🔥', '🛡️', '👑'], bg: ['#ffd29a', '#4a3a6e'], wall: '#6a6470' },
  drive: { hero: '🏎️', good: ['⛽', '🏆', '🔧'], bad: ['🚧'], cards: ['🏎️', '🚗', '🏁', '⛽', '🔧', '🏆', '🚦', '🛞'], bg: ['#ffb38a', '#3b2a6e'], wall: '#ff3b5c' },
  gym: { hero: '🏃', good: ['🥤', '🍌', '💪'], bad: ['🍩'], cards: ['💪', '🏋️', '🥤', '🍌', '🧘', '🚴', '🏆', '⏱️'], bg: ['#ffe3b3', '#5a8ed6'], wall: '#2e383f' },
};

export function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Which games fit this break, this world and this many players.
export function pickGame(rng, { theme, players, msLeft }) {
  const pool = [];
  for (const [k, g] of Object.entries(GAMES)) {
    if (g.dur + 14000 > msLeft) continue;
    if (g.duel && players < 2) continue;
    if (g.worlds && !g.worlds.includes(theme)) continue;
    pool.push(k); if (g.worlds) pool.push(k, k); // world games come up more often
    if (g.duel) pool.push(k);
  }
  return pool.length ? pool[Math.floor(rng() * pool.length)] : null;
}
// Highest score a real player could reach, so a tampered score can't win.
export const MAX_SCORE = { flap: 60, maze: 15, memory: 90, catch: 300, fish: 40, wire: 15, rhythm: 1500, reps: 700 };

// ------------------------------------------------------------ the games
class Game {
  constructor(cv, { seed, theme, onScore }) {
    this.cv = cv; this.g = cv.getContext('2d'); this.rng = mulberry32(seed); this.skin = SKIN[theme] || SKIN.meadow;
    this.onScore = onScore || (() => {}); this.score = 0; this.on = true; this.t = 0;
    const dpr = Math.min(2, devicePixelRatio || 1); const r = cv.getBoundingClientRect();
    this.W = r.width; this.H = r.height; cv.width = this.W * dpr; cv.height = this.H * dpr; this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.offs = [];
    const on = (el, ev, fn, o) => { el.addEventListener(ev, fn, o); this.offs.push(() => el.removeEventListener(ev, fn, o)); };
    this.listen = on;
    on(cv, 'pointerdown', e => { e.preventDefault(); const b = cv.getBoundingClientRect(); this.down?.(e.clientX - b.left, e.clientY - b.top, e); });
    on(cv, 'pointermove', e => { const b = cv.getBoundingClientRect(); this.move?.(e.clientX - b.left, e.clientY - b.top, e); });
    on(cv, 'pointerup', e => { const b = cv.getBoundingClientRect(); this.up?.(e.clientX - b.left, e.clientY - b.top, e); });
    on(window, 'keydown', e => { if (this.key?.(e.key)) e.preventDefault(); });
    let last = performance.now();
    const loop = now => { if (!this.on) return; const dt = Math.min(0.05, (now - last) / 1000); last = now; this.t += dt; this.step(dt); this.draw(); requestAnimationFrame(loop); };
    this.init?.(); requestAnimationFrame(loop);
  }
  add(n) { this.score = Math.max(0, this.score + n); this.onScore(this.score); }
  stop() { this.on = false; this.offs.forEach(f => f()); }
  bg() { const g = this.g, gr = g.createLinearGradient(0, 0, 0, this.H); gr.addColorStop(0, this.skin.bg[0]); gr.addColorStop(1, this.skin.bg[1]); g.fillStyle = gr; g.fillRect(0, 0, this.W, this.H); }
  emoji(e, x, y, s) { const g = this.g; g.font = `${s}px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, x, y); }
  text(t, x, y, s = 16, c = '#fff', a = 'center') { const g = this.g; g.font = `600 ${s}px Rounded, system-ui, sans-serif`; g.fillStyle = c; g.textAlign = a; g.textBaseline = 'middle'; g.fillText(t, x, y); }
  pop(x, y, txt, c = '#fff') { (this.pops ||= []).push({ x, y, txt, c, life: 0.8 }); }
  drawPops(dt) { for (const p of this.pops || []) { p.life -= 0.016; p.y -= 0.6; this.g.globalAlpha = Math.max(0, p.life / 0.8); this.text(p.txt, p.x, p.y, 18, p.c); } this.g.globalAlpha = 1; this.pops = (this.pops || []).filter(p => p.life > 0); }
}

class Flap extends Game {
  init() { this.y = this.H / 2; this.v = 0; this.cols = []; this.next = 1.2; this.dead = 0; this.speed = 140; }
  down() { if (this.dead <= 0) this.v = -320; }
  key(k) { if (k === ' ' || k === 'ArrowUp') { this.down(); return true; } }
  step(dt) {
    this.speed = 140 + Math.min(80, this.t * 2);
    if (this.dead > 0) { this.dead -= dt; if (this.dead <= 0) { this.y = this.H / 2; this.v = 0; this.cols = this.cols.filter(c => c.x > this.W * 0.45); } }
    else { this.v += 900 * dt; this.y += this.v * dt; }
    this.next -= dt;
    if (this.next <= 0) { const gap = Math.max(130, 190 - this.t * 1.5); this.cols.push({ x: this.W + 30, gy: 70 + this.rng() * (this.H - 140 - gap) + gap / 2, gap, passed: false }); this.next = 1.55; }
    const px = this.W * 0.28;
    for (const c of this.cols) {
      c.x -= this.speed * dt;
      if (!c.passed && c.x < px - 26) { c.passed = true; if (this.dead <= 0) { this.add(1); this.pop(px, this.y - 30, '+1', '#ffe27a'); } }
      if (this.dead <= 0 && Math.abs(c.x - px) < 34 && Math.abs(this.y - c.gy) > c.gap / 2 - 16) this.crash();
    }
    if (this.dead <= 0 && (this.y < 10 || this.y > this.H - 10)) this.crash();
    this.cols = this.cols.filter(c => c.x > -60);
  }
  crash() { this.dead = 1.1; buzz('medium', 40); this.pop(this.W * 0.28, this.y, 'oops', '#ffb3b3'); }
  draw() {
    const g = this.g; this.bg();
    for (let i = 0; i < 6; i++) { g.globalAlpha = 0.18; this.emoji('☁️', ((i * 97 - this.t * 20) % (this.W + 80) + this.W + 80) % (this.W + 80) - 40, 60 + (i * 53) % (this.H - 120), 34); }
    g.globalAlpha = 1;
    for (const c of this.cols) {
      g.fillStyle = this.skin.wall;
      const r = 14, w = 52;
      g.beginPath(); g.roundRect(c.x - w / 2, -20, w, c.gy - c.gap / 2 + 20, r); g.fill();
      g.beginPath(); g.roundRect(c.x - w / 2, c.gy + c.gap / 2, w, this.H, r); g.fill();
      g.globalAlpha = 0.25; g.fillStyle = '#fff'; g.fillRect(c.x - w / 2 + 6, 0, 6, c.gy - c.gap / 2 - 8); g.fillRect(c.x - w / 2 + 6, c.gy + c.gap / 2 + 8, 6, this.H); g.globalAlpha = 1;
    }
    g.save(); g.translate(this.W * 0.28, this.y); g.rotate(Math.max(-0.5, Math.min(0.9, this.v / 600)));
    if (this.dead > 0) g.globalAlpha = 0.4 + Math.sin(this.t * 30) * 0.3;
    this.emoji(this.skin.hero, 0, 0, 36); g.restore(); g.globalAlpha = 1;
    this.drawPops();
  }
}

class Maze extends Game {
  init() { this.level = 0; this.newMaze(); this.listen(this.cv, 'touchstart', e => { const t = e.touches[0]; this.sx = t.clientX; this.sy = t.clientY; }, { passive: true }); this.listen(this.cv, 'touchend', e => { const t = e.changedTouches[0]; const dx = t.clientX - this.sx, dy = t.clientY - this.sy; if (Math.max(Math.abs(dx), Math.abs(dy)) > 24) this.go(Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : 0, Math.abs(dy) >= Math.abs(dx) ? Math.sign(dy) : 0); }, { passive: true }); }
  newMaze() {
    const cols = 7 + Math.min(4, this.level), rows = Math.round(cols * Math.min(1.6, this.H / this.W));
    this.cols = cols; this.rows = rows; this.walls = Array.from({ length: rows }, () => Array.from({ length: cols }, () => [1, 1, 1, 1])); // top right bottom left
    const seen = Array.from({ length: rows }, () => Array(cols).fill(false)); const st = [[0, 0]]; seen[0][0] = true;
    const D = [[0, -1, 0, 2], [1, 0, 1, 3], [0, 1, 2, 0], [-1, 0, 3, 1]];
    while (st.length) {
      const [x, y] = st[st.length - 1]; const opts = D.filter(([dx, dy]) => { const nx = x + dx, ny = y + dy; return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !seen[ny][nx]; });
      if (!opts.length) { st.pop(); continue; }
      const [dx, dy, w, ow] = opts[Math.floor(this.rng() * opts.length)]; this.walls[y][x][w] = 0; this.walls[y + dy][x + dx][ow] = 0; seen[y + dy][x + dx] = true; st.push([x + dx, y + dy]);
    }
    this.p = { x: 0, y: 0 }; this.trail = [];
  }
  go(dx, dy) {
    const w = this.walls[this.p.y][this.p.x], i = dx === 1 ? 1 : dx === -1 ? 3 : dy === 1 ? 2 : 0;
    if (w[i]) return;
    this.trail.push({ ...this.p }); this.p.x += dx; this.p.y += dy;
    if (this.p.x === this.cols - 1 && this.p.y === this.rows - 1) { this.add(1); this.level++; this.pop(this.W / 2, this.H / 2, 'Maze cleared!', '#ffe27a'); buzz('medium', 30); this.newMaze(); }
  }
  key(k) { const m = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] }[k]; if (m) { this.go(...m); return true; } }
  down(x, y) { this.downAt = [x, y]; }
  up(x, y) { if (!this.downAt) return; const [sx, sy] = this.downAt; this.downAt = null; const dx = x - sx, dy = y - sy; if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) { const cs = this.cell(); const px = this.ox + (this.p.x + 0.5) * cs, py = this.oy + (this.p.y + 0.5) * cs; const ax = x - px, ay = y - py; this.go(Math.abs(ax) > Math.abs(ay) ? Math.sign(ax) : 0, Math.abs(ay) >= Math.abs(ax) ? Math.sign(ay) : 0); } else if (!('ontouchstart' in window)) this.go(Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : 0, Math.abs(dy) >= Math.abs(dx) ? Math.sign(dy) : 0); }
  cell() { return Math.min((this.W - 24) / this.cols, (this.H - 24) / this.rows); }
  step() {}
  draw() {
    const g = this.g; this.bg(); const cs = this.cell(); this.ox = (this.W - cs * this.cols) / 2; this.oy = (this.H - cs * this.rows) / 2;
    g.strokeStyle = this.skin.wall; g.lineWidth = 3; g.lineCap = 'round';
    for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++) {
      const w = this.walls[y][x], X = this.ox + x * cs, Y = this.oy + y * cs; g.beginPath();
      if (w[0]) { g.moveTo(X, Y); g.lineTo(X + cs, Y); } if (w[1]) { g.moveTo(X + cs, Y); g.lineTo(X + cs, Y + cs); }
      if (w[2]) { g.moveTo(X, Y + cs); g.lineTo(X + cs, Y + cs); } if (w[3]) { g.moveTo(X, Y); g.lineTo(X, Y + cs); } g.stroke();
    }
    g.globalAlpha = 0.35; g.fillStyle = '#fff'; for (const t of this.trail) { g.beginPath(); g.arc(this.ox + (t.x + 0.5) * cs, this.oy + (t.y + 0.5) * cs, cs * 0.12, 0, Math.PI * 2); g.fill(); } g.globalAlpha = 1;
    this.emoji('🌸', this.ox + (this.cols - 0.5) * cs, this.oy + (this.rows - 0.5) * cs, cs * 0.75 + Math.sin(this.t * 4) * 2);
    this.emoji(this.skin.hero, this.ox + (this.p.x + 0.5) * cs, this.oy + (this.p.y + 0.5) * cs, cs * 0.75);
    this.drawPops();
  }
}

class Memory extends Game {
  init() { this.deal(); }
  deal() { const n = 8, set = this.skin.cards.slice(0, n); const deck = [...set, ...set].map(e => ({ e, up: false, done: false })); for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; } this.deck = deck; this.open = []; this.lock = 0; }
  layout() { const c = 4, r = 4, gap = 8, w = Math.min((this.W - 24 - gap * 3) / c, (this.H - 24 - gap * 3) / r * 0.8); const h = w * 1.2; return { c, r, w, h, gap, ox: (this.W - (w * c + gap * 3)) / 2, oy: (this.H - (h * r + gap * 3)) / 2 }; }
  down(x, y) {
    if (this.lock > 0) return; const L = this.layout();
    const cx = Math.floor((x - L.ox) / (L.w + L.gap)), cy = Math.floor((y - L.oy) / (L.h + L.gap)); if (cx < 0 || cy < 0 || cx >= 4 || cy >= 4) return;
    const card = this.deck[cy * 4 + cx]; if (card.up || card.done) return;
    card.up = true; card.flip = 0; this.open.push(card);
    if (this.open.length === 2) {
      const [a, b] = this.open;
      if (a.e === b.e) { a.done = b.done = true; this.add(5); this.pop(x, y, '+5', '#ffe27a'); this.open = []; if (this.deck.every(d => d.done)) { this.add(10); this.pop(this.W / 2, this.H / 2, 'All pairs! +10', '#ffe27a'); this.lock = 0.9; setTimeout(() => this.on && this.deal(), 900); } }
      else { this.lock = 0.7; setTimeout(() => { a.up = b.up = false; this.open = []; }, 700); }
    }
  }
  step(dt) { this.lock = Math.max(0, this.lock - dt); for (const d of this.deck) d.flip = Math.min(1, (d.flip ?? 1) + dt * 6); }
  draw() {
    const g = this.g; this.bg(); const L = this.layout();
    this.deck.forEach((d, i) => {
      const x = L.ox + (i % 4) * (L.w + L.gap), y = L.oy + Math.floor(i / 4) * (L.h + L.gap), sx = Math.abs(Math.cos((1 - (d.flip ?? 1)) * Math.PI / 2));
      g.save(); g.translate(x + L.w / 2, y + L.h / 2); g.scale(sx || 0.05, 1);
      g.fillStyle = d.done ? 'rgba(255,255,255,.35)' : d.up ? '#fffdf8' : this.skin.wall; g.beginPath(); g.roundRect(-L.w / 2, -L.h / 2, L.w, L.h, 12); g.fill();
      if (d.up || d.done) this.emoji(d.e, 0, 2, L.w * 0.55); else { g.globalAlpha = 0.5; this.emoji('✿', 0, 2, L.w * 0.4); g.globalAlpha = 1; }
      g.restore();
    });
    this.drawPops();
  }
}

class Catch extends Game {
  init() { this.x = this.W / 2; this.items = []; this.next = 0.4; this.combo = 0; }
  move(x) { this.x = Math.max(30, Math.min(this.W - 30, x)); }
  down(x) { this.move(x); }
  key(k) { if (k === 'ArrowLeft') { this.x = Math.max(30, this.x - 40); return true; } if (k === 'ArrowRight') { this.x = Math.min(this.W - 30, this.x + 40); return true; } }
  step(dt) {
    this.next -= dt;
    if (this.next <= 0) { const bad = this.rng() < 0.22; const pool = bad ? this.skin.bad : this.skin.good; this.items.push({ x: 24 + this.rng() * (this.W - 48), y: -20, v: 120 + this.rng() * 90 + this.t * 3, e: pool[Math.floor(this.rng() * pool.length)], bad }); this.next = Math.max(0.28, 0.7 - this.t * 0.01); }
    const by = this.H - 50;
    for (const it of this.items) {
      it.y += it.v * dt;
      if (!it.gone && it.y > by - 20 && it.y < by + 14 && Math.abs(it.x - this.x) < 38) {
        it.gone = true;
        if (it.bad) { this.combo = 0; this.add(-5); this.pop(it.x, by - 30, '-5', '#ffb3b3'); buzz('medium', 50); }
        else { this.combo++; const n = this.combo >= 5 ? 2 : 1; this.add(n * 2); this.pop(it.x, by - 30, `+${n * 2}`, '#ffe27a'); }
      }
      if (!it.gone && it.y > this.H + 20 && !it.bad) this.combo = 0;
    }
    this.items = this.items.filter(it => !it.gone && it.y < this.H + 40);
  }
  draw() {
    this.bg(); for (const it of this.items) this.emoji(it.e, it.x, it.y, 30);
    this.emoji('🧺', this.x, this.H - 44, 50);
    if (this.combo >= 5) this.text(`Combo x2`, this.x, this.H - 86, 13, '#ffe27a');
    this.drawPops();
  }
}

class Fish extends Game {
  init() { this.pos = 0; this.dir = 1; this.zone = 0.5; this.zw = 0.24; this.cool = 0; this.fishE = ['🐟', '🐠', '🐡', '🦐', '🦑']; this.cur = this.fishE[0]; this.speed = 0.9; }
  down() {
    if (this.cool > 0) return;
    if (Math.abs(this.pos - this.zone) < this.zw / 2) { this.add(1); this.pop(this.W / 2, this.H * 0.35, `Caught ${this.cur}!`, '#ffe27a'); buzz('medium', 30); this.zw = Math.max(0.1, this.zw - 0.012); this.speed = Math.min(2.2, this.speed + 0.07); this.zone = 0.15 + this.rng() * 0.7; this.cur = this.fishE[Math.floor(this.rng() * this.fishE.length)]; this.cool = 0.35; }
    else { this.pop(this.W / 2, this.H * 0.35, 'It got away', '#cfe8ff'); this.cool = 0.9; }
  }
  key(k) { if (k === ' ') { this.down(); return true; } }
  step(dt) { this.cool = Math.max(0, this.cool - dt); this.pos += this.dir * dt * this.speed; if (this.pos > 1) { this.pos = 1; this.dir = -1; } if (this.pos < 0) { this.pos = 0; this.dir = 1; } }
  draw() {
    const g = this.g; this.bg();
    for (let i = 0; i < 8; i++) { g.globalAlpha = 0.25; this.emoji('🫧', (i * 61) % this.W, this.H - ((this.t * 40 + i * 90) % this.H), 18); } g.globalAlpha = 1;
    this.emoji(this.cur, this.W / 2 + Math.sin(this.t * 2) * 30, this.H * 0.55, 54);
    const bx = 30, bw = this.W - 60, by = this.H - 90;
    g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.roundRect(bx, by, bw, 26, 13); g.fill();
    g.fillStyle = 'rgba(127,255,190,.75)'; g.beginPath(); g.roundRect(bx + (this.zone - this.zw / 2) * bw, by, this.zw * bw, 26, 13); g.fill();
    this.emoji('🪝', bx + this.pos * bw, by + 13, 30);
    this.text('Tap!', this.W / 2, by + 56, 14, 'rgba(255,255,255,.7)');
    this.drawPops();
  }
}

// Wires: turn tiles until every one is connected to the power.
class Wire extends Game {
  init() { this.n = 4; this.newBoard(); }
  newBoard() {
    const n = this.n; this.tiles = Array.from({ length: n * n }, () => 0); // bitmask: 1 up 2 right 4 down 8 left
    const seen = new Set([0]), st = [0], D = [[0, -1, 1, 4], [1, 0, 2, 8], [0, 1, 4, 1], [-1, 0, 8, 2]];
    while (st.length) {
      const i = st[st.length - 1], x = i % n, y = Math.floor(i / n);
      const opts = D.filter(([dx, dy]) => { const nx = x + dx, ny = y + dy; return nx >= 0 && ny >= 0 && nx < n && ny < n && !seen.has(ny * n + nx); });
      if (!opts.length) { st.pop(); continue; }
      const [dx, dy, a, b] = opts[Math.floor(this.rng() * opts.length)], j = (y + dy) * n + x + dx;
      this.tiles[i] |= a; this.tiles[j] |= b; seen.add(j); st.push(j);
    }
    const rot = m => ((m << 1) | (m >> 3)) & 15;
    this.tiles = this.tiles.map(m => { let r = Math.floor(this.rng() * 4); while (r--) m = rot(m); return m; });
    this.rot = rot; this.spin = this.tiles.map(() => 0);
    this.lit();
  }
  lit() {
    const n = this.n, on = new Set([0]), st = [0], D = [[0, -1, 1, 4], [1, 0, 2, 8], [0, 1, 4, 1], [-1, 0, 8, 2]];
    while (st.length) { const i = st.pop(), x = i % n, y = Math.floor(i / n); for (const [dx, dy, a, b] of D) { const nx = x + dx, ny = y + dy, j = ny * n + nx; if (nx < 0 || ny < 0 || nx >= n || ny >= n || on.has(j)) continue; if ((this.tiles[i] & a) && (this.tiles[j] & b)) { on.add(j); st.push(j); } } }
    this.on_ = on; return on.size === n * n;
  }
  layout() { const s = Math.min(this.W - 30, this.H - 60) / this.n; return { s, ox: (this.W - s * this.n) / 2, oy: (this.H - s * this.n) / 2 }; }
  down(x, y) {
    if (this.wait) return; const L = this.layout(), cx = Math.floor((x - L.ox) / L.s), cy = Math.floor((y - L.oy) / L.s);
    if (cx < 0 || cy < 0 || cx >= this.n || cy >= this.n) return;
    const i = cy * this.n + cx; this.tiles[i] = this.rot(this.tiles[i]); this.spin[i] = -Math.PI / 2;
    if (this.lit()) { this.add(1); this.pop(this.W / 2, L.oy - 14, 'Powered up! ⚡', '#7af5ff'); buzz('medium', 40); this.wait = true; setTimeout(() => { if (!this.on) return; this.wait = false; if (this.score % 2 === 0 && this.n < 6) this.n++; this.newBoard(); }, 700); }
  }
  step(dt) { this.spin = this.spin.map(s => s * Math.pow(0.0001, dt)); }
  draw() {
    const g = this.g; this.bg(); const L = this.layout(), n = this.n;
    for (let i = 0; i < n * n; i++) {
      const x = L.ox + (i % n) * L.s, y = L.oy + Math.floor(i / n) * L.s, on = this.on_.has(i), m = this.tiles[i];
      g.fillStyle = 'rgba(255,255,255,.06)'; g.beginPath(); g.roundRect(x + 3, y + 3, L.s - 6, L.s - 6, 10); g.fill();
      g.save(); g.translate(x + L.s / 2, y + L.s / 2); g.rotate(this.spin[i]);
      g.strokeStyle = on ? '#7af5ff' : '#5a5680'; g.lineWidth = L.s * 0.14; g.lineCap = 'round'; if (on) { g.shadowColor = '#7af5ff'; g.shadowBlur = 14; }
      g.beginPath(); for (const [bit, dx, dy] of [[1, 0, -1], [2, 1, 0], [4, 0, 1], [8, -1, 0]]) if (m & bit) { g.moveTo(0, 0); g.lineTo(dx * L.s / 2, dy * L.s / 2); } g.stroke();
      g.shadowBlur = 0; g.fillStyle = on ? '#e9fcff' : '#5a5680'; g.beginPath(); g.arc(0, 0, L.s * 0.1, 0, Math.PI * 2); g.fill(); g.restore();
    }
    this.emoji('🔋', L.ox + L.s / 2, L.oy - 16, 22);
    this.drawPops();
  }
}

class Rhythm extends Game {
  init() { this.bpm = 100; this.notes = []; const beat = 60 / this.bpm; for (let t = 1.5; t < 45; t += beat / 2) if (this.rng() < 0.55) this.notes.push({ t, lane: Math.floor(this.rng() * 3), hit: false }); this.combo = 0; }
  hitLane(l) {
    const n = this.notes.find(n => !n.hit && n.lane === l && Math.abs(n.t - this.t) < 0.16);
    if (n) { n.hit = true; const good = Math.abs(n.t - this.t) < 0.07; this.combo++; const pts = (good ? 10 : 5) * (this.combo >= 8 ? 2 : 1); this.add(pts); this.pop(this.lx(l), this.H - 120, good ? 'Perfect' : 'Good', good ? '#ffe27a' : '#fff'); }
    else { this.combo = 0; }
    this.flash = { l, t: 0.15 };
  }
  lx(l) { return this.W * (0.25 + l * 0.25); }
  down(x) { this.hitLane(Math.max(0, Math.min(2, Math.floor((x / this.W - 0.125) / 0.25)))); }
  key(k) { const l = { a: 0, s: 1, d: 2, ArrowLeft: 0, ArrowDown: 1, ArrowRight: 2, j: 0, k: 1, l: 2 }[k]; if (l != null) { this.hitLane(l); return true; } }
  step(dt) { if (this.flash) { this.flash.t -= dt; if (this.flash.t <= 0) this.flash = null; } for (const n of this.notes) if (!n.hit && !n.miss && this.t - n.t > 0.2) { n.miss = true; this.combo = 0; } }
  draw() {
    const g = this.g; this.bg(); const lineY = this.H - 90, speed = 260, icons = ['🎵', '🥁', '🎤'];
    for (let l = 0; l < 3; l++) { g.fillStyle = this.flash?.l === l ? 'rgba(255,255,255,.18)' : 'rgba(255,255,255,.06)'; g.fillRect(this.lx(l) - this.W * 0.11, 0, this.W * 0.22, this.H); }
    g.fillStyle = '#ffd34d'; g.fillRect(this.W * 0.12, lineY - 2, this.W * 0.76, 4);
    for (const n of this.notes) { if (n.hit) continue; const y = lineY - (n.t - this.t) * speed; if (y < -30 || y > this.H + 30) continue; g.globalAlpha = n.miss ? 0.3 : 1; this.emoji(icons[n.lane], this.lx(n.lane), y, 34); } g.globalAlpha = 1;
    for (let l = 0; l < 3; l++) { g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 2; g.beginPath(); g.arc(this.lx(l), lineY, 26, 0, Math.PI * 2); g.stroke(); }
    if (this.combo >= 8) this.text(`Combo x2`, this.W / 2, 40, 15, '#ffd34d');
    this.drawPops();
  }
}

class Reps extends Game {
  init() { this.fill = 0; this.lastRep = 0; this.lift = 0; this.streak = 0; }
  down() {
    if (this.fill >= 0.85) {
      const gap = this.t - this.lastRep; const steady = this.lastRep && gap > 0.6 && gap < 1.6; this.lastRep = this.t; this.streak = steady ? this.streak + 1 : 0;
      const pts = 5 + Math.min(10, this.streak * 2); this.add(pts); this.pop(this.W / 2, this.H * 0.3, steady ? `Steady +${pts}` : `+${pts}`, '#ffe27a'); this.fill = 0; this.lift = 1; buzz('medium', 25);
    } else { this.fill = Math.max(0, this.fill - 0.25); this.streak = 0; }
  }
  key(k) { if (k === ' ') { this.down(); return true; } }
  step(dt) { this.fill = Math.min(1, this.fill + dt * 1.25); this.lift = Math.max(0, this.lift - dt * 2.5); }
  draw() {
    const g = this.g; this.bg(); const cy = this.H * 0.55 - this.lift * 60;
    g.fillStyle = '#2e383f'; g.fillRect(this.W * 0.2, cy - 4, this.W * 0.6, 8);
    for (const x of [0.2, 0.8]) { g.fillStyle = '#c0392b'; g.beginPath(); g.roundRect(this.W * x - 12, cy - 34, 24, 68, 6); g.fill(); }
    this.emoji(this.lift > 0 ? '😤' : '🙂', this.W / 2, this.H * 0.55 + 40, 46);
    const bx = 40, bw = this.W - 80, by = this.H - 80;
    g.fillStyle = 'rgba(0,0,0,.15)'; g.beginPath(); g.roundRect(bx, by, bw, 18, 9); g.fill();
    g.fillStyle = this.fill >= 0.85 ? '#2bb673' : '#ffcf3a'; g.beginPath(); g.roundRect(bx, by, bw * this.fill, 18, 9); g.fill();
    this.text(this.fill >= 0.85 ? 'Lift!' : 'Wait for it…', this.W / 2, by - 18, 14, '#2b2420');
    if (this.streak > 1) this.text(`Steady streak ${this.streak}`, this.W / 2, 40, 14, '#2b2420');
    this.drawPops();
  }
}

// Four in a row runs on the server, so this only draws the board and sends moves.
class Four {
  constructor(cv, { me, onMove }) {
    this.cv = cv; this.g = cv.getContext('2d'); this.me = me; this.onMove = onMove; this.on = true;
    const dpr = Math.min(2, devicePixelRatio || 1), r = cv.getBoundingClientRect(); this.W = r.width; this.H = r.height; cv.width = this.W * dpr; cv.height = this.H * dpr; this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.h = e => { const b = cv.getBoundingClientRect(), L = this.layout(); const c = Math.floor((e.clientX - b.left - L.ox) / L.s); if (c >= 0 && c < 7) this.onMove(c); };
    cv.addEventListener('pointerdown', this.h);
  }
  layout() { const s = Math.min((this.W - 20) / 7, (this.H - 60) / 6); return { s, ox: (this.W - s * 7) / 2, oy: (this.H - s * 6) / 2 + 10 }; }
  set(game) { this.game = game; this.draw(); }
  stop() { this.on = false; this.cv.removeEventListener('pointerdown', this.h); }
  draw() {
    const g = this.g, L = this.layout(), gm = this.game; if (!gm) return;
    g.clearRect(0, 0, this.W, this.H); g.fillStyle = '#3a5fb0'; g.beginPath(); g.roundRect(L.ox - 6, L.oy - 6, L.s * 7 + 12, L.s * 6 + 12, 18); g.fill();
    for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) {
      const v = gm.board[r * 7 + c]; g.fillStyle = v === 0 ? '#e9eef8' : v === 1 ? '#ff5f6d' : '#ffcf3a';
      g.beginPath(); g.arc(L.ox + (c + 0.5) * L.s, L.oy + (r + 0.5) * L.s, L.s * 0.4, 0, Math.PI * 2); g.fill();
      if (gm.win?.includes(r * 7 + c)) { g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); }
    }
  }
}

export function startGame(kind, cv, opts) {
  const C = { flap: Flap, maze: Maze, memory: Memory, catch: Catch, fish: Fish, wire: Wire, rhythm: Rhythm, reps: Reps, four: Four }[kind];
  return C ? new C(cv, opts) : null;
}

// Server side: four in a row rules.
export function dropFour(board, col, who) {
  for (let r = 5; r >= 0; r--) if (!board[r * 7 + col]) { board[r * 7 + col] = who; return r * 7 + col; }
  return -1;
}
export function fourWinner(board) {
  const D = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) {
    const v = board[r * 7 + c]; if (!v) continue;
    for (const [dr, dc] of D) { const cells = [0, 1, 2, 3].map(k => [r + dr * k, c + dc * k]); if (cells.every(([rr, cc]) => rr >= 0 && rr < 6 && cc >= 0 && cc < 7 && board[rr * 7 + cc] === v)) return { who: v, cells: cells.map(([rr, cc]) => rr * 7 + cc) }; }
  }
  return board.every(Boolean) ? { who: 0, cells: [] } : null;
}
