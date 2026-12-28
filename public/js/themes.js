// Four extra worlds: Neon Heights (a cyberpunk city where focus builds
// towers and tech), Coral Deep (an underwater reef), Moonspell Academy
// (a witchy school of candles, books and potions) and Cinder Peaks (a
// hellfire island with flowing magma). Each one has its own sky, props,
// moving details, "plants" that grow from focus, and landmarks.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const CACHE = {};
const M = (color, extra = {}) => { const k = color + JSON.stringify(extra); return (CACHE[k] ||= new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0, flatShading: true, ...extra })); };
const glow = (color, i = 1.4, extra = {}) => M(color, { emissive: color, emissiveIntensity: i, ...extra });
const basic = (color, extra = {}) => { const k = 'b' + color + JSON.stringify(extra); return (CACHE[k] ||= new THREE.MeshBasicMaterial({ color, ...extra })); };
function mesh(geo, mat, x = 0, y = 0, z = 0, parent) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; if (parent) parent.add(m); return m; }
function tint(hex, amt) { const c = new THREE.Color(hex), h = {}; c.getHSL(h); c.setHSL(h.h, Math.min(1, h.s + 0.1), Math.max(0, Math.min(1, h.l + amt))); return '#' + c.getHexString(); }

export const NEW_THEMES = {
  neon: { label: 'Neon Heights', sky: ['#3a1450', '#1b1245', '#05060f'], ground: '#2f2b4d', hemiI: 1, dirt: '#3a2f5a', rock: '#2b2840', fog: '#2a1546', fogNear: 30, fogFar: 120, sun: '#b48cff', hemi: ['#8a6bff', '#1a1030'], particle: 'rain', night: true, bed: '#2d2a4a', rim: '#7af5ff', path: '#3a3560' },
  reef: { label: 'Coral Deep', sky: ['#0a5d78', '#0a4a6e', '#031a35'], ground: '#c9b384', dirt: '#a88f62', rock: '#5f7f7c', fog: '#0c5873', fogNear: 16, fogFar: 80, sun: '#bdefff', sunI: 1.3, hemiI: 0.8, hemi: ['#7fe0f0', '#173f57'], particle: 'rise', night: false, bed: '#d9c79c', rim: '#f0e2c4', path: '#d8c393' },
  arcane: { label: 'Moonspell Academy', sky: ['#4a3370', '#24183f', '#0b0818'], ground: '#6a8a62', hemiI: 1.15, sunI: 1.4, dirt: '#5a4636', rock: '#5d5470', fog: '#2c2244', fogNear: 30, fogFar: 125, sun: '#cdb8ff', hemi: ['#b9a6ff', '#2a2033'], particle: 'sparkle', night: true, bed: '#4d6a48', rim: '#c9b98f', path: '#6b5a44' },
  ember: { label: 'Cinder Peaks', sky: ['#6a1a0c', '#2b0a0a', '#0d0405'], ground: '#2e2422', dirt: '#4a2a1f', rock: '#1e1716', fog: '#3d0f08', fogNear: 26, fogFar: 115, sun: '#ff9a5a', hemi: ['#ff7a3c', '#200808'], particle: 'embers', night: true, bed: '#3a2b27', rim: '#5a463e', path: '#4a3a33' },
  beat: { label: 'Beat Block', sky: ['#ff9a8a', '#8a3a8e', '#1d1240'], ground: '#4a4a5c', dirt: '#33334a', rock: '#3d3d52', fog: '#4a2050', fogNear: 30, fogFar: 130, sun: '#ffc6a8', sunI: 1.5, hemiI: 1.05, hemi: ['#ffb8d8', '#2a1a40'], particle: 'confetti', night: true, bed: '#2b2b3d', rim: '#ffd34d', path: '#5a5a70' },
  gym: { label: 'Iron Grove', sky: ['#ffe3b3', '#ffb36b', '#5a8ed6'], ground: '#3d4a52', dirt: '#2e383f', rock: '#56636b', fog: '#f1c59a', fogNear: 36, fogFar: 140, sun: '#fff1d6', hemi: ['#fff0dc', '#3a4a52'], particle: 'chalk', night: false, bed: '#2e383f', rim: '#ffcf3a', path: '#55646d' },
};

export const NEW_PALETTES = {
  beat: { outer: '#ffd34d', inner: '#ff4fa3', glow: '#ff7ac8', core: '#ffffff', petals: ['#ffd34d', '#ff4fa3', '#7af5ff', '#b48cff'] },
  gym: { outer: '#ffcf3a', inner: '#ff7a3c', glow: '#ffb347', core: '#fffbe6', petals: ['#ffcf3a', '#ff7a3c', '#7fd1ff', '#ffffff'] },
  neon: { outer: '#ff4fd8', inner: '#7af5ff', glow: '#ff4fd8', core: '#fff27a', petals: ['#ff4fd8', '#7af5ff', '#b48cff', '#ffffff'] },
  reef: { outer: '#ffb0a0', inner: '#ff7aa8', glow: '#7ff0ff', core: '#fff6c0', petals: ['#ffb0a0', '#ff7aa8', '#9ff0ff', '#fff0f4'] },
  arcane: { outer: '#d9c8ff', inner: '#8f6bff', glow: '#b48cff', core: '#fff1b0', petals: ['#e4d8ff', '#b48cff', '#fff1b0', '#ffffff'] },
  ember: { outer: '#ff9a3c', inner: '#ff4b1f', glow: '#ff6a2a', core: '#fff0a0', petals: ['#ffb347', '#ff6a2a', '#ffd27a', '#ff3b1f'] },
};

// What each landmark is called in each new world.
export const LANDMARK_LABELS = {
  neon: { bench: 'A glowing bench', lanterns: 'A neon arch', pond: 'A hologram fountain', cabin: 'A late-night noodle stall', windmill: 'A radio mast', bigtree: 'The tower' },
  reef: { bench: 'A treasure chest', lanterns: 'Jellyfish lanterns', pond: 'A giant pearl clam', cabin: 'A sunken ship', windmill: 'An old lighthouse', bigtree: 'The great coral tree' },
  arcane: { bench: 'A bubbling cauldron', lanterns: 'A ring of floating candles', pond: 'A moonlit scrying pool', cabin: 'A potion shop', windmill: 'The wizard’s tower', bigtree: 'The ancient star willow' },
  beat: { bench: 'A boombox bench', lanterns: 'A stage light rig', pond: 'A glowing dance floor', cabin: 'A record shop', windmill: 'A speaker tower', bigtree: 'The main stage' },
  gym: { bench: 'A bench press', lanterns: 'A pull-up bar', pond: 'A cold plunge pool', cabin: 'A smoothie bar', windmill: 'A climbing wall', bigtree: 'The champion’s podium' },
  ember: { bench: 'An obsidian throne', lanterns: 'A fire gate', pond: 'A lava pool', cabin: 'A blacksmith’s forge', windmill: 'A little volcano', bigtree: 'The ember tree' },
};

// --------------------------------------------------------------- shaders
function lavaMaterial(scale = 1) {
  return new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, s: { value: scale } },
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float t; uniform float s; varying vec2 u;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){ vec2 p = u * 14.0 * s; float a = n(p + vec2(t*0.15, t*0.4)) * 0.6 + n(p*2.3 - vec2(t*0.3, t*0.1)) * 0.4;
        float crack = smoothstep(0.42, 0.5, a) * (1.0 - smoothstep(0.5, 0.62, a));
        vec3 crust = vec3(0.12, 0.04, 0.03); vec3 hot = mix(vec3(1.0, 0.35, 0.05), vec3(1.0, 0.85, 0.3), n(p*3.0 + t));
        vec3 col = mix(hot * (0.75 + 0.25 * sin(t*2.0 + a*6.0)), crust * (0.7 + 0.6 * n(p*0.7)), smoothstep(0.28, 0.4, a));
        col += hot * crack * 0.9; gl_FragColor = vec4(col, 1.0); }`,
  });
}
function causticMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float t; varying vec2 u;
      void main(){ vec2 p = (u - 0.5) * 22.0; float c = 0.0;
        for (int i = 0; i < 3; i++) { float fi = float(i); p += vec2(sin(t*0.5 + p.y*0.7 + fi), cos(t*0.4 + p.x*0.6 - fi)) * 0.6; c += 0.5 / abs(sin(p.x + t*0.3) * sin(p.y - t*0.2) + 1.2); }
        float edge = 1.0 - smoothstep(0.38, 0.5, length(u - 0.5));
        gl_FragColor = vec4(vec3(0.55, 0.95, 1.0) * pow(c / 3.0, 5.0) * 0.32 * edge, 1.0); }`,
  });
}
function windowTexture(seed = 1, lit = ['#7af5ff', '#ff4fd8', '#ffe27a', '#b48cff']) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d'); g.fillStyle = '#141226'; g.fillRect(0, 0, 64, 128);
  for (let y = 4; y < 124; y += 8) for (let x = 4; x < 60; x += 8) { if (Math.random() < 0.38) { g.fillStyle = pick(lit); g.globalAlpha = rand(0.5, 1); g.fillRect(x, y, 5, 4); } }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; return t;
}
let WIN_TEX;
const winTex = () => (WIN_TEX ||= [windowTexture(1), windowTexture(2), windowTexture(3)]);
function gradTex(stops) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 128;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 128, 0, 0);
  stops.forEach(([o, col]) => gr.addColorStop(o, col)); g.fillStyle = gr; g.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function softDot() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
let DOT; const dot = () => (DOT ||= softDot());
const flame = (color, s = 0.35) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.setScalar(s); return sp; };

