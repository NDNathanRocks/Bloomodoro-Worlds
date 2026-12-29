// Cozy sounds made live with Web Audio, so there are no sound files to load:
// wind, waves, rain, a crackling fire, birds and soft chimes.
const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];

// Ready-made moods: each sets the ambience mix and a style of gentle music.
export const MOODS = [
  { id: 'world', label: 'World sounds', text: 'Whatever this world sounds like', levels: { ambience: 0.6, rain: 0, fire: 0, chimes: 0.6, texture: 0 }, music: null },
  { id: 'lofi', label: 'Lo-fi café', text: 'Warm keys, a lazy beat, vinyl crackle', levels: { ambience: 0.1, rain: 0, fire: 0, chimes: 0.5, texture: 0.5 }, music: 'lofi' },
  { id: 'cabin', label: 'Rainy cabin', text: 'Rain on the roof, a fire, slow piano', levels: { ambience: 0.1, rain: 0.65, fire: 0.6, chimes: 0.5, texture: 0 }, music: 'piano' },
  { id: 'forest', label: 'Forest morning', text: 'Birdsong, breeze and a soft pad', levels: { ambience: 0.7, rain: 0, fire: 0, chimes: 0.6, texture: 0 }, music: 'pad', forceTheme: 'meadow' },
  { id: 'ocean', label: 'Ocean night', text: 'Slow waves and deep, calm chords', levels: { ambience: 0.75, rain: 0, fire: 0, chimes: 0.4, texture: 0 }, music: 'pad', forceTheme: 'tide' },
  { id: 'deep', label: 'Deep focus', text: 'Soft brown noise, nothing else', levels: { ambience: 0, rain: 0, fire: 0, chimes: 0.3, texture: 0, noise: 0.55 }, music: 'brown' },
];

export class Sound {
  constructor() {
    this.ctx = null; this.on = false; this.layers = {};
    this.levels = { ambience: 0.55, rain: 0, fire: 0, chimes: 0.6, texture: 0, noise: 0.55 };
    this.mood = 'world'; this.musicVol = 0.6;
  }

