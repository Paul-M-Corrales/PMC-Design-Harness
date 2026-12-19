import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { findFfmpeg } from '../engine/video/ffmpeg.mjs';
import { findChrome } from '../engine/render.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const missing = !findFfmpeg() ? 'ffmpeg not available' : !findChrome() ? 'no Chromium-based browser' : false;

test('end to end: render the horizontal example and pass technical QA', { skip: missing, timeout: 600_000 }, () => {
  const p = fs.mkdtempSync(path.join(os.tmpdir(), 'pmcd-render-test-'));
  fs.cpSync(path.join(ROOT, 'examples', 'quickstart'), p, { recursive: true, filter: (s) => !s.split(path.sep).includes('out') });
  const env = { ...process.env, PMCD_ROOT: p };
  const cli = (...a) => spawnSync(process.execPath, [path.join(ROOT, 'bin', 'pmcd.mjs'), ...a], { env, encoding: 'utf8', timeout: 500_000 });
  const r = cli('render', 'scene-horizontal.json'); assert.equal(r.status, 0, r.stdout + r.stderr);
  const out = JSON.parse(r.stdout);
  assert.deepEqual(out.sonido.filter((c) => !c.ok).map((c) => c.id), []);
  const q = cli('check-video', out.video, '1920', '1080', '15', '30'); assert.equal(q.status, 0, q.stdout);
  assert.equal(JSON.parse(q.stdout).probe.seconds, 15);
});
