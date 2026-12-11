/* Local development server: serves the static site and POST /api/dream.
   `npm start`, then open http://127.0.0.1:8642/.
   For the AI feature, run `npm install` once and set ANTHROPIC_API_KEY. */
import http from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleDream } from './server/dream.js';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const PORT = Number(process.env.PORT || 8642);
const TYPES = { '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.mjs':'text/javascript',
  '.css':'text/css', '.json':'application/json', '.glb':'model/gltf-binary', '.gltf':'model/gltf+json',
  '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.svg':'image/svg+xml', '.mp4':'video/mp4',
  '.mp3':'audio/mpeg', '.ogg':'audio/ogg', '.wav':'audio/wav', '.ktx2':'image/ktx2', '.bin':'application/octet-stream',
  '.wasm':'application/wasm', '.hdr':'application/octet-stream' };

function readBody(req){
  return new Promise((ok, fail) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > 8192) { req.destroy(); fail(new Error('too large')); } else chunks.push(c); });
    req.on('end', () => ok(Buffer.concat(chunks).toString('utf8')));
    req.on('error', fail);
  });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/dream') {
    let body = '';
    try { body = req.method === 'POST' ? await readBody(req) : ''; } catch { res.writeHead(413).end(); return; }
    const r = await handleDream({ method: req.method, body, ip: req.socket.remoteAddress, origin: req.headers.origin || '' });
    res.writeHead(r.status, r.headers).end(r.json === null ? '' : JSON.stringify(r.json));
    return;
  }
  let path = normalize(join(ROOT, decodeURIComponent(url.pathname)));
  if (!path.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  try { if (statSync(path).isDirectory()) path = join(path, 'index.html'); statSync(path); }
  catch { res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found'); return; }
  res.writeHead(200, { 'content-type': TYPES[extname(path).toLowerCase()] || 'application/octet-stream' });
  createReadStream(path).pipe(res);
}).listen(PORT, '127.0.0.1', () => console.log(`Sansara on http://127.0.0.1:${PORT}/`));
