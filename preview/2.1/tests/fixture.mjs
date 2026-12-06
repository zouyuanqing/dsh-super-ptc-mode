// Fixtures contain ordinary files only. An unexpected link is a reason to keep the
// disposable directory for inspection, never a reason to recurse through it.
import assert from 'node:assert/strict';
import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmdirSync, unlinkSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';
import { tmpdir } from 'node:os';

export function createFixture(protectedDirs = []) {
  // Windows TEMP may use an 8.3 alias (RUNNER~1). Canonicalize with the same
  // native resolver used for verification so ordinary long names are not denied.
  const parent = realpathSync.native(tmpdir());
  for (const path of protectedDirs) {
    const rel = relative(realpathSync.native(path), parent);
    assert.ok(rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel), `Refusing protected temp location: ${parent}`);
  }
  const root = mkdtempSync(join(parent, 'super-ptc21-scope-'));
  function clean() {
    assert.equal(dirname(root), parent);
    assert.match(basename(root), /^super-ptc21-scope-[\w-]+$/);
    const entries = [];
    function visit(path) {
      const stat = lstatSync(path);
      assert.ok(!stat.isSymbolicLink() && (stat.isFile() || stat.isDirectory()), `Refusing non-ordinary fixture entry: ${path}`);
      assert.equal(relative(path, realpathSync.native(path)), '', `Refusing redirected path: ${path}`);
      if (stat.isDirectory()) for (const child of readdirSync(path)) visit(join(path, child));
      entries.push([path, stat.isDirectory()]);
    }
    // Check the whole tree before removing anything. Only single-file unlink and
    // empty-directory rmdir below; no recursive fs deletion even on partial setup.
    visit(root);
    for (const [path, isDir] of entries) (isDir ? rmdirSync : unlinkSync)(path);
  }
  return { root, clean };
}

// Only remove the exact expected junction; never delete or descend into its target.
export function removeJunction(link, expectedTarget) {
  const stat = lstatSync(link, { throwIfNoEntry: false });
  if (!stat) return;
  assert.ok(stat.isSymbolicLink(), `Refusing non-junction: ${link}`);
  assert.equal(relative(dirname(link), realpathSync.native(dirname(link))), '');
  assert.equal(relative(expectedTarget, realpathSync.native(link)), '');
  (process.platform === 'win32' ? rmdirSync : unlinkSync)(link);
}

export function copyPackage(source, dest, skill) {
  // Both packages are configuration-only. Copy exactly the loader inputs, not the
  // repository root, its .git data, its node_modules, or the user's installed profile.
  const files = ['package.json', 'cordis.patch.yml'];
  if (skill) files.push(`skills/${skill}/SKILL.md`);
  for (const file of files) {
    const target = join(dest, file);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(source, file), target);
  }
}
