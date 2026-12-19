import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pmcd-install-'));
const run = (...a) => spawnSync(process.execPath, [path.join(ROOT, 'bin', 'install.mjs'), ...a], { encoding: 'utf8' });

test('dry run writes nothing', () => { const t = tmp(); assert.equal(run('--target', t, '--dry-run').status, 0); assert.deepEqual(fs.readdirSync(t), []); });
test('install, keep user edits on uninstall', () => {
  const t = tmp(); const r = run('--target', t); assert.equal(r.status, 0, r.stderr);
  const agent = path.join(t, '.claude', 'agents', 'design-critic.md');
  assert.ok(fs.existsSync(agent)); assert.ok(fs.existsSync(path.join(t, '.claude', 'skills', 'design-pmc', 'SKILL.md')));
  assert.match(fs.readFileSync(path.join(t, '.claude', 'settings.json'), 'utf8'), /pmc-design-guard/);
  fs.appendFileSync(agent, '\nmine\n');
  assert.equal(run('--target', t, '--uninstall').status, 0);
  assert.ok(fs.existsSync(agent)); assert.ok(!fs.existsSync(path.join(t, '.claude', 'skills', 'design-pmc', 'SKILL.md')));
});
test('does not overwrite a different existing file without --force', () => {
  const t = tmp(); fs.mkdirSync(path.join(t, '.claude', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(t, '.claude', 'agents', 'design-critic.md'), 'custom');
  assert.equal(run('--target', t).status, 1);
  assert.ok(!fs.existsSync(path.join(t, '.claude', 'skills')));
});
test('vendored install validates a scene without the source checkout', () => {
  const t = tmp(); assert.equal(run('--target', t, '--vendor').status, 0);
  fs.cpSync(path.join(ROOT, 'examples', 'quickstart'), t, { recursive: true, filter: (s) => !s.split(path.sep).includes('out') });
  const r = spawnSync(process.execPath, [path.join(t, '.pmc-design', 'bin', 'pmcd.mjs'), 'validate', 'scene-vertical.json'], { cwd: t, encoding: 'utf8', env: { ...process.env, PMCD_ROOT: '' } });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
