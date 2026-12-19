// Finds ffmpeg and encodes.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { entornoDeRender } from '../entorno-render.mjs';

const ROOT = path.resolve(process.env.PMCD_ROOT || process.cwd());
export function findFfmpeg() {
  if (process.env.PMCD_FFMPEG && fs.existsSync(process.env.PMCD_FFMPEG)) return process.env.PMCD_FFMPEG;
  const dir = path.join(ROOT, 'tools', 'venv', 'Lib', 'site-packages', 'imageio_ffmpeg', 'binaries');
  try { const f = fs.readdirSync(dir).find((x) => /^ffmpeg-.*\.exe$|^ffmpeg-/.test(x)); if (f) return path.join(dir, f); } catch { /* sin venv */ }
  const w = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['ffmpeg'], { encoding: 'utf8' }); const p = (w.stdout || '').split(/\r?\n/)[0]; return p && fs.existsSync(p) ? p : null;
}
export const ffmpegAvailable = () => !!findFfmpeg();
export function ffmpegVersion() { const f = findFfmpeg(); if (!f) return null; const r = spawnSync(f, ['-hide_banner', '-version'], { encoding: 'utf8', env: entornoDeRender() }); return (r.stdout || '').split('\n')[0].trim(); }
export function runFfmpeg(args, { timeoutMs = 600_000 } = {}) {
  const f = findFfmpeg(); if (!f) throw new Error('ffmpeg no está disponible (install ffmpeg on PATH or set PMCD_FFMPEG)');
  const r = spawnSync(f, ['-hide_banner', '-nostdin', ...args], { encoding: 'buffer', maxBuffer: 1 << 28, timeout: timeoutMs, windowsHide: true, env: entornoDeRender() });
  return { code: r.status, stderr: (r.stderr || Buffer.alloc(0)).toString('utf8'), stdout: r.stdout || Buffer.alloc(0) };
}
export function startEncoder({ out, fps, audio, extraVf = null, crf = 18, imageCodec = 'mjpeg' }) {
  const f = findFfmpeg(); if (!f) throw new Error('ffmpeg no está disponible');
  const args = ['-hide_banner', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', imageCodec, '-i', 'pipe:0'];
  if (audio) args.push('-i', audio);
  args.push('-map', '0:v:0'); if (audio) args.push('-map', '1:a:0');
  args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', String(crf), '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-r', String(fps), '-g', String(fps * 2), '-movflags', '+faststart');
  args.push('-vf', 'scale=in_range=pc:out_range=tv,format=yuv420p' + (extraVf ? ',' + extraVf : ''), '-color_range', 'tv');
  if (audio) args.push('-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-ac', '2', '-shortest'); else args.push('-an');
  args.push(out);
  const p = spawn(f, args, { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true, env: entornoDeRender() }); let err = '';
  p.stderr.on('data', (b) => { err = (err + b).slice(-4000); });
  const done = new Promise((res) => p.on('close', (code) => res({ code, stderr: err })));
  p.stdin.on('error', () => { /* se informa en el cierre */ });
  return { write: (buf) => new Promise((res) => { if (p.stdin.write(buf)) res(); else p.stdin.once('drain', res); }), end: () => { p.stdin.end(); return done; } };
}
