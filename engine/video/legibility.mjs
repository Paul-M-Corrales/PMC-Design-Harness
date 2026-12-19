// Reads the text of a finished video with OCR to check legibility. Not wired to the CLI.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ocrCuadros } from './ocr-engine.mjs';
import { runFfmpeg } from './ffmpeg.mjs';
import { THRESHOLDS } from '../design/comprehension.mjs';

export const LEGIBILITY = Object.freeze({
  fps: 4,              // cuadros por segundo analizados
  min_text_px: 40,     // alto mínimo de la línea a 1080 px de ancho (≈ 2,4 mm en un celular de 6"): por debajo no se lee al pasar
  safe_top_px: 120,    // interfaz de la plataforma arriba (a 1080×1920)
  safe_bottom_px: 1540,// interfaz de la plataforma abajo
  match_coverage: 0.6, // proporción de palabras del texto del guion que el OCR debe encontrar
  fundido_s: 0.12,     // fundido cruzado del motor: al entrar una escena, la anterior sigue a la vista ese tiempo
  margen_escena_s: 0.25,// el control sobre la escena (lee la página, nunca confunde una letra) exige una muestra más que el del video terminado
  captura_protegida_px: 30, // renglón de captura que está para leerse: no lo puede tapar ni cortar la interfaz
  captura_dato_px: 20,  // importes y totales cuentan desde acá, aunque sean chicos
});
const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ$.,]+/g, ' ').trim();
const tokens = (s) => norm(s).split(' ').map((w) => w.replace(/[.,]+$/, '')).filter((w) => w.length >= 2 || /\d/.test(w));
const words = (s) => String(s ?? '').trim().split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w)).length;
const similar = (a, b) => { const A = new Set(tokens(a)); const B = new Set(tokens(b)); if (!A.size || !B.size) return 0; let n = 0; for (const x of A) if (B.has(x)) n++; return n / Math.max(A.size, B.size); };

export function coverLines(lines, want) {
  const W = new Set(want); const cand = lines.map((l) => { const t = [...new Set(tokens(l.text))]; const hit = t.filter((w) => W.has(w)); return { l, hit, prec: t.length ? hit.length / t.length : 0 }; }).filter((c) => c.hit.length && c.prec >= 0.5).sort((a, b) => b.hit.length - a.hit.length || b.l.h - a.l.h);
  const got = new Set(); const out = []; for (const c of cand) { if (c.hit.every((w) => got.has(w))) continue; out.push(c.l); c.hit.forEach((w) => got.add(w)); if (got.size >= W.size) break; }
  return out;
}

export function ocrVideo(file, { fps = LEGIBILITY.fps, keep = null } = {}) {
  const dir = keep ?? fs.mkdtempSync(path.join(os.tmpdir(), 'pmcd-ocr-'));
  fs.mkdirSync(dir, { recursive: true });
  runFfmpeg(['-y', '-i', file, '-vf', `fps=${fps}`, path.join(dir, 'f%05d.png')]);
  const res = ocrCuadros(dir);
  const first = fs.readFileSync(path.join(dir, 'f00001.png')); const W = first.readUInt32BE(16); const H = first.readUInt32BE(20);
  if (!keep) fs.rmSync(dir, { recursive: true, force: true });
  return { width: W, height: H, fps, frames: res.map((f) => ({ t: Math.round(((Number(f.file.match(/\d+/)[0]) - 0.5) / fps) * 100) / 100, lines: (Array.isArray(f.lines) ? f.lines : f.lines ? [f.lines] : []).filter((l) => tokens(l.text).length) })) };
}

function blocksOf(lines) {
  const ls = [...lines].sort((a, b) => a.y - b.y); const out = [];
  for (const l of ls) { const last = out.at(-1); if (last && !!l.captura === !!last.captura && l.y - (last.y + last.h) < 0.6 * Math.min(l.h, last.lh) && Math.abs(l.h - last.lh) < 0.35 * last.lh) { last.text += ` ${l.text}`; last.x = Math.min(last.x, l.x); last.w = Math.max(last.x + last.w, l.x + l.w) - last.x; last.h = l.y + l.h - last.y; last.lh = Math.min(last.lh, l.h); } else out.push({ ...l, lh: l.h }); }
  return out;
}

export const tramoPropio = (e, th = LEGIBILITY) => ({ desde: e.t0 > 0 ? e.t0 + th.fundido_s : 0, hasta: e.t1 });