// ------------------------------------------------------------- decorate
// ring(n, rMin, rMax, fn) places props around the island edge.
export function decorateNew(name, th, G, ring, ticks, addStars) {
  if (name === 'neon') {
    // glowing street grid on the ground
    const pts = [];
    for (let i = -10; i <= 10; i += 1.25) { const w = Math.sqrt(Math.max(0, 100 - i * i)); pts.push(i, 0, -w, i, 0, w, -w, 0, i, w, 0, i); }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const grid = new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: '#6b4cff', transparent: true, opacity: 0.35 })); grid.position.y = 0.02; G.add(grid);
    const edge = new THREE.Mesh(new THREE.TorusGeometry(10.55, 0.06, 8, 96), basic('#ff4fd8')); edge.rotation.x = Math.PI / 2; edge.position.y = 0.02; G.add(edge);
    const edge2 = new THREE.Mesh(new THREE.TorusGeometry(10.2, 0.03, 6, 96), basic('#7af5ff')); edge2.rotation.x = Math.PI / 2; edge2.position.y = -1.1; G.add(edge2);
    ticks.push(t => { edge.material.color.setHSL(0.86 + Math.sin(t * 0.6) * 0.04, 1, 0.62); grid.material.opacity = 0.28 + Math.sin(t * 1.3) * 0.08; });
    // the skyline: towers with lit windows and neon trims
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * TAU + rand(-0.05, 0.05), r = rand(32, 62), h = rand(10, 46), w = rand(3, 7);
      const m = new THREE.MeshStandardMaterial({ color: '#1a1830', emissive: '#ffffff', emissiveMap: pick(winTex()), emissiveIntensity: 0.9, roughness: 0.7 });
      m.emissiveMap = m.emissiveMap.clone(); m.emissiveMap.repeat.set(w / 4, h / 8); m.emissiveMap.wrapS = m.emissiveMap.wrapT = THREE.RepeatWrapping; m.emissiveMap.needsUpdate = true;
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), m); b.position.set(Math.cos(a) * r, h / 2 - 6, Math.sin(a) * r); b.rotation.y = -a; G.add(b);
      if (i % 3 === 0) { const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.25, w + 0.2), basic(pick(['#ff4fd8', '#7af5ff', '#b48cff']))); trim.position.set(b.position.x, h - 6, b.position.z); trim.rotation.y = -a; G.add(trim); }
      if (i % 5 === 0) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6, 4), basic('#2a2840')); sp.position.set(b.position.x, h - 3, b.position.z); G.add(sp); const blink = mesh(new THREE.SphereGeometry(0.35, 8, 6), basic('#ff3b5c'), b.position.x, h, b.position.z, G); ticks.push(t => { blink.visible = Math.sin(t * 3 + i) > 0.3; }); }
    }
    // a big hologram ring turning in the sky
    const holo = new THREE.Mesh(new THREE.TorusGeometry(8, 0.12, 8, 80), basic('#7af5ff', { transparent: true, opacity: 0.55 })); holo.position.set(0, 26, -42); G.add(holo);
    const holo2 = new THREE.Mesh(new THREE.TorusGeometry(5.5, 0.08, 8, 64), basic('#ff4fd8', { transparent: true, opacity: 0.6 })); holo2.position.copy(holo.position); G.add(holo2);
    ticks.push((t, dt) => { holo.rotation.y += dt * 0.3; holo2.rotation.x += dt * 0.45; holo2.rotation.y -= dt * 0.2; });
    // flying cars on loops
    for (let i = 0; i < 7; i++) {
      const car = new THREE.Group();
      mesh(new THREE.CapsuleGeometry(0.35, 1.1, 4, 8), M('#2b2a44', { metalness: 0.5, roughness: 0.3 }), 0, 0, 0, car).rotation.z = Math.PI / 2;
      mesh(new THREE.BoxGeometry(0.1, 0.12, 0.6), basic('#ff3b5c'), -0.85, 0, 0, car);
      mesh(new THREE.BoxGeometry(0.1, 0.12, 0.6), basic('#e9f7ff'), 0.85, 0, 0, car);
      const r = rand(16, 28), y = rand(9, 17), sp = rand(0.12, 0.24) * (i % 2 ? 1 : -1), off = rand(0, TAU);
      G.add(car);
      ticks.push(t => { const a = off + t * sp; car.position.set(Math.cos(a) * r, y + Math.sin(t + i) * 0.4, Math.sin(a) * r); car.rotation.y = -a + (sp > 0 ? Math.PI : 0); });
    }
    // street props at the edge: lamps, vending machines, holo signs
    ring(12, 8.4, 9.6, i => {
      const g = new THREE.Group();
      if (i % 3 === 0) {
        mesh(new THREE.BoxGeometry(0.8, 1.6, 0.6), M('#2a2840', { metalness: 0.4, roughness: 0.4 }), 0, 0.8, 0, g);
        mesh(new THREE.PlaneGeometry(0.6, 1.0), glow(pick(['#7af5ff', '#ff4fd8', '#ffe27a']), 1.2), 0, 0.95, 0.31, g);
      } else if (i % 3 === 1) {
        mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.8, 6), M('#3a3658', { metalness: 0.6, roughness: 0.4 }), 0, 1.4, 0, g);
        const bar = mesh(new THREE.BoxGeometry(0.9, 0.08, 0.12), glow('#e9f7ff', 1.6), 0.4, 2.8, 0, g);
        const l = new THREE.PointLight('#b48cff', 1.2, 5, 2); l.position.set(0.4, 2.6, 0); g.add(l); bar.castShadow = false;
      } else {
        mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.8, 6), M('#3a3658'), 0, 0.9, 0, g);
        const sign = mesh(new THREE.PlaneGeometry(1.3, 0.7), basic(pick(['#ff4fd8', '#7af5ff', '#b48cff']), { transparent: true, opacity: 0.75, side: THREE.DoubleSide }), 0, 2.1, 0, g);
        ticks.push(t => { sign.material.opacity = 0.55 + (Math.sin(t * 9 + i * 3) > 0.92 ? -0.4 : 0.2); });
      }
      return g;
    });
    ring(16, 2.5, 9.5, () => { const c = new THREE.Mesh(new THREE.BoxGeometry(rand(0.3, 0.6), rand(0.2, 0.5), rand(0.3, 0.6)), M('#34305a', { metalness: 0.3 })); c.position.y = 0.15; return c; });
    addStars(G, 0.35);
  } else if (name === 'reef') {
    // light dancing on the sea floor
    const caustic = new THREE.Mesh(new THREE.CircleGeometry(10.4, 64), causticMaterial()); caustic.rotation.x = -Math.PI / 2; caustic.position.y = 0.03; G.add(caustic);
    ticks.push(t => { caustic.material.uniforms.t.value = t; });
    // sun rays from the surface
    const rayTex = gradTex([[0, 'rgba(255,255,255,0)'], [0.6, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,.7)']]);
    for (let i = 0; i < 7; i++) {
      const ray = new THREE.Mesh(new THREE.PlaneGeometry(rand(2, 4), 40), new THREE.MeshBasicMaterial({ map: rayTex, color: '#bff6ff', transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
      ray.position.set(rand(-14, 14), 18, rand(-14, 6)); ray.rotation.set(0, rand(0, TAU), rand(-0.3, 0.3)); G.add(ray);
      const ph = rand(0, TAU); ticks.push(t => { ray.material.opacity = 0.12 + Math.sin(t * 0.4 + ph) * 0.08; });
    }
    // a soft sea floor around the island, and tall kelp forests in the distance
    const floor = new THREE.Mesh(new THREE.RingGeometry(10.4, 140, 48, 4), M('#b89f70')); floor.rotation.x = -Math.PI / 2; floor.position.y = -6; G.add(floor);
    for (let i = 0; i < 40; i++) { const a = rand(0, TAU), r = rand(16, 60), h = rand(8, 22); const k = mesh(new THREE.CylinderGeometry(0.15, 0.3, h, 5, 6), M(pick(['#2f7a4f', '#3c8c55', '#285f45'])), Math.cos(a) * r, -6 + h / 2, Math.sin(a) * r, G); k.castShadow = false; const ph = rand(0, TAU); ticks.push(t => { k.rotation.z = Math.sin(t * 0.5 + ph) * 0.06; k.rotation.x = Math.cos(t * 0.4 + ph) * 0.05; }); }
    // coral, kelp and shells round the edge
    ring(14, 8.2, 9.7, i => i % 4 === 0 ? rockyCoral() : i % 4 === 1 ? kelp(ticks) : i % 4 === 2 ? fanCoral() : brainCoral());
    ring(18, 2, 9.5, () => { const s = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.18, 7), M(pick(['#ffd7c9', '#fff1e0', '#ffb6a6']))); s.rotation.x = Math.PI / 2; s.position.y = 0.06; return s; });
    // schools of little fish
    const fishGeo = new THREE.ConeGeometry(0.12, 0.45, 5); fishGeo.rotateZ(-Math.PI / 2);
    for (let s = 0; s < 4; s++) {
      const n = 14, color = pick(['#ffb347', '#7ff0ff', '#ff7aa8', '#ffe27a']);
      const school = new THREE.InstancedMesh(fishGeo, M(color, { emissive: color, emissiveIntensity: 0.25 }), n); school.frustumCulled = false; G.add(school);
      const offs = Array.from({ length: n }, () => [rand(-1.2, 1.2), rand(-0.6, 0.6), rand(-1.2, 1.2), rand(0, TAU)]);
      const r = rand(6, 13), y = rand(3, 8), sp = rand(0.18, 0.32) * (s % 2 ? 1 : -1), ph = rand(0, TAU), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
      ticks.push(t => {
        const a = ph + t * sp, cx = Math.cos(a) * r, cz = Math.sin(a) * r;
        for (let i = 0; i < n; i++) { const o = offs[i]; v.set(cx + o[0] + Math.sin(t * 2 + o[3]) * 0.2, y + o[1] + Math.sin(t * 1.5 + o[3]) * 0.15, cz + o[2]); e.set(0, -a + (sp > 0 ? -Math.PI / 2 : Math.PI / 2) + Math.sin(t * 6 + o[3]) * 0.15, 0); q.setFromEuler(e); school.setMatrixAt(i, m4.compose(v, q, one)); }
        school.instanceMatrix.needsUpdate = true;
      });
    }
    // jellyfish drifting up and down
    for (let i = 0; i < 5; i++) {
      const j = new THREE.Group(), col = pick(['#ffb3e6', '#b3e1ff', '#e3c6ff']);
      const bell = mesh(new THREE.SphereGeometry(0.5, 16, 10, 0, TAU, 0, Math.PI / 2), M(col, { emissive: col, emissiveIntensity: 0.6, transparent: true, opacity: 0.7 }), 0, 0, 0, j); bell.castShadow = false;
      for (let k = 0; k < 6; k++) { const tn = mesh(new THREE.CylinderGeometry(0.015, 0.01, 1.2, 4), M(col, { transparent: true, opacity: 0.6 }), Math.cos(k) * 0.25, -0.6, Math.sin(k) * 0.25, j); tn.castShadow = false; }
      const x = rand(-12, 12), z = rand(-12, 4), y = rand(5, 10), ph = rand(0, TAU); j.position.set(x, y, z); G.add(j);
      ticks.push(t => { const k = Math.sin(t * 1.2 + ph); j.position.y = y + Math.sin(t * 0.3 + ph) * 1.5; bell.scale.set(1 + k * 0.12, 1 - k * 0.15, 1 + k * 0.12); });
    }
  } else if (name === 'arcane') {
    addStars(G, 0.9);
    // a crescent moon
    const moon = new THREE.Mesh(new THREE.SphereGeometry(7, 32, 20), new THREE.MeshBasicMaterial({ color: '#fff4d6', fog: false })); moon.position.set(-38, 46, -110); G.add(moon);
    const bite = new THREE.Mesh(new THREE.SphereGeometry(6.6, 32, 20), new THREE.MeshBasicMaterial({ color: '#1d1433', fog: false })); bite.position.set(-35, 48, -105); G.add(bite);
    // the academy on the far hill: towers, spires and warm windows
    const castle = new THREE.Group(); castle.position.set(18, -4, -70); G.add(castle);
    const stone = M('#2a2140'), roof = M('#3c2a5e');
    for (const [x, z, r, h] of [[0, 0, 4, 20], [-8, 2, 2.4, 28], [7, 3, 2.2, 24], [-14, 6, 1.6, 18], [13, 8, 1.8, 30], [-3, 8, 2.6, 15]]) {
      mesh(new THREE.CylinderGeometry(r, r * 1.1, h, 10), stone, x, h / 2, z, castle);
      mesh(new THREE.ConeGeometry(r * 1.3, h * 0.45, 10), roof, x, h + h * 0.22, z, castle);
      for (let k = 0; k < 5; k++) { const w = mesh(new THREE.PlaneGeometry(0.6, 1), glow('#ffcf7a', 1.4), x + rand(-r * 0.4, r * 0.4), rand(h * 0.3, h * 0.9), z + r + 0.02, castle); w.castShadow = false; }
    }
    mesh(new THREE.BoxGeometry(26, 8, 4), stone, 0, 4, 2, castle);
    // floating candles over the island
    const candles = new THREE.Group(); G.add(candles);
    for (let i = 0; i < 26; i++) {
      const c = new THREE.Group(); mesh(new THREE.CylinderGeometry(0.06, 0.06, rand(0.3, 0.5), 8), M('#f6efe0'), 0, 0, 0, c).castShadow = false;
      const f = flame('#ffcf7a', 0.4); f.position.y = 0.3; c.add(f);
      const a = rand(0, TAU), r = rand(2.5, 10), y = rand(4, 8); c.position.set(Math.cos(a) * r, y, Math.sin(a) * r); candles.add(c);
      const ph = rand(0, TAU); ticks.push(t => { c.position.y = y + Math.sin(t * 0.8 + ph) * 0.25; f.scale.setScalar(0.36 + Math.sin(t * 13 + ph) * 0.05); });
    }
    const cl = new THREE.PointLight('#ffcf7a', 2.2, 22, 1.5); cl.position.y = 6; G.add(cl);
    // books flapping round in a slow circle
    for (let i = 0; i < 5; i++) {
      const b = new THREE.Group(), col = pick(['#7a2e3a', '#2e4a7a', '#3e6a3a', '#6a4a2a', '#5a2e6a']);
      const l = new THREE.Group(), r = new THREE.Group(); b.add(l, r);
      mesh(new THREE.BoxGeometry(0.5, 0.04, 0.7), M(col), 0.25, 0, 0, l); mesh(new THREE.BoxGeometry(0.46, 0.06, 0.66), M('#f4ecd8'), 0.23, 0.04, 0, l);
      mesh(new THREE.BoxGeometry(0.5, 0.04, 0.7), M(col), -0.25, 0, 0, r); mesh(new THREE.BoxGeometry(0.46, 0.06, 0.66), M('#f4ecd8'), -0.23, 0.04, 0, r);
      G.add(b); const rr = rand(4, 8.5), yy = rand(3, 6), sp = rand(0.15, 0.3), ph = rand(0, TAU);
      ticks.push(t => { const a = ph + t * sp; b.position.set(Math.cos(a) * rr, yy + Math.sin(t + ph) * 0.4, Math.sin(a) * rr); b.rotation.y = -a; const k = Math.sin(t * 5 + ph) * 0.55 + 0.6; l.rotation.z = k; r.rotation.z = -k; });
    }
    // twisted trees, glowing crystals and lamp posts round the edge
    ring(12, 8.3, 9.7, i => i % 3 === 0 ? crystalCluster(['#b48cff', '#7af5ff', '#ff9ff3'][i % 3]) : i % 3 === 1 ? twistedTree() : magicLamp());
    ring(20, 2, 9.6, i => i % 2 ? glowShroom(pick(['#9ff7d5', '#c7a6ff', '#7af5ff'])) : tuftOf('#5f7a52'));
  } else if (name === 'beat') {
    // a block party: stage, sweeping spotlights, a disco ball and an equaliser ring
    const floorTiles = new THREE.Group(); G.add(floorTiles);
    const tileGeo = new THREE.BoxGeometry(0.95, 0.04, 0.95), cols = ['#ff4fa3', '#7af5ff', '#ffd34d', '#b48cff'];
    const tiles = [];
    for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) { if (Math.hypot(x, z) < 1.7 || Math.hypot(x, z) > 3.3) continue; const m = new THREE.Mesh(tileGeo, new THREE.MeshStandardMaterial({ color: '#2b2b3d', emissive: pick(cols), emissiveIntensity: 0.2 })); m.position.set(x * 1.0, 0.02, z * 1.0 + 0.0); m.receiveShadow = true; floorTiles.add(m); tiles.push(m); }
    ticks.push(t => { const beat = Math.floor(t * 2.2); tiles.forEach((m, i) => { m.material.emissiveIntensity = (i * 7 + beat) % 5 === 0 ? 1.4 : 0.15; }); });
    // equaliser bars round the edge
    const bars = [];
    for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; const b = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1, 0.35), glow(cols[i % 4], 1.3)); b.position.set(Math.cos(a) * 10.25, 0, Math.sin(a) * 10.25); b.castShadow = false; G.add(b); bars.push(b); }
    ticks.push(t => bars.forEach((b, i) => { const h = 0.3 + Math.abs(Math.sin(t * 4.4 + i * 0.7) * Math.sin(t * 1.1 + i * 0.3)) * 1.8; b.scale.y = h; b.position.y = h / 2; }));
    // disco ball
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(1.4, 2), M('#d9dde8', { metalness: 1, roughness: 0.15, flatShading: true })); ball.position.set(0, 15, -2); G.add(ball);
    mesh(new THREE.CylinderGeometry(0.03, 0.03, 10, 4), M('#444'), 0, 21, -2, G);
    ticks.push((t, dt) => { ball.rotation.y += dt * 0.6; });
    // sweeping spotlight beams
    const beamTex = gradTex([[0, 'rgba(255,255,255,0)'], [0.7, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,.9)']]);
    for (let i = 0; i < 6; i++) {
      const piv = new THREE.Group(), a = (i / 6) * TAU; piv.position.set(Math.cos(a) * 14, 0, Math.sin(a) * 14 - 4); G.add(piv);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.2, 26, 20, 1, true), new THREE.MeshBasicMaterial({ map: beamTex, color: cols[i % 4], transparent: true, opacity: 0.13, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
      cone.position.y = 13; piv.add(cone); const ph = i * 1.3;
      ticks.push(t => { piv.rotation.z = Math.sin(t * 0.7 + ph) * 0.45; piv.rotation.x = Math.cos(t * 0.5 + ph) * 0.3; });
    }
    // the stage and big speakers on the horizon, a graffiti wall, street props
    const stage = new THREE.Group(); stage.position.set(0, -2, -38); G.add(stage);
    mesh(new THREE.BoxGeometry(30, 3, 10), M('#1d1d2a'), 0, 1.5, 0, stage);
    for (const x of [-13, 13]) { mesh(new THREE.BoxGeometry(4, 10, 3.5), M('#1a1a22'), x, 8, 0, stage); for (const y of [5.5, 9.5]) { const c = mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.3, 20), M('#3a3a4a'), x, y, 1.8, stage); c.rotation.x = Math.PI / 2; const cone = mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.32, 12), glow('#ff4fa3', 0.6), x, y, 1.82, stage); cone.rotation.x = Math.PI / 2; ticks.push(t => { const k = 1 + Math.max(0, Math.sin(t * 13.8)) * 0.12; c.scale.set(k, 1, k); }); } }
    const truss = mesh(new THREE.BoxGeometry(30, 0.4, 0.4), M('#888', { metalness: 0.8 }), 0, 14, 0, stage);
    for (let i = 0; i < 8; i++) { const l = flame(cols[i % 4], 2.4); l.position.set(-12 + i * 3.4, 13.5, 0.4); stage.add(l); ticks.push(t => { l.material.opacity = 0.5 + Math.abs(Math.sin(t * 3 + i)) * 0.5; }); }
    ring(10, 8.3, 9.6, i => i % 3 === 0 ? boombox(ticks) : i % 3 === 1 ? graffitiWall(cols, i) : streetLamp('#ffb8d8'));
    ring(14, 2.5, 9.4, () => { const n = new THREE.Group(); const v = mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.03, 20), M('#111'), 0, 0.02, 0, n); mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.035, 12), glow(pick(cols), 0.6), 0, 0.022, 0, n); v.castShadow = false; return n; });
    addStars(G, 0.3);
  } else if (name === 'gym') {
    // an open-air gym in the hills: rubber floor, racks, bags, and a running track
    const track = new THREE.Mesh(new THREE.RingGeometry(8.9, 9.9, 96), M('#c4553d')); track.rotation.x = -Math.PI / 2; track.position.y = 0.015; track.receiveShadow = true; G.add(track);
    for (const r of [9.23, 9.56]) { const l = new THREE.Mesh(new THREE.RingGeometry(r - 0.02, r + 0.02, 96), basic('#f6efe4')); l.rotation.x = -Math.PI / 2; l.position.y = 0.02; G.add(l); }
    const mat = new THREE.Mesh(new THREE.CircleGeometry(3.4, 40), M('#2b343a')); mat.rotation.x = -Math.PI / 2; mat.position.y = 0.012; G.add(mat);
    // rolling hills and a sunrise
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, r = rand(85, 115); const h = mesh(new THREE.SphereGeometry(rand(18, 28), 12, 8), M(pick(['#7fb36a', '#6aa35e', '#8fc27a'])), Math.cos(a) * r, -14, Math.sin(a) * r, G); h.scale.y = 0.35; h.castShadow = false; }
    const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(9, 32), new THREE.MeshBasicMaterial({ color: '#fff1c8', fog: false })); sunDisc.position.set(25, 18, -100); G.add(sunDisc);
    // a jogger running laps on the track (a little mascot)
    const runner = new THREE.Group(); const rb = mesh(new THREE.CapsuleGeometry(0.22, 0.3, 4, 8), M('#ffcf3a'), 0, 0.5, 0, runner); const rh = mesh(new THREE.SphereGeometry(0.22, 10, 8), M('#ffcf3a'), 0, 0.95, 0, runner); mesh(new THREE.TorusGeometry(0.2, 0.04, 6, 14), M('#ff4f4f'), 0, 1.0, 0, runner).rotation.x = Math.PI / 2; G.add(runner); rb.castShadow = rh.castShadow = true;
    ticks.push(t => { const a = t * 0.35; runner.position.set(Math.cos(a) * 9.4, Math.abs(Math.sin(t * 9)) * 0.12, Math.sin(a) * 9.4); runner.rotation.y = -a; });
    ring(10, 7.6, 8.6, i => i % 4 === 0 ? punchingBag(ticks) : i % 4 === 1 ? dumbbellRack() : i % 4 === 2 ? kettlebell(pick(['#ff7a3c', '#3c8cff', '#2bb673'])) : plateStack());
    ring(10, 10.05, 10.35, () => { const c = mesh(new THREE.ConeGeometry(0.16, 0.4, 8), M('#ff7a2a')); c.position.y = 0.2; return c; });
  } else if (name === 'ember') {
    // a sea of moving magma below the island
    const lava = new THREE.Mesh(new THREE.RingGeometry(10.2, 140, 64, 4), lavaMaterial(6)); lava.rotation.x = -Math.PI / 2; lava.position.y = -1.2; G.add(lava);
    const lavaLight = new THREE.PointLight('#ff5a1f', 3, 30, 1.3); lavaLight.position.y = -0.5; G.add(lavaLight);
    // rivers of lava across the island
    const river = lavaMaterial(0.8);
    for (const [a0, len, w] of [[0.3, 1.4, 0.55], [2.6, 1.1, 0.45], [4.3, 1.2, 0.5]]) {
      const strip = new THREE.RingGeometry(7.4, 7.4 + w, 40, 1, a0, len); const m = new THREE.Mesh(strip, river); m.rotation.x = -Math.PI / 2; m.position.y = 0.015; G.add(m);
      const lf = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.6, 6), river); const ae = a0 + len; lf.position.set(Math.cos(ae) * 10.45, -2.6, -Math.sin(ae) * 10.45); lf.lookAt(0, -2.6, 0); G.add(lf);
    }
    ticks.push(t => { lava.material.uniforms.t.value = t; river.uniforms.t.value = t; lavaLight.intensity = 2.6 + Math.sin(t * 1.7) * 0.6; });
    // a volcano on the horizon with a glowing top and smoke
    const volc = mesh(new THREE.ConeGeometry(30, 34, 12, 1, true), M('#1a1210'), -30, 4, -95, G); volc.castShadow = false;
    const crater = new THREE.Mesh(new THREE.CircleGeometry(5.2, 16), basic('#ff6a2a', { fog: false })); crater.rotation.x = -Math.PI / 2; crater.position.set(-30, 20.8, -95); G.add(crater);
    for (let i = 0; i < 10; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot(), color: '#3a2a28', transparent: true, opacity: 0.5, depthWrite: false })); G.add(s); const ph = i / 10; ticks.push(t => { const k = (t * 0.05 + ph) % 1; s.position.set(-30 + k * 12, 22 + k * 26, -95 + k * 4); s.scale.setScalar(6 + k * 16); s.material.opacity = 0.55 * (1 - k); }); }
    // obsidian spires with glowing seams, and braziers
    ring(12, 8.3, 9.8, i => i % 3 === 2 ? brazier(ticks) : obsidianSpire());
    ring(18, 2, 9.6, () => { const r = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(0.15, 0.35), 0), M('#241c1a', { metalness: 0.3, roughness: 0.4 })); r.position.y = 0.08; return r; });
    addStars(G, 0.25);
  }
}

