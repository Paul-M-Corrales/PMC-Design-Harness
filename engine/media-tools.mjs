// Optional local tools: Windows voices, local image generation and local model review. Not wired to the CLI.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(process.env.PMCD_ROOT || process.cwd());
export const PY = process.env.PMCD_PYTHON || path.join(ROOT, 'tools', 'venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
export const ART_MODEL = { id: 'IDKiro/sdxs-512-dreamshaper', license: 'OpenRAIL++ (uso comercial permitido; prohíbe usos dañinos)' };
export const artAvailable = () => { try { return fs.statSync(PY).isFile() && fs.statSync(path.join(import.meta.dirname, 'art.py')).isFile(); } catch { return false; } };
export const voiceAvailable = () => process.platform === 'win32';
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pmc-media-'));
export const rmTmp = (d) => { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* Windows puede retener un archivo */ } };

export function artSize(w, h) { const k = Math.sqrt(300000 / (w * h)); const r = (v) => Math.max(256, Math.min(768, Math.round((v * k) / 8) * 8)); return [r(w), r(h)]; }

export function generateArt(jobs, { timeoutMs = 600_000 } = {}) {
  const d = tmp(); const jf = path.join(d, 'jobs.json'); fs.writeFileSync(jf, JSON.stringify(jobs));
  const t0 = Date.now();
  return new Promise((resolve, reject) => {
    const p = spawn(PY, [path.join(import.meta.dirname, 'art.py'), jf], { env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' }, windowsHide: true });
    let out = ''; let err = ''; const timer = setTimeout(() => { try { p.kill(); } catch { /* */ } reject(new Error('La generación de imágenes tardó demasiado y se canceló')); }, timeoutMs);
    p.stdout.on('data', (b) => { out += b; }); p.stderr.on('data', (b) => { err = (err + b).slice(-1500); });
    p.on('close', (code) => { clearTimeout(timer); rmTmp(d); const lines = out.split('\n').filter((l) => l.startsWith('{')).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
      const done = lines.filter((x) => x.out); if (code !== 0 || done.length !== jobs.length) return reject(new Error(`El generador de imágenes falló (código ${code}): ${err.split('\n').filter(Boolean).slice(-2).join(' ')}`));
      resolve({ images: done, loaded_s: lines.find((x) => x.loaded_s !== undefined)?.loaded_s ?? null, total_s: Math.round((Date.now() - t0) / 100) / 10, model: ART_MODEL.id }); });
  });
}

export function speak(items, { voice = 'Microsoft Sabina Desktop', rate = 0 } = {}) {
  const d = tmp(); const jf = path.join(d, 'tts.json'); fs.writeFileSync(jf, JSON.stringify({ voice, rate, items }, null, 0), 'utf8');
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(import.meta.dirname, 'tts.ps1'), jf], { encoding: 'utf8', windowsHide: true, timeout: 120_000 }); rmTmp(d);
  if (r.status !== 0) throw new Error(`La locución falló: ${(r.stderr || r.stdout || '').trim().slice(0, 200)}`);
  const used = (() => { try { return JSON.parse(r.stdout.trim().split('\n').pop()).voice; } catch { return voice; } })();
  return { voice: used, items: items.map((it) => ({ ...it, seconds: wavSeconds(fs.readFileSync(it.out)) })) };
}
export function wavSeconds(buf) { // duración desde la cabecera RIFF: bytes de datos / bytes por segundo
  if (buf.toString('latin1', 0, 4) !== 'RIFF') return 0; let p = 12; let rate = 0;
  while (p + 8 <= buf.length) { const id = buf.toString('latin1', p, p + 4); const sz = buf.readUInt32LE(p + 4); if (id === 'fmt ') rate = buf.readUInt32LE(p + 16); if (id === 'data') return rate ? sz / rate : 0; p += 8 + sz + (sz % 2); }
  return 0;
}

