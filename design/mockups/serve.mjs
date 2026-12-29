// Opens the clickable mockups on this computer: node design/mockups/serve.mjs
// The 3D code and world pictures come straight from the app, so nothing is copied.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), pub = path.join(here, '../../public');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png' };
const port = Number(process.env.PORT) || 4190;
http.createServer((req, res) => {
  let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { p = '/missing'; }
  if (p === '/') p = '/index.html';
  const root = p === '/js/room.js' ? here : /^\/(js|og)\//.test(p) ? pub : here;
  const file = path.join(root, p === '/js/room.js' ? 'room.js' : p);
  if (!file.startsWith(root + path.sep) || !types[path.extname(file)] || !fs.existsSync(file)) { res.writeHead(404); return res.end('Not found'); }
  res.writeHead(200, { 'content-type': types[path.extname(file)], 'cache-control': 'no-store' }); fs.createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`Mockups: http://localhost:${port}`));
