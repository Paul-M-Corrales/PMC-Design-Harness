import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const project = fs.mkdtempSync(path.join(os.tmpdir(), 'pmcd-test-'));
fs.cpSync(path.join(ROOT, 'examples', 'quickstart'), project, { recursive: true, filter: (s) => !s.split(path.sep).includes('out') });
process.env.PMCD_ROOT = project;
const { validarEscena } = await import('../engine/video/escena.mjs');
const { storyboardChecks } = await import('../engine/design/storyboard.mjs');
const { svgPersonaje, PERSONAJES, GESTOS, CARAS } = await import('../engine/video/personajes.mjs');
const { sintetizar, aWav, TIPOS } = await import('../engine/video/sonido-original.mjs');
const notes = await import('../engine/memory/memoria-especialistas.js');
const scene = () => JSON.parse(fs.readFileSync(path.join(project, 'scene-horizontal.json'), 'utf8'));

test('example scenes are valid in both orientations', () => {
  for (const f of ['scene-horizontal.json', 'scene-vertical.json']) {
    const v = validarEscena(JSON.parse(fs.readFileSync(path.join(project, f), 'utf8')));
    assert.equal(v.ok, true, v.motivo);
  }
});
test('invalid input is rejected with a reason and never throws', () => {
  for (const bad of [null, {}, { ...scene(), extra: 1 }, { ...scene(), lienzo: { ancho: 1921, alto: 1080 } }, { ...scene(), seconds: 300 }]) {
    const v = validarEscena(bad); assert.equal(v.ok, false); assert.equal(typeof v.motivo, 'string');
  }
});
test('images outside the project folders are rejected', () => {
  for (const src of ['../secret.png', 'brands/demo/../../x.png', 'C:/x.png', 'brands/other/assets/a.png']) {
    const e = scene(); e.objetos.push({ tipo: 'imagen', src, ancho: 10, alto: 10 });
    assert.equal(validarEscena(e).ok, false, src);
  }
});
test('claim gate is off by default and on when the project enables it', () => {
  const e = scene(); e.objetos.push({ tipo: 'texto', texto: 'Resultado garantizado', x: 100, y: 100, tamano: 60 });
  assert.equal(validarEscena(e).ok, true);
  const f = path.join(project, 'brands', 'demo', 'design', 'claims.json');
  fs.writeFileSync(f, '{"enabled":true}');
  try { assert.equal(validarEscena(e).ok, false); } finally { fs.rmSync(f); }
});
test('storyboard checks catch unreadable timing', () => {
  const ok = { seconds: 6, features: ['x'], frames: [{ t0: 0, t1: 3, visual: 'a', text: 'Hola mundo' }, { t0: 3, t1: 6, visual: 'b', text: 'Adiós' }] };
  assert.equal(storyboardChecks(ok).ok, true, storyboardChecks(ok).issues.join());
  const bad = { ...ok, frames: [{ t0: 0, t1: 0.5, visual: 'a', text: 'una dos tres cuatro cinco seis' }] };
  assert.ok(storyboardChecks(bad).issues.includes('lectura'));
});
test('every character, gesture and face draws', () => {
  for (const p of PERSONAJES) for (const g of GESTOS) for (const c of CARAS) assert.match(svgPersonaje(p, g, c, true), /^<svg [\s\S]*<\/svg>\n$/);
});
test('synthesized sound is deterministic per seed', () => {
  for (const t of TIPOS) assert.deepEqual(aWav(sintetizar(t, 2)), aWav(sintetizar(t, 2)));
  assert.notDeepEqual(aWav(sintetizar('pop', 1)), aWav(sintetizar('pop', 9)));
});
test('specialist memory stores notes per project without duplicates', () => {
  const n = [{ clase: 'tecnica', texto: 'Large text reads better on phones' }];
  assert.deepEqual(notes.addNotes('demo', 'design-director', n), { agregadas: 1, repetidas: 0 });
  assert.deepEqual(notes.addNotes('demo', 'design-director', n), { agregadas: 0, repetidas: 1 });
  assert.equal(notes.forState('demo')['design-director'].length, 1);
  assert.throws(() => notes.addNotes('../x', 'a', n));
});
test('CLI validate exits non-zero on a bad scene', () => {
  fs.writeFileSync(path.join(project, 'bad.json'), '{}');
  const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'pmcd.mjs'), 'validate', 'bad.json'], { env: { ...process.env, PMCD_ROOT: project }, encoding: 'utf8' });
  assert.equal(r.status, 1, r.stderr);
});
