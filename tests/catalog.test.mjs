import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

test('catalogue matches the real agents and skills', () => {
  const r = spawnSync(process.execPath, [path.resolve(import.meta.dirname, '..', 'tools', 'catalog.mjs'), '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});
