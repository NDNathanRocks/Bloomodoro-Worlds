// Connection layer. "live" talks to the Focus Garden server over Socket.IO.
// "offline" (offline.js) runs your own world on the device until you're connected again.
// "demo" runs the same room logic inside the page with a few pretend friends,
// so the app can be tried anywhere, even with no server.

import { OfflineConnection, rememberMe, recallMe, isLocal, rememberRoom, forgetAll, sendRounds, keepProfile } from './offline.js';
import { native, wasLocked } from './native.js';

const TOKEN_KEY = 'fg.token';
// On the website the server is wherever the page came from. The iPhone app carries
// its pages inside it, so its build names the server to talk to.
const meta = name => document.querySelector(`meta[name="${name}"]`)?.content || '';
export const IN_APP = !!meta('bloom-app');
export const SERVER = meta('bloom-server');
// The address to put in links for friends.
export const SITE = SERVER || location.origin;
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

// Asks the server for its settings. It may be asleep, and then the first answer takes a while.
// 'none' means this page isn't on a Bloomodoro server at all.
export async function askServer(ms = 25000) {
  const res = await fetch(SERVER + '/api/config', { cache: 'no-store', signal: AbortSignal.timeout(ms) });
  if (res.status >= 500 || res.status === 429) throw new Error('busy');
  const config = res.ok ? await res.json().catch(() => null) : null;
  return config?.live ? config : 'none';
}
const nap = ms => new Promise(r => setTimeout(r, ms));
async function findServer() {
  const until = Date.now() + 75000;
  for (let quick = 0; Date.now() < until; await nap(1500)) {
    if (navigator.onLine === false) return null;
    const t = Date.now();
    try { return await askServer(); }
    // A sleeping server keeps you waiting. An answer of "no" straight away, a few times
    // over, means there is no way through right now.
    catch { if (Date.now() - t < 3000 && ++quick >= 3) return null; }
  }
  return null;
}

