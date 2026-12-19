// Reading time and immediate comprehension rules for a storyboard.
import fs from 'node:fs';
import path from 'node:path';
import { runFfmpeg } from '../video/ffmpeg.mjs';

export const QUESTIONS = Object.freeze({
  problema: '¿Qué problema muestra el anuncio?',
  producto: '¿Qué producto o servicio se ofrece y qué es?',
  beneficio: '¿Qué gana quien lo usa?',
  diferencia: '¿Qué lo diferencia de otras opciones?',
  accion: '¿Qué te pide que hagas?',
});
export const THRESHOLDS = Object.freeze({ reading_wps: 3.0, reading_base_s: 0.6, max_words_on_screen: 14, max_features: 3, brand_by_s: 5, min_item_score: 1, min_total: 9,
  margen_guion_s: 0.5, fundido_s: 0.12 });

export const VISIBLE_TEXT_EXPR = `(()=>{const out=[];const W=innerWidth,H=innerHeight;const op=(e)=>{let o=1;for(let x=e;x&&x.nodeType===1;x=x.parentElement){const s=getComputedStyle(x);if(s.display==='none'||s.visibility==='hidden')return 0;o*=Number(s.opacity);}return o;};
for(const e of document.querySelectorAll('body *')){if(['SCRIPT','STYLE','svg','path','IMG'].includes(e.tagName))continue;const own=[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join(' ').replace(/\\s+/g,' ').trim();if(!own)continue;const r=e.getBoundingClientRect();if(r.bottom<0||r.top>H||r.right<0||r.left>W||r.width<2)continue;if(op(e)<0.6)continue;out.push(own);}return out;})()`;

export function readingReport(samples, { features = [], brand = '', dt = 0.1, th = THRESHOLDS, marcaFundamentada = false } = {}) {
  const blocks = new Map();
  for (const s of samples) for (const t of s.texts) { const b = blocks.get(t) ?? { text: t, first: s.t, shown: 0 }; b.shown += dt; blocks.set(t, b); }
  const words = (t) => t.split(/\s+/).filter((w) => /[\p{L}\p{N}$]/u.test(w)).length;
  const rows = [...blocks.values()].map((b) => { const w = words(b.text); const need = th.reading_base_s + w / th.reading_wps; return { ...b, shown: Math.round(b.shown * 10) / 10, words: w, need: Math.round(need * 10) / 10, ok: b.shown + 1e-6 >= need || w <= 1 }; });
  const peak = Math.max(0, ...samples.map((s) => words(s.texts.join(' '))));
  const brandAt = brand ? samples.find((s) => s.texts.some((t) => t.includes(brand)))?.t ?? null : null;
  const total = rows.reduce((a, r) => a + r.words, 0); const secs = samples.length * dt;
  const checks = [
    { id: 'lectura', ok: rows.every((r) => r.ok), detail: rows.filter((r) => !r.ok).map((r) => `«${r.text.slice(0, 40)}» ${r.shown}s < ${r.need}s`).join('; ') || 'todos los textos están en pantalla el tiempo necesario para leerlos' },
    { id: 'carga_simultanea', ok: peak <= th.max_words_on_screen, detail: `máximo de palabras a la vez: ${peak} (≤ ${th.max_words_on_screen})` },
    { id: 'densidad', ok: total / secs <= 2.5, detail: `${total} palabras en ${Math.round(secs)} s = ${(total / secs).toFixed(2)} por segundo (≤ 2,5)` },
    { id: 'funciones', ok: features.length <= th.max_features, detail: `${features.length} funciones mostradas (≤ ${th.max_features}: un mensaje central, no un catálogo)` },
    !brand ? { id: 'marca', ok: true, detail: 'sin marca declarada: no se evalúa' } : marcaFundamentada
      ? { id: 'marca_presente', ok: brandAt != null, detail: brandAt == null ? 'la marca no aparece' : `la marca aparece a los ${brandAt.toFixed(1)} s (momento decidido y fundamentado)` }
      : { id: 'marca_temprana', ok: brandAt != null && brandAt <= th.brand_by_s, detail: brandAt == null ? 'la marca no aparece' : `la marca aparece a los ${brandAt.toFixed(1)} s (≤ ${th.brand_by_s})` },
  ];
  return { ok: checks.every((c) => c.ok), checks, blocks: rows, peak_words: peak, total_words: total };
}