export async function imagePrompt({ concept, scene, brand, instruction = null, model = process.env.PMCD_PROMPT_MODEL || 'gemma3:4b' }) {
  const base = [scene, concept].filter(Boolean).join('. ').slice(0, 400);
  if (!base) return { prompt: 'a welcoming small local business storefront, warm light', source: 'default' };
  try {
    const body = { model, stream: false, think: false, options: { temperature: 0.4, num_predict: 120 }, messages: [{ role: 'user', content: instruction || `Write ONE English text-to-image prompt (max 35 words) for a professional advertising photograph. Describe the main subject, setting, lighting and mood concretely. Do not include any text, letters, words, signs, logos, brand names or prices. Reply with the prompt only, no quotes.\nBusiness: ${String(brand).slice(0, 60)}\nVisual idea (may be in Spanish): ${base}` }] };
    const r = await fetch('http://127.0.0.1:11434/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(90_000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`); const j = await r.json();
    const t = String(j.message?.content ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/["“”]/g, '').replace(/\s+/g, ' ').trim().slice(0, 300);
    if (t.length < 15 || t.split(' ').length > 80 || /(the user|user wants|I need to|let me)/i.test(t)) throw new Error('respuesta no utilizable'); return { prompt: t, source: `modelo local ${model}` };
  } catch (e) { return { prompt: base, source: `concepto original (sin modelo de redacción: ${e.message})` }; }
}

export async function reviewArt(file, { model = process.env.PMCD_VISION_MODEL || 'gemma3:4b' } = {}) {
  try {
    const b64 = fs.readFileSync(file).toString('base64');
    const body = { model, stream: false, format: 'json', options: { temperature: 0, num_predict: 120 }, messages: [{ role: 'user', images: [b64], content: 'You are a strict art director. Look at this advertising photo and answer with JSON only: {"text_or_letters_visible": true|false, "deformed_people_or_objects": true|false, "score": 1-10 (commercial quality)}.' }] };
    const r = await fetch('http://127.0.0.1:11434/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(120_000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`); const j = JSON.parse((await r.json()).message?.content ?? '{}');
    return { ok: true, text: j.text_or_letters_visible === true, deformed: j.deformed_people_or_objects === true, score: Number(j.score) || 0 };
  } catch (e) { return { ok: false, reason: e.message }; }
}

export function mixWav(items, totalSeconds) {
  const parse = (buf) => { let p = 12; let fmt = null; let data = null; while (p + 8 <= buf.length) { const id = buf.toString('latin1', p, p + 4); const sz = buf.readUInt32LE(p + 4); if (id === 'fmt ') fmt = { tag: buf.readUInt16LE(p + 8), ch: buf.readUInt16LE(p + 10), rate: buf.readUInt32LE(p + 12), bits: buf.readUInt16LE(p + 22) }; if (id === 'data') data = buf.subarray(p + 8, p + 8 + sz); p += 8 + sz + (sz % 2); } if (!fmt || !data) throw new Error('WAV ilegible'); return { fmt, data }; };
  const parsed = items.map((it) => ({ ...parse(fs.readFileSync(it.file)), at: it.at })); const f = parsed[0].fmt;
  if (parsed.some((x) => x.fmt.rate !== f.rate || x.fmt.ch !== f.ch || x.fmt.bits !== 16 || x.fmt.tag !== 1)) throw new Error('Las locuciones tienen formatos distintos');
  const bps = f.ch * 2; const total = Math.ceil(totalSeconds * f.rate) * bps; const pcm = Buffer.alloc(total);
  for (const x of parsed) { const off = Math.round(x.at * f.rate) * bps; x.data.copy(pcm, off, 0, Math.max(0, Math.min(x.data.length, total - off))); }
  const h = Buffer.alloc(44); h.write('RIFF', 0, 'latin1'); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8, 'latin1'); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(f.ch, 22); h.writeUInt32LE(f.rate, 24); h.writeUInt32LE(f.rate * bps, 28); h.writeUInt16LE(bps, 32); h.writeUInt16LE(16, 34); h.write('data', 36, 'latin1'); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}
