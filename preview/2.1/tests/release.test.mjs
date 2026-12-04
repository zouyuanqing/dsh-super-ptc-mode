// Public, offline release checks. No model, network or existing DSH profile is used.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { basename, dirname, join, sep } from 'node:path';
import { tmpdir } from 'node:os';
import {
  mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync,
  statSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { pathToFileURL } from 'node:url';
import {
  root, bundle, dshRequire, officialPath, id, title, description,
  packageName, skillRootExpr, render, skill,
} from '../scripts/build.mjs';

const req = dshRequire();
const { composeEntries, loadOverlayPatches, loadProfileDirectory } = req('@deepseek-ai/dsh-app-boot');
const { interpolate } = req('@deepseek-ai/cordis-plugin-loader');
const { Context } = req('@deepseek-ai/cordis');
const { createScope } = req('@deepseek-ai/dsh-scope');
const { SkillRegistry } = req('@deepseek-ai/dsh-skill');
const provider = req('@deepseek-ai/dsh-skill-filesystem');

const original = join(root, '..', '..'); // The original bundle lives at the root of this repository.
const patchPath = join(bundle, 'cordis.patch.yml');
const base = readFileSync(officialPath());
const policy = readFileSync(join(root, 'policy.txt'), 'utf8');
const bodyPath = join(bundle, 'skills', skill, 'SKILL.md');
const parse = path => loadOverlayPatches('super-ptc-release-test', path);
const child = (row, key) => row.config.plugins.find(plugin => plugin.id === key);

// Every advertised resource must be a regular file inside the installable bundle.
function resource(relativePath) {
  const file = realpathSync(join(bundle, relativePath));
  assert.ok(file.startsWith(realpathSync(bundle) + sep));
  assert.ok(statSync(file).isFile());
  return readFileSync(file, 'utf8');
}

test('pinned generator: reproducible; normalizes CRLF, rejects unknown baselines/templates, preserves literal YAML', () => {
  const expected = readFileSync(patchPath, 'utf8');
  assert.equal(render(base, policy), expected);
  assert.equal(render(base, policy.replace(/\r?\n/g, '\r\n')), expected);
  assert.throws(() => render(Buffer.concat([base, Buffer.from(' ')]), policy), /Unknown PTC baseline/);
  assert.throws(() => render(base, 'bad {{x}}'), /template/);
  const inert = render(base, 'Examples:\n- !!js do.not.run()\n$&');
  assert.ok(inert.includes('                - !!js do.not.run()\n                $&\n'));
});

test('full official preset tree matches except for identity, policy, interrupt and one scoped skill directory', () => {
  const expected = parse(officialPath());
  const preset = expected[0].insert[0];
  assert.notEqual(preset.config.id, id);
  preset.id = `preset-${id}`;
  Object.assign(preset.config, { id, name: title, description, order: 7 });
  child(preset, 'persona').config.suffix = policy.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  const control = child(preset, 'delegation').config.find(plugin => plugin.id === 'tool-subagent-control');
  assert.equal(control.config.interrupt, false);
  control.config.interrupt = true;
  const filesystem = child(preset, 'skill-filesystem');
  assert.equal(filesystem.config, undefined);
  filesystem.config = { customSkillDirs: [{ __jsExpr: skillRootExpr }] };
  assert.deepEqual(parse(patchPath), expected);
});

test('self-contained install surface: identity, locales, icon, MIT notices, skill and no hooks', () => {
  const manifest = JSON.parse(resource('package.json'));
  assert.equal(manifest.name, packageName);
  assert.equal(manifest.version, '2.1.0');
  assert.equal(manifest.engines.dsh, '0.2.2-rc.5');
  assert.equal(manifest.dsh.bundle.patch, manifest.exports['./cordis.patch.yml']);
  assert.ok(!manifest.scripts && !manifest.dependencies);
  assert.deepEqual(readdirSync(bundle).sort(), ['LICENSE', 'README.md', 'cordis.patch.yml', 'icon.svg', 'locale', 'package.json', 'skills']);
  assert.deepEqual(readdirSync(join(bundle, 'skills')), [skill]);
  assert.deepEqual([...manifest.files].sort(), ['LICENSE', 'README.md', 'cordis.patch.yml', 'icon.svg', 'locale/*.json', 'skills']);
  const locale = lang => JSON.parse(resource(manifest.exports['./locale/*.json'].replace('*', lang)));
  assert.equal(locale('zh').meta.title, title);
  assert.match(locale('en').meta.title, /2\.1/);
  // The root bundle can be checked out with CRLF while the preview has LF attributes.
  const lf = text => text.replace(/\r\n/g, '\n');
  assert.equal(lf(resource(manifest.exports['./icon'])), lf(readFileSync(join(original, 'icon.svg'), 'utf8')));

  // The trial retains the root MIT terms and credits both the original artwork and shipped preset.
  const originalLicense = lf(readFileSync(join(original, 'LICENSE'), 'utf8'));
  const rootNotice = 'Copyright (c) 2026 zouyuanqing';
  assert.ok(originalLicense.includes(rootNotice));
  assert.equal(manifest.license, 'MIT');
  assert.equal(lf(resource('LICENSE')), originalLicense.replace(rootNotice, [
    `${rootNotice} (original Super PTC bundle and icon)`,
    'Copyright (c) 2026 DeepSeek (shipped PTC preset composition)',
  ].join('\n')));
  assert.ok(resource('README.md').includes('/' + skill));
  assert.ok(resource(`skills/${skill}/SKILL.md`).includes(`name: ${skill}`));
});

test('side-by-side profile: only the 2.1 scope can list and load the packaged skill; default skills remain', async t => {
  const tmp = realpathSync(tmpdir());
  const dir = realpathSync(mkdtempSync(join(tmp, 'super-ptc21-scope-')));
  t.after(() => {
    assert.equal(dirname(dir), tmp);
    assert.match(basename(dir), /^super-ptc21-scope-[\w-]+$/);
    assert.equal(realpathSync(dir), dir);
    rmSync(dir, { recursive: true });
  });
  const profileDir = join(dir, 'profile');
  const cwd = join(dir, 'workspace');
  const user = join(dir, 'dsh-home');
  const originalName = JSON.parse(readFileSync(join(original, 'package.json'), 'utf8')).name;
  assert.equal(originalName, '@local/dsh-super-ptc-mode');
  assert.notEqual(packageName, originalName);
  for (const [name, source] of [[originalName, original], [packageName, bundle]]) {
    const link = join(profileDir, 'node_modules', name);
    mkdirSync(dirname(link), { recursive: true });
    symlinkSync(source, link, 'junction');
  }
  writeFileSync(join(profileDir, 'package.json'), JSON.stringify({ dsh: { profile: { bundles: [originalName, packageName] } } }));
  const profile = loadProfileDirectory('super-ptc-release-test', profileDir, req.resolve('./package.json'));
  assert.deepEqual(profile.skippedBundles, []);
  assert.deepEqual(profile.layers.map(layer => realpathSync(layer.packageDir)), [original, bundle].map(path => realpathSync(path)));
  const rows = composeEntries(profile.layers.map(layer => layer.patches), assert.fail);
  const originalRow = rows.find(row => row.id === 'preset-super-ptc');
  const candidateRow = rows.find(row => row.id === `preset-${id}`);
  assert.equal(rows.length, 2);
  assert.equal(originalRow.config.id, 'super-ptc');
  assert.equal(candidateRow.config.id, id);
  assert.notEqual(id, originalRow.config.id);
  const originalConfig = child(originalRow, 'skill-filesystem').config;
  assert.equal(originalConfig, undefined);

  // Match the generator's reviewed expression before evaluating it via either loader anchor.
  const raw = child(candidateRow, 'skill-filesystem').config;
  assert.deepEqual(raw, { customSkillDirs: [{ __jsExpr: skillRootExpr }] });
  const cfg = interpolate({
    get: key => key === 'profileContext' ? { patchPath: profile.patchPath } : undefined,
    baseUrl: pathToFileURL(join(dir, 'unrelated.cjs')).href,
  }, raw);
  assert.deepEqual(cfg.customSkillDirs.map(path => realpathSync(path)), [realpathSync(join(bundle, 'skills'))]);
  assert.deepEqual(interpolate({ get: () => undefined, baseUrl: pathToFileURL(patchPath).href }, raw), cfg);

  for (const [path, name] of [[join(cwd, '.dsh', 'skills'), 'existing-project'], [join(user, 'skills'), 'existing-user']]) {
    mkdirSync(path, { recursive: true });
    writeFileSync(join(path, name + '.md'), `---\nname: ${name}\ndescription: fixture\n---\nTest sentinel.`);
  }
  // The real provider looks for a .git marker. Bound its search at the fixture even when TMPDIR is inside a checkout.
  writeFileSync(join(cwd, '.git'), '');
  const common = { dshHome: user, agentsHome: join(dir, 'agents-home'), bundledSkillDir: join(dir, 'bundled'), watch: false };
  const host = new Context();
  const reg = host.plugin(SkillRegistry, {});
  await reg.await();
  const originalKey = {}, candidateKey = {};
  const ordinary = createScope(host, originalKey), candidate = createScope(host, candidateKey);
  const registry = host.get('skills');
  try {
    for (const [scope, config] of [[ordinary, originalConfig], [candidate, cfg]]) {
      await scope.ctx.plugin(provider, { ...common, ...config }).await();
    }
    const names = async scope => (await registry.list({ cwd, scope })).map(item => item.name);
    assert.deepEqual(await names(originalKey), ['existing-project', 'existing-user']);
    assert.deepEqual(await names(candidateKey), ['existing-project', 'existing-user', skill]);
    assert.deepEqual(await names(undefined), []);
    assert.equal(await registry.get(skill, { cwd, scope: originalKey }), undefined);
    assert.equal(await registry.get(skill, { cwd }), undefined);
    const def = await registry.get(skill, { cwd, scope: candidateKey });
    assert.equal(def.source, 'custom');
    assert.equal(realpathSync(def.path), realpathSync(bodyPath));
    assert.equal(realpathSync(def.resourceBase.path), realpathSync(dirname(bodyPath)));
    assert.deepEqual(def.invocation, { modelInvocable: true, userInvocable: true });
    const content = readFileSync(bodyPath, 'utf8').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim();
    assert.equal(def.content.trim(), content);
  } finally {
    await candidate.dispose();
    await ordinary.dispose();
    await reg.dispose();
  }
});
