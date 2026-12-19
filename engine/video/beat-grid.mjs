// Beat grid of a music track. Needs Python with librosa. Not wired to the CLI.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { venvPython } from '../kill-tree.mjs';

const PY = process.env.PMCD_PYTHON || venvPython();
const SCRIPT = path.join(import.meta.dirname, '..', 'tools', 'beat-grid.py');

export function measureBeats(audioFile, { python = PY } = {}) {
  const sha = crypto.createHash('sha256').update(fs.readFileSync(audioFile)).digest('hex');
  const cache = `${audioFile}.beats.json`;
  if (fs.existsSync(cache)) { const c = JSON.parse(fs.readFileSync(cache, 'utf8')); if (c.sha256 === sha) return c; }
  const r = spawnSync(python, ['-I', SCRIPT, audioFile], { encoding: 'utf8', timeout: 300_000 });
  if (r.status !== 0) throw new Error(`No se pudieron medir los pulsos: ${String(r.stderr).trim().split('\n').at(-1)}`);
  const grid = { ...JSON.parse(r.stdout.trim().split('\n').at(-1)), sha256: sha, file: path.basename(audioFile), measured_at: new Date().toISOString() };
  fs.writeFileSync(cache, JSON.stringify(grid, null, 1) + '\n');
  return grid;
}

export const pieceBeats = (grid, offset = 0, until = Infinity) => grid.beats.map((b) => Math.round((b - offset) * 1000) / 1000).filter((t) => t >= 0 && t <= until);

export function snapCuts(cuts, beats, { tolerance = 0.08 } = {}) {
  const out = []; const warnings = [];
  for (const c of cuts) {
    if (!beats.length) { out.push(c); continue; }
    const near = beats.reduce((a, b) => (Math.abs(b - c) < Math.abs(a - c) ? b : a));
    const shift = Math.round((near - c) * 1000) / 1000;
    if (Math.abs(shift) > tolerance) warnings.push(`El corte de ${c} s se mueve ${shift > 0 ? '+' : ''}${shift} s para caer en el pulso ${near} s`);
    if (out.includes(near)) warnings.push(`Dos cortes caen en el mismo pulso (${near} s)`);
    out.push(near);
  }
  return { cuts: out, warnings };
}
