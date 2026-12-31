// Gathers the web app into mobile/www, which the iPhone app carries inside it.
// BLOOM_SERVER is the server to play on. Leave it empty for the offline demo.
import { cpSync, rmSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '..'), out = path.join(here, 'www');
const server = (process.env.BLOOM_SERVER || '').replace(/\/+$/, '');
if (server && !/^https:\/\/[^"<>\s]+$/.test(server)) throw new Error('BLOOM_SERVER must start with https://');
const client = path.join(root, 'node_modules/socket.io/client-dist/socket.io.esm.min.js');
if (!existsSync(client)) throw new Error('Run "npm install" in the main folder first.');

rmSync(out, { recursive: true, force: true });
// The service worker and link preview pictures are only for the website.
const skip = f => /^(sw\.js|admin\.(html|js)|manifest\.webmanifest|og|_.*)$/.test(path.relative(path.join(root, 'public'), f));
cpSync(path.join(root, 'public'), out, { recursive: true, filter: f => !skip(f) });
cpSync(client, path.join(out, 'socket.io/socket.io.esm.min.js'));

const version = JSON.parse(readFileSync(path.join(here, 'package.json'), 'utf8')).version;
const page = path.join(out, 'index.html');
writeFileSync(page, readFileSync(page, 'utf8')
  .replaceAll('__V__', version)
  .replace('<!--OG-->', `<meta name="bloom-app" content="ios">\n<meta name="bloom-server" content="${server}">`)
  .replace(/^<link rel="manifest".*\r?\n/m, '')
  .replace(/href="\/(privacy|terms)\.html"/g, `href="${server || ''}/$1.html"`));
console.log(`Built www ${version} for ${server || 'the offline demo'}`);