  // custom: the listener's own mix for this mood, which wins over the preset
  setMood(id, custom = null) {
    const m = MOODS.find(x => x.id === id) || MOODS[0];
    this.mood = m.id; this.levels = { noise: 0.55, ...m.levels, ...(custom || {}) };
    this.music = m.music; this.forceTheme = m.forceTheme || null;
    this.apply();
  }
  setMusicVol(v) { this.musicVol = v; if (this.musicBus) this.musicBus.gain.setTargetAtTime(v * 0.5, this.ctx.currentTime, 0.3); }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.build(new AC());
    this.ambienceTimer = setInterval(() => this.sprinkle(), 220);
    this.musicTimer = setInterval(() => this.schedule(), 100);
  }

  // Builds the sound graph on a live or an offline (recording) context.
  build(ctx) {
    this.ctx = ctx;
    this.master = ctx.createGain(); this.master.gain.value = this.on ? 0.9 : 0;
    this.master.connect(ctx.destination);
    this.noise = this.makeNoise();
    this.layers.wind = this.loop(this.filtered('lowpass', 420, 0.5), 0.18);
    this.layers.waves = this.loop(this.filtered('lowpass', 700, 0.7), 0, true);
    this.layers.rain = this.loop(this.filtered('highpass', 1200, 0.3), 0);
    this.layers.fire = ctx.createGain(); this.layers.fire.gain.value = 0; this.layers.fire.connect(this.master);
    this.layers.fireBed = this.loop(this.filtered('lowpass', 180, 1), 0);
    this.layers.brown = this.loop(this.filtered('lowpass', 260, 0.4), 0);
    this.musicBus = ctx.createGain(); this.musicBus.gain.value = this.musicVol * 0.5;
    const warm = ctx.createBiquadFilter(); warm.type = 'lowpass'; warm.frequency.value = 2200;
    this.musicBus.connect(warm); warm.connect(this.master);
    this.nextNote = ctx.currentTime + 0.2; this.step = 0;
    this.apply();
  }
  // the time "now": the live clock, or the moment being recorded
  T() { return this.offT ?? this.ctx.currentTime; }

  // While a recorded loop plays (so sound carries on with the screen off),
  // the live layers step aside and only short effects play live.
  setRecorded(on) { this.recorded = on; this.apply(); }

  // ------------------------------------------------------------ music
  schedule() {
    if (!this.on || !this.ctx || !this.music || this.music === 'brown' || this.recorded) { this.nextNote = this.ctx ? this.ctx.currentTime + 0.1 : 0; return; }
    const c = this.ctx;
    while (this.nextNote < c.currentTime + 0.3) {
      if (this.music === 'lofi') this.lofiStep(this.nextNote, this.step);
      else if (this.music === 'piano') this.pianoStep(this.nextNote, this.step);
      else if (this.music === 'pad') this.padStep(this.nextNote, this.step);
      const beat = this.music === 'lofi' ? 60 / 72 / 2 : 0.5; // lo-fi in eighth notes
      this.nextNote += beat * (this.music === 'lofi' && this.step % 2 === 0 ? 1.12 : this.music === 'lofi' ? 0.88 : 1); // a little swing
      this.step++;
    }
  }
  note(freq, t, len, vol, type = 'sine', attack = 0.01) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(this.musicBus); o.start(t); o.stop(t + len + 0.05);
  }
  keys(freqs, t, len, vol) { for (const f of freqs) { this.note(f, t, len, vol, 'sine', 0.02); this.note(f * 2, t, len * 0.6, vol * 0.18, 'triangle', 0.02); } }
  noiseHit(t, len, vol, type, freq) {
    const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f); f.connect(g); g.connect(this.musicBus); src.start(t, Math.random() * 2, len + 0.05);
  }
  lofiStep(t, step) {
    // Fmaj7 - Em7 - Dm7 - Cmaj7, one bar each (8 eighth notes)
    const chords = [[174.6, 220, 261.6, 329.6], [164.8, 196, 246.9, 293.7], [146.8, 174.6, 220, 261.6], [130.8, 164.8, 196, 246.9]];
    const bar = Math.floor(step / 8) % 4, pos = step % 8, ch = chords[bar];
    if (pos === 0) { this.keys(ch, t, 2.4, 0.05); this.note(ch[0] / 2, t, 0.9, 0.12); }
    if (pos === 3) this.keys([ch[2] * 2], t, 0.6, 0.025);
    if (pos === 4) this.note(ch[0] / 2, t, 0.7, 0.09);
    if (pos === 6 && Math.random() < 0.5) this.keys([ch[3] * 2], t, 0.5, 0.02);
    // soft drums
    if (pos === 0 || pos === 5) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.15); g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25); o.connect(g); g.connect(this.musicBus); o.start(t); o.stop(t + 0.3); }
    if (pos === 2 || pos === 6) this.noiseHit(t, 0.12, 0.05, 'bandpass', 1800);
    const tex = this.levels.texture ?? 0.5;
    this.noiseHit(t, 0.04, (pos % 2 ? 0.012 : 0.02) * Math.min(1, 0.4 + tex), 'highpass', 7000);
    if (tex > 0.02 && Math.random() < 0.3 * Math.min(1, tex * 2)) this.noiseHit(t + Math.random() * 0.2, 0.01, 0.04 * tex, 'highpass', 3000); // vinyl crackle
  }
  pianoStep(t, step) {
    const scale = [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3];
    if (step % 16 === 0) this.keys([130.8, 196, 261.6], t, 5, 0.03);
    if (Math.random() < 0.28) this.keys([scale[Math.floor(Math.random() * scale.length)]], t, 3, 0.035);
  }
  padStep(t, step) {
    if (step % 16) return; // a new chord every 8 seconds
    const chords = [[130.8, 196, 246.9, 329.6], [110, 164.8, 220, 261.6], [146.8, 220, 261.6, 349.2], [123.5, 185, 246.9, 293.7]];
    const ch = chords[Math.floor(step / 16) % 4];
    for (const f of ch) for (const d of [-4, 4]) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.008, t + 2.5); g.gain.setValueAtTime(0.008, t + 6.5); g.gain.exponentialRampToValueAtTime(0.0001, t + 9); o.connect(g); g.connect(this.musicBus); o.start(t); o.stop(t + 9.1); }
  }

  makeNoise() {
    const len = this.ctx.sampleRate * 3, buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5 * 0.6 + w * 0.4 * 0.15; }
    return buf;
  }

  filtered(type, freq, q) {
    const src = this.ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    src.connect(f); src.start(0, Math.random() * 2);
    return f;
  }

  loop(node, vol, swell = false) {
    const g = this.ctx.createGain(); g.gain.value = vol;
    node.connect(g); g.connect(this.master);
    if (swell) { // slow waves: wobble the volume
      const lfo = this.ctx.createOscillator(), depth = this.ctx.createGain();
      lfo.frequency.value = 0.11; depth.gain.value = 0.5;
      const amp = this.ctx.createGain(); amp.gain.value = 0.5;
      node.disconnect(); node.connect(amp); amp.connect(g);
      lfo.connect(depth); depth.connect(amp.gain); lfo.start();
    }
    return g;
  }

  setTheme(theme) { this.theme = theme; this.apply(); }
  setLevel(k, v) { this.levels[k] = v; this.apply(); }

  apply() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, L = this.levels, th = this.forceTheme || this.theme;
    const mute = this.recorded ? 0 : 1;
    const set = (g, v) => g && g.gain.setTargetAtTime(v * mute, t, 0.6);
    const warm = th === 'frost' ? 0.5 : th === 'ember' ? 0.8 : th === 'dragon' ? 0.35 : th === 'arcane' ? 0.25 : 0;
    set(this.layers.wind, L.ambience * (th === 'frost' ? 0.5 : th === 'dunes' ? 0.45 : th === 'dragon' ? 0.5 : th === 'ember' ? 0.4 : th === 'tide' ? 0.12 : th === 'reef' ? 0.05 : 0.2));
    set(this.layers.waves, L.ambience * (th === 'tide' ? 0.9 : th === 'reef' ? 0.55 : th === 'drive' ? 0.4 : 0));
    set(this.layers.rain, (L.rain + (th === 'neon' ? L.ambience * 0.8 : 0)) * 0.35);
    set(this.layers.fire, (L.fire + L.ambience * warm) * 0.9);
    set(this.layers.fireBed, (L.fire + L.ambience * warm) * 0.25);
    set(this.layers.brown, this.music === 'brown' ? (L.noise ?? 0.55) : 0);
  }

  setOn(on) {
    this.on = on;
    if (on) this.start();
    if (this.master) this.master.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.3);
  }

  // little events sprinkled over time: crackles, birds, wind chimes, drips
  sprinkle() {
    if (!this.on || !this.ctx || this.recorded) return;
    const L = this.levels, th = this.forceTheme || this.theme;
    const fire = L.fire + L.ambience * (th === 'frost' ? 0.5 : th === 'ember' ? 0.8 : th === 'dragon' ? 0.35 : th === 'arcane' ? 0.25 : 0);
    if (fire > 0.02 && Math.random() < 0.55) this.crackle(fire);
    if ((th === 'meadow' || th === 'gym' || th === 'dragon') && Math.random() < 0.05 * L.ambience * 2) this.bird();
    if ((th === 'dunes' || th === 'tide' || th === 'arcane' || th === 'reef') && Math.random() < (th === 'arcane' ? 0.05 : 0.025) * L.ambience * 2) this.chime(0.05 * L.ambience, true);
    if (th === 'reef' && Math.random() < 0.12 * L.ambience) this.drip(0.6);
    if (L.rain > 0.05 && Math.random() < 0.5) this.drip(L.rain);
  }

  crackle(v) {
    const c = this.ctx, t = this.T();
    const src = c.createBufferSource(); src.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500 + Math.random() * 3000; f.Q.value = 2;
    const g = c.createGain(); g.gain.setValueAtTime(0.4 * v * Math.random(), t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03 + Math.random() * 0.05);
    src.connect(f); f.connect(g); g.connect(this.layers.fire); src.start(t, Math.random() * 2, 0.1);
  }

  drip(v) {
    const c = this.ctx, t = this.T(), o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(1800 + Math.random() * 1500, t); o.frequency.exponentialRampToValueAtTime(600, t + 0.05);
    g.gain.setValueAtTime(0.03 * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.08);
  }

  bird() {
    const c = this.ctx, t0 = this.T(), base = 2600 + Math.random() * 1600, n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const t = t0 + i * 0.13, o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(base, t); o.frequency.exponentialRampToValueAtTime(base * (1.3 + Math.random() * 0.4), t + 0.07);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.025 * this.levels.ambience, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.1);
    }
  }

  tone(freq, vol, len, type = 'sine', when = 0) {
    if (!this.ctx || !this.on) return;
    const c = this.ctx, t = this.T() + when;
    for (const [mult, amp] of [[1, 1], [2, 0.25], [3.01, 0.08]]) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = freq * mult;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * amp, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + len + 0.05);
    }
  }

  chime(vol = 0.08, single = false) {
    const k = this.levels.chimes;
    if (single) return this.tone(PENTA[Math.floor(Math.random() * PENTA.length)], vol * k, 2.5);
    [0, 2, 4].forEach((n, i) => this.tone(PENTA[n], 0.07 * k, 2.2, 'sine', i * 0.16));
  }
  start_() { [4, 2, 0].forEach((n, i) => this.tone(PENTA[n] / 2, 0.08 * this.levels.chimes, 1.8, 'triangle', i * 0.12)); }
  done() { [0, 2, 4, 5].forEach((n, i) => this.tone(PENTA[n], 0.08 * this.levels.chimes, 2.6, 'sine', i * 0.14)); }
  pop() { this.tone(660 + Math.random() * 300, 0.04, 0.18, 'sine'); }
  nudge() { this.tone(392, 0.1, 0.3, 'triangle'); this.tone(523, 0.1, 0.4, 'triangle', 0.12); }
  tick() { this.tone(1200, 0.015, 0.05, 'sine'); }
}