function tuftOf(color) { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const b = mesh(new THREE.ConeGeometry(0.05, rand(0.25, 0.45), 3), M(color), rand(-0.08, 0.08), 0.15, rand(-0.08, 0.08), g); b.rotation.z = rand(-0.3, 0.3); } return g; }
function rockyCoral() { const g = new THREE.Group(); for (let i = 0; i < 5; i++) mesh(new THREE.DodecahedronGeometry(rand(0.3, 0.6), 0), M(pick(['#e88aa3', '#f0a07a', '#c9a6e8'])), rand(-0.5, 0.5), rand(0.1, 0.6), rand(-0.5, 0.5), g); return g; }
function kelp(ticks) { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const h = rand(2.5, 4.5); const k = mesh(new THREE.CylinderGeometry(0.06, 0.12, h, 5, 4), M('#3c8c55'), rand(-0.3, 0.3), h / 2, rand(-0.3, 0.3), g); const ph = rand(0, TAU); ticks.push(t => { k.rotation.z = Math.sin(t * 0.9 + ph) * 0.12; }); for (let j = 0; j < 4; j++) { const l = mesh(new THREE.SphereGeometry(0.16, 6, 4), M('#4aa865'), 0.1, -h / 2 + (j + 1) * h / 5, 0, k); l.scale.set(1.6, 0.25, 0.6); } } return g; }
function fanCoral() { const g = new THREE.Group(); const f = mesh(new THREE.CircleGeometry(1, 10, 0, Math.PI), M(pick(['#c86bd8', '#ff8a9a', '#ffb347']), { side: THREE.DoubleSide, wireframe: false }), 0, 0.1, 0, g); f.rotation.y = rand(0, TAU); mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.3, 5), M('#7a4a5a'), 0, 0.1, 0, g); return g; }
function brainCoral() { const g = new THREE.Group(); const b = mesh(new THREE.SphereGeometry(0.55, 12, 8, 0, TAU, 0, Math.PI / 2), M(pick(['#f2b37e', '#e8d27a', '#f09aa8'])), 0, 0, 0, g); for (let i = 0; i < 3; i++) { const r = mesh(new THREE.TorusGeometry(0.3 + i * 0.08, 0.03, 4, 20), M('#c98a5e'), 0, 0.18 + (2 - i) * 0.08, 0, g); r.rotation.x = Math.PI / 2; } b.castShadow = true; return g; }
function crystalCluster(col) { const g = new THREE.Group(); for (let i = 0; i < 5; i++) { const c = mesh(new THREE.OctahedronGeometry(rand(0.2, 0.45), 0), glow(col, 0.9, { transparent: true, opacity: 0.85 }), rand(-0.3, 0.3), rand(0.3, 0.7), rand(-0.3, 0.3), g); c.scale.y = rand(1.6, 2.6); c.rotation.z = rand(-0.4, 0.4); } return g; }
function twistedTree() { const g = new THREE.Group(); let y = 0, x = 0; for (let i = 0; i < 5; i++) { const s = mesh(new THREE.CylinderGeometry(0.12 - i * 0.015, 0.18 - i * 0.015, 0.7, 6), M('#3b2c2a'), x, y + 0.35, 0, g); s.rotation.z = Math.sin(i * 1.3) * 0.4; x += Math.sin(i * 1.3) * 0.25; y += 0.62; } for (let i = 0; i < 4; i++) mesh(new THREE.IcosahedronGeometry(rand(0.5, 0.75), 0), M(pick(['#4a3770', '#5b4285', '#3a2f62'])), x + rand(-0.5, 0.5), y + rand(-0.1, 0.5), rand(-0.5, 0.5), g); return g; }
function magicLamp() { const g = new THREE.Group(); mesh(new THREE.CylinderGeometry(0.05, 0.08, 2.2, 6), M('#2b2433'), 0, 1.1, 0, g); mesh(new THREE.OctahedronGeometry(0.18, 0), glow('#b48cff', 1.8), 0, 2.35, 0, g); const f = flame('#c9a6ff', 0.9); f.position.y = 2.35; g.add(f); return g; }
function glowShroom(col) { const g = new THREE.Group(); mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.25, 6), M('#e9e2d0'), 0, 0.12, 0, g); const c = mesh(new THREE.SphereGeometry(0.14, 10, 6, 0, TAU, 0, Math.PI / 2), glow(col, 1.1), 0, 0.24, 0, g); c.scale.y = 0.7; return g; }
function obsidianSpire() { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const h = rand(1.2, 3); const s = mesh(new THREE.ConeGeometry(rand(0.25, 0.45), h, 5), M('#16100f', { metalness: 0.4, roughness: 0.25 }), rand(-0.4, 0.4), h / 2, rand(-0.4, 0.4), g); s.rotation.z = rand(-0.2, 0.2); const seam = mesh(new THREE.BoxGeometry(0.04, h * 0.6, 0.04), glow('#ff5a1f', 2), 0, 0, 0.18, s); seam.castShadow = false; } return g; }
function brazier(ticks) { const g = new THREE.Group(); mesh(new THREE.CylinderGeometry(0.1, 0.14, 1.2, 6), M('#2a1f1c'), 0, 0.6, 0, g); mesh(new THREE.CylinderGeometry(0.45, 0.3, 0.3, 8), M('#3a2a25', { metalness: 0.5 }), 0, 1.3, 0, g); const f = flame('#ff7a2a', 1.4); f.position.y = 1.65; g.add(f); const f2 = flame('#ffd27a', 0.7); f2.position.y = 1.55; g.add(f2); const l = new THREE.PointLight('#ff6a2a', 1.6, 6, 2); l.position.y = 1.7; g.add(l); const ph = rand(0, TAU); ticks.push(t => { const k = Math.sin(t * 11 + ph) * 0.15 + Math.sin(t * 7.3 + ph) * 0.1; f.scale.setScalar(1.4 + k); l.intensity = 1.4 + k * 2; }); return g; }

