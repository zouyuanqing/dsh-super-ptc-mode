// Build-time tool for the 2.0 trial only. Never parse or evaluate upstream !!js.
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

export const BASE_SHA256 = '838665e063dc8bcab4caf24e41ec848373c434df4262feb981306944e1cec7fd';
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const DESCRIPTION = '复杂任务优先独立复核。普通子代理无需开 Team；共享任务板需要在模型菜单开启 Agent Teams。';
const PREFIX = '              prefix: You are a coding agent powered by the {{model}} model.\n';
const CONTROL = "              - id: tool-subagent-control\n                name: '@deepseek-ai/dsh-tool-subagent-control'\n                config:\n                  interrupt: ";

function replaceOnce(source, before, after) {
  const at = source.indexOf(before);
  if (at < 0 || at !== source.lastIndexOf(before)) throw new Error(`Expected exactly one baseline anchor: ${before.trim()}`);
  // Slicing keeps literal characters such as $& in the policy unchanged.
  return source.slice(0, at) + after + source.slice(at + before.length);
}

function policySuffix(text) {
  const policy = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  if (!policy.trim()) throw new Error('policy.txt must contain nonblank persona prose');
  if (policy.includes('{{')) throw new Error('policy.txt must not introduce persona template variables');
  if (/[\x00-\x08\x0b-\x1f\x7f-\x9f\u2028\u2029]/u.test(policy)) throw new Error('policy.txt contains unsupported control or line-separator characters');
  return '              suffix: |2-\n' + policy.split('\n').map(line => line ? '                ' + line : '').join('\n') + '\n';
}

export function buildPatch(baseBytes, policyText) {
  const digest = createHash('sha256').update(baseBytes).digest('hex');
  if (digest !== BASE_SHA256) throw new Error(`Unknown PTC baseline: SHA-256 ${digest}; expected ${BASE_SHA256} (DSH 0.2.2-rc.5). Review upstream changes before updating the pin.`);
  let patch = Buffer.from(baseBytes).toString('utf8').replace(/^(?:#[^\n]*\n)+/, `# Generated from official PTC (DSH 0.2.2-rc.5), SHA-256: ${digest}\n`);
  patch = replaceOnce(patch, '    - id: preset-ptc\n', '    - id: preset-super-ptc-preview\n');
  patch = replaceOnce(patch, '        id: ptc\n        order: 2\n', `        id: super-ptc-preview\n        name: 超级 PTC · 2.0 试用\n        description: ${DESCRIPTION}\n        order: 6\n`);
  patch = replaceOnce(patch, CONTROL + 'false\n', CONTROL + 'true\n');
  return replaceOnce(patch, PREFIX, PREFIX + policySuffix(policyText));
}

function officialBase() {
  if (!process.env.DSH_INSTALL_DIR) throw new Error('Pass --base PATH to the official DSH 0.2.2-rc.5 presets/ptc.patch.yml');
  return createRequire(join(process.env.DSH_INSTALL_DIR, 'package.json')).resolve('@deepseek-ai/dsh-web-app/presets/ptc.patch.yml');
}

export function build(argv) {
  const { values } = parseArgs({ args: argv, options: { base: { type: 'string' }, check: { type: 'boolean' } } });
  const base = values.base ?? officialBase();
  const expected = Buffer.from(buildPatch(readFileSync(base), readFileSync(join(ROOT, 'policy.txt'), 'utf8')));
  const bundle = join(realpathSync(ROOT), 'bundle');
  if (!lstatSync(bundle).isDirectory()) throw new Error('Expected a physical bundle directory');
  const output = join(bundle, 'cordis.patch.yml');
  const existing = lstatSync(output, { throwIfNoEntry: false });
  if (existing && (!existing.isFile() || existing.nlink !== 1 || realpathSync(base) === output)) throw new Error('Refusing a linked, non-file or input patch target');
  if (existing && expected.equals(readFileSync(output))) return;
  if (values.check) throw new Error('Generated 2.0 preview patch is missing or stale');
  writeFileSync(output, expected, { flag: existing ? 'w' : 'wx' });
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    build(process.argv.slice(2));
    console.log('OK: bundle/cordis.patch.yml (2.0 preview)');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