// Records a seamless loop of a mood (ambience and music) into a small audio
// file. A phone keeps playing an audio file with the screen off, while live
// Web Audio stops, so this is how the ambience carries on in your pocket.
export async function recordMood({ mood, theme, musicVol = 0.6, levels = null, secs = 48 }) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OAC) return null;
  const rate = 22050, fade = 4, total = secs + fade;
  const ctx = new OAC(2, Math.ceil(total * rate), rate);
  const s = new Sound(); s.on = true; s.theme = theme; s.musicVol = musicVol; s.setMood(mood, levels); s.build(ctx);
  s.master.gain.value = 0.9;
  for (let t = 0; t < total; t += 0.22) { s.offT = t; s.sprinkle(); }
  if (s.music && s.music !== 'brown') {
    s.nextNote = 0.2; s.step = 0;
    while (s.nextNote < total) {
      if (s.music === 'lofi') s.lofiStep(s.nextNote, s.step);
      else if (s.music === 'piano') s.pianoStep(s.nextNote, s.step);
      else if (s.music === 'pad') s.padStep(s.nextNote, s.step);
      const beat = s.music === 'lofi' ? 60 / 72 / 2 : 0.5;
      s.nextNote += beat * (s.music === 'lofi' && s.step % 2 === 0 ? 1.12 : s.music === 'lofi' ? 0.88 : 1);
      s.step++;
    }
  }
  s.offT = null;
  const buf = await ctx.startRendering();
  // blend the tail into the start so the loop has no seam
  const n = Math.floor(secs * rate), f = Math.floor(fade * rate), chans = [];
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c), out = new Float32Array(n);
    out.set(d.subarray(0, n));
    for (let i = 0; i < f; i++) { const k = i / f; out[i] = d[n + i] * (1 - k) + d[i] * k; }
    chans.push(out);
  }
  return wavUrl(chans, rate);
}
function wavUrl(chans, rate) {
  const n = chans[0].length, nc = chans.length, buf = new ArrayBuffer(44 + n * nc * 2), v = new DataView(buf);
  const w = (o, str) => [...str].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * nc * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, nc, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * nc * 2, true); v.setUint16(32, nc * 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * nc * 2, true);
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < nc; c++) { const x = Math.max(-1, Math.min(1, chans[c][i])); v.setInt16(o, x * 0x7fff, true); o += 2; }
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

