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
const names = new Set(['style.css', 'main.js']);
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
const policy = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' " + inlineStyles.join(' '),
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
  '  X-Robots-Tag: noindex',
  ''
].join('\n');
await rm(dist, {recursive: true, force: true});
await mkdir(dist);
for (const name of names) await copyFile(resolve(root, name), resolve(dist, name));
await writeFile(resolve(dist, 'index.html'), html.replace('<html lang="en">', '<html lang="en" data-booking-mode="email-draft">'));
await writeFile(resolve(dist, '_headers'), headers);
console.log('Public asset manifest:', [...names, 'index.html', '_headers'].sort().join(', '));
