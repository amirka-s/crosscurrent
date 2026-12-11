import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { roomHandler } from './rooms.js';

const files = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/online.js', ['online.js', 'text/javascript; charset=utf-8']],
  ['/rules.js', ['rules.js', 'text/javascript; charset=utf-8']],
  ['/icon.svg', ['icon.svg', 'image/svg+xml']],
]);

export async function createApp() {
  const assets = new Map(await Promise.all([...files].map(async ([path, [file, type]]) => [
    path, { type, body: await readFile(new URL(`./public/${file}`, import.meta.url)) },
  ])));

  const rooms = roomHandler();
  return createServer({ requestTimeout: 15_000 }, (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    const path = req.url.split('?')[0];
    if (path.startsWith('/api/')) {
      void rooms(req, res, path);
      return;
    }
    const asset = assets.get(path);
    if (asset && ['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(200, { 'Content-Type': asset.type, 'Content-Length': asset.body.length });
      res.end(req.method === 'HEAD' ? undefined : asset.body);
    } else {
      res.writeHead(404).end();
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 4318);
  const host = process.env.BIND_HOST ?? '127.0.0.1';
  const server = await createApp();
  server.listen(port, host, () => console.log(`Crosscurrent listening on ${host}:${port}`));
}