function boombox(ticks) { const g = new THREE.Group(); mesh(new THREE.BoxGeometry(1.2, 0.6, 0.35), M('#2a2a36'), 0, 0.3, 0, g); for (const x of [-0.34, 0.34]) { const c = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 16), M('#555'), x, 0.3, 0.18, g); c.rotation.x = Math.PI / 2; ticks.push(t => { const k = 1 + Math.max(0, Math.sin(t * 13.8)) * 0.15; c.scale.set(k, 1, k); }); } mesh(new THREE.BoxGeometry(0.3, 0.12, 0.03), glow('#7af5ff', 1.4), 0, 0.42, 0.18, g); mesh(new THREE.TorusGeometry(0.35, 0.03, 6, 16, Math.PI), M('#888', { metalness: 0.7 }), 0, 0.6, 0, g); return g; }
function graffitiWall(cols, i) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#5a5a6a'; x.fillRect(0, 0, 256, 128);
  for (let k = 0; k < 7; k++) { x.fillStyle = cols[(k + i) % 4]; x.globalAlpha = 0.85; x.beginPath(); x.ellipse(rand(20, 236), rand(20, 108), rand(20, 50), rand(12, 30), rand(0, 3), 0, TAU); x.fill(); }
  x.globalAlpha = 1; x.lineWidth = 6; x.strokeStyle = '#fff'; x.beginPath(); for (let k = 0; k < 5; k++) x.lineTo(30 + k * 45, 64 + Math.sin(k + i) * 30); x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.Group(); mesh(new THREE.BoxGeometry(2.4, 1.3, 0.25), [M('#5a5a6a'), M('#5a5a6a'), M('#5a5a6a'), M('#5a5a6a'), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 })], 0, 0.65, 0, g); return g;
}
function streetLamp(col) { const g = new THREE.Group(); mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.6, 6), M('#2a2a36'), 0, 1.3, 0, g); mesh(new THREE.SphereGeometry(0.16, 10, 8), glow(col, 1.6), 0, 2.65, 0, g); const f = flame(col, 1.1); f.position.y = 2.65; g.add(f); return g; }
function punchingBag(ticks) { const g = new THREE.Group(); mesh(new THREE.BoxGeometry(0.12, 2.8, 0.12), M('#2e383f'), -0.6, 1.4, 0, g); mesh(new THREE.BoxGeometry(0.9, 0.1, 0.1), M('#2e383f'), -0.2, 2.75, 0, g); const piv = new THREE.Group(); piv.position.set(0.2, 2.7, 0); g.add(piv); mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.4, 4), M('#888'), 0, -0.2, 0, piv); mesh(new THREE.CapsuleGeometry(0.28, 0.9, 4, 10), M('#c0392b'), 0, -1.0, 0, piv); const ph = rand(0, TAU); ticks.push(t => { piv.rotation.z = Math.sin(t * 2.2 + ph) * 0.12; piv.rotation.x = Math.cos(t * 1.7 + ph) * 0.08; }); return g; }
function dumbbell(col = '#2e2e36', s = 1) { const g = new THREE.Group(); const bar = mesh(new THREE.CylinderGeometry(0.03 * s, 0.03 * s, 0.4 * s, 6), M('#aab2b8', { metalness: 0.8, roughness: 0.3 }), 0, 0, 0, g); bar.rotation.z = Math.PI / 2; for (const x of [-0.17, 0.17]) { const w = mesh(new THREE.CylinderGeometry(0.09 * s, 0.09 * s, 0.08 * s, 8), M(col), x * s, 0, 0, g); w.rotation.z = Math.PI / 2; } return g; }
function dumbbellRack() { const g = new THREE.Group(); mesh(new THREE.BoxGeometry(1.6, 0.06, 0.5), M('#2e383f'), 0, 0.55, 0, g); mesh(new THREE.BoxGeometry(1.6, 0.06, 0.5), M('#2e383f'), 0, 0.25, 0, g); for (const x of [-0.75, 0.75]) mesh(new THREE.BoxGeometry(0.06, 0.6, 0.5), M('#2e383f'), x, 0.3, 0, g); for (let i = 0; i < 4; i++) { const d = dumbbell(pick(['#2e2e36', '#c0392b', '#2b6cb0']), 1.1); d.position.set(-0.55 + i * 0.37, 0.65, 0); d.rotation.y = Math.PI / 2; g.add(d); } return g; }
function kettlebell(col) { const g = new THREE.Group(); mesh(new THREE.SphereGeometry(0.28, 14, 10), M(col), 0, 0.27, 0, g); mesh(new THREE.TorusGeometry(0.16, 0.045, 6, 14, Math.PI), M('#2e2e36'), 0, 0.5, 0, g); return g; }
function plateStack() { const g = new THREE.Group(); for (let i = 0; i < 4; i++) { const p = mesh(new THREE.CylinderGeometry(0.45 - i * 0.07, 0.45 - i * 0.07, 0.1, 18), M(['#2e2e36', '#c0392b', '#2b6cb0', '#f1c40f'][i]), 0, 0.05 + i * 0.11, 0, g); } mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.7, 6), M('#aab2b8', { metalness: 0.8 }), 0, 0.35, 0, g); return g; }

