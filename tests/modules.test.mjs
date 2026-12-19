// Every engine module must at least load from a clean checkout, including the ones no CLI command uses yet.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(import.meta.dirname, '..');
// Command-line script: runs on import.
const SCRIPTS = new Set(['engine/tools/extract-frames.mjs']);
const modules = fs.readdirSync(path.join(root, 'engine'), { recursive: true })
  .map((f) => `engine/${String(f).replaceAll('\\', '/')}`)
  .filter((f) => /\.(mjs|js)$/.test(f) && !SCRIPTS.has(f));

test('engine modules load', async () => {
  assert.ok(modules.length > 20, `only ${modules.length} modules found`);
  for (const m of modules) await assert.doesNotReject(import(pathToFileURL(path.join(root, m)).href), m);
});
