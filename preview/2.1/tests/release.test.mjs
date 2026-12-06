// Public, offline release checks. No model, network or existing DSH profile is used.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dirname, join, sep } from 'node:path';
import { mkdirSync, readFileSync, readdirSync, realpathSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { copyPackage, createFixture, removeJunction } from './fixture.mjs';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import {
  root, bundle, dshRequire, officialPath, id, title, description,
  packageName, skillDirsExpr, render, skill,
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
  filesystem.config = { customSkillDirs: { __jsExpr: skillDirsExpr } };
  assert.deepEqual(parse(patchPath), expected);
});

test('resident PTC example dispatches once and prints the activation receipt (stub SDK, no model)', async () => {
  const shippedPolicy = child(parse(patchPath)[0].insert[0], 'persona').config.suffix;
  const examples = shippedPolicy.split('\n').map(line => line.trim()).filter(line => line.startsWith('console.log('));
  assert.equal(examples.length, 1, 'expected one standalone PTC example in the installed persona suffix');
  const [example] = examples;
  // Never run arbitrary policy prose: admit one awaited call with two plain string literals only.
  const literal = String.raw`(?:"[^"\\]*"|'[^'\\]*')`;
  const match = new RegExp(String.raw`^console\.log\(await tools\.subagent\(\{\s*description:\s*(${literal}),\s*prompt:\s*(${literal})\s*\}\)\);$`).exec(example);
  assert.ok(match, 'expected an awaited literal tools.subagent({description, prompt}) call inside console.log');
  const expected = { description: match[1].slice(1, -1), prompt: match[2].slice(1, -1) };
  assert.ok(expected.description.trim() && expected.prompt.trim(), 'both SDK fields must have nonblank values');

  const calls = [], output = [];
  const receipt = Object.freeze({ kind: 'activation', name: 'fixture-reviewer' });
  await runInNewContext(`(async () => { ${example} })()`, {
    tools: { subagent: async args => { calls.push({ ...args }); return receipt; } },
    console: { log: (...args) => output.push(args) },
  });
  assert.deepEqual(calls, [expected]);
  assert.deepEqual(output, [[receipt]]);
});

