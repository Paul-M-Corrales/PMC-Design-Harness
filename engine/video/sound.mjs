// Sound mixing, loudness normalisation and audio checks.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { runFfmpeg } from './ffmpeg.mjs';

export function mixSound(spec, out) {
  const S = spec.seconds; const ins = []; const f = []; const lab = [];
  const input = (file, pre = []) => { ins.push(...pre, '-i', file); return ins.filter((x) => x === '-i').length - 1; };
  const m = spec.music; // The music loops when it is shorter than the piece; atrim below caps it at the piece length.
  const mi = input(m.file, ['-stream_loop', '-1', '-ss', String(m.offset)]); const mu = m.muffle_until ?? 0;
  f.push(`[${mi}:a]atrim=0:${S},asetpts=N/SR/TB,aformat=sample_rates=48000:channel_layouts=stereo,volume=${m.gain}${(m.dips ?? []).map((d) => `,volume=enable='between(t,${d.t0},${d.t1})':volume=${d.gain}`).join('')}[mus]`);
  if (mu > 0) {
    f.push('[mus]asplit=2[m1][m2]');
    f.push(`[m1]lowpass=f=850,highpass=f=180,volume=0.75,afade=t=out:st=${mu - 0.06}:d=0.06[mlo]`);
    f.push(`[m2]afade=t=in:st=${mu - 0.02}:d=0.04[mhi]`); f.push('[mlo][mhi]amix=inputs=2:normalize=0[mbus]');
  } else f.push('[mus]anull[mbus]');
  const voices = spec.voice ?? [];
  if (!voices.length) lab.push('[mbus]');
  for (const [k, a] of (spec.ambience ?? []).entries()) {
    const i = input(a.file); f.push(`[${i}:a]atrim=0:${a.t1 - a.t0},asetpts=N/SR/TB,aformat=sample_rates=48000:channel_layouts=stereo,volume=${a.gain},afade=t=in:d=0.3,afade=t=out:st=${Math.max(0, a.t1 - a.t0 - 0.25)}:d=0.25,adelay=${Math.round(a.t0 * 1000)}:all=1[amb${k}]`); lab.push(`[amb${k}]`);
  }
  for (const [k, s] of spec.sfx.entries()) {
    const i = input(s.file); f.push(`[${i}:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=0:${s.max ?? 3},asetpts=N/SR/TB,volume=${s.gain},adelay=${Math.round(s.t * 1000)}:all=1[s${k}]`); lab.push(`[s${k}]`);
  }
  if (voices.length) {
    for (const [k, v] of voices.entries()) { const i = input(v.file); f.push(`[${i}:a]aformat=sample_rates=48000:channel_layouts=stereo,highpass=f=90,acompressor=threshold=-20dB:ratio=3:attack=5:release=80,volume=${(v.gain ?? 1) * 1.8},adelay=${Math.round(v.t * 1000)}:all=1[v${k}]`); }
    f.push(`${voices.map((_, k) => `[v${k}]`).join('')}amix=inputs=${voices.length}:normalize=0,apad=whole_dur=${S},asplit=2[vox][vkey]`);
    f.push('[mbus][vkey]sidechaincompress=threshold=0.02:ratio=10:attack=15:release=350:makeup=1[mduck]'); lab.push('[mduck]', '[vox]');
  }
  const fo = m.fade_out ?? 1;
  f.push(`${lab.join('')}amix=inputs=${lab.length}:normalize=0:dropout_transition=0,atrim=0:${S},afade=t=out:st=${S - fo}:d=${fo},aresample=48000[out]`);
  const raw = out.replace(/\.wav$/i, '') + '-sin-normalizar.wav';
  const r = runFfmpeg(['-y', ...ins, '-filter_complex', f.join(';'), '-map', '[out]', '-ac', '2', '-c:a', 'pcm_s24le', raw]);
  if (r.code !== 0) throw new Error(`mezcla: ${r.stderr.split('\n').slice(-5).join(' | ')}`);
  const m1 = runFfmpeg(['-i', raw, '-af', 'loudnorm=I=-14:TP=-2.5:LRA=20:print_format=json', '-f', 'null', '-']).stderr;
  const j = JSON.parse(m1.slice(m1.lastIndexOf('{'), m1.lastIndexOf('}') + 1));
  const r2 = runFfmpeg(['-y', '-i', raw, '-af', `loudnorm=I=-14:TP=-2.5:LRA=20:measured_I=${j.input_i}:measured_TP=${j.input_tp}:measured_LRA=${j.input_lra}:measured_thresh=${j.input_thresh}:offset=${j.target_offset}:linear=true,alimiter=limit=0.7:level=false:attack=2:release=50,aresample=48000`, '-c:a', 'pcm_s16le', out]);
  if (r2.code !== 0) throw new Error(`normalización: ${r2.stderr.split('\n').slice(-3).join(' | ')}`);
  try { fs.rmSync(raw, { force: true, maxRetries: 6, retryDelay: 250 }); } catch { /* queda como temporal en la carpeta de trabajo */ }
  return out;
}

