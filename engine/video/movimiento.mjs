// Measures how much of a piece really moves.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runFfmpeg } from './ffmpeg.mjs';
import { renderVideo } from './engine.mjs';

export const MOVIMIENTO = Object.freeze({ fps: 6, ancho: 108, alto: 192, diferencia: 0.35, corte: 22, quieto_max_s: 1.5, activo_min: 0.7, congelado_s: 1 });
export const NARRATIVO_MIN = MOVIMIENTO.activo_min / 2;

export function analizarCuadros(buf, { fps = MOVIMIENTO.fps, w = MOVIMIENTO.ancho, h = MOVIMIENTO.alto } = {}) {
  const fs_ = w * h; const n = Math.floor(buf.length / fs_); const diffs = [];
  for (let i = 1; i < n; i++) { let s = 0; for (let k = 0; k < fs_; k++) s += Math.abs(buf[i * fs_ + k] - buf[(i - 1) * fs_ + k]); diffs.push(s / fs_); }
  const cuts = diffs.map((d, i) => ({ d, t: (i + 1) / fps })).filter((x) => x.d > MOVIMIENTO.corte).map((x) => Math.round(x.t * 100) / 100);
  let run = 0; let longest = 0; let runStart = 0; let at = 0; diffs.forEach((d, i) => { if (d < MOVIMIENTO.diferencia) { if (!run) runStart = i; run++; if (run > longest) { longest = run; at = runStart; } } else run = 0; });
  const active = diffs.filter((d) => d >= MOVIMIENTO.diferencia).length / Math.max(1, diffs.length);
  return { fps, series: diffs.map((d) => Math.round(d * 100) / 100), cuts, longest_static_s: Math.round((longest / fps) * 100) / 100, longest_static_at_s: Math.round((at / fps) * 100) / 100, active_share: Math.round(active * 1000) / 1000, mean_motion: Math.round((diffs.reduce((a, b) => a + b, 0) / Math.max(1, diffs.length)) * 100) / 100 };
}
export function motion(file, { fps = MOVIMIENTO.fps, w = MOVIMIENTO.ancho, h = MOVIMIENTO.alto } = {}) {
  return analizarCuadros(runFfmpeg(['-i', file, '-an', '-vf', `fps=${fps},scale=${w}:${h}:flags=area,format=gray`, '-f', 'rawvideo', '-']).stdout, { fps, w, h });
}
export function freezes(file, d = 0.8) { const num = Number.parseFloat; const e = runFfmpeg(['-i', file, '-an', '-vf', `freezedetect=n=-55dB:d=${d}`, '-f', 'null', '-']).stderr; const st = [...e.matchAll(/freeze_start: ([\d.]+)/g)].map((m) => num(m[1])); const du = [...e.matchAll(/freeze_duration: ([\d.]+)/g)].map((m) => num(m[1])); return st.map((s, i) => ({ start: s, duration: du[i] ?? null })); }

export function evaluarMovimiento(m, fr = [], { quieto = MOVIMIENTO.quieto_max_s } = {}) {
  return [
    { id: 'sin_congelados', ok: fr.length === 0, detail: fr.length ? `congelados: ${fr.map((f) => `${f.start}s (${f.duration}s)`).join(', ')}` : 'sin cuadros congelados ≥ 1 s' },
    { id: 'no_es_diapositiva', ok: m.longest_static_s <= quieto && m.active_share >= MOVIMIENTO.activo_min, detail: `tramo quieto más largo ${m.longest_static_s}s en ${m.longest_static_at_s}s (≤ ${quieto}); movimiento en ${(m.active_share * 100).toFixed(1)} % del tiempo (≥ ${MOVIMIENTO.activo_min * 100} %)` },
  ];
}

export function tramosQuietos(m, minimo = 0.5) {
  const out = []; let a = null; [...m.series, Infinity].forEach((d, i) => { if (d < MOVIMIENTO.diferencia) { a ??= i; } else if (a !== null) { out.push([a / m.fps, i / m.fps]); a = null; } });
  return out.filter(([x, y]) => y - x >= minimo).sort((x, y) => (y[1] - y[0]) - (x[1] - x[0])).map(([x, y]) => [Number(x.toFixed(1)), Number(y.toFixed(1))]);
}

const PERCIBE = Object.freeze({ x: 24, y: 24, s: 0.06, sx: 0.06, sy: 0.06, r: 4, o: 0.2, b: 4, rv: 0.08, ls: 0.04, rx: 5, ry: 5 });
const DEFECTO = { x: 0, y: 0, s: 1, sx: 1, sy: 1, r: 0, o: 1, b: 0, rv: 1, ls: 0, rx: 0, ry: 0 };
const REENCUADRE = Object.freeze({ z: 0.12, px: 120, r: 6 });
const base = (o, p) => (p === 'b' ? o.desenfoque : p === 'ls' ? o.interletrado : o[p]) ?? DEFECTO[p];

