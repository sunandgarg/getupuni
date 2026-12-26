import http from 'node:http';
import { readFile, stat, watch } from 'node:fs/promises';
import path from 'node:path';
import { build, root, output } from './build.mjs';

const { count } = await build();
const movedGuideRoutes = new Map(JSON.parse(await readFile(path.join(root, 'src/simple-colleges.json'), 'utf8'))
  .filter(guide => !guide.existing).map(guide => ['/lp' + guide.route, guide.route]));
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const port = Number(process.env.PORT || 4173);
const server = http.createServer(async (req, res) => {
  if (req.url.startsWith('/api/') || req.url === '/admin' || req.url.startsWith('/admin/') || req.url.startsWith('/admin?')) {
    const proxy = http.request({ hostname: '127.0.0.1', port: Number(process.env.API_PORT || 8000), method: req.method, path: req.url, headers: req.headers }, upstream => {
      res.writeHead(upstream.statusCode, upstream.headers);
      upstream.pipe(res);
    });
    proxy.on('error', () => { if (!res.headersSent) res.writeHead(503, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'The enquiry service is unavailable. Please try again shortly.' })); });
    req.pipe(proxy);
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; media-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'");
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405, { 'Content-Type': 'application/json', Allow: 'GET, HEAD' });
    return res.end(JSON.stringify({ error: 'Use the enquiry form to submit a request.' }));
  }
  try {
    let url = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (url.replace(/\/$/, '') === '/lp/amity-university-all-campuses') {
      const query = new URL(req.url, 'http://localhost').search;
      res.writeHead(308, { Location: '/lp/amity-university' + query });
      return res.end();
    }
    const movedGuide = movedGuideRoutes.get(url.replace(/\/$/, ''));
    if (movedGuide) {
      res.writeHead(308, { Location: movedGuide + new URL(req.url, 'http://localhost').search });
      return res.end();
    }
    if (url.endsWith('/step-2')) url = url.slice(0, -7) || '/';
    let file = path.resolve(output, '.' + url);
    if (!file.startsWith(output + path.sep) && file !== output) throw new Error('Invalid path');
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(await readFile(path.join(output, '404.html')));
  }
});
server.listen(port, '127.0.0.1', () => console.log(`GetUpUni local preview: http://localhost:${port}\n${count} pages · loopback only · enquiries use the local backend on port 8000`));

if (!process.argv.includes('--preview')) {
  let timer;
  let rebuilding = Promise.resolve();
  for (const dir of ['src', 'public', 'site.config.json']) {
    (async () => {
      for await (const event of watch(path.join(root, dir), { recursive: true })) {
        clearTimeout(timer);
        timer = setTimeout(() => { rebuilding = rebuilding.then(() => build()).then(() => console.log('Rebuilt. Refresh the browser.')).catch(console.error); }, 250);
      }
    })().catch(console.error);
  }
}
