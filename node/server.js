// Node.js gateway: gives out the React pages, passes /api to Flask, and tells open pages when something changed.
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const root = new URL('../frontend/dist', import.meta.url).pathname;
const flask = new URL(process.env.FLASK_URL || 'http://127.0.0.1:5000');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.bin': 'application/octet-stream' };
const open = new Set();

http.createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/live') {
    // Sends only the word "changed". Each page then asks Flask for its own data.
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
    res.write(':ok\n\n');
    open.add(res);
    req.on('close', () => open.delete(res));
    return;
  }
  if (path.startsWith('/api/')) {
    const to = http.request({ host: flask.hostname, port: flask.port, path: req.url, method: req.method, headers: req.headers }, (from) => {
      res.writeHead(from.statusCode, from.headers);
      from.pipe(res);
      if (path.startsWith('/api/do/') && from.statusCode === 200) for (const page of open) page.write('data: changed\n\n');
    });
    to.on('error', () => { if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'application/json' }); res.end('{"error":"The server is not running."}'); });
    req.pipe(to);
    return;
  }
  const file = join(root, normalize(path === '/' ? '/index.html' : path));
  if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end('Not found');
  res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY' });
  createReadStream(file).pipe(res);
}).listen(process.env.PORT || 8080, () => console.log('Student Portal is on port', process.env.PORT || 8080));