test('self-contained install surface: identity, locales, icon, MIT notices, skill and no hooks', () => {
  const manifest = JSON.parse(resource('package.json'));
  assert.equal(manifest.name, packageName);
  assert.equal(manifest.version, '2.1.2');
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

test('switch a warmed profile link without losing the candidate skill', async t => {
  const { root: dir, clean } = createFixture([original, process.env.DSH_INSTALL_DIR, process.env.DSH_PROFILE_DIR].filter(Boolean));
  const profileDir = join(dir, 'profiles', 'desktop'), old = join(dir, 'old'), current = join(dir, 'new');
  const link = join(profileDir, 'node_modules', packageName), anchor = req.resolve('./package.json');
  let selected;
  t.after(() => { if (selected) removeJunction(link, selected); clean(); });
  const { PluginPackages, createRuntimeResolution } = req('@deepseek-ai/dsh-app-boot');
  mkdirSync(dirname(link), { recursive: true });
  copyPackage(bundle, old, skill);
  copyPackage(bundle, current, skill);
  writeFileSync(join(old, 'skills', skill, 'SKILL.md'), 'obsolete fixture');
  const select = target => {
    assert.ok(target === old || target === current);
    assert.equal(realpathSync.native(target), target);
    if (selected) removeJunction(link, selected);
    symlinkSync(target, link, 'junction');
    selected = target;
    writeFileSync(join(profileDir, 'package.json'), JSON.stringify({ name: 'dsh-profile-desktop',
      dependencies: { [packageName]: `link:${target}` }, dsh: { profile: { bundles: [packageName] } } }));
  };
  select(old);
  const load = () => loadProfileDirectory('relink', profileDir, anchor);
  const profile = load(), host = new Context();
  const packages = host.plugin(PluginPackages, { resolution: await createRuntimeResolution({ home: dir, installAnchor: anchor, profile }) });
  try {
    await packages.await();
    const patch = createRequire(profile.patchPath).resolve(`${packageName}/cordis.patch.yml`);
    assert.equal(realpathSync.native(patch), join(old, 'cordis.patch.yml'));
    select(current);
    await host.get('pluginPackages').refresh();
    const latest = load();
    assert.deepEqual(latest.skippedBundles, []);
    const [row] = composeEntries(latest.layers.map(layer => layer.patches), assert.fail);
    const cfg = interpolate({ get: k => k === 'profileContext' ? latest : undefined }, child(row, 'skill-filesystem').config);
    assert.deepEqual(cfg.customSkillDirs, [join(link, 'skills')]);
    assert.equal(readFileSync(join(cfg.customSkillDirs[0], skill, 'SKILL.md'), 'utf8'), resource(`skills/${skill}/SKILL.md`));
  } finally { await packages.dispose(); }
});

test('side-by-side profile: only the 2.1 scope can list and load the packaged skill; default skills remain', async t => {
  const { root: dir, clean } = createFixture([original, process.env.DSH_INSTALL_DIR, process.env.DSH_PROFILE_DIR].filter(Boolean));
  t.after(clean);
  const profileDir = join(dir, 'profile');
  const cwd = join(dir, 'workspace');
  const user = join(dir, 'dsh-home');
  const originalName = JSON.parse(readFileSync(join(original, 'package.json'), 'utf8')).name;
  assert.equal(originalName, '@local/dsh-super-ptc-mode');
  assert.notEqual(packageName, originalName);
  const originalCopy = join(profileDir, 'node_modules', originalName);
  const bundleCopy = join(profileDir, 'node_modules', packageName);
  copyPackage(original, originalCopy);
  copyPackage(bundle, bundleCopy, skill);
  const copiedBody = join(bundleCopy, 'skills', skill, 'SKILL.md');
  writeFileSync(join(profileDir, 'package.json'), JSON.stringify({ dsh: { profile: { bundles: [originalName, packageName] } } }));
  const profile = loadProfileDirectory('super-ptc-release-test', profileDir, req.resolve('./package.json'));
  assert.deepEqual(profile.skippedBundles, []);
  assert.deepEqual(profile.layers.map(layer => realpathSync(layer.packageDir)), [originalCopy, bundleCopy].map(path => realpathSync(path)));
  const rows = composeEntries(profile.layers.map(layer => layer.patches), assert.fail);
  const originalRow = rows.find(row => row.id === 'preset-super-ptc');
  const candidateRow = rows.find(row => row.id === `preset-${id}`);
  assert.equal(rows.length, 2);
  assert.equal(originalRow.config.id, 'super-ptc');
  assert.equal(candidateRow.config.id, id);
  assert.notEqual(id, originalRow.config.id);
  const originalConfig = child(originalRow, 'skill-filesystem').config;
  assert.equal(originalConfig, undefined);

  // The current profile's install directory is authoritative; a profile-less host adds no skill root.
  const raw = child(candidateRow, 'skill-filesystem').config;
  assert.deepEqual(raw, { customSkillDirs: { __jsExpr: skillDirsExpr } });
  const cfg = interpolate({
    get: key => key === 'profileContext' ? { dir: profile.dir, patchPath: profile.patchPath } : undefined,
    baseUrl: pathToFileURL(join(dir, 'unrelated.cjs')).href,
  }, raw);
  assert.deepEqual(cfg.customSkillDirs, [join(bundleCopy, 'skills')]);
  assert.deepEqual(interpolate({ get: () => undefined, baseUrl: pathToFileURL(patchPath).href }, raw), { customSkillDirs: [] });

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
    assert.equal(realpathSync(def.path), realpathSync(copiedBody));
    assert.equal(realpathSync(def.resourceBase.path), realpathSync(dirname(copiedBody)));
    assert.deepEqual(def.invocation, { modelInvocable: true, userInvocable: true });
    const content = readFileSync(bodyPath, 'utf8').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '').trim();
    assert.equal(def.content.trim(), content);
  } finally {
    await candidate.dispose();
    await ordinary.dispose();
    await reg.dispose();
  }
});