function animUtil(o) {
  const claves = (o.anim ?? []).map((k) => ({ ...k }));
  for (const p of Object.keys(PERCIBE)) {
    const con = claves.filter((k) => k[p] !== undefined); if (!con.length) continue;
    const valores = [base(o, p), ...con.map((k) => k[p])].filter((v, i, l) => i === 0 || v !== l[i - 1]);
    if (valores.length >= 4 && valores.every((v, i) => i < 2 || v === valores[i - 2])) { for (const k of con) delete k[p]; continue; }
    const rango = Math.max(...valores) - Math.min(...valores); if (rango < PERCIBE[p]) for (const k of con) delete k[p];
  }
  return claves.filter((k) => Object.keys(PERCIBE).some((p) => k[p] !== undefined));
}
export function sinAdorno(e) {
  const obj = (o) => { const { vaiven: _v, ...r } = o; return { ...r, anim: animUtil(o), ...(o.hijos ? { hijos: o.hijos.filter(cuenta).map(obj) } : {}) }; };
  const cuenta = (o) => o.tipo !== 'luz' && o.tipo !== 'particulas';
  const cam = []; for (const k of e.camara ?? []) {
    const u = cam.at(-1); if (!u) { cam.push({ ...k }); continue; }
    const util = Math.abs(k.z / u.z - 1) >= REENCUADRE.z || Math.hypot(k.x - u.x, k.y - u.y) * k.z >= REENCUADRE.px || Math.abs((k.r ?? 0) - (u.r ?? 0)) >= REENCUADRE.r;
    cam.push(util ? { ...k } : { ...u, t: k.t });
  }
  return { ...e, grano: 0, camara: cam, objetos: e.objetos.filter(cuenta).map(obj) };
}
export function adornosDe(e) {
  const n = { luces: 0, particulas: 0, vaivenes: 0 }; const ver = (o) => { if (o.tipo === 'luz') n.luces++; if (o.tipo === 'particulas') n.particulas++; if (o.vaiven) n.vaivenes++; (o.hijos ?? []).forEach(ver); }; (e.objetos ?? []).forEach(ver);
  const deriva = (e.camara ?? []).length > 1 && sinAdorno({ ...e, objetos: [] }).camara.every((k, i, l) => i === 0 || (k.x === l[0].x && k.y === l[0].y && k.z === l[0].z && k.r === l[0].r));
  return { ...n, ...(deriva ? { deriva_de_camara: true } : {}) };
}

const MUESTRA = 2 / 30;
export async function medirMovimiento(plan) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pmcd-mov-')); const out = path.join(dir, 'm.mp4');
  try { await renderVideo({ html: plan.html, width: plan.width ?? 1080, height: plan.height ?? 1920, fps: MOVIMIENTO.fps, desfase: MUESTRA, seconds: plan.seconds, gsap: [], settle: plan.settle, out, crf: 20 }); const m = motion(out); return { m, checks: evaluarMovimiento(m, freezes(out, MOVIMIENTO.congelado_s)) }; }
  finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

const nombres = (a) => [a.luces && `${a.luces} luces`, a.particulas && `${a.particulas} partículas`, a.vaivenes && `${a.vaivenes} vaivenes`, a.deriva_de_camara && 'deriva de cámara'].filter(Boolean).join(', ');
export async function movimientoDeEscena(e, planDe) {
  const [total, util] = await Promise.all([medirMovimiento(planDe(e)), medirMovimiento(planDe(sinAdorno(e)))]);
  const pct = (x) => Number((x.m.active_share * 100).toFixed(1));
  const donde = (m) => tramosQuietos(m).slice(0, 4).map(([a, b]) => `${a}–${b} s`).join(', ');
  const vetos = total.checks.filter((c) => !c.ok).map((c) => `${c.id}: ${c.detail}${c.id === 'no_es_diapositiva' && donde(total.m) ? `; casi quieto en ${donde(total.m)}` : ''} (lo mide igual el productor; sumá algo que pase en la historia, no un adorno)`);
  const alLimite = !vetos.length && (total.m.active_share < MOVIMIENTO.activo_min + 2 / total.m.series.length || total.m.longest_static_s > MOVIMIENTO.quieto_max_s - 1 / MOVIMIENTO.fps) ? `movimiento al límite (${pct(total)} % y tramo quieto de ${total.m.longest_static_s} s): el productor puede medir una muestra menos y rechazarla` : null;
  const adornos = adornosDe(e); const hay = nombres(adornos);
  const ornamental = !vetos.length && util.m.active_share < NARRATIVO_MIN && hay
    ? `la pieza llega al mínimo de movimiento solo por los adornos (${hay}): sin ellos se mueve el ${pct(util)} % del tiempo (hace falta ${NARRATIVO_MIN * 100} %); casi nada pasa en ${donde(util.m) || 'varios tramos'}. Cambiá esos tramos por acciones que cuenten algo` : null;
  return { vetos, ornamental, al_limite: alLimite, resumen: { movimiento_pct: pct(total), minimo_pct: MOVIMIENTO.activo_min * 100, quieto_max_s: total.m.longest_static_s, movimiento_narrativo_pct: pct(util), narrativo_minimo_pct: NARRATIVO_MIN * 100, ...(hay ? { adornos } : {}) } };
}
