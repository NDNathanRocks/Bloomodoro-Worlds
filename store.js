// Where people's stats and gardens live.
// With DATABASE_URL set (for example a free Supabase Postgres), data is kept in
// two small tables and survives restarts. Without it, a JSON file is used.
import fs from 'node:fs';
import path from 'node:path';

export async function openStore({ databaseUrl, dataDir }) {
  return databaseUrl ? new PgStore(databaseUrl).init() : new FileStore(dataDir).init();
}

class Cache {
  constructor() { this.users = new Map(); this.rooms = new Map(); this.dirty = new Set(); this.timer = null; }
  mark(kind, id) {
    this.dirty.add(kind + ':' + id);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush().catch(e => console.error('save failed', e.message)), 1200);
  }
}

class PgStore extends Cache {
  constructor(url) { super(); this.url = url; this.kind = 'postgres'; }
  async init() {
    const { default: pg } = await import('pg');
    this.pool = new pg.Pool({ connectionString: this.url, ssl: /localhost|127\.0\.0\.1/.test(this.url) ? false : { rejectUnauthorized: false }, max: 4 });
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
  async getUser(id) {
    if (this.users.has(id)) return this.users.get(id);
    const r = await this.pool.query('select data from fg_users where id = $1', [id]);
    const u = r.rows[0]?.data || null;
    if (u) this.users.set(id, u);
    return u;
  }
  putUser(u) { this.users.set(u.id, u); this.mark('u', u.id); }
  async getRoom(id) {
    if (this.rooms.has(id)) return this.rooms.get(id);
    const r = await this.pool.query('select data from fg_rooms where id = $1', [id]);
    const d = r.rows[0]?.data || null;
    if (d) this.rooms.set(id, d);
    return d;
  }
  putRoom(d) { this.rooms.set(d.id, d); this.mark('r', d.id); }
  async getMeta(id) { const r = await this.pool.query('select data from fg_meta where id = $1', [id]); return r.rows[0]?.data || null; }
  async putMeta(id, data) { await this.pool.query('insert into fg_meta (id, data, updated_at) values ($1, $2, now()) on conflict (id) do update set data = excluded.data, updated_at = now()', [id, data]); }
  async listRooms() { const r = await this.pool.query("select data from fg_rooms where data->>'isPublic' = 'true' or data ? 'official' order by updated_at desc limit 60"); return r.rows.map(x => x.data); }
  async flush() {
    const keys = [...this.dirty]; this.dirty.clear();
    for (const k of keys) {
      const [kind, id] = [k.slice(0, 1), k.slice(2)];
      const table = kind === 'u' ? 'fg_users' : 'fg_rooms';
      const data = (kind === 'u' ? this.users : this.rooms).get(id);
      if (!data) continue;
      await this.pool.query(`insert into ${table} (id, data, updated_at) values ($1, $2, now()) on conflict (id) do update set data = excluded.data, updated_at = now()`, [id, data]);
    }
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
  putRoom(d) { this.rooms.set(d.id, d); this.mark('r', d.id); }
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
