// The 3D garden: a small floating world per theme, plants that grow with
// focus time, landmarks that unlock, and avatars that wander and tend it.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { LANDMARKS } from './room.js';
import { LOOT_BY_ID } from './loot.js';
import { NEW_THEMES, NEW_PALETTES, decorateNew, buildPlantNew, buildLandmarkNew, LANDMARK_LABELS, buildKeepsake, GOLDEN } from './themes.js';
export const landmarkLabel = (theme, l) => LANDMARK_LABELS[theme]?.[l.id] || l.label;

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, t) => a + (b - a) * t;
// how each body type is shaped: width, height, depth
const BODY_SCALE = { round: [1.08, 1, 1.08], tall: [1, 1.25, 1], tiny: [0.85, 0.8, 0.85], chonky: [1.3, 0.92, 1.25], bear: [1.12, 1, 1.1], kitty: [1, 1.04, 1], bunbun: [0.98, 0.96, 0.98], dino: [1.1, 1.05, 1.15], dragon: [1.12, 1.04, 1.12], sprout: [0.92, 0.9, 0.92] };

export const THEME_INFO = {
  meadow: { label: 'Blossom Meadow', sky: ['#ffd7b0', '#f7a8a0', '#8fb8de'], ground: '#9cc57a', dirt: '#b98b5e', rock: '#9b8a7a', fog: '#f6c6b0', sun: '#fff1d6', hemi: ['#ffe9d0', '#7a9a6a'], particle: 'fireflies', night: false },
  frost: { label: 'Frost Hollow', sky: ['#2b3560', '#4a3f74', '#0f1430'], ground: '#eef3f7', dirt: '#9aa7b5', rock: '#7d8796', fog: '#3a3d68', sun: '#c8d6ff', hemi: ['#b9c6ff', '#4d4a6e'], particle: 'snow', night: true },
  dunes: { label: 'Dune Moon', sky: ['#f4b98a', '#d9776a', '#5b4a8a'], ground: '#e2a66f', dirt: '#b9774d', rock: '#a8644a', fog: '#e9a985', sun: '#ffe2c0', hemi: ['#ffd9b8', '#8a4f45'], particle: 'dust', night: false },
  ...NEW_THEMES,
  tide: { label: 'Tide Atoll', sky: ['#bff0ea', '#7fd1d8', '#3f86c6'], ground: '#f1dfb0', dirt: '#cbb27c', rock: '#a9a39a', fog: '#a6e1e0', sun: '#fffbea', hemi: ['#e8fffb', '#5d9fa0'], particle: 'bubbles', night: false },
};

const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, flatShading: true, ...extra });
const MATS = {};
const M = (color, extra) => { const k = color + JSON.stringify(extra || {}); return (MATS[k] ||= mat(color, extra)); };

function shade(hex, amt) {
  const c = new THREE.Color(hex);
  const hsl = {}; c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + amt)));
  return '#' + c.getHexString();
}

// --------------------------------------------------------------- avatars
const HEAD = new THREE.SphereGeometry(0.42, 18, 14);
const BODY = new THREE.CapsuleGeometry(0.36, 0.42, 6, 14);
const EYE = new THREE.SphereGeometry(0.055, 8, 6);
const ARM = new THREE.SphereGeometry(0.12, 10, 8);
const FOOT = new THREE.SphereGeometry(0.14, 10, 8);


