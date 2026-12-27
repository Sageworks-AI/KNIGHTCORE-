// What goes out: the site holds all that its pages load, and every place that names the version names the same one.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OWN } from '../core/own-pack.js';
import { ENGINE } from '../core/versions.js';
import { missing, site } from '../tools/site.js';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('the site holds everything its pages load, within the limits of itch.io', () => {
  const dir = mkdtempSync(join(tmpdir(), 'site-')), out = join(dir, 'out');
  try {
    const n = site(out, 'https://example.org/engine'); assert(n > 80 && n < 1000, `${n} files`); assert.deepEqual(missing(out), []);
    const page = readFileSync(join(out, 'index.html'), 'utf8'); assert.match(page, /og:image" content="https:\/\/example\.org\/engine\/docs\/pictures\/front-page\.jpg"/);
    assert.doesNotMatch(read('index.html'), /og:image/); assert.throws(() => site(out), /not empty/);
    writeFileSync(join(out, 'demos', 'broken.html'), '<script src="gone.js"></script>'); assert.deepEqual(missing(out), [[join('demos', 'broken.html'), 'gone.js']]);
  } finally { rmSync(dir, { recursive:true }); }
});
test('one version everywhere', () => {
  const { version } = JSON.parse(read('package.json')); assert.match(version, /^\d+\.\d+\.\d+$/);
  assert.equal(ENGINE, version, 'core/versions.js'); assert.equal(OWN.version, version, 'core/own-pack.js');
  assert.equal(read('CITATION.cff').match(/^version:\s*"?([^"\s]+)/m)?.[1], version, 'CITATION.cff');
  assert.equal(read('CHANGELOG.md').match(/^## (\d+\.\d+\.\d+)/m)?.[1], version, 'the newest entry of CHANGELOG.md');
});