const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
export function soundQa(spec, { bank, cuts = [], mixFile = null, music_repetition = null } = {}) {
  const checks = []; const add = (id, ok, detail) => checks.push({ id, ok, detail });
  const files = [spec.music.file, ...(spec.ambience ?? []).map((a) => a.file), ...spec.sfx.map((s) => s.file)];
  const unreg = [...new Set(files)].filter((p) => { const h = sha(p); return !(bank.assets ?? []).some((a) => a.kind === 'audio' && a.sha256 === h); });
  add('licencias', unreg.length === 0, unreg.length ? `sin registro de licencia: ${unreg.join(', ')}` : `${new Set(files).size} archivos de audio, todos registrados con licencia comercial verificada`);
  add('sin_sintesis', !spec.synth, 'música y efectos de banco; ninguna melodía generada por código');
  const off = cuts.filter((c) => !spec.sfx.some((s) => Math.abs(s.t - c) <= 0.08));
  add('sincronia', off.length === 0, off.length ? `cortes sin acento sonoro: ${off.join(', ')} s` : `${cuts.length} cortes con su acento sonoro (±80 ms)`);
  if (music_repetition != null) add('variedad_musical', music_repetition <= 0.95, `similitud media entre bloques de 8 s: ${music_repetition} (≤ 0,95: no es un loop plano)`);
  const kinds = new Set(spec.sfx.map((s) => s.role).filter(Boolean)); add('capas', kinds.size >= 3 && (spec.ambience ?? []).length >= 1, `capas: música + ambiente (${(spec.ambience ?? []).length}) + efectos (${[...kinds].join(', ')})`);
  if (mixFile) {
    const e = runFfmpeg(['-i', mixFile, '-af', 'ebur128=peak=true', '-f', 'null', '-']).stderr; const s = e.slice(e.lastIndexOf('Summary:'));
    const n = (re) => Number(s.match(re)?.[1]); const I = n(/I:\s+(-?[\d.]+) LUFS/); const LRA = n(/LRA:\s+([\d.]+) LU/); const TP = n(/Peak:\s+(-?[\d.]+) dBFS/);
    add('sonoridad_mezcla', I >= -16 && I <= -12, `${I} LUFS integrados (objetivo −14 para redes)`);
    const voice = (spec.voice ?? []).length > 0;
    add('rango_dinamico', (voice || LRA >= 3) && LRA <= 14, voice ? `LRA ${LRA} LU (pieza con locución: ≤ 14, sin mínimo; inteligibilidad → escucha humana)` : `LRA ${LRA} LU (3–14: con contraste, sin saltos bruscos)`);
    add('pico_real', TP <= -1, `pico ${TP} dBFS`);
  }
  return { ok: checks.every((c) => c.ok), checks };
}
export const BAJADAS_DB = Object.freeze([4, 6, 8, 10, 13]);
export function mezclarConContraste(spec, out, { bank, cuts = [] } = {}) {
  const medir = (s) => { mixSound(s, out); return soundQa(s, { bank, cuts, mixFile: out }); };
  const lra = (qa) => Number(/LRA ([\d.]+)/.exec(qa.checks.find((c) => c.id === 'rango_dinamico')?.detail ?? '')?.[1]);
  const primera = medir(spec); const antes = lra(primera);
  if ((spec.voice ?? []).length || spec.music.dips?.length || !(antes < 3)) return { spec, qa: primera, ajuste: null };
  const S = spec.seconds; const bordes = [...new Set([2, ...cuts.filter((c) => c > 2 && c < S * 0.8)])].sort((a, b) => a - b); const tramos = [];
  for (const a of bordes) for (const b of bordes) if (b - a >= S * 0.22 && b - a <= S * 0.48) tramos.push([a, b]);
  tramos.sort((x, y) => Math.abs(x[1] - x[0] - S / 3) - Math.abs(y[1] - y[0] - S / 3) || x[0] - y[0]); tramos.push([+(S * 0.3).toFixed(2), +(S * 0.65).toFixed(2)]);
  for (const db of BAJADAS_DB) for (const [t0, t1] of tramos.slice(0, 2)) {
    const s = { ...spec, music: { ...spec.music, dips: [{ t0, t1, gain: +(10 ** (-db / 20)).toFixed(3) }] } }; const qa = medir(s);
    if (lra(qa) >= 3 && qa.checks.every((c) => c.ok || primera.checks.find((x) => x.id === c.id)?.ok === false)) return { spec: s, qa, ajuste: { antes, despues: lra(qa), t0, t1, db } };
  }
  return { spec, qa: medir(spec), ajuste: null };
}

export const HUMAN_LISTENING = Object.freeze([
  'La música encaja con el oficio y el tono (no suena a presentación corporativa ni a loop de fondo genérico)',
  'El golpe sonoro de los primeros 0,5 s se nota también con el volumen bajo',
  'El giro principal se siente como una sorpresa: la música se abre en el mismo momento que la imagen',
  'Los efectos suenan coherentes con la escena y no tapan la música',
  'Nada molesta ni cansa al repetirlo 3 veces seguidas',
  'Se entiende sin sonido (los textos llevan el mensaje) y mejora con sonido',
  'Con locución: cada palabra se entiende a la primera, la voz suena natural (no robótica ni con acento ajeno molesto) y no hay sílabas cortadas ni ruidos raros',
]);