// ---- collectibles: auras that circle you and trails you leave behind ----
const FX_TEX = {};
function fxTexture(kind) {
  if (FX_TEX[kind]) return FX_TEX[kind];
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  if (kind === 'dot') { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  else if (kind === 'star') { g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 7 : 30, a = i * Math.PI / 4 - Math.PI / 2; g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } g.closePath(); g.shadowColor = '#fff'; g.shadowBlur = 8; g.fill(); }
  else if (kind === 'bubble') { g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 4; g.beginPath(); g.arc(32, 32, 24, 0, TAU); g.stroke(); g.fillStyle = 'rgba(255,255,255,.25)'; g.fill(); g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(22, 22, 6, 0, TAU); g.fill(); }
  else if (kind === 'flame') { const gr = g.createRadialGradient(32, 40, 2, 32, 36, 28); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(32, 2); g.quadraticCurveTo(58, 36, 32, 62); g.quadraticCurveTo(6, 36, 32, 2); g.fill(); }
  else { g.font = '48px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(kind, 32, 36); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (FX_TEX[kind] = t);
}
const fxTexFor = look => look.fx === 'emoji' ? look.e : look.fx === 'stars' || look.fx === 'sparks' ? 'star' : look.fx === 'bubbles' ? 'bubble' : look.fx === 'flames' ? 'flame' : 'dot';
const fxSprite = (look, i, size) => {
  const emoji = look.fx === 'emoji';
  const m = new THREE.SpriteMaterial({ map: fxTexture(fxTexFor(look)), color: emoji ? '#ffffff' : look.c[i % look.c.length], transparent: true, depthWrite: false, blending: look.fx === 'glow' ? THREE.AdditiveBlending : THREE.NormalBlending });
  const sp = new THREE.Sprite(m); sp.scale.setScalar(size); return sp;
};
function buildAura(id, top) {
  const item = LOOT_BY_ID[id]; if (!item) return null;
  const look = item.look, g = new THREE.Group(), parts = [];
  // a soft pool of light on the ground under you
  const pool = new THREE.Mesh(new THREE.CircleGeometry(0.85, 32), new THREE.MeshBasicMaterial({ map: fxTexture('dot'), color: look.c[0], transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  pool.rotation.x = -Math.PI / 2; pool.position.y = 0.04; g.add(pool);
  const halo = fxSprite({ ...look, fx: 'glow' }, 0, 2.2); halo.material.opacity = 0.28; halo.position.y = top * 0.55; g.add(halo);
  if (look.fx === 'rings') for (let i = 0; i < 2; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.62 + i * 0.12, 0.02, 6, 48), new THREE.MeshBasicMaterial({ color: look.c[i % look.c.length], transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })); r.position.y = top * (0.45 + i * 0.25); r.rotation.x = Math.PI / 2; g.add(r); parts.push({ o: r, ring: i }); }
  else if (look.fx !== 'glow') {
    const n = look.fx === 'emoji' ? 5 : look.fx === 'flames' ? 9 : 7;
    for (let i = 0; i < n; i++) { const sp = fxSprite(look, i, look.fx === 'emoji' ? 0.26 : look.fx === 'flames' ? 0.32 : 0.2); g.add(sp); parts.push({ o: sp, a: i / n * TAU, h: 0.25 + (i % 3) * 0.3, ph: Math.random() * TAU }); }
  }
  const rainbow = look.fx === 'rainbow', flames = look.fx === 'flames';
  g.userData.update = t => {
    pool.material.opacity = 0.45 + Math.sin(t * 2) * 0.12; halo.material.opacity = 0.22 + Math.sin(t * 1.6) * 0.08;
    if (rainbow) { pool.material.color.setHSL((t * 0.15) % 1, 0.9, 0.65); halo.material.color.setHSL((t * 0.15 + 0.3) % 1, 0.9, 0.7); }
    for (const p of parts) {
      if (p.ring != null) { p.o.rotation.z = t * (p.ring ? -0.9 : 0.7); p.o.rotation.x = Math.PI / 2 + Math.sin(t + p.ring) * 0.25; continue; }
      const a = p.a + t * (flames ? 0.6 : 0.9);
      const y = flames ? ((t * 0.5 + p.ph / TAU) % 1) : 0;
      p.o.position.set(Math.cos(a) * 0.7, top * (flames ? 0.05 + y * 0.9 : p.h + 0.1) + Math.sin(t * 2 + p.ph) * 0.08, Math.sin(a) * 0.7);
      if (flames) { p.o.material.opacity = Math.sin(y * Math.PI); p.o.scale.setScalar(0.34 * (1 - y * 0.5)); }
      if (rainbow) p.o.material.color.setHSL((t * 0.2 + p.a / TAU) % 1, 0.95, 0.65);
    }
  };
  return g;
}

class Avatar {
  constructor(id, cfg, world) {
    this.id = id; this.world = world;
    this.group = new THREE.Group();
    this.inner = new THREE.Group();
    this.group.add(this.inner);
    this.pos = new THREE.Vector2(0, 0);
    this.target = new THREE.Vector2(0, 0);
    this.heading = 0; this.walkT = 0; this.emote = null; this.emoteT = 0;
    this.task = null; this.taskT = 0;
    this.build(cfg);
    const sh = new THREE.Mesh(new THREE.CircleGeometry(0.45, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false }));
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02;
    this.group.add(sh);
  }

  build(cfg) {
    this.cfg = cfg;
    this.inner.clear(); this.tail = null;
    const body = new THREE.Mesh(BODY, M(cfg.color));
    const sc = BODY_SCALE[cfg.shape] || BODY_SCALE.round;
    body.scale.set(...sc); body.position.y = 0.62 * sc[1]; body.castShadow = true;
    const head = new THREE.Mesh(HEAD, M(cfg.color));
    head.position.y = 1.28 * sc[1] + 0.05; head.castShadow = true;
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10), M(shade(cfg.color, 0.12)));
    belly.scale.set(1, 1.1, 0.5); belly.position.set(0, 0.6 * sc[1], 0.27 * sc[0]);
    this.inner.add(body, head, belly);
    const face = new THREE.Group(); face.position.copy(head.position);
    const eyeMat = M('#2a211c');
    const mkEye = x => {
      if (cfg.face === 'sleepy' || (cfg.face === 'wink' && x > 0)) {
        const e = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.016, 6, 10, Math.PI), eyeMat);
        e.position.set(x, 0.05, 0.39); e.rotation.z = Math.PI; return e;
      }
      const e = new THREE.Mesh(EYE, eyeMat); e.scale.set(1, 1.3, 0.6); e.position.set(x, 0.05, 0.39); return e;
    };
    face.add(mkEye(-0.14), mkEye(0.14));
    const cheekM = M('#ff8f8f', { transparent: true, opacity: 0.55 });
    for (const x of [-0.24, 0.24]) { const c = new THREE.Mesh(new THREE.CircleGeometry(0.06, 12), cheekM); c.position.set(x, -0.06, 0.37); c.rotation.y = x > 0 ? 0.5 : -0.5; face.add(c); }
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.014, 6, 10, Math.PI), eyeMat);
    mouth.position.set(0, -0.08, 0.4); mouth.rotation.z = Math.PI; face.add(mouth);
    if (cfg.face === 'cat') { for (const x of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.012), eyeMat); w.position.set(x * 0.3, -0.04, 0.33); w.rotation.z = x * 0.15; face.add(w); } }
    this.inner.add(face);
    this.armL = new THREE.Mesh(ARM, M(cfg.color)); this.armR = new THREE.Mesh(ARM, M(cfg.color));
    this.armL.position.set(-0.42 * sc[0], 0.7 * sc[1], 0.05); this.armR.position.set(0.42 * sc[0], 0.7 * sc[1], 0.05);
    this.footL = new THREE.Mesh(FOOT, M(cfg.accent)); this.footR = new THREE.Mesh(FOOT, M(cfg.accent));
    this.footL.position.set(-0.17, 0.1, 0.05); this.footR.position.set(0.17, 0.1, 0.05);
    this.footL.scale.set(1, 0.7, 1.3); this.footR.scale.set(1, 0.7, 1.3);
    this.inner.add(this.armL, this.armR, this.footL, this.footR);
    // body types with a little extra personality
    const kind = cfg.shape, bodyM = M(cfg.color), dark = M(shade(cfg.color, -0.12)), light = M(shade(cfg.color, 0.12));
    const hy = head.position.y;
    // a snout pushes the mouth forward, so the face reads as an animal at a glance
    const snout = (w, h, d, col, y = -0.1) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), col); m.scale.set(w, h, d); m.position.set(0, y, 0.33); face.add(m);
      mouth.position.set(0, y - 0.07 * h, 0.33 + 0.17 * d); return m;
    };
    const nose = (col, y, z, r = 0.055) => { const n = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), col); n.scale.set(1.3, 0.9, 0.8); n.position.set(0, y, z); face.add(n); return n; };
    this.wings = null;
    if (kind === 'bear') {
      // round fuzzy ears, a pale muzzle with a big button nose, and a stubby tail
      for (const x of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 12), bodyM); e.position.set(x * 0.31, hy + 0.3, -0.02); e.scale.z = 0.72; const inEar = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), dark); inEar.position.set(0, -0.01, 0.08); inEar.scale.z = 0.45; e.add(inEar); this.inner.add(e); }
      snout(1.2, 0.9, 0.8, M(shade(cfg.color, 0.3)), -0.1);
      nose(M('#3a2a22'), -0.04, 0.47, 0.06);
      const tl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), bodyM); tl.position.set(0, 0.42 * sc[1], -0.4 * sc[2]); this.inner.add(tl);
      belly.material = M(shade(cfg.color, 0.2)); belly.scale.set(1.15, 1.2, 0.55);
    }
    if (kind === 'kitty') {
      // pointy ears with pink insides, a tiny pink nose, whiskers and a curly tail
      for (const x of [-1, 1]) { const e = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 4), bodyM); e.position.set(x * 0.29, hy + 0.34, 0.02); e.rotation.set(0, Math.PI / 4, -x * 0.42); const inE = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 4), M('#ffb6c8')); inE.position.set(0, -0.03, 0.04); e.add(inE); this.inner.add(e); }
      const n = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.04, 3), M('#ff8fa8')); n.rotation.x = Math.PI / 2; n.rotation.z = Math.PI; n.position.set(0, -0.03, 0.42); face.add(n);
      for (const x of [-1, 1]) for (const k of [-1, 0, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.01, 0.01), eyeMat); w.position.set(x * 0.3, -0.05 + k * 0.035, 0.33); w.rotation.z = x * k * 0.18; face.add(w); }
      const tail = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.055, 8, 18, Math.PI * 1.3), bodyM); tail.position.set(0.12, 0.5 * sc[1], -0.42 * sc[2]); tail.rotation.set(0, Math.PI / 2, 0.6); tail.userData.y0 = Math.PI / 2; this.inner.add(tail); this.tail = tail;
    }
    if (kind === 'bunbun') {
      // tall floppy-tipped ears, buck teeth, a pink nose and a cotton tail
      for (const x of [-1, 1]) { const e = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.4, 4, 10), bodyM); e.position.set(x * 0.15, hy + 0.55, -0.02); e.rotation.z = -x * 0.15; const inEar = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.3, 4, 8), M('#ffc4d4')); inEar.position.z = 0.05; e.add(inEar); if (x > 0) { e.rotation.x = -0.15; e.rotation.z = -0.5; e.position.x += 0.06; } this.inner.add(e); }
      nose(M('#ff8fa8'), -0.04, 0.42, 0.04);
      for (const x of [-1, 1]) { const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.06, 0.02), M('#ffffff')); tooth.position.set(x * 0.025, -0.15, 0.39); face.add(tooth); }
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), M('#fff7f0')); puff.position.set(0, 0.36 * sc[1], -0.42 * sc[2]); this.inner.add(puff);
    }
    if (kind === 'dino') {
      // a long friendly snout, a row of back plates and a thick tail
      snout(1.05, 0.8, 1.15, light, -0.07);
      for (const x of [-1, 1]) { const ns = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), eyeMat); ns.position.set(x * 0.05, -0.02, 0.53); face.add(ns); }
      for (let i = 0; i < 6; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.2, 4), M(cfg.accent)); sp.position.set(0, hy + 0.36 - i * 0.24 * sc[1], -0.2 - Math.min(i, 3) * 0.08); sp.rotation.x = -0.6 - i * 0.18; this.inner.add(sp); }
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.75, 10), bodyM); tail.position.set(0, 0.32, -0.6 * sc[2]); tail.rotation.x = -1.25; this.inner.add(tail); this.tail = tail;
      belly.material = light; belly.scale.set(1.1, 1.25, 0.55);
    }
    if (kind === 'dragon') {
      // curly horns, a snout with nostrils, little flappy wings, back spikes and a spade tail
      const horn = M('#ffd36b');
      for (const x of [-1, 1]) { const h = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.38, 8), horn); h.position.set(x * 0.24, hy + 0.36, -0.06); h.rotation.set(-0.35, 0, -x * 0.5); this.inner.add(h); }
      for (const x of [-1, 1]) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 4), M(cfg.accent)); f.position.set(x * 0.4, hy + 0.02, 0); f.rotation.z = -x * 1.4; this.inner.add(f); }
      snout(0.85, 0.62, 1.05, light, -0.09);
      for (const x of [-1, 1]) { const ns = new THREE.Mesh(new THREE.SphereGeometry(0.017, 6, 5), eyeMat); ns.position.set(x * 0.045, -0.05, 0.5); face.add(ns); }
      const wingShape = new THREE.Shape(); wingShape.moveTo(0, 0); wingShape.lineTo(0.55, 0.35); wingShape.lineTo(0.48, 0.05); wingShape.lineTo(0.42, -0.08); wingShape.lineTo(0.3, -0.02); wingShape.lineTo(0.2, -0.12); wingShape.lineTo(0, -0.05);
      const wingGeo = new THREE.ShapeGeometry(wingShape), wingM = M(cfg.accent, { side: THREE.DoubleSide });
      this.wings = [-1, 1].map(x => { const piv = new THREE.Group(); piv.position.set(x * 0.18, 0.85 * sc[1], -0.3 * sc[2]); const w = new THREE.Mesh(wingGeo, wingM); w.scale.set(x, 1, 1); w.rotation.y = x * 0.35; piv.add(w); piv.userData.x = x; this.inner.add(piv); return piv; });
      for (let i = 0; i < 4; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.15, 4), M(cfg.accent)); sp.position.set(0, hy + 0.1 - i * 0.22 * sc[1], -0.38 - (i ? 0.04 : 0)); sp.rotation.x = -0.9 - i * 0.12; this.inner.add(sp); }
      const tail = new THREE.Group(); tail.position.set(0, 0.3, -0.5 * sc[2]); tail.rotation.x = -1.3;
      const tb = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.7, 10), bodyM); tb.position.y = 0.3; tail.add(tb);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.18, 4), M(cfg.accent)); tip.position.y = 0.68; tip.rotation.z = Math.PI / 4; tip.scale.z = 0.35; tail.add(tip);
      this.inner.add(tail); this.tail = tail;
      belly.material = light; belly.scale.set(1.05, 1.25, 0.55);
      for (let i = 0; i < 3; i++) { const plate = new THREE.Mesh(new THREE.BoxGeometry(0.26 - i * 0.03, 0.018, 0.02), M(shade(cfg.color, 0.25))); plate.position.set(0, 0.48 * sc[1] + i * 0.13, 0.4 * sc[0]); belly.parent === this.inner && this.inner.add(plate); }
    }
    if (kind === 'sprout') { const st = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.25, 5), M('#5a9442')); st.position.y = hy + 0.48; this.inner.add(st); for (const x of [-1, 1]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 6), M('#7fc45a')); l.scale.set(1.4, 0.25, 0.7); l.position.set(x * 0.1, hy + 0.6, 0); l.rotation.z = x * 0.4; this.inner.add(l); } }
    const extra = buildExtra(cfg.extra, cfg.accent, sc);
    if (extra) this.inner.add(extra);
    const hat = buildHat(cfg.hat, cfg.accent, cfg.color);
    if (hat) { hat.position.y = head.position.y + 0.3; this.inner.add(hat); }
    this.can = buildCan(); this.can.position.set(0.55, 0.75, 0.25); this.can.visible = false; this.inner.add(this.can);
    // little props for the music and gym worlds' focus animations
    this.bells = [-1, 1].map(x => { const d = buildDumbbell(); d.position.set(x * 0.46 * sc[0], 0.7 * sc[1], 0.12); d.visible = false; this.inner.add(d); return d; });
    this.mic = buildMic(); this.mic.position.set(0.42 * sc[0], 0.95 * sc[1], 0.2); this.mic.visible = false; this.inner.add(this.mic);
    this.armY = 0.7 * sc[1];
    this.headY = head.position.y + 0.9;
    this.hat = hat;
    if (this.pet) this.world.scene?.remove(this.pet);
    this.pet = cfg.pet && cfg.pet !== 'none' ? buildPet(cfg.pet) : null;
    if (this.pet) { this.pet.position.set(this.pos.x + 0.8, 0, this.pos.y); this.world.scene?.add(this.pet); this.petT = Math.random() * 10; }
    if (this.aura) this.group.remove(this.aura);
    this.aura = cfg.aura && cfg.aura !== 'none' ? buildAura(cfg.aura, head.position.y + 0.5) : null;
    if (this.aura) this.group.add(this.aura);
    this.trailLook = LOOT_BY_ID[cfg.trail]?.look || null; this.trailT = 0; this.trailN = 0;
  }

  remove() { this.world.scene?.remove(this.group); if (this.pet) this.world.scene?.remove(this.pet); for (const p of this.trailBits || []) this.world.scene?.remove(p.o); this.trailBits = []; }

  // drop a few sparkles behind you while you walk; fade and drift up
  updateTrail(dt, t, moving) {
    const bits = this.trailBits ||= [];
    const look = this.trailLook, scene = this.world.scene;
    if (look && scene && (moving || this.alwaysTrail)) {
      this.trailT -= dt * (this.world.calm ? 0.5 : 1);
      if (this.trailT <= 0 && bits.length < 26) {
        this.trailT = look.fx === 'emoji' ? 0.16 : 0.07;
        const sp = fxSprite(look, this.trailN++, look.fx === 'emoji' ? 0.24 : look.fx === 'rainbow' ? 0.3 : 0.2);
        const idle = this.alwaysTrail && !moving, ang = idle ? rand(0, TAU) : this.heading + Math.PI, back = idle ? 0.55 : 0.25;
        sp.position.set(this.group.position.x + Math.sin(ang) * back + rand(-0.12, 0.12), this.group.position.y + rand(0.08, 0.35), this.group.position.z + Math.cos(ang) * back + rand(-0.12, 0.12));
        if (look.fx === 'rainbow') sp.material.color.setHSL((t * 0.4) % 1, 0.95, 0.62);
        scene.add(sp); bits.push({ o: sp, life: 1.2, v: rand(0.15, 0.45), s: sp.scale.x, drift: idle ? [Math.sin(ang) * 0.35, Math.cos(ang) * 0.35] : [0, 0] });
      }
    }
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i]; b.life -= dt;
      if (b.life <= 0) { scene?.remove(b.o); b.o.material.dispose(); bits.splice(i, 1); continue; }
      b.o.position.y += b.v * dt; b.o.position.x += b.drift[0] * dt; b.o.position.z += b.drift[1] * dt;
      b.o.material.opacity = Math.min(1, b.life / 0.6); b.o.scale.setScalar(b.s * (0.6 + b.life / 3));
    }
  }

  updatePet(dt, t, phase) {
    const p = this.pet; if (!p) return;
    this.petT += dt;
    // stay a little behind and to the side of the owner
    const side = new THREE.Vector3(Math.sin(this.heading + 2.3) * 0.9, 0, Math.cos(this.heading + 2.3) * 0.9);
    const want = new THREE.Vector3(this.group.position.x + side.x, 0, this.group.position.z + side.z);
    const d = want.clone().sub(p.position); d.y = 0;
    const dist = d.length();
    const body = p.userData.body;
    if (dist > 0.15) {
      p.position.add(d.multiplyScalar(Math.min(1, dt * (dist > 2 ? 4 : 2.2))));
      p.rotation.y = Math.atan2(want.x - p.position.x, want.z - p.position.z) || p.rotation.y;
      body.position.y = Math.abs(Math.sin(this.petT * 12)) * 0.12;
    } else {
      // idle: look at the owner, hop now and then, curl up while focusing
      const look = Math.atan2(this.group.position.x - p.position.x, this.group.position.z - p.position.z);
      p.rotation.y += Math.atan2(Math.sin(look - p.rotation.y), Math.cos(look - p.rotation.y)) * Math.min(1, dt * 3);
      const resting = phase === 'focus';
      body.position.y = resting ? 0 : Math.max(0, Math.sin(this.petT * 2.4)) ** 8 * 0.25;
      body.scale.y = resting ? 0.85 + Math.sin(t * 1.5) * 0.03 : 1;
    }
    if (p.userData.floaty) body.position.y += 0.15 + Math.sin(t * 2) * 0.1;
    if (p.userData.tail) p.userData.tail.rotation.y = Math.sin(t * 3) * 0.4;
  }

  play(emote) { this.emote = emote; this.emoteT = 0; }

  update(dt, t, phase) {
    if (this.tail) this.tail.rotation.y = (this.tail.userData.y0 ?? 0) + Math.sin(t * 3.2) * 0.25;
    if (this.aura) this.aura.userData.update(t);
    if (this.wings) for (const w of this.wings) w.rotation.y = w.userData.x * (0.2 + Math.sin(t * (this.target.distanceTo(this.pos) > 0.08 ? 14 : 4)) * 0.35);
    // auto-tending while the group focuses
    if (phase === 'focus' && this.world.plants.size && !this.manual) {
      if (!this.task || this.taskT <= 0) {
        const list = [...this.world.plants.values()];
        const p = list[Math.floor(Math.random() * list.length)];
        const ang = Math.random() * TAU;
        const th = this.world.themeName;
        this.task = th === 'beat' ? pickOf(['groove', 'groove', 'sing', 'nod']) : th === 'gym' ? pickOf(['lift', 'lift', 'jog', 'squat']) : Math.random() < 0.75 ? 'water' : 'rest';
        this.target.set(p.position.x + Math.cos(ang) * 0.9, p.position.z + Math.sin(ang) * 0.9);
        this.taskPlant = p; this.taskT = rand(9, 16);
      }
      this.taskT -= dt;
    }
    const d = this.target.clone().sub(this.pos);
    const dist = d.length();
    const moving = dist > 0.08;
    if (moving) {
      const step = Math.min(dist, dt * (this.manual ? 3.2 : 1.8));
      this.pos.add(d.normalize().multiplyScalar(step));
      const want = Math.atan2(d.x, d.y);
      let diff = want - this.heading; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.heading += diff * Math.min(1, dt * 10);
      this.walkT += dt * 9;
    } else if (this.task === 'water' && this.taskPlant && phase === 'focus') {
      const want = Math.atan2(this.taskPlant.position.x - this.pos.x, this.taskPlant.position.z - this.pos.y);
      this.heading += Math.atan2(Math.sin(want - this.heading), Math.cos(want - this.heading)) * Math.min(1, dt * 6);
    }
    // step around the big flower bed in the middle
    const rr = this.pos.length();
    if (rr < 1.9 && !this.alwaysTrail) { if (rr < 0.01) this.pos.set(1.9, 0); else this.pos.multiplyScalar(1.9 / rr); }
    this.group.position.set(this.pos.x, this.world.groundY(this.pos.x, this.pos.y), this.pos.y);
    this.group.rotation.y = this.heading;
    this.updateTrail(dt, t, moving);
    const inner = this.inner;
    inner.position.set(0, 0, 0); inner.rotation.set(0, 0, 0); inner.scale.set(1, 1, 1);
    this.armL.rotation.set(0, 0, 0); this.armR.rotation.set(0, 0, 0);
    const watering = !moving && this.task === 'water' && phase === 'focus';
    this.can.visible = watering || this.emote === 'water';
    const doing = !moving && phase === 'focus' && !this.emote ? this.task : '';
    this.bells.forEach(b => (b.visible = doing === 'lift'));
    this.mic.visible = doing === 'sing';
    this.armL.position.y = this.armR.position.y = this.armY;
    if (this.hat?.userData.float) this.hat.userData.float.position.y = 0.2 + Math.sin(t * 2) * 0.04;
    if (moving) {
      inner.position.y = Math.abs(Math.sin(this.walkT)) * 0.12;
      inner.rotation.z = Math.sin(this.walkT) * 0.06;
      this.footL.position.z = 0.05 + Math.sin(this.walkT) * 0.12;
      this.footR.position.z = 0.05 - Math.sin(this.walkT) * 0.12;
    } else {
      inner.scale.y = 1 + Math.sin(t * 2 + this.id.length) * 0.02; // breathing
      this.footL.position.z = this.footR.position.z = 0.05;
    }
    if (watering) {
      this.can.rotation.z = -0.5 + Math.sin(t * 3) * 0.15;
      inner.rotation.x = 0.12;
      if (Math.random() < dt * 8) this.world.droplet(this.group, this.heading);
    } else if (doing === 'groove') {
      const b = t * 7.3; inner.position.y = Math.abs(Math.sin(b)) * 0.14; inner.rotation.z = Math.sin(b / 2) * 0.14; inner.rotation.y = Math.sin(b / 4) * 0.4;
      this.armL.rotation.z = -0.8 + Math.sin(b) * 0.6; this.armR.rotation.z = 0.8 - Math.sin(b) * 0.6;
      if (Math.random() < dt * 0.8) this.world.burst(this.group.position, pickOf(['🎵', '🎶', '✨']), 1);
    } else if (doing === 'sing') {
      inner.rotation.x = -0.12 + Math.sin(t * 3.6) * 0.06; inner.position.y = Math.abs(Math.sin(t * 3.6)) * 0.05; this.armR.rotation.z = 0.9;
      this.armL.rotation.z = -0.4 - Math.abs(Math.sin(t * 1.8)) * 1.1;
      if (Math.random() < dt * 1.2) this.world.burst(this.group.position, pickOf(['🎤', '🎵', '🎶']), 1);
    } else if (doing === 'nod') {
      inner.rotation.x = Math.max(0, Math.sin(t * 7.3)) * 0.14;
      if (Math.random() < dt * 0.5) this.world.burst(this.group.position, '🎧', 1);
    } else if (doing === 'lift') {
      const k = (Math.sin(t * 2.6) + 1) / 2; // curl up and down
      this.armL.position.y = this.armR.position.y = this.armY + k * 0.38;
      this.bells.forEach(b => (b.position.y = this.armY + k * 0.38));
      inner.scale.y = 1 - k * 0.04;
      if (Math.random() < dt * 0.6) this.world.burst(this.group.position, pickOf(['💪', '💦']), 1);
    } else if (doing === 'jog') {
      const b = t * 11; inner.position.y = Math.abs(Math.sin(b)) * 0.16;
      this.footL.position.z = 0.05 + Math.sin(b) * 0.14; this.footR.position.z = 0.05 - Math.sin(b) * 0.14;
      this.armL.rotation.x = Math.sin(b) * 0.8; this.armR.rotation.x = -Math.sin(b) * 0.8;
      if (Math.random() < dt * 0.4) this.world.burst(this.group.position, '💦', 1);
    } else if (doing === 'squat') {
      const k = (Math.sin(t * 2.2) + 1) / 2; inner.position.y = -k * 0.28; inner.scale.y = 1 - k * 0.06;
      this.armL.rotation.x = this.armR.rotation.x = -k * 1.3;
      if (Math.random() < dt * 0.4) this.world.burst(this.group.position, '🔥', 1);
    } else if (!moving && this.task === 'rest' && phase === 'focus') {
      inner.rotation.x = -0.08; inner.position.y = -0.05;
      if (Math.random() < dt * 0.6) this.world.zzz(this);
    }
    if (this.emote) {
      this.emoteT += dt;
      const k = this.emoteT;
      if (this.emote === 'wave') this.armR.rotation.z = Math.sin(k * 14) * 0.6 + 1.2, this.armR.position.y += 0;
      if (this.emote === 'dance') { inner.rotation.y = k * 9; inner.position.y = Math.abs(Math.sin(k * 10)) * 0.25; }
      if (this.emote === 'cheer') { inner.position.y = Math.abs(Math.sin(k * 7)) * 0.7; this.armL.rotation.z = -1.4; this.armR.rotation.z = 1.4; }
      if (this.emote === 'sleep') { inner.rotation.x = -0.2; if (Math.random() < dt * 2) this.world.zzz(this); }
      if (this.emote === 'hug') { inner.scale.set(1 + Math.sin(k * 8) * 0.1, 1 - Math.sin(k * 8) * 0.1, 1); this.armL.rotation.z = -0.7; this.armR.rotation.z = 0.7; if (Math.random() < dt * 4) this.world.burst(this.group.position, '💛', 1); }
      if (this.emote === 'highfive') { this.armR.rotation.z = 2.4; inner.position.y = Math.abs(Math.sin(k * 6)) * 0.3; }
      if (this.emote === 'levelup') { inner.rotation.y = k * 6; inner.position.y = Math.sin(Math.min(k, 1) * Math.PI) * 0.8; if (Math.random() < dt * 12) this.world.burst(this.group.position, '✨', 1); }
      if (this.emote === 'water') { this.can.rotation.z = -0.6; if (Math.random() < dt * 8) this.world.droplet(this.group, this.heading); }
      if (k > (this.emote === 'sleep' ? 5 : 2.4)) this.emote = null;
    }
  }
}