// ------------------------------------------------------------- "plants"
// What grows from focus in each world. Same seven kinds, new looks.
export function buildPlantNew(theme, p, add) {
  const col = p.color || '#ff4fd8';
  if (theme === 'neon') {
    const neonC = pick(['#ff4fd8', '#7af5ff', '#b48cff', '#ffe27a']);
    switch (p.kind) {
      case 'tulip': add(new THREE.CylinderGeometry(0.04, 0.05, 1.2, 6), M('#3a3658', { metalness: 0.6 }), 0, 0.6, 0); add(new THREE.CapsuleGeometry(0.08, 0.3, 4, 8), glow(neonC, 2), 0, 1.35, 0); return;
      case 'sunflower': { add(new THREE.CylinderGeometry(0.06, 0.08, 0.9, 6), M('#3a3658'), 0, 0.45, 0); const d = add(new THREE.SphereGeometry(0.42, 14, 8, 0, TAU, 0, Math.PI / 2.6), M('#c9cce8', { metalness: 0.5, roughness: 0.3, side: THREE.DoubleSide }), 0, 1.05, 0); d.rotation.x = -2.2; add(new THREE.SphereGeometry(0.06, 6, 5), glow('#ff3b5c', 2), 0, 1.2, 0.25); return; }
      case 'fern': for (let i = 0; i < 3; i++) { const h = 0.8 + i * 0.35; add(new THREE.CylinderGeometry(0.02, 0.03, h, 4), M('#5a5680', { metalness: 0.6 }), (i - 1) * 0.18, h / 2, 0); add(new THREE.SphereGeometry(0.05, 6, 5), glow(i === 1 ? '#ff3b5c' : neonC, 2), (i - 1) * 0.18, h, 0); } return;
      case 'mushroom': add(new THREE.CylinderGeometry(0.06, 0.08, 0.4, 6), M('#3a3658'), 0, 0.2, 0); add(new THREE.SphereGeometry(0.32, 10, 6, 0, TAU, 0, Math.PI / 2), M(neonC, { emissive: neonC, emissiveIntensity: 1, wireframe: true }), 0, 0.38, 0); return;
      case 'bush': { add(new THREE.BoxGeometry(0.55, 0.9, 0.45), M('#24223c', { metalness: 0.5, roughness: 0.4 }), 0, 0.45, 0); for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.4, 0.03, 0.02), glow(i % 2 ? '#7af5ff' : '#7dff9a', 2), 0, 0.15 + i * 0.16, 0.235); return; }
      case 'lily': { const c = add(new THREE.OctahedronGeometry(0.28, 0), glow(neonC, 1.2, { transparent: true, opacity: 0.85 }), 0, 0.9, 0); c.scale.y = 1.8; add(new THREE.CylinderGeometry(0.22, 0.28, 0.12, 6), M('#3a3658', { metalness: 0.5 }), 0, 0.06, 0); return; }
      default: { // a little tower that grows into a skyscraper
        const h = 2.2; const m = new THREE.MeshStandardMaterial({ color: '#1f1d36', emissive: '#ffffff', emissiveMap: pick(winTex()), emissiveIntensity: 1, roughness: 0.6 });
        add(new THREE.BoxGeometry(0.6, h, 0.6), m, 0, h / 2, 0); add(new THREE.BoxGeometry(0.66, 0.06, 0.66), basic(neonC), 0, h, 0);
        add(new THREE.CylinderGeometry(0.015, 0.015, 0.6, 4), M('#5a5680'), 0, h + 0.3, 0); add(new THREE.SphereGeometry(0.04, 6, 5), basic('#ff3b5c'), 0, h + 0.62, 0); return; }
    }
  }
  if (theme === 'reef') {
    switch (p.kind) {
      case 'tulip': { add(new THREE.CylinderGeometry(0.16, 0.2, 0.3, 10), M(tint(col, 0)), 0, 0.15, 0); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; const t = add(new THREE.CapsuleGeometry(0.03, 0.4, 3, 5), M(tint(col, 0.15), { emissive: col, emissiveIntensity: 0.3 }), Math.cos(a) * 0.12, 0.5, Math.sin(a) * 0.12); t.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); } return; }
      case 'sunflower': { const f = add(new THREE.CircleGeometry(0.75, 9, 0, Math.PI), M(pick(['#c86bd8', '#ff8a9a', '#ffb347']), { side: THREE.DoubleSide }), 0, 0.15, 0); f.rotation.y = rand(0, TAU); return; }
      case 'fern': for (let i = 0; i < 3; i++) { const h = rand(1.2, 1.9); const k = add(new THREE.CylinderGeometry(0.04, 0.07, h, 5), M('#3c8c55'), (i - 1) * 0.14, h / 2, rand(-0.1, 0.1)); k.rotation.z = (i - 1) * 0.15; } return;
      case 'mushroom': { add(new THREE.SphereGeometry(0.38, 12, 8, 0, TAU, 0, Math.PI / 2), M(pick(['#f2b37e', '#e8d27a', '#f09aa8'])), 0, 0, 0); for (let i = 0; i < 3; i++) { const r = add(new THREE.TorusGeometry(0.2 + i * 0.06, 0.025, 4, 18), M('#c98a5e'), 0, 0.12 + (2 - i) * 0.06, 0); r.rotation.x = Math.PI / 2; } return; }
      case 'bush': { const c = tint(col, 0.05); const br = (x, y, z, h, rz, rx) => { const b = add(new THREE.CylinderGeometry(0.05, 0.08, h, 5), M(c), x, y + h / 2, z); b.rotation.set(rx, 0, rz); }; br(0, 0, 0, 0.8, 0, 0); br(0.12, 0.3, 0, 0.6, -0.6, 0); br(-0.12, 0.35, 0, 0.55, 0.6, 0); br(0, 0.3, 0.12, 0.5, 0, 0.6); br(0, 0.25, -0.12, 0.5, 0, -0.6); return; }
      case 'lily': { const lo = add(new THREE.SphereGeometry(0.3, 12, 6, 0, TAU, 0, Math.PI / 2), M('#8fa6b8', { side: THREE.DoubleSide }), 0, 0.02, 0); lo.scale.y = 0.4; const up = add(new THREE.SphereGeometry(0.3, 12, 6, 0, TAU, 0, Math.PI / 2), M('#a9bccb', { side: THREE.DoubleSide }), 0, 0.06, -0.12); up.rotation.x = -2.3; up.scale.y = 0.4; add(new THREE.SphereGeometry(0.08, 10, 8), glow('#fff6f0', 0.6, { metalness: 0.4, roughness: 0.15 }), 0, 0.1, 0.02); return; }
      default: { const c = pick(['#ff9e7a', '#f7c0d8', '#e9a3ff']); const tr = (x, y, z, h, r) => add(new THREE.CylinderGeometry(0.06, 0.1, h, 5), M(c), x, y + h / 2, z).rotation.z = r; tr(0, 0, 0, 1.4, 0); tr(0.25, 0.9, 0, 0.8, -0.7); tr(-0.25, 0.8, 0, 0.9, 0.7); tr(0, 1.3, 0.2, 0.6, 0.2); for (let i = 0; i < 5; i++) add(new THREE.SphereGeometry(0.07, 6, 5), glow('#ffe7f0', 0.5), rand(-0.5, 0.5), rand(1.3, 2), rand(-0.3, 0.3)); return; }
    }
  }
  if (theme === 'arcane') {
    switch (p.kind) {
      case 'tulip': { add(new THREE.CylinderGeometry(0.025, 0.035, 0.9, 5), M('#4f7a4a'), 0, 0.45, 0); const b = add(new THREE.ConeGeometry(0.2, 0.32, 8, 1, true), glow('#f4f0ff', 0.9, { side: THREE.DoubleSide }), 0, 0.95, 0); b.rotation.x = Math.PI; add(new THREE.SphereGeometry(0.05, 6, 5), glow('#fff1b0', 2), 0, 0.88, 0); return; }
      case 'sunflower': for (let i = 0; i < 5; i++) { const c = add(new THREE.OctahedronGeometry(rand(0.12, 0.25), 0), glow(pick(['#b48cff', '#8f6bff', '#d9c8ff']), 1, { transparent: true, opacity: 0.9 }), rand(-0.2, 0.2), rand(0.2, 0.5), rand(-0.2, 0.2)); c.scale.y = rand(1.8, 3); c.rotation.z = rand(-0.4, 0.4); } return;
      case 'fern': for (let i = 0; i < 3; i++) { const h = 0.25 + i * 0.1; add(new THREE.CylinderGeometry(0.06, 0.06, h, 8), M('#f6efe0'), (i - 1) * 0.16, h / 2 + 0.6 + i * 0.12, 0); const f = flame('#ffcf7a', 0.28); f.position.set((i - 1) * 0.16, h + 0.72 + i * 0.12, 0); add.group.add(f); } return;
      case 'mushroom': { add(new THREE.CylinderGeometry(0.06, 0.09, 0.35, 6), M('#e9e2d0'), 0, 0.17, 0); const c = add(new THREE.SphereGeometry(0.28, 12, 8, 0, TAU, 0, Math.PI / 2), glow(pick(['#9ff7d5', '#c7a6ff', '#7af5ff']), 1.1), 0, 0.33, 0); c.scale.y = 0.7; return; }
      case 'bush': for (let i = 0; i < 3; i++) { const c = pick(['#ff6ad5', '#7dff9a', '#7af5ff', '#ffb347']); const x = (i - 1) * 0.22, h = rand(0.25, 0.4); add(new THREE.SphereGeometry(0.13, 10, 8), M('#dfe9ff', { transparent: true, opacity: 0.45, roughness: 0.1 }), x, 0.14, 0); add(new THREE.SphereGeometry(0.1, 10, 8), glow(c, 1.2), x, 0.12, 0); add(new THREE.CylinderGeometry(0.04, 0.05, h, 6), M('#dfe9ff', { transparent: true, opacity: 0.5 }), x, 0.25 + h / 2, 0); add(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 6), M('#8a5a3b'), x, 0.27 + h, 0); } return;
      case 'lily': { for (let i = 0; i < 3; i++) { const b = add(new THREE.BoxGeometry(0.5 - i * 0.05, 0.1, 0.36), M(pick(['#7a2e3a', '#2e4a7a', '#3e6a3a', '#5a2e6a'])), 0, 0.05 + i * 0.1, 0); b.rotation.y = i * 0.3; } const r = add(new THREE.TorusGeometry(0.16, 0.02, 6, 24), glow('#b48cff', 2), 0, 0.75, 0); r.rotation.x = Math.PI / 2; return; }
      default: { let y = 0, x = 0; for (let i = 0; i < 4; i++) { const s = add(new THREE.CylinderGeometry(0.05, 0.08, 0.5, 5), M('#3b2c2a'), x, y + 0.25, 0); s.rotation.z = Math.sin(i * 1.7) * 0.4; x += Math.sin(i * 1.7) * 0.12; y += 0.45; } add(new THREE.IcosahedronGeometry(0.45, 0), M('#5b4285'), x, y + 0.2, 0); add(new THREE.SphereGeometry(0.08, 8, 6), glow('#ffcf7a', 2), x + 0.3, y - 0.2, 0.1); return; }
    }
  }
  if (theme === 'beat') {
    const c = pick(['#ff4fa3', '#7af5ff', '#ffd34d', '#b48cff']);
    switch (p.kind) {
      case 'tulip': { add(new THREE.CylinderGeometry(0.02, 0.03, 1.1, 5), M('#2a2a36'), 0, 0.55, 0); const m = add(new THREE.CapsuleGeometry(0.07, 0.12, 4, 8), M('#555', { metalness: 0.6 }), 0, 1.2, 0.04); m.rotation.x = 0.4; add(new THREE.CylinderGeometry(0.15, 0.2, 0.04, 10), M('#2a2a36'), 0, 0.02, 0); return; }
      case 'sunflower': { add(new THREE.BoxGeometry(0.6, 0.25, 0.45), M('#2a2a36'), 0, 0.12, 0); const v = add(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 20), M('#111'), -0.05, 0.26, 0); add(new THREE.CylinderGeometry(0.06, 0.06, 0.025, 10), glow(c, 1), -0.05, 0.27, 0); v.castShadow = false; return; }
      case 'fern': { for (let i = 0; i < 3; i++) { const n = add(new THREE.SphereGeometry(0.1, 10, 8), glow(c, 1.2), (i - 1) * 0.25, 0.6 + i * 0.25, 0); n.scale.set(1.2, 0.9, 0.6); add(new THREE.BoxGeometry(0.025, 0.35, 0.025), glow(c, 1.2), (i - 1) * 0.25 + 0.1, 0.76 + i * 0.25, 0); } return; }
      case 'mushroom': { add(new THREE.BoxGeometry(0.55, 0.85, 0.45), M('#1d1d2a'), 0, 0.42, 0); for (const y of [0.25, 0.6]) { const s = add(new THREE.CylinderGeometry(0.15 + (y < 0.3 ? 0.04 : 0), 0.15, 0.05, 16), M('#444'), 0, y, 0.23); s.rotation.x = Math.PI / 2; } return; }
      case 'bush': { for (let i = 0; i < 5; i++) { const r = add(new THREE.BoxGeometry(0.32, 0.32, 0.03), M(pick(['#ff4fa3', '#7af5ff', '#ffd34d', '#b48cff', '#2a2a36'])), -0.3 + i * 0.12, 0.17, -0.1 + i * 0.03); r.rotation.y = 0.3; } add(new THREE.BoxGeometry(0.75, 0.06, 0.3), M('#5a4636'), -0.05, 0.02, 0); return; }
      case 'lily': { add(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 5), M('#2a2a36'), 0, 0.45, 0); const s = add(new THREE.SphereGeometry(0.12, 10, 8), glow(c, 1.6), 0, 1.0, 0); add(new THREE.ConeGeometry(0.14, 0.24, 10, 1, true), M('#333', { side: THREE.DoubleSide }), 0, 0.93, 0).rotation.x = Math.PI; return; }
      default: { add(new THREE.BoxGeometry(0.5, 1.6, 0.45), M('#1d1d2a'), 0, 0.8, 0); for (const y of [0.4, 0.9, 1.35]) { const s = add(new THREE.CylinderGeometry(y > 1 ? 0.1 : 0.17, y > 1 ? 0.1 : 0.17, 0.04, 16), M('#444'), 0, y, 0.23); s.rotation.x = Math.PI / 2; add(new THREE.CylinderGeometry(0.05, 0.05, 0.045, 10), glow(c, 1.2), 0, y, 0.24).rotation.x = Math.PI / 2; } return; }
    }
  }
  if (theme === 'gym') {
    switch (p.kind) {
      case 'tulip': { const d = dumbbell(pick(['#2e2e36', '#c0392b', '#2b6cb0']), 1.6); d.position.y = 0.15; add.group.add(d); return; }
      case 'sunflower': { const k = kettlebell(pick(['#ff7a3c', '#3c8cff', '#2bb673', '#f1c40f'])); k.scale.setScalar(1.3); add.group.add(k); return; }
      case 'fern': { const s = plateStack(); s.scale.setScalar(0.9); add.group.add(s); return; }
      case 'mushroom': { add(new THREE.SphereGeometry(0.42, 16, 12), M(pick(['#7fd1ff', '#ff9fc0', '#b7f07a'])), 0, 0.42, 0); return; }
      case 'bush': { add(new THREE.CylinderGeometry(0.12, 0.1, 0.42, 12), M(pick(['#2bb673', '#3c8cff', '#ff7a3c']), { transparent: true, opacity: 0.85 }), 0, 0.21, 0); add(new THREE.CylinderGeometry(0.125, 0.125, 0.1, 12), M('#2e2e36'), 0, 0.47, 0); return; }
      case 'lily': { const b = add(new THREE.BoxGeometry(1.4, 0.12, 0.5), M(pick(['#7d5fff', '#2bb673', '#ff6a8a'])), 0, 0.06, 0); b.rotation.y = rand(0, TAU); return; }
      default: { add(new THREE.BoxGeometry(0.12, 2, 0.12), M('#2e383f'), -0.7, 1, 0); add(new THREE.BoxGeometry(0.12, 2, 0.12), M('#2e383f'), 0.7, 1, 0); const bar = add(new THREE.CylinderGeometry(0.035, 0.035, 1.9, 8), M('#aab2b8', { metalness: 0.8, roughness: 0.3 }), 0, 1.5, 0); bar.rotation.z = Math.PI / 2; for (const x of [-0.85, 0.85]) add(new THREE.CylinderGeometry(0.32, 0.32, 0.1, 16), M('#2e2e36'), x, 1.5, 0).rotation.z = Math.PI / 2; return; }
    }
  }
  if (theme === 'ember') {
    switch (p.kind) {
      case 'tulip': { add(new THREE.CylinderGeometry(0.025, 0.035, 0.8, 5), M('#2a1f1c'), 0, 0.4, 0); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; const pe = add(new THREE.ConeGeometry(0.08, 0.35, 4), glow(i % 2 ? '#ff6a2a' : '#ffb347', 1.4), Math.cos(a) * 0.08, 0.95, Math.sin(a) * 0.08); pe.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); } return; }
      case 'sunflower': for (let i = 0; i < 4; i++) { const c = add(new THREE.OctahedronGeometry(rand(0.14, 0.26), 0), glow(pick(['#ff4b1f', '#ff8a2a', '#ffd27a']), 1.4), rand(-0.2, 0.2), rand(0.2, 0.5), rand(-0.2, 0.2)); c.scale.y = rand(1.8, 2.8); c.rotation.z = rand(-0.4, 0.4); } return;
      case 'fern': for (let i = 0; i < 4; i++) { const h = rand(0.5, 1.1); const s = add(new THREE.ConeGeometry(0.1, h, 4), M('#16100f', { metalness: 0.4, roughness: 0.2 }), rand(-0.2, 0.2), h / 2, rand(-0.2, 0.2)); s.rotation.z = rand(-0.4, 0.4); } return;
      case 'mushroom': { add(new THREE.CylinderGeometry(0.06, 0.09, 0.35, 6), M('#3a2a25'), 0, 0.17, 0); const c = add(new THREE.SphereGeometry(0.28, 12, 8, 0, TAU, 0, Math.PI / 2), glow('#ff5a1f', 1.2), 0, 0.33, 0); c.scale.y = 0.7; for (let i = 0; i < 4; i++) add(new THREE.SphereGeometry(0.035, 6, 4), glow('#ffd27a', 2), Math.cos(i * 1.7) * 0.15, 0.47, Math.sin(i * 1.7) * 0.15); return; }
      case 'bush': { for (let i = 0; i < 4; i++) add(new THREE.IcosahedronGeometry(0.26, 0), M('#2a201d'), Math.cos(i * 1.6) * 0.18, 0.28 + (i % 2) * 0.1, Math.sin(i * 1.6) * 0.18); for (let i = 0; i < 6; i++) add(new THREE.SphereGeometry(0.04, 6, 4), glow('#ff7a2a', 2.2), Math.cos(i * 1.3) * 0.3, 0.35 + (i % 3) * 0.1, Math.sin(i * 1.3) * 0.3); return; }
      case 'lily': { add(new THREE.CylinderGeometry(0.05, 0.07, 0.9, 6), M('#3a2a25'), 0, 0.45, 0); add(new THREE.CylinderGeometry(0.12, 0.08, 0.12, 6), M('#4a3a33', { metalness: 0.5 }), 0, 0.92, 0); const f = flame('#ff7a2a', 0.6); f.position.y = 1.08; add.group.add(f); return; }
      default: { add(new THREE.CylinderGeometry(0.08, 0.13, 1.3, 6), M('#1f1716'), 0, 0.65, 0); for (const [x, y, r] of [[0.25, 1.1, -0.8], [-0.22, 1.0, 0.8], [0.05, 1.35, 0.1]]) { const b = add(new THREE.CylinderGeometry(0.03, 0.06, 0.6, 5), M('#1f1716'), x, y, 0); b.rotation.z = r; } for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(0.03, 0.3, 0.03), glow('#ff5a1f', 2), 0, 0.35 + i * 0.3, 0.1); return; }
    }
  }
}

