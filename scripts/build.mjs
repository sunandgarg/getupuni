import { readFile, writeFile, mkdir, readdir, cp, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const output = path.join(root, 'dist');
const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function build() {
  const config = JSON.parse(await readFile(path.join(root, 'site.config.json'), 'utf8'));
  if (!config.brand || !/^[a-z0-9.-]+$/i.test(config.domain)) throw new Error('Set a brand and a valid domain in site.config.json.');
  await rm(output, { recursive: true, force: true });
  await mkdir(output, { recursive: true });
  await cp(path.join(root, 'public'), output, { recursive: true });
  let count = 0;
  const routes = [];
  async function walk(dir, relative = '') {
    for (const item of await readdir(dir, { withFileTypes: true })) {
      const target = path.join(relative, item.name);
      if (item.isDirectory()) await walk(path.join(dir, item.name), target);
      else if (item.name.endsWith('.html')) {
        const content = (await readFile(path.join(dir, item.name), 'utf8'))
          .replaceAll('{{BRAND}}', escape(config.brand))
          .replaceAll('{{LEGAL_NAME}}', escape(config.legalName || config.brand))
          .replaceAll('{{DOMAIN}}', escape(config.domain))
          .replaceAll('{{LOGO}}', escape(config.logo))
          .replaceAll('{{CONTACT_EMAIL}}', escape(config.contactEmail || ''));
        await mkdir(path.dirname(path.join(output, target)), { recursive: true });
        await writeFile(path.join(output, target), content);
        routes.push('/' + target.replace(/index\.html$/, '').replace(/\/$/, ''));
        count++;
      }
    }
  }
  await walk(path.join(root, 'src/pages'));
  await writeFile(path.join(output, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: https://${config.domain}/sitemap.xml\n`);
  await writeFile(path.join(output, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${routes.map(route => `<url><loc>https://${escape(config.domain)}${escape(route || '/')}</loc></url>`).join('')}</urlset>`);
  await writeFile(path.join(output, 'config.js'), `window.SITE_CONFIG = Object.freeze(${JSON.stringify(config).replaceAll('<', '\\u003c')});\n`);
  await writeFile(path.join(output, '404.html'), `<!doctype html><html lang="en"><meta charset="UTF-8"><meta name="viewport" content="width=device-width"><title>Page not found · ${escape(config.brand)}</title><style>body{background:#f3ece2;color:#17130e;font:18px system-ui;padding:12vh 8vw}h1{font-size:3rem}a{color:#dd3e24}</style><h1>Let’s find your next step.</h1><p>This page isn’t available.</p><a href="/">Back to ${escape(config.brand)}</a></html>`);
  return { count, config };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { count } = await build();
  console.log(`Built ${count} pages into dist/. All fonts, images and frontend code are local.`);
}
