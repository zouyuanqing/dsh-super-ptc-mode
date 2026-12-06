import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { BASE_SHA256, build, buildPatch } from '../scripts/build.mjs';

// The standalone tests only read the archived payload. No DSH/profile, network,
// temporary directories, links, model calls or cleanup are needed.
const bundle = new URL('../bundle/', import.meta.url);
const read = file => readFileSync(new URL(file, bundle));
const files = {
  LICENSE: '5611bb2d15ddf70e4ba81b59ed4e93b11944fc3e02302e824540ddd85a28b8f6',
  'README.md': 'feadba5300591877bfea3cc6b5e34b53e411394997aa52572103c0bb7230a78a',
  'cordis.patch.yml': 'e136b05c637b919dad2dcf7bc9788fabd6cd7b9917a8ce09d1f72c3282e1d686',
  'icon.svg': 'ee98f183a78c9710023eab409bd40a174caceae54d20f6814389641c78409106',
  'locale/en.json': '25a703602ae66a275940bac48a3695373e0db25602ebfa6044c4de394a089b21',
  'locale/zh.json': 'aee6e770a5263fe9a211f3ae76bbdb47244ddd5c15d3d660ea89b7df7ad8c7fe',
  'package.json': 'c869d2bd952e76bc6e82cb7457d21bd4ddd563343ede6f9cb3719291f54ce03c',
};

test('the trial contains exactly the seven original regular files, byte for byte', () => {
  // Do not append '/' to a path checked by lstat: that can follow a directory link.
  assert.ok(lstatSync(new URL('../bundle', import.meta.url)).isDirectory());
  assert.ok(lstatSync(new URL('locale', bundle)).isDirectory());
  const rootFiles = readdirSync(bundle).sort();
  assert.deepEqual(rootFiles, ['LICENSE', 'README.md', 'cordis.patch.yml', 'icon.svg', 'locale', 'package.json']);
  assert.deepEqual(readdirSync(new URL('locale/', bundle)).sort(), ['en.json', 'zh.json']);
  for (const [name, expected] of Object.entries(files)) {
    assert.ok(lstatSync(new URL(name, bundle)).isFile(), name);
    assert.equal(createHash('sha256').update(read(name)).digest('hex'), expected, name);
  }
});

test('side-by-side identity, exact engine and embedded public policy', () => {
  const manifest = JSON.parse(read('package.json'));
  assert.equal(manifest.name, '@local/dsh-super-ptc-mode-preview');
  assert.equal(manifest.version, '2.0.0');
  assert.equal(manifest.engines.dsh, '0.2.2-rc.5');
  assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml');
  assert.equal(manifest.license, 'MIT');
  const license = read('LICENSE').toString();
  assert.match(license, /Copyright \(c\) 2026 zouyuanqing/);
  assert.match(license, /Copyright \(c\) 2026 DeepSeek/);
  const patch = read('cordis.patch.yml').toString();
  assert.match(patch, /\n- insert:\n    - id: preset-super-ptc-preview\n/);
  assert.match(patch, /\n        id: super-ptc-preview\n/);
  assert.ok(patch.startsWith(`# Generated from official PTC (DSH 0.2.2-rc.5), SHA-256: ${BASE_SHA256}\n`));
  const policy = readFileSync(new URL('../policy.txt', import.meta.url), 'utf8').trimEnd();
  const suffix = patch.split('              suffix: |2-\n')[1].split('          - id: agent-instructions\n')[0];
  assert.equal(suffix, policy.split('\n').map(line => line ? '                ' + line : '').join('\n') + '\n');
});

test('rejects an unknown baseline and has no alternative release target', () => {
  assert.throws(() => buildPatch(Buffer.from('unknown baseline'), 'text'), /Unknown PTC baseline/);
  assert.throws(() => build(['--formal', '--check']), { code: 'ERR_PARSE_ARGS_UNKNOWN_OPTION' });
});
