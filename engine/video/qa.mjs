// Technical checks of a finished MP4.
import fs from 'node:fs';
import { runFfmpeg } from './ffmpeg.mjs';
import { MOVIMIENTO, evaluarMovimiento, freezes, motion } from './movimiento.mjs';

const num = (s) => Number.parseFloat(s);
export function probe(file) {
  const e = runFfmpeg(['-i', file]).stderr; const d = /Duration: (\d+):(\d+):([\d.]+)/.exec(e); const seconds = d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + num(d[3]) : null;
  const v = /Stream #\d+:\d+[^:]*: Video: (\w+)[^\n]*?, (yuv\w+)[^\n]*?, (\d+)x(\d+)[^\n]*?, ([\d.]+) fps/.exec(e); const a = /Stream #\d+:\d+[^:]*: Audio: (\w+)[^\n]*?, (\d+) Hz, (\w+)/.exec(e);
  return { seconds, video: v ? { codec: v[1], pix_fmt: v[2], width: Number(v[3]), height: Number(v[4]), fps: num(v[5]) } : null, audio: a ? { codec: a[1], hz: Number(a[2]), channels: a[3] } : null, bytes: fs.statSync(file).size };
}
export function loudness(file) {
  const e = runFfmpeg(['-i', file, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-']).stderr; const i = e.lastIndexOf('Summary:'); const s = i >= 0 ? e.slice(i) : '';
  const I = /I:\s+(-?[\d.]+) LUFS/.exec(s); const LRA = /LRA:\s+(-?[\d.]+) LU/.exec(s); const P = /Peak:\s+(-?[\d.]+|-inf) dBFS/.exec(s);
  return { integrated_lufs: I ? num(I[1]) : null, lra: LRA ? num(LRA[1]) : null, true_peak_dbfs: P ? (P[1] === '-inf' ? -Infinity : num(P[1])) : null };
}
export function blackFrames(file) { const e = runFfmpeg(['-i', file, '-an', '-vf', 'blackdetect=d=0.2:pix_th=0.08', '-f', 'null', '-']).stderr; return [...e.matchAll(/black_start:([\d.]+) black_end:([\d.]+) black_duration:([\d.]+)/g)].map((m) => ({ start: num(m[1]), end: num(m[2]), duration: num(m[3]) })); }
export function faststart(file) { const b = fs.readFileSync(file); const moov = b.indexOf('moov'); const mdat = b.indexOf('mdat'); return moov > 0 && mdat > 0 && moov < mdat; }
export { motion, freezes };
export function filmstrip(file, outPng, { fps = 2, cols = 6, w = 216, seconds = null } = {}) {
  const rows = Math.ceil(((seconds ?? probe(file).seconds) * fps) / cols);
  const vf = `fps=${fps},scale=${w}:-1,drawtext=text='%{pts\\:hms}':x=6:y=6:fontsize=16:fontcolor=white:box=1:boxcolor=black@0.6,tile=${cols}x${rows}:padding=4:color=0x222222`;
  const r = runFfmpeg(['-y', '-i', file, '-an', '-vf', vf, '-frames:v', '1', outPng]); if (r.code !== 0) { const r2 = runFfmpeg(['-y', '-i', file, '-an', '-vf', `fps=${fps},scale=${w}:-1,tile=${cols}x${rows}:padding=4:color=0x222222`, '-frames:v', '1', outPng]); return r2.code === 0; } return true;
}
export function checkVideo(file, exp = {}) {
  const E = { width: 1080, height: 1920, fps: 30, minS: 15, maxS: 30, maxMB: 50, lufsMin: -20, lufsMax: -12, peakMax: -1, maxStaticS: MOVIMIENTO.quieto_max_s, ...exp };
  const p = probe(file); const l = p.audio ? loudness(file) : null; const bl = blackFrames(file); const fr = freezes(file, MOVIMIENTO.congelado_s); const m = motion(file); const fsOk = faststart(file);
  const checks = []; const add = (id, ok, detail, grave = true) => checks.push({ id, ok: !!ok, detail, grave });
  add('formato', p.video && p.video.width === E.width && p.video.height === E.height, `${p.video?.width}x${p.video?.height} (se espera ${E.width}x${E.height})`);
  add('codec_video', p.video?.codec === 'h264' && p.video?.pix_fmt === 'yuv420p', `${p.video?.codec} ${p.video?.pix_fmt} (H.264 yuv420p: reproduce en cualquier celular)`);
  add('fps', p.video && Math.abs(p.video.fps - E.fps) < 0.5, `${p.video?.fps} fps`);
  add('duracion', p.seconds >= E.minS && p.seconds <= E.maxS, `${p.seconds?.toFixed(1)} s (entre ${E.minS} y ${E.maxS})`);
  add('peso', p.bytes <= E.maxMB * 1048576, `${(p.bytes / 1048576).toFixed(1)} MB (≤ ${E.maxMB})`);
  add('inicio_rapido', fsOk, fsOk ? 'moov antes de los datos: empieza a reproducir sin descargar todo' : 'falta faststart');
  add('audio_presente', p.audio?.codec === 'aac', p.audio ? `${p.audio.codec} ${p.audio.hz} Hz ${p.audio.channels}` : 'sin pista de audio');
  if (l) { add('sonoridad', l.integrated_lufs >= E.lufsMin && l.integrated_lufs <= E.lufsMax, `${l.integrated_lufs} LUFS integrados (entre ${E.lufsMin} y ${E.lufsMax}; las redes normalizan alrededor de −14)`, false); add('pico', l.true_peak_dbfs <= E.peakMax, `pico ${l.true_peak_dbfs} dBFS (≤ ${E.peakMax}: sin distorsión)`, false); }
  add('sin_negros', bl.length === 0, bl.length ? `negros: ${bl.map((b) => `${b.start}–${b.end}s`).join(', ')}` : 'sin cuadros negros', false);
  for (const c of evaluarMovimiento(m, fr, { quieto: E.maxStaticS })) add(c.id, c.ok, c.detail);
  add('ritmo', m.cuts.length >= 3, `${m.cuts.length} cortes/transiciones bruscas`, false);
  return { file, probe: p, loudness: l, black: bl, freeze: fr, motion: { ...m, series: undefined, series_len: m.series.length }, checks, pass: checks.filter((c) => c.grave).every((c) => c.ok), warnings: checks.filter((c) => !c.grave && !c.ok).map((c) => c.id), motion_series: m.series };
}
