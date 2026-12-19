// Per project, per specialist notes.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { dataDir, atomicWrite, nowIso } from './base.js';
import { notaVigente } from './notas-vigencia.js';

export const NOTES_FORMAT = 'pmcd.specialist-notes/1';
export const NOTE_CLASSES = Object.freeze(['aprendizaje', 'error_a_evitar', 'tecnica', 'fuente_util', 'pendiente']);
export const MAX_PER_SPECIALIST = 60; export const MAX_IN_STATE = 8;
const file = (brand) => path.join(dataDir(brand), 'memoria-especialistas.json');
const clip = (v, n) => String(v ?? '').replace(/\u0000/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
function load(brand) { try { const j = JSON.parse(fs.readFileSync(file(brand), 'utf8')); if (j?.format === NOTES_FORMAT && j.brand === brand) return j; } catch { /* sin notas */ } return { format: NOTES_FORMAT, brand, rev: 0, notas: [], descartadas: 0 }; }

export function problems(c) {
  if (!Array.isArray(c?.notas) || !c.notas.length || c.notas.length > 8) return ['notas: de 1 a 8'];
  const p = []; c.notas.forEach((n, i) => { if (!NOTE_CLASSES.includes(n?.clase)) p.push(`notas[${i}].clase: ${NOTE_CLASSES.join(' | ')}`); if (typeof n?.texto !== 'string' || n.texto.trim().length < 12 || n.texto.length > 400) p.push(`notas[${i}].texto: de 12 a 400 caracteres`); });
  return p;
}
export function addNotes(brand, specialist, notas, { fingerprint = null, now = nowIso() } = {}) {
  const m = load(brand); let agregadas = 0; let repetidas = 0;
  for (const n of notas) { const texto = clip(n.texto, 400); const h = crypto.createHash('sha1').update(`${specialist}|${texto.toLowerCase()}`).digest('hex').slice(0, 12);
    if (m.notas.some((x) => x.h === h)) { repetidas++; continue; }
    m.notas.push({ id: `nota_${h}`, h, especialista: specialist, clase: n.clase, texto, evidencia: ['debil', 'media', 'fuerte'].includes(n.evidencia) ? n.evidencia : 'debil', input_fingerprint: fingerprint, creada: now }); agregadas++; }
  for (const s of new Set(m.notas.map((x) => x.especialista))) { const own = m.notas.filter((x) => x.especialista === s); if (own.length > MAX_PER_SPECIALIST) { const drop = new Set(own.slice(0, own.length - MAX_PER_SPECIALIST).map((x) => x.id)); m.notas = m.notas.filter((x) => !drop.has(x.id)); m.descartadas += drop.size; } }
  if (agregadas) { m.rev += 1; fs.mkdirSync(path.dirname(file(brand)), { recursive: true }); atomicWrite(file(brand), JSON.stringify(m, null, 1)); }
  return { agregadas, repetidas };
}
export const readNotes = (brand) => load(brand);
export function forState(brand, { max = MAX_IN_STATE, now = Date.now() } = {}) {
  const m = load(brand); const out = {}; for (const s of [...new Set(m.notas.map((x) => x.especialista))].sort()) out[s] = m.notas.filter((x) => x.especialista === s && notaVigente(x, x.creada, now)).slice(-max).map((x) => ({ clase: x.clase, texto: x.texto, evidencia: x.evidencia }));
  return out;
}
