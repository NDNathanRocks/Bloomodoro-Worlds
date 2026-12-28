// Cozy sounds made live with Web Audio, so there are no sound files to load:
// wind, waves, rain, a crackling fire, birds and soft chimes.
const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];

export class Sound {
  constructor() {
    this.ctx = null; this.on = false; this.layers = {};
    this.levels = { ambience: 0.55, rain: 0, fire: 0, chimes: 0.6 };
  }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = this.on ? 0.9 : 0;
    this.master.connect(this.ctx.destination);
    this.noise = this.makeNoise();
    this.layers.wind = this.loop(this.filtered('lowpass', 420, 0.5), 0.18);
    this.layers.waves = this.loop(this.filtered('lowpass', 700, 0.7), 0, true);
    this.layers.rain = this.loop(this.filtered('highpass', 1200, 0.3), 0);
    this.layers.fire = this.ctx.createGain(); this.layers.fire.gain.value = 0; this.layers.fire.connect(this.master);
    this.layers.fireBed = this.loop(this.filtered('lowpass', 180, 1), 0);
    this.ambienceTimer = setInterval(() => this.sprinkle(), 220);
    this.apply();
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
    const t = this.ctx.currentTime, L = this.levels, th = this.theme;
    const set = (g, v) => g && g.gain.setTargetAtTime(v, t, 0.6);
    set(this.layers.wind, L.ambience * (th === 'frost' ? 0.5 : th === 'dunes' ? 0.45 : th === 'tide' ? 0.12 : 0.2));
    set(this.layers.waves, L.ambience * (th === 'tide' ? 0.9 : 0));
    set(this.layers.rain, L.rain * 0.35);
    set(this.layers.fire, (L.fire + (th === 'frost' ? L.ambience * 0.5 : 0)) * 0.9);
    set(this.layers.fireBed, (L.fire + (th === 'frost' ? L.ambience * 0.5 : 0)) * 0.25);
  }

  setOn(on) {
    this.on = on;
    if (on) this.start();
    if (this.master) this.master.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.3);
  }

  // little events sprinkled over time: crackles, birds, wind chimes, drips
  sprinkle() {
    if (!this.on || !this.ctx) return;
    const L = this.levels, th = this.theme;
    const fire = L.fire + (th === 'frost' ? L.ambience * 0.5 : 0);
    if (fire > 0.02 && Math.random() < 0.55) this.crackle(fire);
    if (th === 'meadow' && Math.random() < 0.05 * L.ambience * 2) this.bird();
    if ((th === 'dunes' || th === 'tide') && Math.random() < 0.025 * L.ambience * 2) this.chime(0.05 * L.ambience, true);
    if (L.rain > 0.05 && Math.random() < 0.5) this.drip(L.rain);
  }

  crackle(v) {
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource(); src.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500 + Math.random() * 3000; f.Q.value = 2;
    const g = c.createGain(); g.gain.setValueAtTime(0.4 * v * Math.random(), t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03 + Math.random() * 0.05);
    src.connect(f); f.connect(g); g.connect(this.layers.fire); src.start(t, Math.random() * 2, 0.1);
  }

  drip(v) {
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(1800 + Math.random() * 1500, t); o.frequency.exponentialRampToValueAtTime(600, t + 0.05);
    g.gain.setValueAtTime(0.03 * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.08);
  }

  bird() {
    const c = this.ctx, t0 = c.currentTime, base = 2600 + Math.random() * 1600, n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const t = t0 + i * 0.13, o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(base, t); o.frequency.exponentialRampToValueAtTime(base * (1.3 + Math.random() * 0.4), t + 0.07);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.025 * this.levels.ambience, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.1);
    }
  }

  tone(freq, vol, len, type = 'sine', when = 0) {
    if (!this.ctx || !this.on) return;
    const c = this.ctx, t = c.currentTime + when;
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