// Shows the timer on the lock screen and in the phone's media controls while a
// round runs. It plays a near-silent clip, because phones only show controls
// for something that is playing. This is the closest a web app gets to a
// Live Activity; it needs one tap to start, which the Start button provides.
export class LockScreen {
  constructor() { this.el = null; this.on = false; }
  clip() {
    const rate = 8000, secs = 8, n = rate * secs, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    const w = (o, str) => [...str].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round((Math.random() - 0.5) * 6), true); // too quiet to hear
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  }
  // src: a recorded ambience loop, or nothing for the near-silent clip
  setSource(src) {
    const want = src || (this.silent ||= this.clip());
    if (!this.el) {
      this.el = new Audio(); this.el.loop = true; this.el.setAttribute('playsinline', ''); this.el.preload = 'auto';
      for (const ev of ['playing', 'pause', 'ended', 'emptied']) this.el.addEventListener(ev, () => this.onchange?.());
    }
    if (this.el.src !== want) { const was = !this.el.paused; this.el.src = want; if (was) this.el.play().catch(() => {}); }
  }
  playing() { return !!this.el && !this.el.paused; }
  play() { if (!this.el) return; this.el.play().then(() => { this.on = true; }).catch(() => {}); }
  pause() { if (this.el) this.el.pause(); this.on = false; }
  start(src, handlers) {
    this.setSource(src ?? (this.el?.src || null));
    this.play();
    if (!('mediaSession' in navigator)) return;
    this.keys = Object.keys(handlers || {});
    for (const [k, fn] of Object.entries(handlers || {})) { try { navigator.mediaSession.setActionHandler(k, fn); } catch {} }
  }
  // Let go of the lock screen completely, not just pause, so iOS doesn't keep
  // Bloomodoro as the owner of the Now Playing card once no round is running.
  stop() {
    if (this.el) { this.el.pause(); this.el.removeAttribute('src'); try { this.el.load(); } catch {} }
    this.on = false;
    if (!('mediaSession' in navigator)) return;
    try { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } catch {}
    for (const k of this.keys || []) { try { navigator.mediaSession.setActionHandler(k, null); } catch {} }
    this.keys = [];
  }
  update({ title, artist, len, left, paused }) {
    if (!this.on || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title, artist, album: 'Bloomodoro Worlds', artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }] });
      navigator.mediaSession.playbackState = paused ? 'paused' : 'playing';
      if (len > 0) navigator.mediaSession.setPositionState({ duration: len / 1000, position: Math.min(len, Math.max(0, len - left)) / 1000, playbackRate: paused ? 0 : 1 });
    } catch {}
  }
}