// `onSlow` is told when the server is taking its time, with a way to start offline instead.
export async function createConnection({ onSlow } = {}) {
  const demo = async () => { const { DemoConnection } = await import('./demo.js'); return new DemoConnection(Emitter, store); };
  if (new URLSearchParams(location.search).has('demo') || (IN_APP && !SERVER)) return demo();
  let config = null, skip = false;
  try { skip = !!sessionStorage.getItem('fg.goOffline'); sessionStorage.removeItem('fg.goOffline'); } catch {}
  if (!skip) {
    let timer;
    config = await Promise.race([findServer(), new Promise(ok => { timer = setTimeout(() => onSlow?.(() => ok(null)), 4000); })]);
    clearTimeout(timer);
  }
  if (config === 'none') return demo();
  return config ? new LiveConnection(config) : new OfflineConnection(Emitter, store);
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
    this.left = false; // whether the app was out of sight at any point since the line dropped
    globalThis.document?.addEventListener('visibilitychange', () => { if (document.hidden) this.left = true; });
  }

  serverNow() { return Date.now() + this.offset; }

  async api(path, body) {
    let res;
    try {
      res = await fetch(SERVER + path, {
        method: body ? 'POST' : 'GET',
        headers: { 'content-type': 'application/json', ...(this.token ? { authorization: 'Bearer ' + this.token } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch { throw new Error('Can’t reach Bloomodoro right now. Check your connection and try again.'); }
    const data = await res.json().catch(() => ({}));
    if (res.status === 429) throw new Error(data.error || 'That was a lot at once. Please wait a moment and try again.');
    if (res.status >= 500) throw new Error('Something went wrong on Bloomodoro’s side. Please try again in a moment.');
    if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: res.status });
    return data;
  }

  async restore() {
    const known = recallMe(store);
    if (!this.token) {
      // Someone who started offline gets a real account the first time they're online.
      if (isLocal(known)) { try { return await this.signInGuest(known.name); } catch {} }
      return null;
    }
    try { this.setUser((await this.api('/api/me')).user); return this.user; }
    // Only a clear "no" signs you out. A bad line doesn't.
    catch (e) { return e.status === 401 ? null : (this.user = known); }
  }
  setUser(u) { this.user = u; rememberMe(store, u); }
  sendOffline() { return sendRounds(store, this).then(r => { if (r) { this.setUser(r.user); this.fire('stats', r.user.stats); } return r; }); }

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

  // Apple and Google, through the iPhone's own sign-in screens. Null means they changed their mind.
  async signInWith(who) {
    let got;
    try { got = await native(who === 'apple' ? 'signInApple' : 'signInGoogle', { clientId: this.config.googleIosClientId || '' }); }
    catch (e) { if (e?.code === 'CANCELLED') return null; throw new Error(`Signing in with ${who === 'apple' ? 'Apple' : 'Google'} didn’t work. Please try again.`); }
    this.setSession(await this.api('/api/auth/' + who, { ...got, guestToken: this.token }));
    return this.user;
  }
  async block(id, on) { this.setUser((await this.api('/api/block', { id, on })).user); return this.user; }

  async linkCode() { return this.api('/api/auth/linkcode', {}); }
  async redeem(code) { const d = await this.api('/api/auth/redeem', { code }); this.setSession(d); return this.user; }
  setSession(d) {
    this.token = d.token; this.setUser(d.user);
    store.set(TOKEN_KEY, d.token);
    if (this.socket) { this.socket.disconnect(); this.socket = null; }
  }

  signOut() {
    store.del(TOKEN_KEY); forgetAll(store);
    this.token = null; this.user = null;
    if (this.socket) this.socket.disconnect();
    this.socket = null;
  }

  async ensureSocket() {
    if (this.socket) return this.socket;
    const { io } = await import('/socket.io/socket.io.esm.min.js');
    const s = io(SERVER || location.origin, { auth: { token: this.token }, transports: ['websocket', 'polling'], tryAllTransports: true, reconnectionDelayMax: 4000 });
    this.socket = s;
    s.on('connect', async () => {
      this.fire('link', 'online');
      await this.syncClock();
      // Rejoin after any reconnect so the room state is always fresh.
      // A bad line isn't leaving: if the app was open all along, strict mode is told so.
      if (this.roomId) this.join(this.roomId, { ...this.profile, stayed: !this.left && !document.hidden, locked: !document.hidden && await wasLocked() }).catch(() => {});
    });
    s.on('disconnect', () => { this.left = document.hidden; this.fire('link', 'offline'); });
    s.io.on('reconnect_attempt', () => this.fire('link', 'reconnecting'));
    s.on('state', st => this.gotState(st));
    s.on('fx', fx => this.fire('fx', fx));
    s.on('move', mv => this.fire('move', mv));
    s.on('stats', st => this.gotStats(st));
    s.on('progress', pr => this.fire('progress', pr));
    s.on('friends', f => this.fire('friends', f));
    s.on('friendRequest', f => this.fire('friendRequest', f));
    s.on('strictLost', d => this.fire('strictLost', d));
    s.on('kicked', k => this.fire('kicked', k));
    s.on('friendPing', f => this.fire('friendPing', f));
    s.on('friendInvite', f => this.fire('friendInvite', f));
    s.on('fatal', msg => this.fire('fatal', msg));
    s.on('connect_error', e => { if (e?.data?.fatal) { s.io.opts.reconnection = false; this.fire('fatal', e.data.fatal); } });
    await this.connected(s);
    return s;
  }

  // Wait until the live connection is up (the free server can take a while to wake).
  connected(s = this.socket, ms = 20000) {
    if (s.connected) return Promise.resolve();
    return new Promise((ok, fail) => {
      const t = setTimeout(() => { s.off('connect', on); fail(new Error('Can’t reach Bloomodoro right now. Check your connection and try again.')); }, ms);
      const on = () => { clearTimeout(t); ok(); };
      s.once('connect', on);
    });
  }

  // Send something that expects an answer. If the line drops or the server is
  // slow to wake, wait for the connection and try once more before giving up.
  async ask(ev, arg, ms = 8000) {
    for (let tryNo = 0; tryNo < 2; tryNo++) {
      const s = await this.ensureSocket();
      await this.connected(s);
      const r = await new Promise(ok => s.timeout(ms).emit(ev, arg, (err, v) => ok(err ? { __timeout: true } : v)));
      if (!r?.__timeout) return r;
    }
    throw new Error('The server took too long to answer. Please try again.');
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
    const r = await this.ask('create', { nonce: Math.random().toString(36).slice(2, 12), ...opts });
    if (r?.error) throw new Error(r.error);
    if (!r?.id) throw new Error('Couldn’t plant that world. Please try again.');
    return r.id;
  }

  async join(roomId, profile) {
    const { stayed, locked, ...lasting } = profile || {};
    this.roomId = roomId; this.profile = lasting;
    const r = await this.ask('join', { roomId, ...profile, tz: new Date().getTimezoneOffset() });
    if (!r || r.error) { if (this.roomId === roomId) this.roomId = null; throw new Error(r?.error || 'Couldn’t open that world. Please try again.'); }
    this.roomId = r.state.id;
    this.gotState(r.state, true);
    this.gotStats(r.stats);
    return r;
  }

  gotStats(st) { if (this.user) this.setUser({ ...this.user, stats: st }); this.fire('stats', st); }
  // Keep a copy of your own world now and then, so it's there when you're offline.
  gotState(st, now = false) {
    if (st.id !== this.roomId) return; // a last word from a world you've already left
    const mark = [st.id, st.name, st.theme, st.garden?.sessions, st.settings?.focusMin].join('|');
    if (now || mark !== this.kept) { this.kept = mark; rememberRoom(store, st, this.user?.id); }
    this.fire('state', st);
  }

  leave() { this.socket?.emit('leave'); this.roomId = null; }
  // Hatch an egg, or choose which one is warmed next.
  async egg(action, id) { const d = await this.api('/api/egg/' + action, { id }); this.gotStats(d.stats); return d; }
  act(msg) { this.profile = keepProfile(this.profile, msg); this.socket?.emit('act', msg); }
  setGoal(min) { this.socket?.emit('goal', min); }
  tutorialDone() { this.socket?.emit('tutorialDone'); }
  friend(action, id) { this.socket?.emit('friend:' + action, id); }
  async friends() { const s = await this.ensureSocket(); return new Promise(r => s.timeout(6000).emit('friends:get', null, (err, v) => r(err ? { friends: [], requests: [] } : v))); }
  async saveProfile(data) { const d = await this.api('/api/profile', data); this.setUser(d.user); return d.user; }
  async deleteAccount() { if (this.socket) { this.socket.io.opts.reconnection = false; this.socket.disconnect(); } await this.api('/api/account/delete', {}); this.signOut(); }
  async friendCode(code) { const s = await this.ensureSocket(); return new Promise(r => s.timeout(6000).emit('friend:code', code, (err, v) => r(err ? { error: 'Couldn’t reach the server. Try again.' } : v))); }
  async inviteFriend(id) { try { return await this.ask('friend:invite', id, 6000); } catch (e) { return { error: e.message }; } }
  async pingFriend(id) { try { return await this.ask('friend:ping', id, 6000); } catch (e) { return { error: e.message }; } }
  async myWorlds() { try { return (await this.api('/api/myworlds')).worlds; } catch { return null; } }
  async manageWorld(action, body) { return this.api('/api/myworlds/' + action, body); }
  async peek(roomId, friend) { try { return await this.api('/api/peek?' + (friend ? 'friend=' + encodeURIComponent(friend) : 'room=' + encodeURIComponent(roomId))); } catch { return {}; } }
  async worlds() { try { return (await this.api('/api/worlds')).worlds; } catch { return []; } }

  // Phone and desktop alerts for when the app isn't open.
  async enablePush() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) throw new Error(/iphone|ipad/i.test(navigator.userAgent) ? 'Safari on iPhone can’t show alerts from websites like this one. The Bloomodoro iPhone app can.' : 'This browser can’t show alerts.');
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