// ------------------------------------------------------------ landmarks
export function buildLandmarkNew(theme, id, g, ticksOf) {
  const box = (w, h, d, m, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, g);
  if (theme === 'neon') {
    if (id === 'bench') { box(1.4, 0.1, 0.45, M('#3a3658', { metalness: 0.5 }), 0, 0.45, 0); box(1.4, 0.04, 0.05, glow('#7af5ff', 2), 0, 0.42, 0.23); for (const x of [-0.6, 0.6]) box(0.08, 0.45, 0.4, M('#24223c'), x, 0.22, 0); }
    else if (id === 'lanterns') { for (const x of [-1.6, 1.6]) box(0.12, 2.6, 0.12, M('#24223c'), x, 1.3, 0); const arch = mesh(new THREE.TorusGeometry(1.6, 0.06, 8, 40, Math.PI), glow('#ff4fd8', 2), 0, 2.6, 0, g); const arch2 = mesh(new THREE.TorusGeometry(1.45, 0.04, 8, 40, Math.PI), glow('#7af5ff', 2), 0, 2.6, 0, g); ticksOf(g).push(t => { arch.material.emissiveIntensity = 1.6 + Math.sin(t * 4) * 0.6; arch2.visible = Math.sin(t * 2.3) > -0.6; }); const l = new THREE.PointLight('#ff4fd8', 2, 7, 2); l.position.y = 2.8; g.add(l); }
    else if (id === 'pond') { const p = mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.08, 32), M('#0e1a3a', { metalness: 0.8, roughness: 0.1 }), 0, 0.04, 0, g); const h = mesh(new THREE.IcosahedronGeometry(0.45, 1), basic('#7af5ff', { wireframe: true, transparent: true, opacity: 0.8 }), 0, 1.1, 0, g); ticksOf(g).push((t, dt) => { h.rotation.y += dt * 0.8; h.rotation.x += dt * 0.3; h.position.y = 1.1 + Math.sin(t * 1.4) * 0.12; }); p.receiveShadow = true; }
    else if (id === 'cabin') { box(2, 1.4, 1.4, M('#2a2840'), 0, 0.7, 0); box(2.3, 0.1, 0.8, M('#ff4fd8', { emissive: '#ff4fd8', emissiveIntensity: 0.5 }), 0, 1.5, 0.7); box(1.6, 0.4, 0.06, glow('#ffe27a', 1.6), 0, 1.15, 0.72); box(1.6, 0.6, 0.06, glow('#ff7a2a', 0.5), 0, 0.5, 0.72); for (let i = 0; i < 3; i++) box(0.35, 0.08, 0.35, M('#d94f6a'), -0.6 + i * 0.6, 0.95, 0.9); }
    else if (id === 'windmill') { const t = mesh(new THREE.CylinderGeometry(0.06, 0.35, 4.6, 4, 1, true), M('#5a5680', { metalness: 0.6, wireframe: true }), 0, 2.3, 0, g); t.castShadow = false; mesh(new THREE.TorusGeometry(0.5, 0.04, 6, 20), glow('#7af5ff', 2), 0, 3.6, 0, g).rotation.x = Math.PI / 2; const top = mesh(new THREE.SphereGeometry(0.14, 8, 6), basic('#ff3b5c'), 0, 4.7, 0, g); const dish = new THREE.Group(); dish.position.y = 3.2; g.add(dish); mesh(new THREE.SphereGeometry(0.5, 12, 6, 0, TAU, 0, Math.PI / 3), M('#c9cce8', { side: THREE.DoubleSide, metalness: 0.4 }), 0.4, 0, 0, dish).rotation.z = Math.PI / 2; ticksOf(g).push((tt, dt) => { dish.rotation.y += dt * 0.4; top.visible = Math.sin(tt * 4) > 0; }); }
    else if (id === 'bigtree') { const h = 4.2; const m = new THREE.MeshStandardMaterial({ color: '#1a1830', emissive: '#ffffff', emissiveMap: winTex()[0], emissiveIntensity: 1 }); box(1.2, h, 1.2, m, 0, h / 2, 0); box(0.8, 1.4, 0.8, m, 0, h + 0.7, 0); box(1.3, 0.1, 1.3, glow('#ff4fd8', 2), 0, h, 0); box(0.9, 0.1, 0.9, glow('#7af5ff', 2), 0, h + 1.4, 0); mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 4), M('#5a5680'), 0, h + 2, 0, g); const b = mesh(new THREE.SphereGeometry(0.1, 6, 5), basic('#ff3b5c'), 0, h + 2.65, 0, g); ticksOf(g).push(t => { b.visible = Math.sin(t * 3) > 0; }); }
    return true;
  }
  if (theme === 'reef') {
    if (id === 'bench') { box(1.1, 0.6, 0.7, M('#7a4a2a'), 0, 0.3, 0); const lid = mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.1, 10, 1, false, 0, Math.PI), M('#8a5a35'), 0, 0.6, -0.1, g); lid.rotation.z = Math.PI / 2; lid.rotation.x = -0.5; box(1.14, 0.06, 0.74, M('#e0b84a', { metalness: 0.6 }), 0, 0.55, 0); for (let i = 0; i < 5; i++) mesh(new THREE.SphereGeometry(0.08, 8, 6), glow('#ffd34d', 0.8, { metalness: 0.7 }), rand(-0.4, 0.4), 0.65, rand(-0.2, 0.2), g); }
    else if (id === 'lanterns') { for (let i = 0; i < 4; i++) { const j = new THREE.Group(); const bell = mesh(new THREE.SphereGeometry(0.3, 12, 8, 0, TAU, 0, Math.PI / 2), M('#ffb3e6', { emissive: '#ff8fd8', emissiveIntensity: 1.2, transparent: true, opacity: 0.75 }), 0, 0, 0, j); bell.castShadow = false; for (let k = 0; k < 5; k++) mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.7, 3), M('#ffb3e6', { transparent: true, opacity: 0.6 }), Math.cos(k) * 0.15, -0.35, Math.sin(k) * 0.15, j); j.position.set(-1.5 + i, 2 + (i % 2) * 0.5, 0); g.add(j); const ph = i; ticksOf(g).push(t => { j.position.y = 2 + (i % 2) * 0.5 + Math.sin(t * 0.9 + ph) * 0.3; }); } const l = new THREE.PointLight('#ff8fd8', 1.6, 6, 2); l.position.y = 2.2; g.add(l); }
    else if (id === 'pond') { const lo = mesh(new THREE.SphereGeometry(1, 16, 8, 0, TAU, 0, Math.PI / 2), M('#a9bccb', { side: THREE.DoubleSide }), 0, 0, 0, g); lo.scale.y = 0.35; const up = mesh(new THREE.SphereGeometry(1, 16, 8, 0, TAU, 0, Math.PI / 2), M('#c3d3df', { side: THREE.DoubleSide }), 0, 0.15, -0.5, g); up.scale.y = 0.35; up.rotation.x = -1.9; mesh(new THREE.SphereGeometry(0.28, 16, 12), glow('#fff6f0', 0.8, { metalness: 0.3, roughness: 0.1 }), 0, 0.3, 0.05, g); }
    else if (id === 'cabin') { const hull = mesh(new THREE.CylinderGeometry(1.1, 0.7, 3.2, 10, 1, false, 0, Math.PI), M('#5a3a24', { side: THREE.DoubleSide }), 0, 0.6, 0, g); hull.rotation.z = Math.PI / 2; hull.rotation.y = 0.3; hull.rotation.x = 0.3; const mast = mesh(new THREE.CylinderGeometry(0.07, 0.09, 3, 6), M('#4a2f1e'), 0.3, 1.8, 0, g); mast.rotation.z = -0.5; for (let i = 0; i < 6; i++) mesh(new THREE.SphereGeometry(0.12, 6, 4), M('#3c8c55'), rand(-1, 1), rand(0.4, 1.2), rand(-0.5, 0.5), g); }
    else if (id === 'windmill') { box(0.9, 4, 0.9, M('#e9e2d0'), 0, 2, 0); for (let i = 0; i < 3; i++) box(0.94, 0.35, 0.94, M('#d65f5f'), 0, 0.8 + i * 1.2, 0); mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.6, 8), M('#bff6ff', { transparent: true, opacity: 0.6 }), 0, 4.3, 0, g); const beam = mesh(new THREE.ConeGeometry(0.6, 5, 12, 1, true), basic('#fff6c0', { transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }), 0, 4.3, 2.4, g); beam.rotation.x = Math.PI / 2; beam.castShadow = false; const piv = new THREE.Group(); piv.position.y = 4.3; g.add(piv); g.remove(beam); beam.position.set(0, 0, 2.4); piv.add(beam); ticksOf(g).push((t, dt) => { piv.rotation.y += dt * 0.6; }); }
    else if (id === 'bigtree') { const c = '#ff9e7a'; const br = (x, y, z, h, rz, rx, r = 0.2) => { const b = mesh(new THREE.CylinderGeometry(r * 0.6, r, h, 6), M(c), x, y + h / 2, z, g); b.rotation.set(rx, 0, rz); }; br(0, 0, 0, 3, 0, 0, 0.45); br(0.6, 2.2, 0, 2, -0.7, 0, 0.25); br(-0.6, 2, 0, 2.2, 0.7, 0, 0.25); br(0, 2.5, 0.6, 1.8, 0, 0.7, 0.2); br(0, 2.4, -0.6, 1.8, 0, -0.7, 0.2); br(0, 2.8, 0, 2, 0, 0, 0.2); for (let i = 0; i < 14; i++) mesh(new THREE.SphereGeometry(0.12, 6, 5), glow(pick(['#ffe7f0', '#bff6ff']), 0.8), rand(-1.6, 1.6), rand(3, 5), rand(-1.2, 1.2), g); }
    return true;
  }
  if (theme === 'arcane') {
    if (id === 'bench') { const c = mesh(new THREE.SphereGeometry(0.6, 16, 10, 0, TAU, Math.PI / 3, Math.PI * 2 / 3), M('#1d1a22', { metalness: 0.5, side: THREE.DoubleSide }), 0, 0.6, 0, g); const brew = mesh(new THREE.CircleGeometry(0.5, 20), glow('#7dff9a', 1.2), 0, 0.88, 0, g); brew.rotation.x = -Math.PI / 2; for (const x of [-0.35, 0.35]) mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.25, 5), M('#1d1a22'), x, 0.1, 0, g); for (let i = 0; i < 4; i++) { const b = flame('#7dff9a', 0.25); g.add(b); const ph = i * 1.6; ticksOf(g).push(t => { const k = (t * 0.6 + ph) % 1; b.position.set(Math.sin(ph) * 0.2, 0.9 + k * 1.4, Math.cos(ph) * 0.2); b.material.opacity = 1 - k; }); } c.castShadow = true; }
    else if (id === 'lanterns') { for (let i = 0; i < 7; i++) { const c = new THREE.Group(); mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.4, 8), M('#f6efe0'), 0, 0, 0, c); const f = flame('#ffcf7a', 0.45); f.position.y = 0.3; c.add(f); const a = (i / 7) * TAU; c.position.set(Math.cos(a) * 1.3, 2.2, Math.sin(a) * 1.3); g.add(c); ticksOf(g).push(t => { c.position.y = 2.2 + Math.sin(t + i) * 0.2; }); } const l = new THREE.PointLight('#ffcf7a', 2, 7, 2); l.position.y = 2.2; g.add(l); }
    else if (id === 'pond') { const w = mesh(new THREE.CircleGeometry(1.1, 32), M('#3a2a6a', { emissive: '#6a4ac8', emissiveIntensity: 0.6, metalness: 0.6, roughness: 0.1 }), 0, 0.05, 0, g); w.rotation.x = -Math.PI / 2; for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; mesh(new THREE.BoxGeometry(0.3, 0.25, 0.3), M('#5d5470'), Math.cos(a) * 1.2, 0.12, Math.sin(a) * 1.2, g).rotation.y = -a; } const rune = mesh(new THREE.TorusGeometry(0.6, 0.02, 6, 6), glow('#c9a6ff', 2), 0, 0.12, 0, g); rune.rotation.x = Math.PI / 2; ticksOf(g).push((t, dt) => { rune.rotation.z += dt * 0.5; }); }
    else if (id === 'cabin') { box(1.6, 1.6, 1.4, M('#4a3a5a'), 0, 0.8, 0); const r = mesh(new THREE.ConeGeometry(1.4, 1.4, 4), M('#2a1f3d'), 0, 2.3, 0, g); r.rotation.y = Math.PI / 4; for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.18, 6), glow(['#ff6ad5', '#7dff9a', '#7af5ff'][i], 1.4), -0.4 + i * 0.4, 0.6 + k * 0.4, 0.72, g); box(0.4, 0.4, 0.05, glow('#ffcf7a', 1.2), 0.5, 1.3, 0.71); mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.7, 6), M('#5d5470'), -0.5, 2.6, -0.3, g); }
    else if (id === 'windmill') { mesh(new THREE.CylinderGeometry(0.7, 0.85, 4.4, 10), M('#5d5470'), 0, 2.2, 0, g); mesh(new THREE.ConeGeometry(1.0, 2, 10), M('#3c2a5e'), 0, 5.4, 0, g); for (let i = 0; i < 4; i++) box(0.3, 0.45, 0.05, glow('#ffcf7a', 1.4), Math.cos(i) * 0.1, 1.2 + i * 0.9, 0.86); const st = mesh(new THREE.OctahedronGeometry(0.2, 0), glow('#fff1b0', 2), 0, 6.6, 0, g); ticksOf(g).push((t, dt) => { st.rotation.y += dt * 2; }); }
    else if (id === 'bigtree') { mesh(new THREE.CylinderGeometry(0.35, 0.6, 3, 8), M('#3b2c2a'), 0, 1.5, 0, g); for (let i = 0; i < 6; i++) mesh(new THREE.IcosahedronGeometry(rand(0.8, 1.1), 0), M(pick(['#4a3770', '#5b4285', '#3a2f62'])), Math.cos(i) * rand(0.6, 1.1), 3.2 + rand(-0.3, 0.5), Math.sin(i) * rand(0.6, 1.1), g); for (let i = 0; i < 12; i++) { const s = mesh(new THREE.CylinderGeometry(0.01, 0.01, rand(1, 2.2), 3), M('#6a5a8a'), Math.cos(i) * rand(1, 1.6), 2.2, Math.sin(i) * rand(1, 1.6), g); s.castShadow = false; mesh(new THREE.SphereGeometry(0.06, 6, 4), glow('#c9a6ff', 2), s.position.x, 1.3, s.position.z, g); } }
    return true;
  }
  if (theme === 'beat') {
    if (id === 'bench') { const b = boombox(ticksOf(g)); b.scale.setScalar(1.8); g.add(b); }
    else if (id === 'lanterns') { for (const x of [-1.6, 1.6]) box(0.15, 3, 0.15, M('#888', { metalness: 0.8 }), x, 1.5, 0); box(3.4, 0.15, 0.15, M('#888', { metalness: 0.8 }), 0, 3, 0); for (let i = 0; i < 4; i++) { const c = mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.3, 10), M('#222'), -1.2 + i * 0.8, 2.8, 0, g); const f = flame(['#ff4fa3', '#7af5ff', '#ffd34d', '#b48cff'][i], 0.8); f.position.set(-1.2 + i * 0.8, 2.6, 0); g.add(f); ticksOf(g).push(t => { c.rotation.x = Math.sin(t * 2 + i) * 0.5; f.material.opacity = 0.4 + Math.abs(Math.sin(t * 4 + i)) * 0.6; }); } }
    else if (id === 'pond') { const cols = ['#ff4fa3', '#7af5ff', '#ffd34d', '#b48cff']; const ts = []; for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) { const m = mesh(new THREE.BoxGeometry(0.75, 0.08, 0.75), new THREE.MeshStandardMaterial({ color: '#222', emissive: cols[(x + z + 4) % 4], emissiveIntensity: 1 }), x * 0.8, 0.04, z * 0.8, g); ts.push(m); } ticksOf(g).push(t => ts.forEach((m, i) => { m.material.emissiveIntensity = (Math.floor(t * 2.2) + i) % 3 === 0 ? 1.6 : 0.2; })); }
    else if (id === 'cabin') { box(2, 1.4, 1.4, M('#3a2a4a'), 0, 0.7, 0); box(2.2, 0.4, 0.1, glow('#ff4fa3', 1.4), 0, 1.6, 0.72); box(0.8, 0.8, 0.05, glow('#ffd34d', 0.5), -0.4, 0.7, 0.71); const v = mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.04, 24), M('#111'), 0.55, 0.75, 0.73, g); v.rotation.x = Math.PI / 2; ticksOf(g).push((t, dt) => { v.rotation.y += dt * 3; }); }
    else if (id === 'windmill') { for (let i = 0; i < 3; i++) { box(1.1, 1.1, 1, M('#1d1d2a'), 0, 0.55 + i * 1.12, 0); const s = mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.05, 20), M('#444'), 0, 0.55 + i * 1.12, 0.51, g); s.rotation.x = Math.PI / 2; ticksOf(g).push(t => { const k = 1 + Math.max(0, Math.sin(t * 13.8 + i)) * 0.14; s.scale.set(k, 1, k); }); } }
    else if (id === 'bigtree') { box(4, 0.6, 2.2, M('#1d1d2a'), 0, 0.3, 0); for (const x of [-1.8, 1.8]) box(0.15, 3.2, 0.15, M('#888', { metalness: 0.8 }), x, 2.2, -0.9); box(3.75, 0.15, 0.15, M('#888', { metalness: 0.8 }), 0, 3.8, -0.9); const scr = mesh(new THREE.PlaneGeometry(2.6, 1.4), new THREE.MeshBasicMaterial({ color: '#ff4fa3' }), 0, 2.4, -0.95, g); ticksOf(g).push(t => { scr.material.color.setHSL((t * 0.1) % 1, 0.8, 0.55); }); const mic = mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 5), M('#2a2a36'), 0, 1.2, 0.3, g); mesh(new THREE.SphereGeometry(0.08, 8, 6), M('#555', { metalness: 0.6 }), 0, 1.8, 0.3, g); }
    return true;
  }
  if (theme === 'gym') {
    if (id === 'bench') { box(0.5, 0.12, 1.4, M('#2e2e36'), 0, 0.5, 0); box(0.08, 0.5, 0.08, M('#555'), 0, 0.25, 0.5); box(0.08, 0.5, 0.08, M('#555'), 0, 0.25, -0.5); for (const x of [-0.35, 0.35]) box(0.06, 1.1, 0.06, M('#555'), x, 0.55, -0.6); const bar = mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.8, 8), M('#aab2b8', { metalness: 0.8 }), 0, 1.1, -0.6, g); bar.rotation.z = Math.PI / 2; for (const x of [-0.8, 0.8]) mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 16), M('#c0392b'), x, 1.1, -0.6, g).rotation.z = Math.PI / 2; }
    else if (id === 'lanterns') { for (const x of [-1.3, 1.3]) box(0.12, 2.6, 0.12, M('#2e383f'), x, 1.3, 0); const bar = mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.7, 8), M('#aab2b8', { metalness: 0.8 }), 0, 2.55, 0, g); bar.rotation.z = Math.PI / 2; }
    else if (id === 'pond') { const w = mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.5, 24, 1, true), M('#d8dde0', { side: THREE.DoubleSide }), 0, 0.25, 0, g); const water = mesh(new THREE.CircleGeometry(1.08, 24), M('#9fe3ff', { transparent: true, opacity: 0.85, roughness: 0.1 }), 0, 0.42, 0, g); water.rotation.x = -Math.PI / 2; for (let i = 0; i < 6; i++) { const ice = mesh(new THREE.BoxGeometry(0.2, 0.12, 0.2), M('#eafcff', { transparent: true, opacity: 0.8 }), rand(-0.6, 0.6), 0.45, rand(-0.6, 0.6), g); ice.rotation.y = rand(0, TAU); } }
    else if (id === 'cabin') { box(2, 1.2, 1.1, M('#f6efe4'), 0, 0.6, 0); box(2.2, 0.12, 1.4, M('#2bb673'), 0, 1.35, 0.15); for (let i = 0; i < 3; i++) { mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.3, 10), M(['#ff9fc0', '#b7f07a', '#ffcf3a'][i], { transparent: true, opacity: 0.9 }), -0.5 + i * 0.5, 1.35, 0.4, g); } box(0.8, 0.3, 0.05, glow('#ffcf3a', 0.8), 0, 0.9, 0.56); }
    else if (id === 'windmill') { box(2.4, 3.6, 0.3, M('#7d8b93'), 0, 1.8, 0); for (let i = 0; i < 18; i++) mesh(new THREE.DodecahedronGeometry(0.1, 0), M(pick(['#ff4f4f', '#ffcf3a', '#3c8cff', '#2bb673', '#b48cff'])), rand(-1.05, 1.05), rand(0.3, 3.4), 0.18, g); }
    else if (id === 'bigtree') { for (const [x, h, c] of [[-1, 0.8, '#c0c4c8'], [0, 1.3, '#ffcf3a'], [1, 0.6, '#d08a4a']]) box(1, h, 1, M('#2e383f'), x, h / 2, 0), box(0.6, 0.06, 0.05, M(c, { metalness: 0.7, roughness: 0.3 }), x, h * 0.6, 0.51); const cup = new THREE.Group(); cup.position.set(0, 1.3, 0); g.add(cup); mesh(new THREE.CylinderGeometry(0.32, 0.12, 0.5, 14), M('#ffcf3a', { metalness: 0.8, roughness: 0.25 }), 0, 0.55, 0, cup); mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 8), M('#ffcf3a', { metalness: 0.8, roughness: 0.25 }), 0, 0.18, 0, cup); mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 12), M('#ffcf3a', { metalness: 0.8 }), 0, 0.03, 0, cup); for (const x of [-1, 1]) { const h = mesh(new THREE.TorusGeometry(0.14, 0.03, 6, 12, Math.PI), M('#ffcf3a', { metalness: 0.8 }), x * 0.3, 0.6, 0, cup); h.rotation.z = -x * Math.PI / 2; } ticksOf(g).push((t, dt) => { cup.rotation.y += dt * 0.8; }); }
    return true;
  }
  if (theme === 'ember') {
    if (id === 'bench') { box(1.2, 0.5, 0.7, M('#16100f', { metalness: 0.4, roughness: 0.25 }), 0, 0.25, 0); box(1.2, 1.6, 0.2, M('#16100f', { metalness: 0.4, roughness: 0.25 }), 0, 1.05, -0.3); for (const x of [-0.45, 0, 0.45]) mesh(new THREE.ConeGeometry(0.1, 0.4, 4), M('#16100f'), x, 2.0, -0.3, g); box(0.05, 1.2, 0.05, glow('#ff5a1f', 2), 0, 1.0, -0.19); }
    else if (id === 'lanterns') { for (const x of [-1.6, 1.6]) box(0.4, 2.6, 0.4, M('#241c1a'), x, 1.3, 0); box(3.6, 0.4, 0.5, M('#241c1a'), 0, 2.7, 0); for (const x of [-1.6, 1.6]) { const f = flame('#ff7a2a', 1.1); f.position.set(x, 3.15, 0); g.add(f); ticksOf(g).push(t => f.scale.setScalar(1.1 + Math.sin(t * 9 + x) * 0.15)); } const l = new THREE.PointLight('#ff6a2a', 2.2, 7, 2); l.position.y = 3; g.add(l); }
    else if (id === 'pond') { const lv = lavaMaterial(0.25); const p = mesh(new THREE.CircleGeometry(1.2, 28), lv, 0, 0.04, 0, g); p.rotation.x = -Math.PI / 2; ticksOf(g).push(t => { lv.uniforms.t.value = t; }); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; mesh(new THREE.DodecahedronGeometry(0.22, 0), M('#16100f'), Math.cos(a) * 1.3, 0.08, Math.sin(a) * 1.3, g); } const l = new THREE.PointLight('#ff5a1f', 1.8, 5, 2); l.position.y = 0.6; g.add(l); }
    else if (id === 'cabin') { box(1.8, 1.3, 1.4, M('#2a201d'), 0, 0.65, 0); box(0.7, 0.5, 0.06, glow('#ff7a2a', 1.6), 0, 0.5, 0.71); mesh(new THREE.CylinderGeometry(0.25, 0.3, 1.6, 6), M('#241c1a'), 0.5, 2, -0.3, g); box(0.5, 0.3, 0.3, M('#3a3634', { metalness: 0.6 }), -0.9, 0.55, 0.9); const sm = flame('#4a3a38', 0.8); g.add(sm); ticksOf(g).push(t => { const k = (t * 0.3) % 1; sm.position.set(0.5, 2.8 + k * 2, -0.3); sm.scale.setScalar(0.6 + k * 1.4); sm.material.opacity = 0.7 * (1 - k); }); }
    else if (id === 'windmill') { mesh(new THREE.ConeGeometry(1.5, 3.4, 10), M('#1e1716'), 0, 1.7, 0, g); const c = mesh(new THREE.CircleGeometry(0.4, 12), glow('#ff5a1f', 2.5), 0, 3.25, 0, g); c.rotation.x = -Math.PI / 2; const lv = lavaMaterial(0.3); const flow = mesh(new THREE.PlaneGeometry(0.35, 3), lv, 0.1, 1.7, 0.72, g); flow.rotation.x = -0.42; ticksOf(g).push(t => { lv.uniforms.t.value = t; }); for (let i = 0; i < 6; i++) { const e = flame('#ff7a2a', 0.3); g.add(e); const ph = i / 6; ticksOf(g).push(t => { const k = (t * 0.5 + ph) % 1; e.position.set(Math.sin(ph * 9) * 0.3, 3.4 + k * 2.5, Math.cos(ph * 9) * 0.3); e.material.opacity = 1 - k; }); } }
    else if (id === 'bigtree') { mesh(new THREE.CylinderGeometry(0.3, 0.55, 3.4, 7), M('#1f1716'), 0, 1.7, 0, g); for (const [x, y, r] of [[0.8, 3.2, -0.9], [-0.8, 3, 0.9], [0.2, 3.8, 0.2], [0.5, 2.6, -0.5]]) mesh(new THREE.CylinderGeometry(0.06, 0.14, 1.8, 5), M('#1f1716'), x, y, 0, g).rotation.z = r; for (let i = 0; i < 5; i++) box(0.05, 0.5, 0.05, glow('#ff5a1f', 2.2), rand(-0.15, 0.15), 0.6 + i * 0.55, 0.3); for (let i = 0; i < 8; i++) mesh(new THREE.SphereGeometry(0.08, 6, 4), glow('#ffb347', 2), rand(-1.2, 1.2), rand(3, 4.6), rand(-0.8, 0.8), g); }
    return true;
  }
  return false;
}
