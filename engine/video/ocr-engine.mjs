// OCR engines behind one interface (Windows OCR, optional RapidOCR).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const REPO = path.resolve(process.env.PMCD_ROOT || process.cwd());

export const motorWindows = {
  id: 'windows',
  disponible: () => process.platform === 'win32',
  run(dir) {
    if (process.platform !== 'win32') throw new Error('El OCR de Windows solo corre en Windows: falta un motor aprobado para este equipo');
    const out = path.join(dir, 'ocr.json');
    const r = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(import.meta.dirname, '..', 'tools', 'ocr-frames.ps1'), dir, out], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 900_000 });
    if (r.status !== 0) throw new Error(`OCR falló: ${String(r.stderr).trim().split('\n').slice(-2).join(' ')}`);
    return JSON.parse(fs.readFileSync(out, 'utf8') || '[]');
  },
};

export const motorDeArchivo = (archivo, id = 'archivo') => ({ id, disponible: () => fs.existsSync(archivo), run: () => JSON.parse(fs.readFileSync(archivo, 'utf8') || '[]') });

const registro = new Map([[motorWindows.id, motorWindows]]);
export function registrarMotor(m) { if (!m?.id || typeof m.run !== 'function') throw new Error('motor_invalido'); registro.set(m.id, m); }
export function motorActivo(env = process.env) {
  const id = env.PMCD_OCR_ENGINE || 'windows'; const m = registro.get(id);
  if (!m) throw new Error(`Motor de OCR desconocido: ${id}`);
  if (m.disponible && !m.disponible()) throw new Error(`El motor de OCR «${id}» no está disponible en este equipo`);
  return m;
}
export const ocrCuadros = (dir, env = process.env) => motorActivo(env).run(dir);

export function compararMotores({ casos, decidir }) {
  const distintas = []; const falsos = []; let rechazos = 0;
  for (const c of casos) {
    const a = !!decidir(c.ocrRef, c)?.aprobado; const b = !!decidir(c.ocrAlt, c)?.aprobado; const deb = c.esperado ?? a;
    if (!deb) rechazos++;
    if (a !== b) distintas.push(c.id);
    if (b && (!a || !deb)) falsos.push(c.id);
  }
  return { casos: casos.length, iguales: casos.length - distintas.length, distintas, falsos_aprobados: falsos, casos_de_rechazo: rechazos, apto: casos.length > 0 && !distintas.length && !falsos.length && rechazos > 0 };
}

export const CONTRASTE_MINIMO = 3;
export function lineasIlegibles(cuadros, { minimo = CONTRASTE_MINIMO, minPx = 40 } = {}) {
  const out = [];
  for (const f of cuadros) for (const l of (Array.isArray(f.lines) ? f.lines : f.lines ? [f.lines] : [])) if (l.contraste != null && l.contraste < minimo && l.h >= minPx) out.push({ file: f.file, text: l.text, contraste: l.contraste, h: l.h });
  return out;
}
export function veredictoAlternativo(informe, cuadros, { anchoVideo = 1080, minimo = CONTRASTE_MINIMO, minPxBase = 40 } = {}) {
  const ilegibles = lineasIlegibles(cuadros, { minimo, minPx: minPxBase * (anchoVideo / 1080) });
  const motivos = [...(informe.problems ?? []), ...(ilegibles.length ? [`${ilegibles.length} línea(s) de texto grande ilegibles por contraste (< ${minimo}:1), p. ej. «${ilegibles[0].text}»`] : [])];
  return { ok: !!informe.ok && !ilegibles.length, motivos, ilegibles: ilegibles.length };
}

export function motorRapidOcr({ python = process.env.PMCD_OCR_PYTHON, script = path.join(import.meta.dirname, '..', 'tools', 'rapidocr_cuadros.py') } = {}) {
  const py = python || path.join(REPO, 'tools', 'venv-ocr', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  return {
    id: 'rapidocr', disponible: () => fs.existsSync(py) && fs.existsSync(script),
    run(dir) {
      const out = path.join(dir, 'ocr-rapid.json');
      const r = spawnSync(py, [script, dir, out], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 1_800_000 });
      if (r.status !== 0) throw new Error(`RapidOCR falló: ${String(r.stderr).trim().split('\n').slice(-2).join(' ')}`);
      return JSON.parse(fs.readFileSync(out, 'utf8') || '[]');   // con `contraste` por línea: el veredicto lo da veredictoAlternativo
    },
  };
}

registrarMotor(motorRapidOcr());   // seleccionable con PMCD_OCR_ENGINE=rapidocr; el predeterminado sigue siendo Windows