function buildHat(kind, accent, color) {
  const g = new THREE.Group();
  if (kind === 'beanie') {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 10, 0, TAU, 0, Math.PI / 2), M(accent)); b.position.y = -0.12;
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), M('#fff6e8')); p.position.y = 0.3;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.07, 8, 20), M(shade(accent, 0.1))); rim.rotation.x = Math.PI / 2; rim.position.y = -0.1;
    g.add(b, p, rim);
  } else if (kind === 'leaf') {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.22, 6), M('#5b8a3a')); stem.position.y = 0;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), M('#7cc35a')); leaf.scale.set(1.4, 0.3, 0.7); leaf.position.set(0.13, 0.12, 0); leaf.rotation.z = 0.5;
    g.add(stem, leaf);
  } else if (kind === 'crown') {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.16, 8, 1, true), M('#f5c542', { side: THREE.DoubleSide, metalness: 0.3, roughness: 0.4 }));
    for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 5), M('#f5c542', { metalness: 0.3, roughness: 0.4 })); const a = (i / 5) * TAU; s.position.set(Math.cos(a) * 0.22, 0.14, Math.sin(a) * 0.22); g.add(s); }
    g.add(c); g.position.y = 0.02;
  } else if (kind === 'cap') {
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 10, 0, TAU, 0, Math.PI / 2), M(accent)); c.position.y = -0.14;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 16, 1, false, -Math.PI / 2, Math.PI), M(shade(accent, -0.08))); brim.position.set(0, -0.13, 0.22);
    g.add(c, brim);
  } else if (kind === 'flower') {
    for (let i = 0; i < 5; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), M('#ffb3c7')); const a = (i / 5) * TAU; p.position.set(Math.cos(a) * 0.1, 0, Math.sin(a) * 0.1); g.add(p); }
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), M('#ffd55a')); c.position.y = 0.03; g.add(c);
    g.position.set(0.18, -0.06, 0.1); g.rotation.z = -0.4;
  } else if (kind === 'bunny' || kind === 'cat') {
    for (const x of [-1, 1]) {
      const e = kind === 'bunny' ? new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.32, 4, 8), M(color)) : new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.22, 4), M(color));
      e.position.set(x * 0.18, kind === 'bunny' ? 0.1 : -0.02, 0); e.rotation.z = -x * 0.2; g.add(e);
      const inner = kind === 'bunny' ? new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.22, 4, 6), M('#ffc2cf')) : null;
      if (inner) { inner.position.set(x * 0.18, 0.1, 0.05); inner.rotation.z = -x * 0.2; g.add(inner); }
    }
  } else if (kind === 'mushroom') {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 10, 0, TAU, 0, Math.PI / 2), M('#e05a4f')); cap.scale.y = 0.75; cap.position.y = -0.12;
    g.add(cap);
    for (let i = 0; i < 6; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), M('#fffaf0')); const a = i * 1.1; d.position.set(Math.cos(a) * 0.3, 0.05 + (i % 2) * 0.08, Math.sin(a) * 0.3); g.add(d); }
  } else if (kind === 'beret') {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.36, 0.12, 20), M('#c8553d')); b.position.set(0.04, -0.02, 0); b.rotation.z = -0.18; g.add(b);
    const n = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.08, 6), M('#8f3a2a')); n.position.set(0.02, 0.08, 0); g.add(n);
  } else if (kind === 'wizard') {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.75, 16), M('#3f3d7a')); c.position.y = 0.26; c.rotation.z = 0.12; g.add(c);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.04, 24), M('#3f3d7a')); brim.position.y = -0.1; g.add(brim);
    for (let i = 0; i < 4; i++) { const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), new THREE.MeshStandardMaterial({ color: '#ffe680', emissive: '#ffcc33', emissiveIntensity: 1 })); const a = i * 1.7; st.position.set(Math.cos(a) * 0.2, 0.05 + i * 0.12, Math.sin(a) * 0.2); g.add(st); }
  } else if (kind === 'laurel') {
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; if (Math.abs(Math.sin(a / 2)) < 0.18) continue; const l = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), M(i % 2 ? '#7fb069' : '#5f9a45')); l.scale.set(0.6, 0.35, 1.4); l.position.set(Math.cos(a) * 0.36, -0.04 + Math.sin(i) * 0.02, Math.sin(a) * 0.36); l.rotation.y = -a; l.rotation.z = 0.5; g.add(l); }
  } else if (kind === 'halo') {
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 8, 28), new THREE.MeshStandardMaterial({ color: '#ffe680', emissive: '#ffcc33', emissiveIntensity: 1.2 }));
    h.rotation.x = Math.PI / 2; h.position.y = 0.2; g.add(h); g.userData.float = h;
  } else return null;
  return g;
}

function buildExtra(kind, accent, sc) {
  const g = new THREE.Group();
  if (kind === 'scarf') {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.09, 8, 20), M('#d65f73')); r.rotation.x = Math.PI / 2; r.position.y = 1.0 * sc[1]; g.add(r);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.06), M('#d65f73')); tail.position.set(0.16, 0.82 * sc[1], 0.3); tail.rotation.z = 0.2; g.add(tail);
    for (const y of [0.97, 1.03]) { const st = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.02, 6, 20), M('#fff3e0')); st.rotation.x = Math.PI / 2; st.position.y = y * sc[1]; g.add(st); }
  } else if (kind === 'glasses') {
    const fm = M('#3b2a22');
    for (const x of [-0.14, 0.14]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.015, 6, 16), fm); ring.position.set(x, 1.33 * sc[1] + 0.1, 0.4); g.add(ring); }
    const br = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.015, 0.015), fm); br.position.set(0, 1.35 * sc[1] + 0.1, 0.41); g.add(br);
  } else if (kind === 'flowerpin') {
    for (let i = 0; i < 5; i++) { const pe = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), M('#ff9fb8')); const a = (i / 5) * TAU; pe.position.set(0.17 + Math.cos(a) * 0.06, 0.98 * sc[1] + Math.sin(a) * 0.06, 0.38 * sc[0]); g.add(pe); }
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), M('#ffd55a')); c.position.set(0.17, 0.98 * sc[1], 0.41 * sc[0]); g.add(c);
  } else if (kind === 'backpack') {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.5, 0.24), M(accent)); b.position.set(0, 0.72 * sc[1], -0.42 * sc[0]); g.add(b);
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 0.08), M(shade(accent, 0.12))); f.position.set(0, 0.62 * sc[1], -0.57 * sc[0]); g.add(f);
  } else if (kind === 'cape') {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.95, 16, 1, true, Math.PI * 0.6, Math.PI * 0.8), M('#c0392b', { side: THREE.DoubleSide }));
    c.position.set(0, 0.6 * sc[1], -0.05); c.rotation.y = Math.PI; g.add(c);
  } else if (kind === 'headphones') {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.04, 8, 24, Math.PI), M('#3b2a22')); band.position.y = 1.33 * sc[1] + 0.05; g.add(band);
    for (const x of [-0.44, 0.44]) { const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.1, 14), M(accent)); cup.rotation.z = Math.PI / 2; cup.position.set(x, 1.33 * sc[1] + 0.05, 0); g.add(cup); }
  } else return null;
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// ------------------------------------------------------------------ pets
function buildPet(kind) {
  const g = new THREE.Group();
  const body = new THREE.Group(); g.add(body); g.userData.body = body;
  const add = (geo, color, x, y, z, sx = 1, sy = 1, sz = 1, extra) => { const m = new THREE.Mesh(geo, M(color, extra)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; body.add(m); return m; };
  const eye = (x, y, z) => add(new THREE.SphereGeometry(0.03, 6, 5), '#2a211c', x, y, z);
  const S = (r) => new THREE.SphereGeometry(r, 12, 10);
  if (kind === 'chick') {
    add(S(0.2), '#ffd84d', 0, 0.2, 0); add(S(0.14), '#ffd84d', 0, 0.42, 0.04);
    add(new THREE.ConeGeometry(0.04, 0.09, 6), '#f28c28', 0, 0.42, 0.2, 1, 1, 1).rotation.x = Math.PI / 2;
    eye(-0.06, 0.46, 0.15); eye(0.06, 0.46, 0.15);
  } else if (kind === 'cat') {
    add(S(0.22), '#f4f0ea', 0, 0.22, 0, 1, 0.85, 1.3); add(S(0.17), '#f4f0ea', 0, 0.42, 0.2);
    for (const x of [-0.09, 0.09]) add(new THREE.ConeGeometry(0.06, 0.1, 4), '#f4f0ea', x, 0.58, 0.2);
    const tail = add(new THREE.CapsuleGeometry(0.035, 0.3, 4, 6), '#e9a96b', 0, 0.35, -0.3); tail.rotation.x = -0.6; g.userData.tail = tail;
    add(S(0.08), '#e9a96b', 0.08, 0.3, 0.05, 1, 0.8, 1.2);
    eye(-0.06, 0.45, 0.35); eye(0.06, 0.45, 0.35);
  } else if (kind === 'bunny') {
    add(S(0.21), '#fff7f0', 0, 0.2, 0, 1, 0.9, 1.1); add(S(0.16), '#fff7f0', 0, 0.4, 0.13);
    for (const x of [-0.06, 0.06]) add(new THREE.CapsuleGeometry(0.04, 0.22, 4, 6), '#fff7f0', x, 0.66, 0.1);
    add(S(0.07), '#ffffff', 0, 0.24, -0.22);
    eye(-0.07, 0.44, 0.26); eye(0.07, 0.44, 0.26);
  } else if (kind === 'fox') {
    add(S(0.22), '#e8833a', 0, 0.22, 0, 0.9, 0.85, 1.35); add(S(0.17), '#e8833a', 0, 0.42, 0.22);
    add(new THREE.ConeGeometry(0.08, 0.18, 6), '#fff3e0', 0, 0.4, 0.4).rotation.x = Math.PI / 2;
    for (const x of [-0.1, 0.1]) add(new THREE.ConeGeometry(0.06, 0.14, 4), '#e8833a', x, 0.6, 0.2);
    const tail = add(new THREE.CapsuleGeometry(0.08, 0.3, 4, 8), '#e8833a', 0, 0.32, -0.36); tail.rotation.x = -0.9; g.userData.tail = tail;
    add(S(0.06), '#fff3e0', 0, 0.48, -0.5);
    eye(-0.07, 0.48, 0.34); eye(0.07, 0.48, 0.34);
  } else if (kind === 'sprite') {
    const orb = add(S(0.14), '#d9fff1', 0, 0.7, 0, 1, 1, 1, { emissive: '#7dffcf', emissiveIntensity: 1.4 });
    for (const x of [-1, 1]) { const w = add(S(0.1), '#ffffff', x * 0.14, 0.75, -0.04, 1.4, 0.3, 0.8, { transparent: true, opacity: 0.6 }); w.rotation.z = x * 0.5; }
    const l = new THREE.PointLight('#7dffcf', 1.2, 3, 2); l.position.y = 0.7; body.add(l);
    g.userData.floaty = true; orb.castShadow = false;
  } else if (kind === 'turtle') {
    add(S(0.24), '#5e9c5a', 0, 0.15, 0, 1.2, 0.6, 1.3); add(S(0.1), '#a8d08d', 0, 0.18, 0.3);
    for (const [x, z] of [[-0.18, 0.18], [0.18, 0.18], [-0.18, -0.18], [0.18, -0.18]]) add(S(0.06), '#a8d08d', x, 0.06, z);
    eye(-0.04, 0.22, 0.38); eye(0.04, 0.22, 0.38);
  } else if (kind === 'owl') {
    add(S(0.22), '#9a7b5f', 0, 0.26, 0, 1, 1.15, 0.95); add(S(0.15), '#e9dcc6', 0, 0.24, 0.12, 1, 1.1, 0.6);
    for (const x of [-1, 1]) {
      add(S(0.075), '#fffaf0', x * 0.085, 0.42, 0.17); add(S(0.04), '#2a211c', x * 0.085, 0.42, 0.23);
      const ear = add(new THREE.ConeGeometry(0.05, 0.12, 4), '#7a5d44', x * 0.14, 0.58, 0.02); ear.rotation.z = -x * 0.3;
      const w = add(S(0.1), '#7a5d44', x * 0.2, 0.26, -0.02, 0.5, 1.2, 0.9); w.rotation.z = x * 0.2;
    }
    add(new THREE.ConeGeometry(0.035, 0.08, 4), '#f2a541', 0, 0.36, 0.22).rotation.x = Math.PI / 2;
    for (const x of [-0.06, 0.06]) add(S(0.035), '#f2a541', x, 0.04, 0.06);
  } else if (kind === 'dragon') {
    add(S(0.22), '#8fcf9a', 0, 0.25, 0, 1, 1, 1.2); add(S(0.17), '#8fcf9a', 0, 0.5, 0.18);
    for (const x of [-1, 1]) { const w = add(new THREE.ConeGeometry(0.16, 0.3, 3), '#c3b1e1', x * 0.22, 0.42, -0.05); w.rotation.z = -x * 1.1; }
    for (let i = 0; i < 3; i++) add(new THREE.ConeGeometry(0.04, 0.08, 4), '#f6c177', 0, 0.62 - i * 0.12, 0.05 - i * 0.12);
    const tail = add(new THREE.ConeGeometry(0.08, 0.35, 6), '#8fcf9a', 0, 0.2, -0.35); tail.rotation.x = -1.8; g.userData.tail = tail;
    eye(-0.07, 0.55, 0.32); eye(0.07, 0.55, 0.32);
  } else if (kind === 'hedgehog') {
    add(S(0.2), '#f0d9b8', 0, 0.18, 0.06, 1, 0.85, 1.2); add(S(0.235), '#8a6648', 0, 0.23, -0.06, 1.05, 0.95, 1.1);
    for (let i = 0; i < 16; i++) { const a = i * 2.4, u = 0.25 + (i / 16) * 0.75, q = Math.sqrt(1 - u * u); const sp = add(new THREE.ConeGeometry(0.04, 0.13, 5), i % 2 ? '#6d4e36' : '#a67d58', Math.cos(a) * q * 0.24, 0.23 + u * 0.22, -0.06 + Math.sin(a) * q * 0.25); sp.rotation.set(Math.sin(a) * q * 1.3 - 0.3, 0, -Math.cos(a) * q * 1.3); }
    add(S(0.045), '#33241c', 0, 0.2, 0.31); eye(-0.08, 0.27, 0.23); eye(0.08, 0.27, 0.23);
    for (const x of [-0.14, 0.14]) add(S(0.05), '#d9b98f', x, 0.34, 0.12, 1, 1, 0.5);
  } else if (kind === 'frog') {
    add(S(0.23), '#7cc65a', 0, 0.18, 0, 1.15, 0.8, 1.05); add(S(0.17), '#d8f0b0', 0, 0.14, 0.1, 1.1, 0.75, 0.85);
    for (const x of [-0.12, 0.12]) { add(S(0.08), '#7cc65a', x, 0.36, 0.08); add(S(0.055), '#fffdf2', x, 0.38, 0.13); add(S(0.03), '#2a211c', x, 0.385, 0.175); add(S(0.09), '#69b048', x * 1.9, 0.08, -0.04, 0.8, 0.7, 1.5); add(S(0.045), '#69b048', x * 1.4, 0.03, 0.24, 1.2, 0.5, 1.2); }
    for (const x of [-0.13, 0.13]) add(S(0.03), '#ff9fb0', x, 0.25, 0.2, 1, 0.7, 0.5);
  } else if (kind === 'duck') {
    add(S(0.2), '#fff3c2', 0, 0.2, 0, 1, 0.9, 1.25); add(S(0.15), '#fff3c2', 0, 0.45, 0.12);
    const bill = add(S(0.075), '#ff9d3c', 0, 0.42, 0.28, 1.1, 0.4, 1); bill.rotation.x = 0.1;
    for (const x of [-1, 1]) { add(S(0.1), '#f7dd8a', x * 0.18, 0.23, -0.03, 0.4, 0.75, 1.3); add(S(0.05), '#ff9d3c', x * 0.08, 0.03, 0.08, 1, 0.4, 1.4); }
    const tail = add(new THREE.ConeGeometry(0.07, 0.16, 6), '#fff3c2', 0, 0.3, -0.27); tail.rotation.x = -0.9; add(new THREE.ConeGeometry(0.03, 0.1, 5), '#f7dd8a', 0, 0.62, 0.1);
    eye(-0.07, 0.49, 0.24); eye(0.07, 0.49, 0.24);
  } else if (kind === 'penguin') {
    add(S(0.22), '#3d4a66', 0, 0.28, 0, 1, 1.25, 0.95); add(S(0.18), '#ffffff', 0, 0.25, 0.07, 0.95, 1.2, 0.85); add(S(0.17), '#3d4a66', 0, 0.55, 0.02);
    for (const x of [-1, 1]) { add(S(0.08), '#ffffff', x * 0.06, 0.54, 0.1, 1, 1.1, 0.8); const w = add(S(0.1), '#33405a', x * 0.23, 0.3, 0, 0.35, 1.5, 0.8); w.rotation.z = x * 0.35; add(S(0.06), '#ffa53c', x * 0.09, 0.03, 0.1, 1, 0.4, 1.3); }
    add(new THREE.ConeGeometry(0.04, 0.1, 6), '#ffa53c', 0, 0.52, 0.2).rotation.x = Math.PI / 2; eye(-0.07, 0.58, 0.17); eye(0.07, 0.58, 0.17);
  } else if (kind === 'koala') {
    add(S(0.21), '#a9b1bd', 0, 0.21, 0, 1, 1, 0.95); add(S(0.13), '#eef0f3', 0, 0.2, 0.11, 1, 1.1, 0.7); add(S(0.19), '#a9b1bd', 0, 0.5, 0.05, 1.1, 0.95, 0.95);
    for (const x of [-1, 1]) { add(S(0.11), '#a9b1bd', x * 0.21, 0.6, 0.02, 1, 1, 0.55); add(S(0.07), '#f6dfe4', x * 0.21, 0.6, 0.07, 1, 1, 0.4); add(S(0.07), '#98a1ae', x * 0.14, 0.06, 0.13); }
    add(S(0.055), '#3a3540', 0, 0.48, 0.23, 0.85, 1.35, 0.7); eye(-0.09, 0.54, 0.21); eye(0.09, 0.54, 0.21);
  } else if (kind === 'piglet') {
    add(S(0.22), '#ffb9c6', 0, 0.23, 0, 1, 0.9, 1.25); add(S(0.17), '#ffb9c6', 0, 0.4, 0.2);
    const sn = add(new THREE.CylinderGeometry(0.065, 0.07, 0.07, 12), '#ff93a8', 0, 0.38, 0.38); sn.rotation.x = Math.PI / 2; for (const x of [-0.024, 0.024]) add(S(0.014), '#b04c64', x, 0.38, 0.415);
    for (const x of [-1, 1]) { const ear = add(new THREE.ConeGeometry(0.06, 0.12, 4), '#ff9fb2', x * 0.1, 0.56, 0.18); ear.rotation.z = -x * 0.5; for (const z of [0.14, -0.14]) add(S(0.055), '#ff9fb2', x * 0.12, 0.05, z); }
    const tail = add(new THREE.TorusGeometry(0.045, 0.016, 6, 12), '#ff93a8', 0, 0.3, -0.29); tail.rotation.y = Math.PI / 2; g.userData.tail = tail; eye(-0.08, 0.46, 0.33); eye(0.08, 0.46, 0.33);
  } else if (kind === 'axolotl') {
    add(S(0.18), '#ffc4d4', 0, 0.17, -0.05, 1, 0.8, 1.6); add(S(0.19), '#ffc4d4', 0, 0.28, 0.24, 1.2, 0.85, 0.95);
    for (const x of [-1, 1]) { for (let i = 0; i < 3; i++) { const f = add(new THREE.CapsuleGeometry(0.022, 0.12, 4, 6), '#ff6f9c', x * 0.27, 0.27 + i * 0.09, 0.16 - i * 0.02); f.rotation.z = -x * (1.5 - i * 0.45); } for (const z of [0.08, -0.2]) add(S(0.05), '#ffb0c5', x * 0.17, 0.05, z, 1.2, 0.6, 1); add(S(0.03), '#ff8fab', x * 0.13, 0.25, 0.4, 1, 0.7, 0.5); }
    const tail = add(S(0.13), '#ffa9c1', 0, 0.2, -0.42, 0.3, 1, 1.5); g.userData.tail = tail; eye(-0.12, 0.33, 0.38); eye(0.12, 0.33, 0.38);
  } else if (kind === 'redpanda') {
    add(S(0.22), '#c9552e', 0, 0.23, 0, 0.95, 0.9, 1.25); add(S(0.13), '#3b2620', 0, 0.14, 0.05, 1.2, 0.8, 1.4); add(S(0.18), '#d9683a', 0, 0.44, 0.2, 1.1, 0.95, 0.95); add(S(0.085), '#fff3e4', 0, 0.39, 0.33, 1.1, 0.8, 0.8); add(S(0.03), '#2a211c', 0, 0.42, 0.4);
    for (const x of [-1, 1]) { add(S(0.075), '#fff3e4', x * 0.15, 0.59, 0.17, 1, 1.1, 0.5); add(S(0.05), '#fff3e4', x * 0.09, 0.51, 0.34, 1, 0.6, 0.5); for (const z of [0.14, -0.14]) add(S(0.055), '#3b2620', x * 0.12, 0.05, z); }
    const tail = new THREE.Group(); tail.position.set(0, 0.26, -0.24); tail.rotation.x = 0.5; body.add(tail); g.userData.tail = tail;
    for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(S(0.09 - Math.abs(i - 2) * 0.008), M(i % 2 ? '#f3c9a0' : '#c9552e')); b.position.z = -i * 0.085; b.castShadow = true; tail.add(b); }
    eye(-0.08, 0.46, 0.36); eye(0.08, 0.46, 0.36);
  } else if (kind === 'phoenix') {
    const hot = { emissive: '#ff6a1a', emissiveIntensity: 0.45 };
    add(S(0.19), '#ff8a2b', 0, 0.4, 0, 0.95, 1.05, 1.15, hot); add(S(0.14), '#ffb03a', 0, 0.62, 0.12, 1, 1, 1, hot); add(S(0.12), '#ffd873', 0, 0.38, 0.11, 1, 1.1, 0.7, hot);
    add(new THREE.ConeGeometry(0.035, 0.1, 5), '#8a3d10', 0, 0.61, 0.27).rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++) { const c = add(new THREE.ConeGeometry(0.03, 0.16, 5), i === 1 ? '#ffe28a' : '#ff5a36', (i - 1) * 0.05, 0.8, 0.06, 1, 1, 1, hot); c.rotation.z = -(i - 1) * 0.4; }
    for (const x of [-1, 1]) for (let i = 0; i < 3; i++) { const w = add(S(0.13), ['#ff5a36', '#ff8a2b', '#ffc246'][i], x * (0.2 + i * 0.08), 0.46 - i * 0.05, -0.05 - i * 0.04, 0.9, 0.28, 0.6, hot); w.rotation.z = x * (0.7 - i * 0.2); }
    const tail = new THREE.Group(); tail.position.set(0, 0.34, -0.18); body.add(tail); g.userData.tail = tail;
    for (let i = -1; i <= 1; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.42, 6), M(i ? '#ff5a36' : '#ffc246', hot)); f.position.set(i * 0.08, -0.03, -0.18); f.rotation.set(-1.9, 0, i * 0.3); tail.add(f); }
    g.userData.floaty = true; eye(-0.06, 0.66, 0.24); eye(0.06, 0.66, 0.24);
  } else if (kind === 'moonwhale') {
    const glow = { emissive: '#5c6fe0', emissiveIntensity: 0.35 };
    add(S(0.26), '#6f7fe0', 0, 0.55, 0, 1.05, 0.85, 1.5, glow); add(S(0.22), '#dfe4ff', 0, 0.49, 0.06, 1, 0.75, 1.45, glow);
    const tail = new THREE.Group(); tail.position.set(0, 0.6, -0.4); body.add(tail); g.userData.tail = tail;
    const st = new THREE.Mesh(S(0.1), M('#6f7fe0', glow)); st.scale.set(0.8, 0.7, 1.4); tail.add(st);
    for (const x of [-1, 1]) { const f = new THREE.Mesh(S(0.1), M('#8b98ee', glow)); f.scale.set(1.5, 0.3, 0.8); f.position.set(x * 0.13, 0.08, -0.15); f.rotation.z = x * 0.4; tail.add(f); const fin = add(S(0.1), '#8b98ee', x * 0.29, 0.44, 0.08, 1.3, 0.3, 0.7, glow); fin.rotation.z = -x * 0.5; }
    for (const [x, y, z] of [[0.12, 0.75, 0.1], [-0.1, 0.77, -0.05], [0.04, 0.78, -0.2], [-0.17, 0.7, 0.18]]) add(S(0.022), '#fff4b0', x, y, z, 1, 1, 1, { emissive: '#ffe680', emissiveIntensity: 1.5 });
    const moon = add(new THREE.TorusGeometry(0.075, 0.026, 8, 16, 4.2), '#ffe9a0', 0, 0.96, 0.05, 1, 1, 1, { emissive: '#ffd966', emissiveIntensity: 1 }); moon.rotation.z = 0.8;
    g.userData.floaty = true; eye(-0.2, 0.58, 0.29); eye(0.2, 0.58, 0.29);
  } else return null;
  const sh = new THREE.Mesh(new THREE.CircleGeometry(0.22, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.15, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02; g.add(sh);
  return g;
}

const pickOf = a => a[Math.floor(Math.random() * a.length)];
function buildDumbbell() {
  const g = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.32, 6), M('#aab2b8', { metalness: 0.8, roughness: 0.3 })); bar.rotation.x = Math.PI / 2; g.add(bar);
  for (const z of [-0.14, 0.14]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.07, 10), M('#2e2e36')); w.rotation.x = Math.PI / 2; w.position.z = z; g.add(w); }
  return g;
}
function buildMic() {
  const g = new THREE.Group();
  const h = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.22, 8), M('#2a2a36')); g.add(h);
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), M('#aab2b8', { metalness: 0.7, roughness: 0.3 })); top.position.y = 0.13; g.add(top);
  g.rotation.x = -0.6; return g;
}
function buildCan() {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.2, 10), M('#6fa8c8', { metalness: 0.2, roughness: 0.5 }));
  const s = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.26, 6), M('#6fa8c8')); s.position.set(0.16, 0.04, 0); s.rotation.z = -1;
  g.add(b, s); return g;
}

