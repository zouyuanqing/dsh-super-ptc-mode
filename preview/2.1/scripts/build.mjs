// Development only. Construct the preview directly from the shipped PTC configuration.
// Keep !!js expressions inert here; tests compare the parsed configuration separately.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

export const BASE_SHA256 = '838665e063dc8bcab4caf24e41ec848373c434df4262feb981306944e1cec7fd';
export const root = dirname(dirname(fileURLToPath(import.meta.url)));
export const bundle = join(root, 'bundle');
export const id = 'super-ptc-intent-preview';
export const packageName = '@local/dsh-super-ptc-intent-preview';
export const skill = 'super-ptc-execute';
export const title = '超级 PTC · 2.1 试用';
export const description = '2.1.2：能拆出独立工作就先派一个子代理，再做主线。简单任务直接答；可说“不要委派”，无需打开 Team。';
// This bundle is installed as a direct profile dependency. Keep the live link: a long-lived
// Desktop process can retain the previous CommonJS resolution after the link is replaced.
// A profile-less host has no install anchor; keep its normal roots instead of guessing a cwd.
export const skillDirsExpr = `ctx.get('profileContext')?.dir ? [process.getBuiltinModule('node:path').join(ctx.get('profileContext').dir, 'node_modules', '${packageName}', 'skills')] : []`;

export function dshRequire() {
  const install = process.env.DSH_INSTALL_DIR;
  if (!install) throw Error('Set DSH_INSTALL_DIR to the DSH CLI package. For an ASAR, use ELECTRON_RUN_AS_NODE=1 and DSH_NODE_EXECUTABLE.');
  return createRequire(join(install, 'package.json'));
}
export function officialPath() { return dshRequire().resolve('@deepseek-ai/dsh-web-app/presets/ptc.patch.yml'); }

function once(source, before, after) {
  const at = source.indexOf(before);
  assert(at >= 0 && source.lastIndexOf(before) === at, `Unexpected preset anchor: ${before}`);
  return source.slice(0, at) + after + source.slice(at + before.length);
}
function suffix(text) {
  const policy = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  if (!policy.trim()) throw Error('policy.txt must contain nonblank persona prose');
  if (policy.includes('{{')) throw Error('policy.txt must not introduce persona template variables');
  if (/[\x00-\x08\x0b-\x1f\x7f-\x9f\u2028\u2029]/u.test(policy)) throw Error('Unsupported control or line separator in policy.txt');
  return '              suffix: |2-\n' + policy.split('\n').map(line => line ? '                ' + line : '').join('\n') + '\n';
}
export function render(baseBytes, policy) {
  const digest = createHash('sha256').update(baseBytes).digest('hex');
  if (digest !== BASE_SHA256) throw Error(`Unknown PTC baseline: SHA-256 ${digest}; expected ${BASE_SHA256} (DSH 0.2.2-rc.5). Review drift before updating the pin.`);
  const prefix = '              prefix: You are a coding agent powered by the {{model}} model.\n';
  const interrupt = "              - id: tool-subagent-control\n                name: '@deepseek-ai/dsh-tool-subagent-control'\n                config:\n                  interrupt: ";
  const fsRow = "          - id: skill-filesystem\n            name: '@deepseek-ai/dsh-skill-filesystem'\n";
  const next = '          - id: tool-skill\n';
  let patch = baseBytes.toString('utf8').replace(/^(?:#[^\n]*\n)+/, `# Generated from official PTC (DSH 0.2.2-rc.5), SHA-256: ${digest}\n`);
  patch = once(patch, '    - id: preset-ptc\n', `    - id: preset-${id}\n`);
  patch = once(patch, '        id: ptc\n        order: 2\n', `        id: ${id}\n        name: ${title}\n        description: ${description}\n        order: 7\n`);
  patch = once(patch, interrupt + 'false\n', interrupt + 'true\n');
  patch = once(patch, prefix, prefix + suffix(policy));
  return once(patch, fsRow + next, fsRow + `            config:\n              customSkillDirs: !!js ${JSON.stringify(skillDirsExpr)}\n` + next);
}
export function main(args) {
  const { values } = parseArgs({ args, options: { check: { type: 'boolean' }, base: { type: 'string' } } });
  const expected = render(readFileSync(values.base ?? officialPath()), readFileSync(join(root, 'policy.txt'), 'utf8'));
  const target = join(bundle, 'cordis.patch.yml');
  if (values.check) assert.equal(readFileSync(target, 'utf8'), expected, 'Stale candidate; regenerate explicitly.');
  else writeFileSync(target, expected);
  console.log(`${values.check ? 'Verified' : 'Generated'} ${target}`);
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) main(process.argv.slice(2));
