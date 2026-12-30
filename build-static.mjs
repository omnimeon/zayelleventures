// Publish only assets referenced by the site. No source/config/test files are served.
import { readFile, writeFile, copyFile, mkdir, rm, lstat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('./', import.meta.url));
const dist = resolve(root, 'dist');
const html = await readFile(resolve(root, 'index.html'), 'utf8');
const css = await readFile(resolve(root, 'style.css'), 'utf8');
if (!html.includes('<html lang="en">')) throw new Error('Expected HTML root not found');
const canonical = 'https://zayelleventures.com/';
const previewRobots = '<meta name="robots" content="noindex">';
if (html.split(previewRobots).length !== 2) throw new Error('Expected exactly one preview robots tag');
const productionHtml = html.replace(previewRobots, '<meta name="robots" content="index, follow, max-image-preview:large">');
const names = new Set(['style.css', 'main.js', 'social-preview.jpg', 'organization-logo.png']);
for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  if (/\.(?:png|webp|jpg|jpeg|svg|avif|ico)(?:\?.*)?$/i.test(m[1])) names.add(m[1].split('?')[0]);
}
for (const m of css.matchAll(/url\(\s*["']?([^"'\s)]+)["']?\s*\)/g)) names.add(m[1]);
for (const name of names) {
  if (!/^[a-z0-9][a-z0-9._-]*\.(?:css|js|webp|png|jpg|jpeg|svg|avif|ico)$/i.test(name)) throw new Error('Unexpected asset: ' + name);
  const st = await lstat(resolve(root, name));
  if (!st.isFile() || st.isSymbolicLink()) throw new Error('Invalid asset: ' + name);
}
const inlineStyles = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => "'sha256-" + createHash('sha256').update(m[1]).digest('base64') + "'");
const structuredDataHashes = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => "'sha256-" + createHash('sha256').update(m[1]).digest('base64') + "'");
const policy = [
  "default-src 'self'", "script-src 'self' " + structuredDataHashes.join(' '), "style-src 'self' " + inlineStyles.join(' '),
  "img-src 'self' data:", "font-src 'self'", "connect-src 'self'", "object-src 'none'",
  "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self' mailto:", "upgrade-insecure-requests"
].join('; ');
const headers = [
  '/*',
  '  Content-Security-Policy: ' + policy,
  '  X-Content-Type-Options: nosniff',
  '  X-Frame-Options: DENY',
  '  Referrer-Policy: strict-origin-when-cross-origin',
  '  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()',
  '  Strict-Transport-Security: max-age=31536000',
  ''
].join('\n');
await rm(dist, {recursive: true, force: true});
await mkdir(dist);
for (const name of names) await copyFile(resolve(root, name), resolve(dist, name));
await writeFile(resolve(dist, 'index.html'), productionHtml);
// Only the real homepage is a sitemap URL. Include its actual event photos for image discovery.
const photos = [...new Set([...html.matchAll(/<img\b[^>]*\bsrc="([a-z0-9][a-z0-9._-]*\.webp)"/gi)].map(m=>m[1]))];
const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n' +
  '  <url>\n    <loc>' + canonical + '</loc>\n' +
  photos.map(name=>'    <image:image><image:loc>'+canonical+name+'</image:loc></image:image>\n').join('') +
  '  </url>\n</urlset>\n';
await writeFile(resolve(dist, 'sitemap.xml'), sitemap);
await writeFile(resolve(dist, 'robots.txt'), 'User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: '+canonical+'sitemap.xml\n');
await writeFile(resolve(dist, '_headers'), headers);
console.log('Public asset manifest:', [...names, 'index.html', '_headers', 'robots.txt', 'sitemap.xml'].sort().join(', '));