export function legibilityReport(ocr, { frames = null, th = LEGIBILITY, reading = THRESHOLDS, margen = 0 } = {}) {
  const alcanza = (shown, need) => shown + 1e-6 >= need + margen; // el MISMO criterio para el control del video (Windows) y el de la escena
  const k = ocr.width / 1080; const minPx = th.min_text_px * k; const top = th.safe_top_px * (ocr.height / 1920); const bottom = th.safe_bottom_px * (ocr.height / 1920); const dt = 1 / ocr.fps;
  const tracks = [];
  for (const f of ocr.frames) for (const b of blocksOf(f.lines)) {
    const tr = tracks.find((x) => x.last_t >= f.t - dt * 1.5 && similar(x.text, b.text) >= 0.7);
    if (tr) { tr.last_t = f.t; tr.n++; tr.min_lh = Math.min(tr.min_lh, b.lh); tr.max_bottom = Math.max(tr.max_bottom, b.y + b.h); tr.min_top = Math.min(tr.min_top, b.y); if (b.text.length > tr.text.length) tr.text = b.text; }
    else tracks.push({ text: b.text, first_t: f.t, last_t: f.t, n: 1, min_lh: b.lh, max_bottom: b.y + b.h, min_top: b.y });
  }
  const mid = (x) => (x.min_top + x.max_bottom) / 2;
  for (const x of tracks) x.transient = x.n <= 2 && tracks.some((y) => y !== x && y.n > 2 && Math.abs(mid(y) - mid(x)) < Math.max(y.min_lh, x.min_lh) * 1.5 && (Math.abs(y.first_t - x.last_t) <= 0.5 || Math.abs(x.first_t - y.last_t) <= 0.5 || (x.first_t >= y.first_t && x.last_t <= y.last_t)));
  const blocks = tracks.map((x) => {
    const w = words(x.text); const shown = Math.round(x.n * dt * 100) / 100; const need = Math.round((reading.reading_base_s + w / reading.reading_wps) * 100) / 100;
    const big = x.min_lh >= minPx; const safe = x.min_top >= top && x.max_bottom <= bottom;
    return { text: x.text, from: x.first_t, shown, words: w, need, line_px: Math.round(x.min_lh / k), big, safe, ok: !big || x.transient || (safe && (alcanza(shown, need) || w <= 1)), transient: x.transient };
  });
  const issues = [];
  for (const b of blocks.filter((x) => x.big && !x.ok)) issues.push(!b.safe ? `«${b.text}» (${b.from} s) queda fuera de la zona segura` : `«${b.text}» (${b.from} s) se ve ${b.shown} s y necesita ${b.need} s`);
  const expected = (frames ?? []).flatMap((f) => [f.text ? { text: f.text, t0: f.t0, t1: f.t1, kind: 'texto' } : null, f.label ? { text: f.label, t0: f.t0, t1: f.t1, kind: 'rotulo' } : null]).filter(Boolean);
  const checks = expected.map((e) => {
    const want = [...new Set(tokens(e.text))];
    const { desde, hasta } = tramoPropio(e, th);
    const ver = (lineas) => ocr.frames.filter((f) => f.t >= desde && f.t < hasta).map((g) => ({ ...g, lines: lineas(g.lines) })).map((f) => { const got = new Set(f.lines.flatMap((l) => tokens(l.text))); const cov = want.filter((w) => got.has(w)).length / want.length; const ls = coverLines(f.lines, want); return { t: f.t, cov, lh: ls.length ? Math.min(...ls.map((l) => l.h)) : 0, top: ls.length ? Math.min(...ls.map((l) => l.y)) : 0, bottom: ls.length ? Math.max(...ls.map((l) => l.y + l.h)) : 0 }; }).filter((h) => h.cov >= th.match_coverage);
    const propios = ver((ls) => ls.filter((l) => !l.captura)); const hits = propios.length ? propios : ver((ls) => ls);
    const minSize = e.kind === 'rotulo' ? minPx * 0.55 : minPx; // el rótulo «Datos de ejemplo» es chico a propósito, pero debe leerse
    const shown = Math.round(hits.length * dt * 100) / 100; const need = reading.reading_base_s + words(e.text) / reading.reading_wps;
    const r = { text: e.text, kind: e.kind, t0: e.t0, found: hits.length > 0, first_t: hits[0]?.t ?? null, shown, need: Math.round(need * 100) / 100, line_px: hits.length ? Math.round(Math.min(...hits.map((h) => h.lh)) / k) : null, safe: hits.every((h) => h.top >= top && h.bottom <= bottom) };
    r.ok = r.found && r.line_px * k >= minSize && r.safe && (e.kind === 'rotulo' || alcanza(shown, need) || words(e.text) <= 1);
    if (!r.found) issues.push(`No se lee «${e.text}» entre ${e.t0} y ${e.t1} s`);
    else if (!r.ok) issues.push(`«${e.text}»: ${r.line_px}px (mín. ${Math.round(minSize / k)}), ${r.shown} s de ${Math.round((r.need + margen) * 100) / 100} s, zona segura ${r.safe ? 'sí' : 'no'}`);
    return r;
  });
  return { ok: issues.length === 0, video: `${ocr.width}×${ocr.height}`, thresholds: { min_text_px_1080: th.min_text_px, safe_zone: [th.safe_top_px, th.safe_bottom_px], reading: `${reading.reading_base_s} s + palabras / ${reading.reading_wps}` }, issues, script_checks: checks, blocks: blocks.filter((b) => b.big && !b.transient), transitions: blocks.filter((b) => b.transient).map((b) => ({ text: b.text.slice(0, 60), from: b.from })), small_text: blocks.filter((b) => !b.big).map((b) => ({ text: b.text.slice(0, 60), from: b.from, line_px: b.line_px })).slice(0, 40), limits: 'OCR de Windows: puede no leer tipografías manuscritas o texto sobre fondos complejos; un «no se lee» se revisa a ojo en la tira de cuadros antes de corregir.' };
}
