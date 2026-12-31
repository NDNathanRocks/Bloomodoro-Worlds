// Where people's stats and gardens live.
// With DATABASE_URL set (for example a free Supabase Postgres), data is kept in
// two small tables and survives restarts. Without it, a JSON file is used.
import fs from 'node:fs';
import path from 'node:path';

export async function openStore({ databaseUrl, dataDir }) {
  return databaseUrl ? new PgStore(databaseUrl).init() : new FileStore(dataDir).init();
}

// Postgres refuses half an emoji (a name cut off in the wrong place) and the zero character,
// so those are taken out on the way in.
export function toJson(data) {
  const text = JSON.stringify(data);
  return /\\u0000|\\ud[89a-f]/i.test(text) ? JSON.stringify(data, (k, v) => typeof v === 'string' ? v.toWellFormed().replaceAll('\0', '') : v) : text;
}

class Cache {
  constructor() { this.users = new Map(); this.rooms = new Map(); this.dirty = new Set(); this.timer = null; this.pending = new Map(); this.gone = new Set(); }
  mark(kind, id, wait = 1200) {
    this.dirty.add(kind + ':' + id);
    // Never push a waiting save back: in a busy world changes arrive faster than
    // the delay, and a save that keeps moving would never happen.
    this.timer ||= setTimeout(() => {
      this.timer = null;
      this.save().catch(e => console.error('save failed', e.message));
    }, wait);
  }
  // One save at a time, so a slow one can't be overtaken by a newer one.
  save() {
    const run = (this.saving || Promise.resolve()).catch(() => {}).then(() => this.flush());
    this.saving = run;
    return run;
  }
}

export class PgStore extends Cache {
  constructor(url) { super(); this.url = url; this.kind = 'postgres'; }
  async init() {
    const { default: pg } = await import('pg');
    this.pool = new pg.Pool({ connectionString: this.url, ssl: /localhost|127\.0\.0\.1/.test(this.url) ? false : { rejectUnauthorized: false }, max: 4, connectionTimeoutMillis: 10000, query_timeout: 20000 });
    // A resting connection that the database closes is replaced by itself.
    this.pool.on('error', e => console.error('database connection', e.message));
    await this.pool.query(`create table if not exists fg_users (id text primary key, data jsonb not null, updated_at timestamptz default now());
      create table if not exists fg_rooms (id text primary key, data jsonb not null, updated_at timestamptz default now());
      create table if not exists fg_meta (id text primary key, data jsonb not null, updated_at timestamptz default now());
      alter table fg_users enable row level security;
      alter table fg_rooms enable row level security;
      alter table fg_meta enable row level security;`);
    // Row level security with no policies keeps these tables closed to Supabase's
    // public API; this server connects as the owner, so it can still read them.
    console.log('Store: Postgres');
    return this;
  }
  // Two lookups of the same person at once share one query, so every
  // connection works on the same record instead of overwriting each other.
  getUser(id) {
    if (this.users.has(id)) return Promise.resolve(this.users.get(id));
    const k = 'u:' + id;
    if (!this.pending.has(k)) this.pending.set(k, this.pool.query('select data from fg_users where id = $1', [id]).then(r => {
      const u = r.rows[0]?.data || null;
      if (u && !this.users.has(id)) this.users.set(id, u);
      return this.users.get(id) || null;
    }).finally(() => this.pending.delete(k)));
    return this.pending.get(k);
  }
  putUser(u) { this.users.set(u.id, u); this.mark('u', u.id); }
  getRoom(id) {
    if (this.rooms.has(id)) return Promise.resolve(this.rooms.get(id));
    if (this.gone.has(id)) return Promise.resolve(null);
    const k = 'r:' + id;
    if (!this.pending.has(k)) this.pending.set(k, this.pool.query('select data from fg_rooms where id = $1', [id]).then(r => {
      const d = r.rows[0]?.data || null;
      if (d && !this.rooms.has(id) && !this.gone.has(id)) this.rooms.set(id, d);
      return this.rooms.get(id) || null;
    }).finally(() => this.pending.delete(k)));
    return this.pending.get(k);
  }
  putRoom(d) { if (this.gone.has(d.id)) return; this.rooms.set(d.id, d); this.mark('r', d.id); }
  async deleteRoom(id) { this.gone.add(id); this.rooms.delete(id); await this.pool.query('delete from fg_rooms where id = $1', [id]); }
  // Every world that mentions a person, for when they delete their account.
  async roomsWith(uid) {
    const r = await this.pool.query('select id, data from fg_rooms where position($1 in data::text) > 0', [JSON.stringify(uid)]);
    const out = new Map(r.rows.filter(x => !this.gone.has(x.id)).map(x => [x.id, this.rooms.get(x.id) || x.data]));
    for (const [id, d] of this.rooms) if (JSON.stringify(d).includes(JSON.stringify(uid))) out.set(id, d);
    return [...out.values()];
  }
  async getMeta(id) { const r = await this.pool.query('select data from fg_meta where id = $1', [id]); return r.rows[0]?.data || null; }
  async putMeta(id, data) { await this.pool.query('insert into fg_meta (id, data, updated_at) values ($1, $2, now()) on conflict (id) do update set data = excluded.data, updated_at = now()', [id, data]); }
  async listRooms() { const r = await this.pool.query("select data from fg_rooms where data->>'isPublic' = 'true' or data ? 'official' order by updated_at desc limit 60"); return r.rows.map(x => x.data); }
  async flush() {
    const keys = [...this.dirty]; this.dirty.clear();
    let next = 0, down = null;
    const one = async k => {
      const [kind, id] = [k.slice(0, 1), k.slice(2)];
      if (kind === 'm') return;
      const table = kind === 'u' ? 'fg_users' : 'fg_rooms';
      const data = (kind === 'u' ? this.users : this.rooms).get(id);
      if (!data) return;
      try {
        await this.pool.query(`insert into ${table} (id, data, updated_at) values ($1, $2, now()) on conflict (id) do update set data = excluded.data, updated_at = now()`, [id, toJson(data)]);
      } catch (e) {
        // Refused for what is in it: trying again won't help, and nobody else should wait for it.
        if (/^2[23]/.test(e.code || '')) return console.error('not saved', table, e.code, e.message);
        down = e; this.dirty.add(k);
      }
    };
    // Four at a time. If the database is away, everything that is left waits for a later try.
    await Promise.all([1, 2, 3, 4].map(async () => { while (!down && next < keys.length) await one(keys[next++]); }));
    if (down) { for (const k of keys.slice(next)) this.dirty.add(k); this.mark(keys[0].slice(0, 1), keys[0].slice(2), 5000); throw down; }
  }
}

