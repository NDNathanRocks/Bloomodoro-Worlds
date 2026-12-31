// Syntax-checks every script. Plain Node, so it runs the same on Windows, Mac and Linux.
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const files = ['server.js', 'store.js', 'signin.js', 'awake.js', 'scripts/app-store.mjs', 'mobile/build-www.mjs', 'public/admin.js', ...readdirSync('public/js').filter(f => f.endsWith('.js')).map(f => 'public/js/' + f)];
let bad = 0;
for (const f of files) if (spawnSync(process.execPath, ['--check', f], { stdio: 'inherit' }).status !== 0) bad++;
if (bad) process.exit(1);
