// Code-synthesized sound effects and music. Needs a signed exception file and experimento: true.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const SR = 44100;
export const TIPOS = Object.freeze(['pop', 'whoosh', 'click', 'riser', 'ding', 'musica']);
const mid = (m) => 440 * 2 ** ((m - 69) / 12);
const buf = (s) => new Float32Array(Math.round(s * SR));
const rng = (semilla) => { let s = (Math.abs(Math.trunc(semilla)) % 2147483646) + 1; return () => { s = (s * 16807) % 2147483647; return s / 2147483647 * 2 - 1; }; };
const add = (b, t0, f) => { const o = Math.round(t0 * SR); for (let i = 0; i < f.length && o + i < b.length; i++) b[o + i] += f[i]; };
const tone = (hz, dur, { att = .01, rel = .2, harm = [1], vol = .3, det = 0 } = {}) => { const f = buf(dur + rel); for (let i = 0; i < f.length; i++) { const t = i / SR; const env = Math.min(1, t / att) * (t < dur ? 1 : Math.max(0, 1 - (t - dur) / rel)); let s = 0; harm.forEach((a, k) => { s += a * Math.sin(2 * Math.PI * hz * (k + 1) * (1 + det) * t); }); f[i] = s * env * vol; } return f; };
const pluck = (hz, dur = .45, vol = .22) => { const f = buf(dur); for (let i = 0; i < f.length; i++) { const t = i / SR; f[i] = vol * Math.exp(-t * 7) * (Math.sin(2 * Math.PI * hz * t) + .4 * Math.sin(4 * Math.PI * hz * t) + .15 * Math.sin(6 * Math.PI * hz * t)); } return f; };
const bombo = (vol = .4) => { const f = buf(.35); let ph = 0; for (let i = 0; i < f.length; i++) { const t = i / SR; ph += 2 * Math.PI * (45 + 90 * Math.exp(-t * 30)) / SR; f[i] = vol * Math.sin(ph) * Math.exp(-t * 9); } return f; };

export function sintetizar(tipo, semilla = 1) {
  if (!TIPOS.includes(tipo)) throw new Error(`tipo de sonido desconocido: ${tipo}`);
  const r = rng(semilla); const u = (a, b) => a + (b - a) * (r() + 1) / 2;
  if (tipo === 'pop') { const d = u(.18, .3), f0 = u(380, 650), f = buf(d); for (let i = 0; i < f.length; i++) { const t = i / SR; f[i] = .5 * Math.sin(2 * Math.PI * (f0 + 700 * Math.exp(-t * 40)) * t) * Math.exp(-t * 28); } return f; }
  if (tipo === 'whoosh') { const d = u(.5, .9), f = buf(d); let lp = 0; for (let i = 0; i < f.length; i++) { const t = i / SR; lp += (.05 + .6 * (t / d)) * (r() - lp); f[i] = .8 * Math.sin(Math.PI * t / d) ** 2 * lp; } return f; }
  if (tipo === 'click') { const f = buf(.08), hz = u(1400, 2200); for (let i = 0; i < f.length; i++) { const t = i / SR; f[i] = .4 * r() * Math.exp(-t * 90) + .3 * Math.sin(2 * Math.PI * hz * t) * Math.exp(-t * 80); } return f; }
  if (tipo === 'riser') { const d = u(.9, 1.5), f = buf(d); let ph = 0; for (let i = 0; i < f.length; i++) { const t = i / SR; ph += 2 * Math.PI * (200 + 1400 * (t / d) ** 2) / SR; f[i] = .3 * Math.sin(ph) * (t / d) * (1 - Math.max(0, (t - d + .1) / .1)); } return f; }
  if (tipo === 'ding') return tone(u(900, 1500), .05, { att: .002, rel: .9, harm: [1, .25, .08], vol: .3 });
  const bpm = Math.round(u(78, 104)), beat = 60 / bpm, bar = beat * 4, raiz = Math.round(u(52, 60));
  const grados = [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]].map((a) => a.map((x) => raiz + x)); const f = buf(bar * 4 + 1.5);
  grados.forEach((ch, c) => { const t0 = c * bar; ch.forEach((m) => { add(f, t0, tone(mid(m), bar, { att: .25, rel: .5, harm: [1, .3, .1], vol: .08 })); add(f, t0, tone(mid(m), bar, { att: .25, rel: .5, harm: [1, .3], vol: .05, det: .004 })); }); add(f, t0, tone(mid(ch[0] - 12), bar, { att: .05, rel: .3, harm: [1, .2], vol: .18 })); for (let k = 0; k < 8; k++) add(f, t0 + k * beat / 2, pluck(mid(ch[k % 3] + 12))); for (let k = 0; k < 4; k++) add(f, t0 + k * beat, bombo()); });
  for (let i = 0; i < f.length; i++) f[i] *= .5; // margen: no recorta
  return f;
}

export function aWav(f) { const n = f.length; const b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, f[i])) * 32000), 44 + i * 2); return b; }

export function generar(dir, tipo, semilla = 1) {
  const id = `exp-${tipo}-${semilla}`; fs.mkdirSync(dir, { recursive: true });
  const wav = aWav(sintetizar(tipo, semilla)); const file = path.join(dir, `${id}.wav`); fs.writeFileSync(file, wav);
  const entrada = { id, kind: 'audio', tipo, semilla, file: `${id}.wav`, sha256: crypto.createHash('sha256').update(wav).digest('hex'), license: 'original: generado por código de PMC Design Harness, sin terceros', attribution_required: false, sintetico: true, experimento: true };
  const rf = path.join(dir, 'registro.json'); let reg = { format: 'pmcd.sonido-experimental/1', assets: [] }; try { reg = JSON.parse(fs.readFileSync(rf, 'utf8')); } catch { /* nuevo */ }
  reg.assets = [...reg.assets.filter((a) => a.id !== id), entrada]; fs.writeFileSync(rf, JSON.stringify(reg, null, 1)); return entrada;
}

export function excepcionVigente(brandDir, ahora = Date.now()) {
  try { const j = JSON.parse(fs.readFileSync(path.join(brandDir, 'design', 'excepcion-sonido.json'), 'utf8'));
    return j?.format === 'pmcd.excepcion-sonido/1' && j.autorizada_por === 'propietario' && j.alcance === 'experimento' && j.solo_instrumental === true && Date.parse(`${j.vigente_hasta}T23:59:59Z`) >= ahora; } catch { return false; }
}