export function viewingSheet(mp4, out, { seconds = 20, step = 0.5, cols = 8, w = 216 } = {}) {
  const n = Math.round(seconds / step); const rows = Math.ceil(n / cols);
  const r = runFfmpeg(['-y', '-i', mp4, '-vf', `fps=${1 / step},scale=${w}:-2,drawtext=text='%{eif\\:t*${step}\\:d\\:1}':x=6:y=6:fontsize=20:fontcolor=yellow:box=1:boxcolor=black@0.6,tile=${cols}x${rows}:padding=4:color=black`, '-frames:v', '1', out]);
  if (r.code !== 0) {
    const r2 = runFfmpeg(['-y', '-i', mp4, '-vf', `fps=${1 / step},scale=${w}:-2,tile=${cols}x${rows}:padding=4:color=black`, '-frames:v', '1', out]);
    if (r2.code !== 0) throw new Error(`hoja: ${r2.stderr.split('\n').slice(-3).join(' | ')}`);
    return { out, labeled: false };
  }
  return { out, labeled: true };
}

export function viewerPrompt({ seconds, step, transcript = null, audience = 'una persona común' }) {
  return `Sos ${audience}. Estás mirando una red social en el celular y te aparece este video de ${seconds} s. Lo ves UNA sola vez, sin pausar ni volver atrás.
La imagen muestra el video completo como una tira de cuadros en orden, uno cada ${step} s (de izquierda a derecha y de arriba abajo).
${transcript ? `Con sonido, escuchás esta locución (con sus tiempos):\n${transcript}\n` : 'Lo ves SIN sonido.'}
No sabés nada de la marca ni del producto más allá de lo que ves${transcript ? ' y escuchás' : ''}. Respondé con tus palabras, como si te preguntaran después de verlo. Si algo no lo entendiste, decilo; no adivines ni completes con lo que suponés.
Respondé SOLO con JSON válido:
{"problema":"","producto":"","beneficio":"","diferencia":"","accion":"","segundo_en_que_entendi_que_se_vende":<número>,"que_me_confundio":"","lo_que_recuerdo":"","lo_volveria_a_ver_para_entender":<true o false>}`;
}

export function graderPrompt(answers, truth) {
  return `Evaluás si un espectador entendió un anuncio. Comparás su respuesta con la verdad. Puntaje por ítem: 2 = lo dijo claramente con sus palabras; 1 = parcial o vago; 0 = no lo dijo, se equivocó o dijo que no entendió. No premies respuestas genéricas («una app», «mejorar el negocio»).
VERDAD:\n${Object.entries(truth).map(([k, v]) => `- ${k}: ${v}`).join('\n')}
RESPUESTAS DEL ESPECTADOR:\n${Object.keys(QUESTIONS).map((k) => `- ${k}: ${answers?.[k] ?? '(sin respuesta)'}`).join('\n')}
Primero escribí la razón de cada ítem y después el puntaje. Respondé SOLO JSON con esta forma, reemplazando cada valor: {"razones":{"problema":"<una frase>","producto":"<una frase>","beneficio":"<una frase>","diferencia":"<una frase>","accion":"<una frase>"},"scores":{"problema":<0, 1 o 2>,"producto":<0, 1 o 2>,"beneficio":<0, 1 o 2>,"diferencia":<0, 1 o 2>,"accion":<0, 1 o 2>}}`;
}

export function comprehensionVerdict(scores, viewer, th = THRESHOLDS) {
  const vals = Object.keys(QUESTIONS).map((k) => Number(scores?.[k] ?? 0)); const total = vals.reduce((a, b) => a + b, 0);
  const ok = vals.every((v) => v >= th.min_item_score) && total >= th.min_total && viewer?.lo_volveria_a_ver_para_entender !== true;
  return { ok, total, max: 10, min_item: Math.min(...vals) };
}

export function saveJson(file, data) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(data, null, 1) + '\n'); }