// ---------------------------------------------------------------- plants
// Left alone in the middle of a strict round: bent over, brown, with a fallen petal.
function buildWilted(p) {
  const g = new THREE.Group(), stem = M('#a08a55'), dry = M('#b79a78');
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  const curve = new THREE.CatmullRomCurve3([[0, 0, 0], [0.02, 0.42, 0], [0.14, 0.62, 0], [0.32, 0.56, 0], [0.4, 0.34, 0]].map(v => new THREE.Vector3(...v)));
  add(new THREE.TubeGeometry(curve, 16, 0.035, 6), stem, 0, 0, 0);
  const bud = add(new THREE.SphereGeometry(0.14, 10, 8), dry, 0.41, 0.24, 0); bud.scale.set(0.85, 1.25, 0.85); bud.rotation.z = 0.2;
  const leaf = add(new THREE.SphereGeometry(0.12, 8, 6), stem, -0.1, 0.16, 0.02); leaf.scale.set(1.3, 0.3, 0.5); leaf.rotation.z = 0.7;
  for (const [x, z] of [[0.3, 0.2], [0.52, -0.12], [0.16, -0.22]]) { const f = add(new THREE.SphereGeometry(0.07, 8, 5), M(shade(p.color || '#f2a65a', -0.12)), x, 0.03, z); f.scale.set(1, 0.18, 0.7); f.rotation.y = x * 9; }
  return g;
}
function buildPlant(p, theme) {
  if (p.wilted) return buildWilted(p);
  const g = new THREE.Group();
  if (NEW_THEMES[theme]) {
    const add = (geo, m, x, y, z, s = 1) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.setScalar(s); o.castShadow = true; g.add(o); return o; };
    add.group = g; buildPlantNew(theme, p, add); return g;
  }
  const stemM = M('#5f9a45');
  const petal = M(shade(p.color || '#f2a65a', 0.05));
  const add = (geo, m, x, y, z, s = 1) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.setScalar(s); o.castShadow = true; g.add(o); return o; };
  switch (p.kind) {
    case 'tulip': {
      add(new THREE.CylinderGeometry(0.03, 0.04, 0.8, 6), stemM, 0, 0.4, 0);
      const bud = add(new THREE.SphereGeometry(0.16, 10, 8), petal, 0, 0.88, 0); bud.scale.y = 1.4;
      const l = add(new THREE.SphereGeometry(0.12, 8, 6), stemM, 0.08, 0.3, 0); l.scale.set(0.5, 1.6, 0.3); l.rotation.z = -0.5;
      break; }
    case 'sunflower': {
      add(new THREE.CylinderGeometry(0.04, 0.05, 1.3, 6), stemM, 0, 0.65, 0);
      const head = new THREE.Group(); head.position.set(0, 1.35, 0.05); head.rotation.x = -0.3; g.add(head);
      const y = M('#ffcd3c');
      for (let i = 0; i < 12; i++) { const pe = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), y); const a = (i / 12) * TAU; pe.position.set(Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0); pe.scale.set(1.4, 0.6, 0.3); pe.rotation.z = a; head.add(pe); }
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.06, 12), M('#6b4423')); c.rotation.x = Math.PI / 2; head.add(c);
      break; }
    case 'fern': {
      for (let i = 0; i < 6; i++) { const f = add(new THREE.ConeGeometry(0.1, 0.9, 4), M('#4f8f4a'), 0, 0.35, 0); f.rotation.set(0.6, (i / 6) * TAU, 0); f.position.set(Math.sin((i / 6) * TAU) * 0.15, 0.32, Math.cos((i / 6) * TAU) * 0.15); }
      break; }
    case 'mushroom': {
      add(new THREE.CylinderGeometry(0.09, 0.12, 0.35, 8), M('#fff3e0'), 0, 0.17, 0);
      const cap = add(new THREE.SphereGeometry(0.28, 12, 8, 0, TAU, 0, Math.PI / 2), M(shade(p.color || '#e05a4f', -0.05)), 0, 0.33, 0);
      for (let i = 0; i < 4; i++) add(new THREE.SphereGeometry(0.04, 6, 4), M('#fffaf0'), Math.cos(i * 1.7) * 0.15, 0.5, Math.sin(i * 1.7) * 0.15);
      cap.scale.y = 0.8;
      break; }
    case 'bush': {
      for (let i = 0; i < 4; i++) add(new THREE.IcosahedronGeometry(0.3, 0), M('#6aa84f'), Math.cos(i * 1.6) * 0.2, 0.3 + (i % 2) * 0.12, Math.sin(i * 1.6) * 0.2);
      for (let i = 0; i < 5; i++) add(new THREE.SphereGeometry(0.06, 6, 5), petal, Math.cos(i * 1.3) * 0.32, 0.45 + (i % 3) * 0.1, Math.sin(i * 1.3) * 0.32);
      break; }
    case 'lily': {
      for (let i = 0; i < 3; i++) { const s = add(new THREE.CylinderGeometry(0.025, 0.03, 0.7, 5), stemM, Math.cos(i * 2.1) * 0.12, 0.35, Math.sin(i * 2.1) * 0.12); s.rotation.z = Math.cos(i * 2.1) * 0.25; }
      for (let i = 0; i < 3; i++) { const f = add(new THREE.ConeGeometry(0.12, 0.2, 6, 1, true), M(shade(p.color || '#fff', 0.15), { side: THREE.DoubleSide }), Math.cos(i * 2.1) * 0.25, 0.72, Math.sin(i * 2.1) * 0.25); f.rotation.x = Math.PI; }
      break; }
    default: { // sapling, grows into a little tree
      add(new THREE.CylinderGeometry(0.06, 0.09, 1, 6), M('#8a5a3b'), 0, 0.5, 0);
      add(new THREE.IcosahedronGeometry(0.45, 0), M('#7fbf5f'), 0, 1.15, 0);
      add(new THREE.IcosahedronGeometry(0.3, 0), M('#8fcf6a'), 0.25, 0.95, 0.1);
    }
  }
  return g;
}

