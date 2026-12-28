// Connection layer. "live" talks to the Focus Garden server over Socket.IO.
// "demo" runs the same room logic inside the page with a few pretend friends,
// so the app can be tried anywhere, even with no server.

const TOKEN_KEY = 'fg.token';
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};
export { store };

class Emitter {
  constructor() { this.handlers = {}; }
  on(ev, fn) { (this.handlers[ev] ||= new Set()).add(fn); return () => this.handlers[ev].delete(fn); }
  fire(ev, data) { for (const fn of this.handlers[ev] || []) fn(data); }
}

export async function createConnection() {
  const forceDemo = new URLSearchParams(location.search).has('demo');
  if (!forceDemo) {
    try {
      const res = await fetch('/api/config', { cache: 'no-store' });
      if (res.ok) {
        const config = await res.json();
        if (config.live) return new LiveConnection(config);
      }
    } catch {}
  }
  const { DemoConnection } = await import('./demo.js');
  return new DemoConnection(Emitter, store);
}

class LiveConnection extends Emitter {
  constructor(config) {
    super();
    this.mode = 'live';
    this.config = config;
    this.offset = 0;
    this.token = store.get(TOKEN_KEY);
    this.user = null;
    this.socket = null;
    this.roomId = null;
    this.profile = null;
  }

  serverNow() { return Date.now() + this.offset; }

  async api(path, body) {
    const res = await fetch(path, {
      method: body ? 'POST' : 'GET',
      headers: { 'content-type': 'application/json', ...(this.token ? { authorization: 'Bearer ' + this.token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Something went wrong.');
    return data;
  }

  async restore() {
    if (!this.token) return null;
    try { this.user = (await this.api('/api/me')).user; return this.user; }
    catch { return null; }
  }

  async signInGuest(name, extra = {}) {
    const d = await this.api('/api/auth/guest', { name, token: this.token, ...extra });
    this.setSession(d);
    return this.user;
  }

  async signInGoogle(credential) {
    const d = await this.api('/api/auth/google', { credential, guestToken: this.token });
    this.setSession(d);
    return this.user;
  }

  setSession(d) {
    this.token = d.token; this.user = d.user;
    store.set(TOKEN_KEY, d.token);
    if (this.socket) { this.socket.disconnect(); this.socket = null; }
  }

  signOut() {
    store.del(TOKEN_KEY);
    this.token = null; this.user = null;
    if (this.socket) this.socket.disconnect();
    this.socket = null;
  }

  async ensureSocket() {
    if (this.socket) return this.socket;
    const { io } = await import('/socket.io/socket.io.esm.min.js');
    const s = io({ auth: { token: this.token }, transports: ['websocket', 'polling'], reconnectionDelayMax: 4000 });
    this.socket = s;
    s.on('connect', async () => {
      this.fire('link', 'online');
      await this.syncClock();
      // Rejoin after any reconnect so the room state is always fresh.
      if (this.roomId) this.join(this.roomId, this.profile).catch(() => {});
    });
    s.on('disconnect', () => this.fire('link', 'offline'));
    s.io.on('reconnect_attempt', () => this.fire('link', 'reconnecting'));
    s.on('state', st => this.fire('state', st));
    s.on('fx', fx => this.fire('fx', fx));
    s.on('move', mv => this.fire('move', mv));
    s.on('stats', st => this.fire('stats', st));
    s.on('progress', pr => this.fire('progress', pr));
    s.on('friends', f => this.fire('friends', f));
    s.on('friendRequest', f => this.fire('friendRequest', f));
    s.on('kicked', k => this.fire('kicked', k));
    s.on('fatal', msg => this.fire('fatal', msg));
    if (!s.connected) await new Promise((ok, fail) => { s.once('connect', ok); setTimeout(() => fail(new Error('Could not reach the garden server.')), 12000); });
    return s;
  }

  // Estimate the gap between this device's clock and the server's, keeping
  // the sample with the shortest round trip. Timers then count to the same end.
  async syncClock() {
    const samples = [];
    for (let i = 0; i < 5; i++) {
      const t0 = Date.now();
      const st = await new Promise(r => { this.socket.timeout(3000).emit('tsync', t0, (err, v) => r(err ? null : v)); });
      const t1 = Date.now();
      if (st) samples.push({ rtt: t1 - t0, off: st - (t0 + t1) / 2 });
    }
    if (samples.length) { samples.sort((a, b) => a.rtt - b.rtt); this.offset = samples[0].off; }
  }

  async create(opts) {
    const s = await this.ensureSocket();
    return new Promise((ok, fail) => s.timeout(8000).emit('create', opts, (err, r) => (err ? fail(new Error('No answer from the server.')) : r?.error ? fail(new Error(r.error)) : ok(r.id))));
  }

  async join(roomId, profile) {
    const s = await this.ensureSocket();
    this.roomId = roomId; this.profile = profile;
    const r = await new Promise((ok, fail) => s.timeout(8000).emit('join', { roomId, ...profile, tz: new Date().getTimezoneOffset() }, (err, v) => (err ? fail(new Error('No answer from the server.')) : ok(v))));
    if (r.error) throw new Error(r.error);
    this.fire('state', r.state);
    this.fire('stats', r.stats);
    return r;
  }

  leave() { this.socket?.emit('leave'); this.roomId = null; }
  act(msg) { this.socket?.emit('act', msg); }
  setGoal(min) { this.socket?.emit('goal', min); }
  tutorialDone() { this.socket?.emit('tutorialDone'); }
  friend(action, id) { this.socket?.emit('friend:' + action, id); }
  async friends() { const s = await this.ensureSocket(); return new Promise(r => s.timeout(6000).emit('friends:get', null, (err, v) => r(err ? { friends: [], requests: [] } : v))); }
  async saveProfile(data) { const d = await this.api('/api/profile', data); this.user = d.user; return d.user; }
  async deleteAccount() { if (this.socket) { this.socket.io.opts.reconnection = false; this.socket.disconnect(); } await this.api('/api/account/delete', {}); this.signOut(); }
  async friendCode(code) { const s = await this.ensureSocket(); return new Promise(r => s.timeout(6000).emit('friend:code', code, (err, v) => r(err ? { error: 'Couldn’t reach the server. Try again.' } : v))); }
  async myWorlds() { try { return (await this.api('/api/myworlds')).worlds; } catch { return []; } }
  async worlds() { try { return (await this.api('/api/worlds')).worlds; } catch { return []; } }

  // Phone and desktop alerts for when the app isn't open (Home Screen app on iPhone).
  async enablePush() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error(/iphone|ipad/i.test(navigator.userAgent) ? 'On iPhone, add Bloomodoro to your Home Screen first, then turn alerts on from there.' : 'This browser can’t show alerts.');
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') throw new Error('Alerts are turned off for this site in your settings.');
    const reg = await navigator.serviceWorker.ready;
    const { key } = await this.api('/api/push/key');
    const raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - key.length % 4) % 4)), c => c.charCodeAt(0));
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw });
    await this.api('/api/push/subscribe', { subscription: sub.toJSON() });
    return true;
  }
  async disablePush() {
    const reg = await navigator.serviceWorker?.ready; const sub = await reg?.pushManager.getSubscription();
    if (sub) { await this.api('/api/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
  }
  reflect(feel) { this.socket?.emit('reflect', feel); }
}
