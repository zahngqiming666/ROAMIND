import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { staticFile } from '../server/static-path.js';

const root = fileURLToPath(new URL('../', import.meta.url));

test('the local HTTP server exposes every relative module imported by the user shell', async () => {
  const seen = new Set();
  async function visit(url) {
    if (seen.has(url.pathname)) return;
    seen.add(url.pathname);
    const file = staticFile(root, url.pathname);
    const code = await readFile(file, 'utf8').catch(error => {
      throw new Error('Missing module at ' + url.pathname, { cause: error });
    });
    const imports = code.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.{1,2}\/[^'"]+\.js)['"]/g);
    for (const [, specifier] of imports) await visit(new URL(specifier, url));
  }
  await visit(new URL('http://localhost/client.js'));
  assert.ok(seen.has('/photo-exif.js'), 'photo import should load from the real capture shell');
});