// ------------------------------------------------------------- landmarks
function buildLandmark(id, th, theme) {
  const g = new THREE.Group();
  if (NEW_THEMES[theme] && buildLandmarkNew(theme, id, g, o => (o.userData.ticks ||= []))) return g;
  const wood = M('#9a6a45'), dark = M('#6b4a32');
  const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  if (id === 'bench') {
    box(1.4, 0.1, 0.45, wood, 0, 0.45, 0); box(1.4, 0.35, 0.08, wood, 0, 0.7, -0.2);
    for (const x of [-0.6, 0.6]) box(0.08, 0.45, 0.4, dark, x, 0.22, 0);
  } else if (id === 'lanterns') {
    for (const x of [-1.6, 1.6]) { box(0.1, 2, 0.1, dark, x, 1, 0); }
    const rope = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.015, 4, 24, Math.PI), M('#4a3a2a')); rope.rotation.z = Math.PI; rope.position.y = 1.95; g.add(rope);
    for (let i = 1; i < 6; i++) { const a = Math.PI + (i / 6) * Math.PI; const l = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), new THREE.MeshStandardMaterial({ color: '#ffcf7a', emissive: '#ffb347', emissiveIntensity: 1.6 })); l.position.set(Math.cos(a) * 1.6, 1.95 + Math.sin(a) * 1.6 * 0.25 - 0.05, 0); g.add(l); }
    const pl = new THREE.PointLight('#ffb347', 2.5, 6, 2); pl.position.y = 1.6; g.add(pl);
  } else if (id === 'pond') {
    const w = new THREE.Mesh(new THREE.CircleGeometry(1.3, 28), new THREE.MeshStandardMaterial({ color: '#6cc3d5', roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85 }));
    w.rotation.x = -Math.PI / 2; w.position.y = 0.04; w.scale.set(1, 0.75, 1); g.add(w);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), M(th.rock)); r.position.set(Math.cos(a) * 1.35, 0.06, Math.sin(a) * 1.0); g.add(r); }
    const pad = new THREE.Mesh(new THREE.CircleGeometry(0.22, 12, 0.3, TAU - 0.6), M('#5aa05a')); pad.rotation.x = -Math.PI / 2; pad.position.set(0.3, 0.06, 0.2); g.add(pad);
  } else if (id === 'cabin') {
    box(1.8, 1.2, 1.5, M('#c98d5b'), 0, 0.6, 0);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.5, 0.9, 4), M('#b5523b')); roof.position.y = 1.65; roof.rotation.y = Math.PI / 4; roof.castShadow = true; g.add(roof);
    box(0.4, 0.7, 0.05, dark, 0, 0.35, 0.76);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.3), new THREE.MeshStandardMaterial({ color: '#ffd98a', emissive: '#ffb347', emissiveIntensity: 1.2 })); win.position.set(0.55, 0.75, 0.76); g.add(win);
    box(0.2, 0.6, 0.2, M('#8a8079'), 0.5, 1.9, -0.3);
  } else if (id === 'windmill') {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.7, 2.6, 8), M('#f2e3c9')); t.position.y = 1.3; t.castShadow = true; g.add(t);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.6, 8), M('#b5523b')); cap.position.y = 2.9; g.add(cap);
    const blades = new THREE.Group(); blades.position.set(0, 2.5, 0.55); g.add(blades); g.userData.spin = blades;
    for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.3, 0.03), M('#fff8ee')); b.position.y = 0.65; const arm = new THREE.Group(); arm.rotation.z = (i / 4) * TAU; arm.add(b); blades.add(arm); }
  } else if (id === 'bigtree') {
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 3, 8), M('#7a5034')); tr.position.y = 1.5; tr.castShadow = true; g.add(tr);
    const leafC = th.night ? '#cfe6ff' : th === THEME_INFO.dunes ? '#e9b44c' : '#ffb7c5';
    for (let i = 0; i < 7; i++) { const l = new THREE.Mesh(new THREE.IcosahedronGeometry(rand(0.8, 1.2), 0), M(shade(leafC, rand(-0.06, 0.04)))); l.position.set(Math.cos(i) * rand(0.6, 1.2), 3.2 + rand(-0.3, 0.6), Math.sin(i) * rand(0.6, 1.2)); l.castShadow = true; g.add(l); }
  }
  return g;
}
const LANDMARK_SPOTS = { bench: [3.6, -5.6, 0.5], lanterns: [-1.2, -7.2, 0.15], pond: [-5.6, -2.8, 0], cabin: [6.6, 2.2, -1.1], windmill: [-6.6, 3.6, 0.6], bigtree: [0.2, 7.0, 0] };

function beamTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  const v = g.createLinearGradient(0, 256, 0, 0); v.addColorStop(0, 'rgba(255,255,255,1)'); v.addColorStop(0.35, 'rgba(255,255,255,.45)'); v.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = v; g.fillRect(0, 0, 64, 256);
  // soften the sides so the beam reads as light, not a pillar
  g.globalCompositeOperation = 'multiply';
  const h = g.createLinearGradient(0, 0, 64, 0); h.addColorStop(0, '#000'); h.addColorStop(0.5, '#fff'); h.addColorStop(1, '#000');
  for (let i = 0; i < 4; i++) { g.fillStyle = h; g.fillRect(i * 16, 0, 16, 256); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------------------------------------------------------------- world
export class World {
  constructor(canvas, overlay, { onGroundTap, onAvatarTap } = {}) {
    this.canvas = canvas; this.overlay = overlay;
    this.onGroundTap = onGroundTap; this.onAvatarTap = onAvatarTap;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
    this.camera.position.set(0, 13, 20);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true; this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 7; this.controls.maxDistance = 34;
    this.controls.maxPolarAngle = 1.32; this.controls.minPolarAngle = 0.35;
    this.controls.enablePan = false;
    this.controls.target.set(0, 1.2, 0);
    this.controls.autoRotate = true; this.controls.autoRotateSpeed = 0.25;
    this.clock = new THREE.Clock();
    this.avatars = new Map(); this.plants = new Map(); this.landmarks = new Map();
    this.fx = []; this.labels = new Map();
    this.phase = 'idle'; this.progress = 0; this.me = null; this.follow = false;
    this.keys = new Set();
    this.themeGroup = new THREE.Group(); this.scene.add(this.themeGroup);
    this.plantGroup = new THREE.Group(); this.scene.add(this.plantGroup);
    this.lights();
    this.bloom = this.buildBloom(); this.scene.add(this.bloom);
    this.raycaster = new THREE.Raycaster();
    this.bindInput();
    // Pinching or scrolling to zoom is the person's own choice, so it's kept.
    let from = 0;
    this.controls.addEventListener('start', () => { this.touching = true; from = this.controls.getDistance(); });
    canvas.addEventListener('wheel', () => { this.ownZoom = true; this.touchedAt = performance.now(); }, { passive: true });
    this.controls.addEventListener('end', () => { this.touching = false; this.touchedAt = performance.now(); if (Math.abs(this.controls.getDistance() - from) > 0.3) this.ownZoom = true; });
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    this.renderer.setAnimationLoop(() => this.frame());
  }

  lights() {
    this.hemi = new THREE.HemisphereLight('#ffe9d0', '#7a9a6a', 1.1); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff1d6', 2.2);
    this.sun.position.set(8, 16, 6); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1536, 1536);
    const s = this.sun.shadow.camera; s.left = -14; s.right = 14; s.top = 14; s.bottom = -14; s.near = 1; s.far = 50;
    this.sun.shadow.bias = -0.0008; this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun);
  }

  resize() {
    const p = this.canvas.parentElement;
    const w = p.clientWidth, h = p.clientHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w < 600 ? 52 : 42;
    if (!this.space) this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  // The part of the screen the controls leave free, in pixels ({ l, t, r, b }), or null
  // for all of it. The flower and the people are kept inside it, so nothing covers them.
  // `snap` looks at the world from my side straight away instead of gliding there.
  setSpace(space, snap = false) {
    this.space = space;
    this.controls.minDistance = space ? 5 : 7; this.controls.maxDistance = space ? 44 : 34;
    if (!space) { this.camera.clearViewOffset(); this.camera.updateProjectionMatrix(); return; }
    if (snap) this.snapView = true;
  }

  // Me, and up to three others who are closest to me.
  company() {
    const me = this.avatars.get(this.me), here = [...this.avatars.values()].filter(a => !a.dim);
    if (!me) return here.slice(0, 4);
    return [me, ...here.filter(a => a !== me).sort((a, b) => a.pos.distanceTo(me.pos) - b.pos.distanceTo(me.pos)).slice(0, 3)];
  }

  // Where the flower and the people would land on screen with no offset.
  measure(people) {
    const w = this.canvas.parentElement.clientWidth, h = this.canvas.parentElement.clientHeight, cam = this.camera;
    const view = cam.view ? { ...cam.view } : null;
    cam.clearViewOffset(); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const side = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), v = new THREE.Vector3();
    const box = { l: Infinity, r: -Infinity, t: Infinity, b: -Infinity };
    const add = (x, y, z, wide) => { for (const k of [-wide, wide]) { v.set(x, y, z).addScaledVector(side, k).project(cam); const px = (v.x + 1) * w / 2, py = (1 - v.y) * h / 2; box.l = Math.min(box.l, px); box.r = Math.max(box.r, px); box.t = Math.min(box.t, py); box.b = Math.max(box.b, py); } };
    add(0, 5, 0, 1.5); add(0, 0, 0, 0.4);
    for (const a of people) { const p = a.group.position; add(p.x, 2.3, p.z, 0.75); add(p.x, -0.1, p.z, 0.75);
      // name tags stay the same size however far away the camera is
      v.set(p.x, 2.3, p.z).project(cam); const px = (v.x + 1) * w / 2; box.l = Math.min(box.l, px - 58); box.r = Math.max(box.r, px + 58); }
    if (view?.enabled) { cam.setViewOffset(view.fullWidth, view.fullHeight, view.offsetX, view.offsetY, view.width, view.height); }
    return box;
  }

  frameSpace(dt) {
    const w = this.canvas.parentElement.clientWidth, h = this.canvas.parentElement.clientHeight, f = this.space, cam = this.camera, c = this.controls;
    const people = this.company(), me = this.avatars.get(this.me), snap = this.snapView;
    const off = cam.position.clone().sub(c.target), at = new THREE.Spherical().setFromVector3(off);
    const now = performance.now(), quiet = !this.touching && !this.keys.size && now - (this.touchedAt || 0) > 6000;
    if (snap) { at.phi = 1.2; this.ownZoom = false; this.touchedAt = 0; }
    // Come round slowly when my character has wandered behind the flower.
    if (me && Math.hypot(me.group.position.x, me.group.position.z) > 0.8) {
      const want = Math.atan2(me.group.position.x, me.group.position.z), diff = Math.atan2(Math.sin(want - at.theta), Math.cos(want - at.theta));
      if (snap) at.theta = want - 0.35;
      else if (quiet && (Math.abs(diff) > 1 || this.turning)) { this.turning = Math.abs(diff) > 0.4; at.theta += Math.sign(diff) * Math.min(Math.abs(diff), dt * 0.4); }
    }
    const fit = b => Math.max((b.r - b.l) / Math.max(80, f.r - f.l - 24), (b.b - b.t) / Math.max(80, f.b - f.t - 24));
    const place = () => { at.radius = Math.max(c.minDistance, Math.min(c.maxDistance, at.radius)); cam.position.setFromSpherical(at).add(c.target); cam.lookAt(c.target); };
    place();
    let box = this.measure(people);
    if (snap) for (let i = 0; i < 24; i++) { const k = fit(box); if (Math.abs(k - 1) < 0.01) break; at.radius *= k; place(); box = this.measure(people); }
    else if (!this.ownZoom) {
      // A little slack, so small steps don't make the camera breathe in and out.
      const k = fit(box); if (k > 1.02 || k < 0.8) { at.radius *= 1 + (k - 1) * Math.min(1, dt * 4); place(); box = this.measure(people); }
    }
    const x = (box.l + box.r - f.l - f.r) / 2, y = (box.t + box.b - f.t - f.b) / 2, k = snap || !this.offset ? 1 : Math.min(1, dt * 5);
    this.offset = { x: lerp(this.offset?.x ?? x, x, k), y: lerp(this.offset?.y ?? y, y, k) };
    cam.setViewOffset(w, h, this.offset.x, this.offset.y, w, h);
    if (snap) { this.snapView = false; }
  }

  // Trees and huts that stand between the camera and a person shrink out of the way.
  clearView(dt) {
    const cam = this.camera.position, people = this.space ? this.company() : [];
    for (const o of [...this.themeGroup.children, ...this.landmarks.values()]) {
      const u = o.userData;
      if (u.block === undefined || u.block?.at !== o.uuid) {
        const b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), m = b.getCenter(new THREE.Vector3());
        const tall = s.y > 1 && Math.max(s.x, s.z) < 6 && Math.hypot(m.x, m.z) < 14 && !(u.grow < 1);
        if (u.grow < 1) continue; // still growing: look again when it's done
        u.block = { at: o.uuid, tall, r: Math.max(s.x, s.z) / 2, x: m.x, z: m.z, k: 1, scale: o.scale.clone() };
      }
      const q = u.block; if (!q.tall) continue;
      let hide = false;
      for (const a of people) {
        const p = a.group.position, dx = p.x - cam.x, dz = p.z - cam.z, len = Math.hypot(dx, dz) || 1;
        const along = ((q.x - cam.x) * dx + (q.z - cam.z) * dz) / len, away = Math.abs((q.x - cam.x) * dz - (q.z - cam.z) * dx) / len;
        if (along < len - 0.3 && along > -q.r && away < q.r + (a === people[0] ? 1.6 : 0.5)) { hide = true; break; }
      }
      if (hide === (q.k < 0.01) && (hide || q.k === 1)) continue;
      q.k = hide ? Math.max(0, q.k - dt * 3.5) : Math.min(1, q.k + dt * 3.5);
      o.visible = q.k > 0.01; o.scale.copy(q.scale).multiplyScalar(Math.max(0.01, q.k));
    }
  }

  // Dark look: the same world with the lamps turned down.
  setDim(on) {
    this.dim = on; this.renderer.toneMappingExposure = on ? 0.74 : 1.05;
    if (this.sky) this.sky.uniforms.d.value = on ? 0.62 : 1;
  }
  // Another screen covers the whole world, so there is nothing to draw.
  setCovered(on) { this.covered = on; if (!on) this.clock.getDelta(); }

  groundY() { return 0.0; }

  // calmer visuals for older phones: lower resolution, no shadows, fewer particles
  setCalm(on) {
    this.calm = on;
    this.renderer.setPixelRatio(on ? 1 : Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !on; this.sun.castShadow = !on;
    if (this.particleSys) this.particleSys.visible = !on;
    this.resize();
  }

  setTheme(name) {
    if (this.themeName === name) return;
    this.themeName = name;
    const th = (this.th = THEME_INFO[name] || THEME_INFO.meadow);
    this.themeGroup.clear();
    this.setBloomPalette(THEME_INFO[name] ? name : 'meadow');
    // sky dome with a soft three-stop gradient
    const skyGeo = new THREE.SphereGeometry(180, 32, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { d: { value: this.dim ? 0.62 : 1 }, a: { value: new THREE.Color(th.sky[0]) }, b: { value: new THREE.Color(th.sky[1]) }, c: { value: new THREE.Color(th.sky[2]) } },
      vertexShader: 'varying vec3 vp; void main(){ vp = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform float d; uniform vec3 a; uniform vec3 b; uniform vec3 c; varying vec3 vp; void main(){ float h = vp.y; vec3 col = h < 0.05 ? mix(a, b, smoothstep(-0.4, 0.05, h)) : mix(b, c, smoothstep(0.05, 0.7, h)); gl_FragColor = vec4(col * d, 1.0); }',
    });
    this.sky = skyMat;
    this.themeGroup.add(new THREE.Mesh(skyGeo, skyMat));
    this.scene.fog = new THREE.Fog(th.fog, th.fogNear || 38, th.fogFar || 140);
    this.ticks = [];
    this.hemi.color.set(th.hemi[0]); this.hemi.groundColor.set(th.hemi[1]);
    this.sun.color.set(th.sun); this.sun.intensity = th.sunI ?? (th.night ? 1.1 : 2.2);
    this.hemi.intensity = th.hemiI ?? (th.night ? 0.8 : 1.1);
    // the island
    const top = new THREE.CylinderGeometry(10.5, 9.6, 1.1, 56, 2);
    const pos = top.attributes.position;
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y < 0.5) { pos.setX(i, pos.getX(i) * rand(0.97, 1.03)); pos.setZ(i, pos.getZ(i) * rand(0.97, 1.03)); } }
    top.computeVertexNormals();
    const land = new THREE.Mesh(top, M(th.ground)); land.position.y = -0.55; land.receiveShadow = true; land.name = 'ground';
    this.themeGroup.add(land); this.ground = land;
    const cliff = new THREE.Mesh(new THREE.ConeGeometry(9.7, 7, 14, 3), M(th.rock));
    const cp = cliff.geometry.attributes.position;
    for (let i = 0; i < cp.count; i++) if (cp.getY(i) < 3.4) { cp.setX(i, cp.getX(i) * rand(0.85, 1.12)); cp.setZ(i, cp.getZ(i) * rand(0.85, 1.12)); }
    cliff.geometry.computeVertexNormals();
    cliff.rotation.x = Math.PI; cliff.position.y = -4.6; this.themeGroup.add(cliff);
    const dirtBand = new THREE.Mesh(new THREE.CylinderGeometry(10.62, 10.0, 0.5, 56), M(th.dirt)); dirtBand.position.y = -0.85; this.themeGroup.add(dirtBand);
    // path ring around the centre
    const path = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.5, 40), M(th.path || shade(th.dirt, 0.08)));
    path.rotation.x = -Math.PI / 2; path.position.y = 0.012; path.receiveShadow = true; this.themeGroup.add(path);
    this.decorate(name, th);
    this.particles(th);
    // rebuild everything that takes theme colours
    for (const [id, l] of this.landmarks) { this.scene.remove(l); }
    this.landmarks.clear();
    const quiet = this.quietNext; // that was meant for the garden that comes next
    this.setGarden(this.lastGarden || { plants: [], totalMin: 0 }, true);
    this.quietNext = quiet;
  }

  decorate(name, th) {
    const G = this.themeGroup;
    const ring = (n, rMin, rMax, fn) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU + rand(-0.2, 0.2); const r = rand(rMin, rMax); const o = fn(i); o.position.x = Math.cos(a) * r; o.position.z = Math.sin(a) * r; o.rotation.y = rand(0, TAU); o.traverse(x => { if (x.isMesh) { x.castShadow = true; x.receiveShadow = true; } }); G.add(o); } };
    const rock = () => { const m = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(0.25, 0.6), 0), M(th.rock)); m.position.y = 0.1; m.scale.y = 0.7; return m; };
    if (name === 'meadow') {
      ring(9, 8.4, 9.6, i => i % 3 === 0 ? rock() : blossomTree());
      ring(40, 2, 9.8, () => tuft('#86b864'));
    } else if (name === 'frost') {
      ring(12, 8.2, 9.7, i => i % 4 === 0 ? rock() : pine());
      ring(26, 2, 9.6, () => { const s = new THREE.Mesh(new THREE.SphereGeometry(rand(0.2, 0.45), 8, 6), M('#ffffff')); s.scale.y = 0.4; return s; });
      const aur = new THREE.Mesh(new THREE.PlaneGeometry(160, 40), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform float t; varying vec2 u; void main(){ float w = sin(u.x*12.0 + t*0.4)*0.08 + sin(u.x*5.0 - t*0.3)*0.1; float band = smoothstep(0.0,0.35,u.y - 0.3 - w) * (1.0 - smoothstep(0.35, 0.9, u.y - 0.3 - w)); vec3 c = mix(vec3(0.3,1.0,0.7), vec3(0.6,0.4,1.0), u.x); gl_FragColor = vec4(c, band*0.35); }' }));
      aur.position.set(0, 40, -90); this.aurora = aur; G.add(aur);
      this.addStars(G);
    } else if (name === 'dunes') {
      ring(8, 8, 9.6, i => i % 2 ? rock() : cactus());
      ring(5, 9, 9.8, () => { const d = new THREE.Mesh(new THREE.SphereGeometry(rand(1.2, 2), 12, 8), M(shade(th.ground, -0.04))); d.scale.y = 0.25; return d; });
      for (const [x, y, z, r, c] of [[-50, 55, -110, 9, '#fff0dc'], [40, 38, -120, 5, '#ffd1b3']]) { const moon = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshBasicMaterial({ color: c, fog: false })); moon.position.set(x, y, z); G.add(moon); }
      this.addStars(G, 0.5);
    } else if (name === 'tide') {
      ring(7, 8.3, 9.4, i => i % 3 === 0 ? rock() : palm());
      const sea = new THREE.Mesh(new THREE.RingGeometry(10.4, 120, 64, 6), new THREE.MeshStandardMaterial({ color: '#3fb3c6', roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.92, flatShading: true }));
      sea.rotation.x = -Math.PI / 2; sea.position.y = -0.7; this.sea = sea; G.add(sea);
      ring(14, 3, 9.5, () => { const s = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.16, 6), M('#ffd7c9')); s.rotation.x = Math.PI / 2; s.position.y = 0.05; return s; });
    }
    if (NEW_THEMES[name]) decorateNew(name, th, G, ring, this.ticks, (g, op) => this.addStars(g, op));
    if (name !== 'tide') this.sea = null;
    if (name !== 'frost') this.aurora = null;
  }

  addStars(G, op = 0.9) {
    const n = 500, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = rand(0, TAU), b = rand(0.15, 1.4); arr.set([Math.cos(a) * Math.cos(b) * 160, Math.sin(b) * 160, Math.sin(a) * Math.cos(b) * 160], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    G.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#fff8e8', size: 0.9, sizeAttenuation: true, transparent: true, opacity: op, fog: false })));
  }

  particles(th) {
    const n = th.particle === 'snow' || th.particle === 'rain' ? 500 : th.particle === 'embers' ? 220 : 140;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) arr.set([rand(-14, 14), rand(0, 12), rand(-14, 14)], i * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const color = { fireflies: '#fff2a8', snow: '#ffffff', dust: '#ffe0c0', bubbles: '#ffffff', rain: '#9fb6ff', rise: '#dffaff', sparkle: '#e4d2ff', embers: '#ff8a3c', confetti: '#ffffff', chalk: '#ffffff' }[th.particle];
    const size = { snow: 0.12, rain: 0.07, rise: 0.13, sparkle: 0.14, embers: 0.13, confetti: 0.2, chalk: 0.1 }[th.particle] || 0.16;
    const add = ['fireflies', 'sparkle', 'embers'].includes(th.particle);
    if (th.particle === 'confetti') { const cols = new Float32Array(n * 3), pal = ['#ff4fa3', '#7af5ff', '#ffd34d', '#b48cff', '#ffffff'].map(c => new THREE.Color(c)); for (let i = 0; i < n; i++) { const c = pal[i % pal.length]; cols.set([c.r, c.g, c.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(cols, 3)); }
    const p = new THREE.Points(g, new THREE.PointsMaterial({ color, size, vertexColors: th.particle === 'confetti', transparent: true, opacity: th.particle === 'rain' ? 0.55 : th.particle === 'chalk' ? 0.45 : 0.85, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
    p.userData.kind = th.particle;
    this.themeGroup.add(p); this.particleSys = p; p.visible = !this.calm;
  }

  buildBloom() {
    // The heart of every world: a big flower that opens as the round goes on,
    // glows brighter near the end, and bursts into full bloom when it's done.
    const g = new THREE.Group();
    // a mossy stone bed with a ring of lights that fills like a progress ring
    const bed = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.5, 0.14, 48), mat('#7fae5f')); bed.position.y = 0.07; bed.receiveShadow = true; g.add(bed);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.46, 0.11, 10, 56), mat('#d9cbb8')); this.rimMat = rim.material; rim.rotation.x = Math.PI / 2; rim.position.y = 0.14; rim.castShadow = true; g.add(rim);
    this.bedMat = bed.material;
    this.ringDots = [];
    const dotGeo = new THREE.SphereGeometry(0.045, 8, 6);
    for (let i = 0; i < 40; i++) {
      const a = -Math.PI / 2 - (i / 40) * TAU;
      const m = new THREE.MeshBasicMaterial({ color: '#fff4c2', transparent: true, opacity: 0.18 });
      const d = new THREE.Mesh(dotGeo, m); d.position.set(Math.cos(a) * 1.46, 0.28, Math.sin(a) * 1.46); g.add(d); this.ringDots.push(d);
    }
    // everything above the bed lives in one group, so the flower can be big
    const FS = 1.65; this.headY = 2.05 * FS;
    const flower = new THREE.Group(); flower.scale.setScalar(FS); g.add(flower);
    g.add = (...o) => flower.add(...o); // the parts below go into the flower
    // stem and leaves
    const stemMat = M('#5a9442');
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.1, 0), new THREE.Vector3(0.12, 0.8, 0.05), new THREE.Vector3(-0.06, 1.5, -0.02), new THREE.Vector3(0, 2.05, 0)]);
    const stem = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.075, 8), stemMat); stem.castShadow = true; g.add(stem);
    for (const [y, side, sz] of [[0.55, 1, 1.1], [0.95, -1, 1], [1.35, 1, 0.8]]) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), M('#6fae4f')); l.scale.set(1.6 * sz, 0.18, 0.62 * sz);
      l.position.set(side * 0.38 * sz, y, 0); l.rotation.z = side * 0.45; l.rotation.y = side * 0.3; l.castShadow = true; g.add(l);
    }
    // the flower head: sepals, two rings of petals, a glowing heart
    const head = new THREE.Group(); head.position.y = 2.05; g.add(head); this.bloomHead = head;
    this.petals = [];
    const ring = (n, len, wide, base, tilt0, layer) => {
      for (let i = 0; i < n; i++) {
        const pivot = new THREE.Group(); pivot.rotation.y = (i / n) * TAU + layer * 0.3; head.add(pivot);
        const pm = new THREE.MeshStandardMaterial({ color: '#ffd1dc', emissive: '#ff9fb8', emissiveIntensity: 0.2, roughness: 0.55, side: THREE.DoubleSide });
        const pe = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), pm); pe.scale.set(wide, len, 0.2); pe.position.y = 0.3 * len;
        const hinge = new THREE.Group(); hinge.add(pe); hinge.position.set(0, base, 0.06); pivot.add(hinge);
        pe.castShadow = true;
        this.petals.push({ hinge, mat: pm, layer, tilt0 });
      }
    };
    for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.4, 4), M('#4f8a3a')); const a = (i / 5) * TAU; s.position.set(Math.cos(a) * 0.16, -0.12, Math.sin(a) * 0.16); s.rotation.set(Math.sin(a) * 2.1, 0, -Math.cos(a) * 2.1); head.add(s); }
    ring(10, 1.75, 0.95, -0.02, 0.12, 0);
    ring(7, 1.25, 0.8, 0.02, 0.05, 1);
    this.core = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), new THREE.MeshStandardMaterial({ color: '#ffe680', emissive: '#ffcc33', emissiveIntensity: 0.6 }));
    this.core.position.y = 0.12; this.core.scale.y = 0.8; head.add(this.core);
    for (let i = 0; i < 9; i++) { const st = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), new THREE.MeshStandardMaterial({ color: '#fff3b0', emissive: '#ffd34d', emissiveIntensity: 0.8 })); const a = i * 2.4, r = 0.06 + (i % 3) * 0.04; st.position.set(Math.cos(a) * r, 0.26 + (i % 2) * 0.04, Math.sin(a) * r); head.add(st); }
    // soft glow behind the flower, and a beam for the big moment
    const glowTex = glowTexture();
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ffd9a0', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.halo.scale.setScalar(3); this.halo.position.y = 2.15; g.add(this.halo);
    const beamMat = new THREE.MeshBasicMaterial({ map: beamTexture(), color: '#fff0c8', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.55, 14, 32, 1, true), beamMat); this.beam.position.y = 2.05 + 7; this.beam.visible = false; g.add(this.beam);
    this.bloomLight = new THREE.PointLight('#ffc46b', 0, 12, 1.6); this.bloomLight.position.y = 2.4; g.add(this.bloomLight);
    this.keepsakeRoot = new THREE.Group(); this.keepsakeRoot.position.y = 2.45; g.add(this.keepsakeRoot); this.keepsakeShow = 0;
    // a pool of loose petals: drifting during focus, and a storm at full bloom
    const petalGeo = new THREE.SphereGeometry(0.09, 7, 5); petalGeo.scale(1, 0.25, 1.7);
    this.petalPool = new THREE.InstancedMesh(petalGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ff9fb8', emissiveIntensity: 0.25, roughness: 0.6, side: THREE.DoubleSide }), 220);
    this.petalPool.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.petalPool.frustumCulled = false;
    this.petalState = Array.from({ length: 220 }, () => ({ on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), life: 0, max: 1, s: 1 }));
    const hide = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < 220; i++) { this.petalPool.setMatrixAt(i, hide); this.petalPool.setColorAt(i, new THREE.Color('#ffd1dc')); }
    this.scene.add(this.petalPool);
    this.pulse = 0; this.flash = 0; this.beamT = 0; this.fovKick = 0; this.spinBoost = 0;
    delete g.add;
    this.setBloomPalette('meadow');
    return g;
  }

  setBloomPalette(theme) {
    const P = {
      meadow: { outer: '#ffc4d4', inner: '#ff8fae', glow: '#ff9fb8', core: '#ffe27a', petals: ['#ffc4d4', '#ffd9e3', '#ff9fb8', '#fff0f4'] },
      frost: { outer: '#dfeaff', inner: '#b9c8ff', glow: '#a9c4ff', core: '#fff6c9', petals: ['#e6efff', '#ffffff', '#c7d6ff', '#e9ddff'] },
      dunes: { outer: '#ffcf8a', inner: '#ff9e6b', glow: '#ffb35c', core: '#fff0a8', petals: ['#ffd59a', '#ffbf80', '#ff9e6b', '#fff0c8'] },
      tide: { outer: '#ffc3b4', inner: '#ff8f86', glow: '#ff9f8f', core: '#fff1a8', petals: ['#ffc3b4', '#bff0ea', '#ffd9cf', '#ffffff'] },
      ...NEW_PALETTES,
    }[theme] || null;
    if (!P || !this.petals) return;
    const th = THEME_INFO[theme];
    this.bedMat?.color.set(th.bed || '#7fae5f'); this.rimMat?.color.set(th.rim || '#d9cbb8');
    this.basePalette = P; this.bloomTheme = theme;
    // the world's keepsake, which rises out of the bloom when a round is done
    if (this.keepsakeTheme !== theme) {
      if (this.keepsake) { this.keepsakeRoot.remove(this.keepsake); this.keepsake.traverse(o => o.geometry?.dispose?.()); }
      this.keepsake = buildKeepsake(theme); this.keepsakeTheme = theme; this.keepsake.scale.setScalar(0.001); this.keepsakeRoot.add(this.keepsake);
    }
    this.applyPalette(this.golden ? GOLDEN : P);
  }
  applyPalette(P) {
    this.palette = P;
    for (const p of this.petals) { p.mat.color.set(p.layer ? P.inner : P.outer); p.mat.emissive.set(P.glow); }
    this.halo.material.color.set(P.glow); this.bloomLight.color.set(P.glow);
    this.core.material.color.set(P.core);
  }

  spawnPetal(pos, vel, life, color) {
    const i = this.petalState.findIndex(x => !x.on); if (i < 0) return;
    const st = this.petalState[i];
    st.on = true; st.p.copy(pos); st.v.copy(vel); st.life = 0; st.max = life; st.s = rand(0.7, 1.3);
    st.r.set(rand(0, TAU), rand(0, TAU), rand(0, TAU)); st.w.set(rand(-4, 4), rand(-4, 4), rand(-4, 4));
    const P = this.palette?.petals || ['#ffd1dc'];
    this.petalPool.setColorAt(i, new THREE.Color(color || P[i % P.length]));
    this.petalPool.instanceColor.needsUpdate = true;
  }

  // every so often a round blooms gold
  setGolden(on) { on = !!on; if (on === !!this.golden) return; this.golden = on; if (this.basePalette) this.applyPalette(on ? GOLDEN : this.basePalette); }

  // play the bloom again for someone who just came back and missed it
  replayBloom() { this.fullBloom(); }

  // a little heartbeat at 25, 50 and 75 percent
  bloomPulse(strength = 1) {
    this.pulse = 1 * strength; this.flash = Math.max(this.flash, 0.5 * strength);
    this.ringWave(0, 0, 1.6, 1.2, '#fff4c2', 3);
    for (let i = 0; i < 18 * strength; i++) { const a = rand(0, TAU); this.spawnPetal(new THREE.Vector3(0, this.headY, 0), new THREE.Vector3(Math.cos(a) * rand(1, 2.2), rand(1.5, 3), Math.sin(a) * rand(1, 2.2)), rand(2.5, 4)); }
  }

  // the round is done: the whole island blooms
  fullBloom() {
    // look at the flower for the big moment, then go back to following you
    this.bloomCamT = 4.5;
    this.flash = 1.6; this.pulse = 1.6; this.beamT = 0.001; this.fovKick = 1; this.spinBoost = 1;
    this.ringWave(0, 0, 1.6, 1.8, '#fff6dc', 6);
    setTimeout(() => this.ringWave(0, 0, 1.6, 2.4, this.palette?.glow || '#ffb3c7', 5), 280);
    for (let i = 0; i < 170; i++) {
      const a = rand(0, TAU), up = rand(3.5, 8.5), out = rand(2, 7);
      this.spawnPetal(new THREE.Vector3(rand(-0.3, 0.3), this.headY + 0.2, rand(-0.3, 0.3)), new THREE.Vector3(Math.cos(a) * out, up, Math.sin(a) * out), rand(5, 8));
    }
    // every plant does a happy little stretch
    for (const p of this.plants.values()) p.userData.pop = rand(0, 0.4);
  }

  ringWave(x, z, r0, max, color, grow = 5) {
    const m = new THREE.Mesh(new THREE.RingGeometry(r0, r0 + 0.05, 96), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.2, z); this.scene.add(m);
    this.fx.push({ ring: m, life: 0, max, grow });
  }

  setGarden(garden, force = false) {
    if (this.quietNext) { force = true; this.quietNext = false; }
    this.lastGarden = garden;
    if (!this.th) return;
    const seen = new Set();
    for (const p of garden.plants || []) {
      seen.add(p.id);
      let obj = this.plants.get(p.id);
      const turned = obj && !!obj.userData.wilted !== !!p.wilted; // wilted, or standing up again
      if (!obj || force || turned) {
        if (obj) this.plantGroup.remove(obj);
        obj = buildPlant(p, this.themeName);
        obj.position.set(p.x, 0, p.z);
        obj.rotation.y = (p.x * 13 + p.z * 7) % TAU;
        obj.userData = { g: p.g, shown: force || !this.plants.size ? p.g : 0.01, sway: Math.random() * TAU, wilted: !!p.wilted };
        this.plantGroup.add(obj); this.plants.set(p.id, obj);
        if (!force && this.plants.size > 1) this.burst(obj.position, p.wilted ? '🥀' : turned ? '🌷' : '🌱', turned ? 3 : 1);
      }
      obj.userData.g = p.g;
    }
    for (const [id, obj] of this.plants) if (!seen.has(id)) { this.plantGroup.remove(obj); this.plants.delete(id); }
    for (const L of LANDMARKS) {
      const on = (garden.totalMin || 0) >= L.at;
      if (on && !this.landmarks.has(L.id)) {
        const o = buildLandmark(L.id, this.th, this.themeName);
        const [x, z, ry] = LANDMARK_SPOTS[L.id];
        o.position.set(x, 0, z); o.rotation.y = ry; o.scale.setScalar(force ? 1 : 0.01);
        o.userData.grow = force ? 1 : 0.01;
        this.scene.add(o); this.landmarks.set(L.id, o);
        if (!force) this.burst(o.position, '✨', 4);
      } else if (!on && this.landmarks.has(L.id)) { this.scene.remove(this.landmarks.get(L.id)); this.landmarks.delete(L.id); }
    }
  }

  // ------------------------------------------------------------- avatars
  setMembers(members, meId) {
    this.me = meId;
    const seen = new Set();
    for (const m of members) {
      seen.add(m.id);
      let a = this.avatars.get(m.id);
      if (!a) {
        a = new Avatar(m.id, m.avatar, this);
        a.pos.set(m.pos[0], m.pos[1]); a.target.set(m.pos[0], m.pos[1]);
        this.scene.add(a.group); this.avatars.set(m.id, a);
        const el = document.createElement('div'); el.className = 'tag';
        el.innerHTML = '<button class="name"></button><div class="bubble" hidden></div>';
        el.querySelector('.name').addEventListener('click', e => { e.stopPropagation(); this.onAvatarTap?.(m.id); });
        this.overlay.appendChild(el); this.labels.set(m.id, el);
      } else if (JSON.stringify(a.cfg) !== JSON.stringify(m.avatar)) a.build(m.avatar);
      if (m.id !== meId && this.phase !== 'focus') a.target.set(m.pos[0], m.pos[1]);
      const el = this.labels.get(m.id);
      const name = el.querySelector('.name');
      const label = (m.mood ? m.mood + ' ' : '') + m.name + (m.id === meId ? ' (you)' : '');
      if (name.dataset.l !== label + m.level) {
        name.dataset.l = label + m.level;
        name.textContent = label;
        const lv = document.createElement('span'); lv.className = 'lv'; lv.textContent = m.level || 1; name.appendChild(lv);
      }
      el.dataset.status = m.online ? m.status : 'offline';
      el.classList.toggle('me', m.id === meId);
      a.group.visible = true;
      a.dim = !m.online;
    }
    for (const [id, a] of this.avatars) if (!seen.has(id)) { a.remove(); this.avatars.delete(id); this.labels.get(id)?.remove(); this.labels.delete(id); }
  }

  moveMember(id, pos) {
    const a = this.avatars.get(id);
    if (a && id !== this.me && this.phase !== 'focus') a.target.set(pos[0], pos[1]);
  }

  setPhase(phase, progress) {
    if (phase !== this.phase) {
      const wasFocus = this.phase === 'focus';
      this.phase = phase;
      for (const a of this.avatars.values()) { a.task = null; a.manual = false; }
      if (wasFocus && phase === 'break') this.fullBloom();
    }
    this.progress = progress;
  }

  emote(id, kind) { this.avatars.get(id)?.play(kind); }

  // the closest friend within reach of my character, for gentle interactions
  nearby(range = 1.8) {
    const me = this.avatars.get(this.me); if (!me) return null;
    let best = null, bd = range;
    for (const [id, a] of this.avatars) { if (id === this.me || a.dim) continue; const d = a.pos.distanceTo(me.pos); if (d < bd) { bd = d; best = id; } }
    return best;
  }

  say(id, text, kind = 'thought', ms = 6000) {
    const el = this.labels.get(id); if (!el) return;
    const b = el.querySelector('.bubble');
    b.textContent = text; b.className = 'bubble ' + kind; b.hidden = false;
    clearTimeout(b._t); b._t = setTimeout(() => (b.hidden = true), ms);
  }

  float(id, emoji) {
    const a = this.avatars.get(id); if (!a) return;
    const p = a.group.position.clone(); p.y += a.headY;
    this.spawnEmoji(p, emoji, 1);
  }

  spawnEmoji(worldPos, emoji, scale = 1) {
    const el = document.createElement('div'); el.className = 'floaty'; el.textContent = emoji;
    el.style.fontSize = 26 * scale + 'px';
    this.overlay.appendChild(el);
    this.fx.push({ el, pos: worldPos.clone(), vy: rand(0.9, 1.4), vx: rand(-0.3, 0.3), life: 0, max: 2.2 });
  }

  burstAt(x, y, z, emoji, n) { this.burst(new THREE.Vector3(x, y, z), emoji, n); }

  burst(pos, emoji, n = 6) { for (let i = 0; i < n; i++) { const p = pos.clone(); p.x += rand(-0.6, 0.6); p.y += rand(0.5, 1.5); p.z += rand(-0.6, 0.6); this.spawnEmoji(p, emoji, rand(0.7, 1.1)); } }

  droplet(group, heading) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), M('#8fd3ff'));
    d.position.copy(group.position).add(new THREE.Vector3(Math.sin(heading) * 0.85 + Math.cos(heading) * 0.15, 0.7, Math.cos(heading) * 0.85 - Math.sin(heading) * 0.15));
    this.scene.add(d);
    this.fx.push({ mesh: d, vy: 0, life: 0, max: 0.6 });
  }

  zzz(a) { const p = a.group.position.clone(); p.y += a.headY; this.spawnEmoji(p, 'z', 0.7); }

  focusOn(id) {
    const a = this.avatars.get(id); if (!a) return;
    this.followId = id; this.controls.autoRotate = false;
  }

  // ------------------------------------------------------------- input
  bindInput() {
    let down = null;
    this.canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; this.controls.autoRotate = false; this.followId = null; });
    this.canvas.addEventListener('pointerup', e => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      if (moved < 8 && performance.now() - down.t < 450) this.tap(e);
      down = null;
    });
    addEventListener('keydown', e => { if (e.target.closest?.('input,textarea,select') || document.body.classList.contains('arcOn')) return; const k = e.key.toLowerCase(); if ('wasd'.includes(k) || k.startsWith('arrow')) { this.keys.add(k); this.followId = this.me; e.preventDefault(); } });
    addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.keys.clear());
  }

  tap(e) {
    const r = this.canvas.getBoundingClientRect();
    const v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(v, this.camera);
    // avatars first
    for (const [id, a] of this.avatars) {
      if (this.raycaster.intersectObject(a.group, true).length) { this.onAvatarTap?.(id); return; }
    }
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit)) {
      const len = Math.hypot(hit.x, hit.z);
      if (len < 9.6) { this.ripple(hit); this.onGroundTap?.(hit.x, hit.z); }
    }
  }

  ripple(p) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.28, 24), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(p.x, 0.03, p.z); this.scene.add(m);
    this.fx.push({ ring: m, life: 0, max: 0.6 });
  }

  walkMe(x, z) {
    const a = this.avatars.get(this.me); if (!a) return;
    a.manual = true; a.task = null; a.target.set(x, z);
  }

  // ------------------------------------------------------------- loop
  // under the focus screen the world only needs a gentle 20 fps, which saves battery
  setThrottle(on) { this.throttle = !!on; }
  // sample frame times for a few seconds, to spot phones that struggle
  perfCheck() { this._fs = []; }
  slow() { const a = [...(this._fs || [])].sort((x, y) => x - y); return a.length >= 30 && a[a.length >> 1] > 1 / 26; }
  frame() {
    if (this.covered) return;
    if (this.throttle && (this._sk = ((this._sk || 0) + 1) % 3)) return;
    const dt = Math.min(0.05, this.clock.getDelta());
    if (this._fs && this._fs.length < 300 && !this.throttle) this._fs.push(dt);
    const t = this.clock.elapsedTime;
    // keyboard walking
    const me = this.avatars.get(this.me);
    if (me && this.keys.size) {
      const f = new THREE.Vector3(); this.camera.getWorldDirection(f); f.y = 0; f.normalize();
      const rt = new THREE.Vector3(-f.z, 0, f.x);
      const mv = new THREE.Vector3();
      if (this.keys.has('w') || this.keys.has('arrowup')) mv.add(f);
      if (this.keys.has('s') || this.keys.has('arrowdown')) mv.sub(f);
      if (this.keys.has('d') || this.keys.has('arrowright')) mv.add(rt);
      if (this.keys.has('a') || this.keys.has('arrowleft')) mv.sub(rt);
      if (mv.lengthSq()) {
        mv.normalize().multiplyScalar(1.2);
        let nx = me.pos.x + mv.x, nz = me.pos.y + mv.z;
        const l = Math.hypot(nx, nz); if (l > 9) { nx *= 9 / l; nz *= 9 / l; }
        me.manual = true; me.task = null; me.target.set(nx, nz);
        if (t - (this.lastKeySend || 0) > 0.25) { this.lastKeySend = t; this.onGroundTap?.(nx, nz, true); }
      }
    }
    for (const a of this.avatars.values()) {
      a.update(dt, t, this.phase);
      a.updatePet(dt, t, this.phase);
      a.group.traverse(o => { if (o.isMesh && o.material.opacity !== undefined && o.material.transparent === false) {} });
    }
    // plants grow toward their size, and sway
    for (const p of this.plants.values()) {
      const u = p.userData;
      u.shown = lerp(u.shown, u.g, Math.min(1, dt * 1.5));
      let s = 0.35 + u.shown * 0.95;
      if (u.pop != null) { u.pop += dt; const k = u.pop - 0.4; if (k > 0) s *= 1 + Math.sin(Math.min(k, 0.6) / 0.6 * Math.PI) * 0.22; if (u.pop > 1.1) u.pop = null; }
      p.scale.setScalar(s);
      p.rotation.z = Math.sin(t * 1.3 + u.sway) * 0.04;
    }
    for (const l of this.landmarks.values()) {
      if (l.userData.grow < 1) { l.userData.grow = Math.min(1, l.userData.grow + dt * 0.8); const k = l.userData.grow; l.scale.setScalar(k < 1 ? 1 - Math.pow(1 - k, 3) * Math.cos(k * 8) * 0.2 : 1); }
      if (l.userData.spin) l.userData.spin.rotation.z += dt * 0.8;
      if (l.userData.ticks) for (const f of l.userData.ticks) f(t, dt);
    }
    // the bloom opens with focus progress, and bursts at the end
    const open = this.phase === 'focus' ? this.progress : this.phase === 'break' ? 1 : 0.04;
    this.bloomOpen = lerp(this.bloomOpen ?? 0, open, Math.min(1, dt * 1.6));
    const o = this.bloomOpen, focusing = this.phase === 'focus';
    const late = focusing ? Math.max(0, (this.progress - 0.75) / 0.25) : 0; // the last stretch glows and trembles
    this.pulse = Math.max(0, this.pulse - dt * 1.4);
    this.flash = Math.max(0, this.flash - dt * 1.1);
    this.spinBoost = Math.max(0, this.spinBoost - dt * 0.35);
    const kick = Math.sin(this.pulse * Math.PI) * 0.18 * Math.min(1, this.pulse);
    this.petals?.forEach(({ hinge, mat, layer, tilt0 }, i) => {
      const openA = layer ? lerp(tilt0, 0.95, o) : lerp(tilt0, 1.38, o);
      hinge.rotation.x = openA + Math.sin(t * 2 + i) * (0.025 + late * 0.04) + kick * 0.6;
      mat.emissiveIntensity = 0.12 + o * 0.45 + late * 0.35 + this.flash * 0.6;
    });
    const sc = 0.82 + o * 0.38 + kick + late * Math.sin(t * 6) * 0.015;
    this.bloomHead.scale.setScalar(sc);
    this.bloomHead.rotation.y += dt * (0.12 + this.spinBoost * 2.2);
    this.core.material.emissiveIntensity = 0.5 + o * 0.8 + late * 0.8 + this.flash;
    this.halo.material.opacity = Math.min(0.95, (focusing ? 0.12 + o * 0.35 + late * 0.35 : this.phase === 'break' ? 0.22 : 0.05) + this.flash * 0.5 + Math.sin(t * 2.2) * 0.03 * o);
    this.halo.scale.setScalar(2.2 + o * 2.4 + late * 1.2 + this.flash * 4);
    this.bloomLight.intensity = (focusing ? 0.8 + o * 5 + late * 5 + Math.sin(t * 3) * 0.4 : this.phase === 'break' ? 2 : 0.4) + this.flash * 30;
    // the keepsake floats up during the break and tucks back in for focus
    if (this.keepsake) {
      const want = this.phase === 'break' ? 1 : 0;
      this.keepsakeShow = lerp(this.keepsakeShow, want, Math.min(1, dt * (want ? 1.4 : 3)));
      const k = this.keepsakeShow, pop = Math.sin(Math.min(1, k) * Math.PI) * 0.25;
      this.keepsake.scale.setScalar(Math.max(0.001, k * (1 + pop)));
      this.keepsake.visible = k > 0.01;
      this.keepsake.position.y = k * 0.9 + Math.sin(t * 1.6) * 0.08 * k;
      this.keepsake.rotation.y += dt * 0.9;
    }
    const lit = focusing ? Math.round(this.progress * this.ringDots.length) : this.phase === 'break' ? this.ringDots.length : 0;
    this.ringDots.forEach((d, i) => { const on = i < lit; d.material.opacity = on ? 0.95 : 0.16; d.scale.setScalar(on ? 1.25 + (i === lit - 1 ? Math.sin(t * 6) * 0.35 : 0) : 1); });
    // the light beam at full bloom
    if (this.beamT > 0) {
      this.beamT += dt; const k = this.beamT;
      this.beam.visible = true;
      this.beam.material.opacity = Math.max(0, k < 0.25 ? k * 2.4 : 0.6 - (k - 0.25) * 0.24);
      this.beam.scale.set(1 + k * 0.4, 1, 1 + k * 0.4);
      if (k > 2.8) { this.beamT = 0; this.beam.visible = false; }
    }
    // a gentle zoom on the big moment
    if (this.fovKick > 0) { this.fovKick = Math.max(0, this.fovKick - dt * 0.7); const base = this.canvas.parentElement.clientWidth < 600 ? 52 : 42; this.camera.fov = base - Math.sin(this.fovKick * Math.PI) * 5; this.camera.updateProjectionMatrix(); }
    // petals drift up while you focus, more as the round nears its end
    if (focusing && Math.random() < dt * (0.4 + o * 2.5 + late * 6)) { const a = rand(0, TAU); this.spawnPetal(new THREE.Vector3(Math.cos(a) * 0.6, this.headY + 0.2, Math.sin(a) * 0.6), new THREE.Vector3(Math.cos(a) * rand(0.2, 0.6), rand(0.5, 1.1), Math.sin(a) * rand(0.2, 0.6)), rand(3, 5)); }
    if (this.petalPool) {
      const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), hide = new THREE.Matrix4().makeScale(0, 0, 0);
      let dirty = false;
      this.petalState.forEach((st, i) => {
        if (!st.on) return;
        dirty = true; st.life += dt;
        st.v.y -= dt * 2.2; st.v.multiplyScalar(1 - dt * 1.1);
        st.v.x += Math.sin(t * 1.7 + i) * dt * 0.8; st.v.z += Math.cos(t * 1.3 + i) * dt * 0.8; // flutter
        st.p.addScaledVector(st.v, dt);
        if (st.p.y < 0.05) { st.p.y = 0.05; st.v.set(0, 0, 0); st.w.multiplyScalar(0.9); }
        st.r.x += st.w.x * dt; st.r.y += st.w.y * dt; st.r.z += st.w.z * dt;
        const fade = st.life > st.max - 1 ? Math.max(0, st.max - st.life) : 1;
        q.setFromEuler(st.r); sv.setScalar(st.s * fade);
        this.petalPool.setMatrixAt(i, mtx.compose(st.p, q, sv));
        if (st.life >= st.max) { st.on = false; this.petalPool.setMatrixAt(i, hide); }
      });
      if (dirty) this.petalPool.instanceMatrix.needsUpdate = true;
    }
    // particles
    if (this.particleSys) {
      const pa = this.particleSys.geometry.attributes.position, k = this.particleSys.userData.kind;
      for (let i = 0; i < pa.count; i++) {
        let x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
        if (k === 'snow') { y -= dt * (0.6 + (i % 5) * 0.12); x += Math.sin(t + i) * dt * 0.2; if (y < 0) y = 12; }
        else if (k === 'bubbles') { y += dt * 0.4; if (y > 10) y = 0; }
        else if (k === 'confetti') { y -= dt * (0.5 + (i % 4) * 0.2); x += Math.sin(t * 2 + i) * dt * 0.6; z += Math.cos(t * 1.7 + i) * dt * 0.4; if (y < 0) { y = 12; x = rand(-12, 12); z = rand(-12, 12); } }
        else if (k === 'chalk') { y += Math.sin(t * 0.6 + i) * dt * 0.1; x += Math.sin(t * 0.3 + i) * dt * 0.2; if (y < 0.3) y = 3; }
        else if (k === 'rain') { y -= dt * (9 + (i % 4)); x += dt * 0.8; if (y < 0) { y = 12; x = rand(-14, 14); } }
        else if (k === 'rise') { y += dt * (0.6 + (i % 5) * 0.15); x += Math.sin(t * 2 + i) * dt * 0.15; if (y > 12) { y = 0; x = rand(-12, 12); z = rand(-12, 12); } }
        else if (k === 'embers') { y += dt * (0.8 + (i % 6) * 0.2); x += Math.sin(t * 1.3 + i) * dt * 0.5; z += Math.cos(t * 1.1 + i) * dt * 0.3; if (y > 11) { y = 0; x = rand(-13, 13); z = rand(-13, 13); } }
        else { x += Math.sin(t * 0.5 + i) * dt * 0.25; y += Math.cos(t * 0.7 + i * 1.3) * dt * 0.15; z += Math.cos(t * 0.4 + i) * dt * 0.25; if (y < 0.3) y = 0.3; if (y > 8) y = 7.5; }
        pa.setXYZ(i, x, y, z);
      }
      pa.needsUpdate = true;
      if (k === 'fireflies' || k === 'sparkle') this.particleSys.material.opacity = 0.55 + Math.sin(t * 2) * 0.3;
      if (k === 'embers') this.particleSys.material.opacity = 0.7 + Math.sin(t * 5) * 0.2;
    }
    if (this.sea) this.sea.rotation.z = Math.sin(t * 0.1) * 0.02, (this.sea.position.y = -0.7 + Math.sin(t * 0.8) * 0.06);
    if (this.aurora) this.aurora.material.uniforms.t.value = t;
    for (const f of this.ticks || []) f(t, dt);
    // camera follow
    if (this.bloomCamT > 0) {
      this.bloomCamT -= dt;
      this.controls.target.lerp(new THREE.Vector3(0, 2.6, 0), Math.min(1, dt * 2.5));
    } else if (!this.space && this.followId && this.avatars.has(this.followId)) {
      const a = this.avatars.get(this.followId).group.position;
      this.controls.target.lerp(new THREE.Vector3(a.x * 0.7, 1.3, a.z * 0.7), Math.min(1, dt * 3));
    } else this.controls.target.lerp(new THREE.Vector3(0, 1.2, 0), Math.min(1, dt * 1.2));
    this.controls.update();
    if (this.space) this.frameSpace(dt);
    this.clearView(dt);
    this.renderer.render(this.scene, this.camera);
    this.updateOverlay(dt);
  }

  project(v) {
    const p = v.clone().project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.overlay.clientWidth, y: (-p.y * 0.5 + 0.5) * this.overlay.clientHeight, on: p.z < 1 };
  }

  updateOverlay(dt) {
    // Name tags: the nearest keeps its spot, and any tag that would sit on top of
    // a nearer one slides up just enough to stay readable.
    this._lf = (this._lf || 0) + 1;
    const tags = [];
    for (const [id, el] of this.labels) {
      const a = this.avatars.get(id); if (!a) continue;
      const p = a.group.position.clone(); p.y += a.headY;
      const s = this.project(p);
      if (!el._w || this._lf % 30 === 0) { el._w = el.querySelector('.name')?.offsetWidth || 80; el._h = (el.querySelector('.name')?.offsetHeight || 22) + 3; }
      tags.push({ el, a, s, d: this.camera.position.distanceToSquared(p) });
    }
    // A long name near the side slides in, so it can be read. Someone out of view keeps their place out there.
    const wide = this.canvas?.clientWidth || innerWidth;
    for (const t of tags) { const half = t.el._w / 2 + 6; if (t.s.x > 0 && t.s.x < wide && wide > half * 2) t.s.x = Math.max(half, Math.min(wide - half, t.s.x)); }
    tags.sort((x, y) => x.d - y.d);
    const placed = [];
    for (const t of tags) {
      let y = t.s.y;
      for (let pass = 0; pass < 4; pass++) {
        const hit = placed.find(q => Math.abs(q.x - t.s.x) < (q.w + t.el._w) / 2 - 4 && Math.abs(q.y - y) < Math.min(q.h, t.el._h));
        if (!hit) break;
        y = hit.y - Math.min(hit.h, t.el._h);
      }
      const want = y - t.s.y;
      t.el._oy = t.el._oy == null ? want : t.el._oy + (want - t.el._oy) * Math.min(1, dt * 10);
      if (t.s.on) placed.push({ x: t.s.x, y: t.s.y + t.el._oy, w: t.el._w, h: t.el._h });
      t.el.style.transform = `translate(${t.s.x}px, ${(t.s.y + t.el._oy).toFixed(1)}px)`;
      t.el.style.visibility = t.s.on ? 'visible' : 'hidden';
      t.el.style.opacity = t.a.dim ? 0.45 : 1;
    }
    this.fx = this.fx.filter(f => {
      f.life += dt;
      const done = f.life >= f.max;
      if (f.el) {
        f.pos.y += f.vy * dt; f.pos.x += f.vx * dt;
        const s = this.project(f.pos);
        f.el.style.transform = `translate(${s.x}px, ${s.y}px) scale(${1 + f.life * 0.2})`;
        f.el.style.opacity = String(1 - Math.pow(f.life / f.max, 2));
        if (done) f.el.remove();
      } else if (f.mesh) {
        f.vy -= dt * 6; f.mesh.position.y += f.vy * dt;
        if (done) { this.scene.remove(f.mesh); }
      } else if (f.ring) {
        f.ring.scale.setScalar(1 + f.life * (f.grow || 5)); f.ring.material.opacity = 0.85 * (1 - f.life / f.max) ** 1.5;
        if (done) { this.scene.remove(f.ring); f.ring.geometry.dispose(); f.ring.material.dispose(); }
      }
      return !done;
    });
  }
}

