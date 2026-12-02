import http from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';

const root = await realpath(process.cwd());
const allowed = ['/blocks/', '/scripts/', '/styles/', '/test/fixtures/', '/tools/content-ai-playground/'];
const types = {
  '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml',
};
const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  if (req.headers.host !== '127.0.0.1:4173') { res.writeHead(403).end(); return; }
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405).end(); return; }
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1:4173').pathname);
    if (!allowed.some((prefix) => path.startsWith(prefix))
      || path.split('/').some((part) => part.startsWith('.')) || path.includes('\\')) {
      res.writeHead(403).end(); return;
    }
    let file = await realpath(resolve(root, `.${path}`));
    if ((await stat(file)).isDirectory()) file = await realpath(resolve(file, 'index.html'));
    if (!file.startsWith(`${root}${sep}`)) { res.writeHead(403).end(); return; }
    const canonical = `/${file.slice(root.length + 1).split(sep).join('/')}`;
    if (!allowed.some((prefix) => canonical.startsWith(prefix))
      || canonical.split('/').some((part) => part.startsWith('.'))) {
      res.writeHead(403).end(); return;
    }
    res.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream');
    const body = await readFile(file);
    res.writeHead(200).end(req.method === 'HEAD' ? undefined : body);
  } catch { res.writeHead(404).end(); }
});
server.listen(4173, '127.0.0.1');