class FileStore extends Cache {
  constructor(dir) { super(); this.dir = dir; this.kind = 'file'; }
  async init() {
    fs.mkdirSync(this.dir, { recursive: true });
    this.file = path.join(this.dir, 'store.json');
    try {
      const d = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      for (const [k, v] of Object.entries(d.users || {})) this.users.set(k, v);
      for (const [k, v] of Object.entries(d.rooms || {})) this.rooms.set(k, v);
      this.meta = d.meta || {};
    } catch {}
    console.log('Store: file (set DATABASE_URL to keep data across restarts)');
    return this;
  }
  async getUser(id) { return this.users.get(id) || null; }
  putUser(u) { this.users.set(u.id, u); this.mark('u', u.id); }
  async getRoom(id) { return this.rooms.get(id) || null; }
  putRoom(d) { if (this.gone.has(d.id)) return; this.rooms.set(d.id, d); this.mark('r', d.id); }
  async deleteRoom(id) { this.gone.add(id); this.rooms.delete(id); this.mark('r', id); }
  async roomsWith(uid) { return [...this.rooms.values()].filter(d => JSON.stringify(d).includes(JSON.stringify(uid))); }
  async getMeta(id) { return this.meta?.[id] || null; }
  async putMeta(id, data) { (this.meta ||= {})[id] = data; this.mark('m', id); }
  async listRooms() { return [...this.rooms.values()].filter(r => r.isPublic || r.official).slice(0, 60); }
  async flush() {
    this.dirty.clear();
    const tmp = this.file + '.tmp';
    await fs.promises.writeFile(tmp, JSON.stringify({ users: Object.fromEntries(this.users), rooms: Object.fromEntries(this.rooms), meta: this.meta || {} }));
    await fs.promises.rename(tmp, this.file);
  }
}