function tuft(color) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.ConeGeometry(0.05, rand(0.25, 0.45), 3), M(color)); b.position.set(rand(-0.08, 0.08), 0.15, rand(-0.08, 0.08)); b.rotation.z = rand(-0.3, 0.3); g.add(b); }
  return g;
}
function blossomTree() {
  const g = new THREE.Group();
  const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.25, 1.8, 6), M('#8a5a3b')); tr.position.y = 0.9; g.add(tr);
  const c = ['#ffc3d2', '#ffd8e2', '#ffb0c4'];
  for (let i = 0; i < 4; i++) { const l = new THREE.Mesh(new THREE.IcosahedronGeometry(rand(0.6, 0.9), 0), M(c[i % 3])); l.position.set(rand(-0.5, 0.5), 2 + rand(0, 0.6), rand(-0.5, 0.5)); g.add(l); }
  g.scale.setScalar(rand(0.8, 1.2)); return g;
}
function pine() {
  const g = new THREE.Group();
  const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.7, 6), M('#6b4a32')); tr.position.y = 0.35; g.add(tr);
  for (let i = 0; i < 3; i++) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(1 - i * 0.25, 1.1, 7), M('#3f6d5a')); c.position.y = 1 + i * 0.6; g.add(c);
    const s = new THREE.Mesh(new THREE.ConeGeometry((1 - i * 0.25) * 0.55, 0.45, 7), M('#ffffff')); s.position.y = 1.35 + i * 0.6; g.add(s);
  }
  g.scale.setScalar(rand(0.8, 1.3)); return g;
}
function cactus() {
  const g = new THREE.Group(); const m = M('#5d9a5d');
  const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.4, 4, 8), m); b.position.y = 0.9; g.add(b);
  for (const s of [-1, 1]) { const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.5, 4, 8), m); a.position.set(s * 0.45, 1 + s * 0.2, 0); g.add(a); const j = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.25, 4, 8), m); j.rotation.z = Math.PI / 2; j.position.set(s * 0.3, 0.75 + s * 0.2, 0); g.add(j); }
  const f = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), M('#ff8fb1')); f.position.y = 1.85; g.add(f);
  return g;
}
function palm() {
  const g = new THREE.Group();
  for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.16 - i * 0.012, 0.18 - i * 0.012, 0.5, 6), M(i % 2 ? '#a8784f' : '#9a6a45')); s.position.set(i * 0.06, 0.25 + i * 0.48, 0); s.rotation.z = -0.06 * i; g.add(s); }
  for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 4), M('#4caf6a')); l.scale.set(1.6, 0.12, 0.45); const a = (i / 6) * TAU; l.position.set(0.4 + Math.cos(a) * 0.65, 3.05, Math.sin(a) * 0.65); l.rotation.y = -a; l.rotation.z = -0.35; g.add(l); }
  return g;
}

