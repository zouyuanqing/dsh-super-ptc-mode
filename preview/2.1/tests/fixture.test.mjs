import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, lstatSync, mkdirSync, readFileSync, rmdirSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { copyPackage, createFixture } from './fixture.mjs';

test('independent copies survive teardown; an unexpected junction fails closed', () => {
  const source = createFixture(), profile = createFixture();
  const bytes = 'external sentinel';
  const link = join(profile.root, 'unexpected-junction');
  try {
    const skillDir = join(source.root, 'skills', 'probe');
    mkdirSync(skillDir, { recursive: true });
    for (const file of ['package.json', 'cordis.patch.yml', 'skills/probe/SKILL.md']) writeFileSync(join(source.root, file), bytes);
    const dest = join(profile.root, 'node_modules/@local/fixture');
    copyPackage(source.root, dest, 'probe');
    writeFileSync(join(dest, 'skills/probe/SKILL.md'), 'changed in copy');
    assert.equal(readFileSync(join(skillDir, 'SKILL.md'), 'utf8'), bytes);
    // The deliberate junction points ONLY at another private disposable fixture.
    symlinkSync(source.root, link, 'junction');
    assert.throws(profile.clean, /Refusing/);
    assert.equal(readFileSync(join(dest, 'skills/probe/SKILL.md'), 'utf8'), 'changed in copy');
    assert.ok(lstatSync(link).isSymbolicLink());
    (process.platform === 'win32' ? rmdirSync : unlinkSync)(link);
    profile.clean();
    assert.equal(existsSync(profile.root), false);
    assert.equal(readFileSync(join(skillDir, 'SKILL.md'), 'utf8'), bytes);
  } finally {
    // Even a failed assertion never asks recursive deletion to handle a link.
    if (lstatSync(link, { throwIfNoEntry: false })?.isSymbolicLink()) (process.platform === 'win32' ? rmdirSync : unlinkSync)(link);
    try { if (existsSync(profile.root)) profile.clean(); } finally { source.clean(); }
  }
});