// A small turntable view of one avatar, used in the character editor.
export class AvatarPreview {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 2, 0.1, 50);
    this.target = new THREE.Vector3(0, 1.02, 0);
    this.scene.add(new THREE.HemisphereLight('#fff3e0', '#c9a089', 1.6));
    const d = new THREE.DirectionalLight('#ffffff', 1.6); d.position.set(2, 4, 3); this.scene.add(d);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.1, 0.16, 32), M('#9cc57a')); base.position.y = -0.08; this.scene.add(base);
    this.fake = { plants: new Map(), groundY: () => 0, droplet() {}, zzz() {}, burst() {}, scene: this.scene };
    this.avatar = null; this.t = 0; this.running = true;
    // Size from the element itself, so the character stays centred however the
    // dialog animates in or the phone rotates.
    this.fit = () => {
      const w = canvas.clientWidth || canvas.parentElement?.clientWidth || 300, h = canvas.clientHeight || canvas.parentElement?.clientHeight || 160;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      // keep the whole character (and pet) in view: back the camera off on narrow frames
      const fov = THREE.MathUtils.degToRad(this.camera.fov), needH = 2.75, needW = 2.6; // room above for hats and a jump
      const dist = Math.max(needH / 2 / Math.tan(fov / 2), needW / 2 / (Math.tan(fov / 2) * this.camera.aspect)) + 1.2;
      this.camera.position.set(0, this.target.y + 0.4, dist);
      this.camera.lookAt(this.target);
      this.camera.updateProjectionMatrix();
    };
    this.fit();
    this.ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => this.fit()) : null;
    this.ro?.observe(canvas);
    let last = performance.now();
    const loop = now => {
      if (!this.running) return;
      const dt = Math.min(0.05, ((now || performance.now()) - last) / 1000); last = now || performance.now();
      if (!this.ro) { const w = canvas.clientWidth, h = canvas.clientHeight; if (w && (this.lastW !== w || this.lastH !== h)) { this.lastW = w; this.lastH = h; this.fit(); } }
      this.t += dt;
      try {
        if (this.avatar) { this.avatar.update(dt, this.t, 'idle'); this.avatar.group.position.set(this.avatar.pet ? -0.3 : 0, 0, 0); this.avatar.group.rotation.y = Math.sin(this.t * 0.8) * 0.6; if (this.avatar.pet) { this.avatar.pet.position.set(0.75, 0, 0.35); this.avatar.pet.rotation.y = -0.6 + Math.sin(this.t) * 0.3; const b = this.avatar.pet.userData.body; b.position.y = (Math.max(0, Math.sin(this.t * 2.4)) ** 8) * 0.25 + (this.avatar.pet.userData.floaty ? 0.15 : 0); } }
        if (this.solo) { const b = this.solo.userData.body; this.solo.rotation.y = Math.sin(this.t * 0.9) * 0.7; b.position.y = Math.abs(Math.sin(this.t * 3)) ** 3 * 0.12 + (this.solo.userData.floaty ? Math.sin(this.t * 2) * 0.05 : 0); if (this.solo.userData.tail) this.solo.userData.tail.rotation.y = Math.sin(this.t * 4) * 0.4; }
        this.renderer.render(this.scene, this.camera);
      } catch (e) { console.warn('preview', e); }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
  set(cfg) {
    if (this.avatar) this.avatar.remove();
    this.avatar = new Avatar('preview', cfg, this.fake);
    this.avatar.alwaysTrail = true;
    this.scene.add(this.avatar.group);
  }
  // Just a pet, close up.
  showPet(kind) { this.solo = buildPet(kind); this.solo.scale.setScalar(2.1); this.scene.add(this.solo); }
  wave() { this.avatar?.play('cheer'); }
  dispose() { this.running = false; this.ro?.disconnect(); this.renderer.dispose(); }
}
