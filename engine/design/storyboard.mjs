// Objective checks on a storyboard before rendering.
import { THRESHOLDS, QUESTIONS } from './comprehension.mjs';
import { deceptionCheck } from './attention.js';

const words = (s) => String(s ?? '').trim().split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w)).length;
export { BANNED, EXHAUSTED } from './restricciones.mjs';
import { BANNED, EXHAUSTED, activeExhausted } from './restricciones.mjs';

export const fundamentada = (d) => typeof d?.por_que === 'string' && d.por_que.trim().length >= 20;

export function esqueleto(sb) {
  const LLAMADO = /prob[aá]|gratis|registr|descarg|escrib|\.com\b/i;
  const roles = (sb?.frames ?? []).map((f, i) => (f.screen ? 'pantalla' : i === 0 && /[¿?]/.test(f.text ?? '') ? 'pregunta' : i > 0 && LLAMADO.test(f.text ?? '') ? 'llamado' : 'escena'));
  return roles.filter((r, i) => r !== roles[i - 1]).join('>');
}

export function storyboardChecks(sb, th = THRESHOLDS) {
  const brand = sb.brand ?? ''; const fr = sb.frames ?? []; const issues = [];
  const labelRuns = []; for (const f of fr) { const last = labelRuns.at(-1); if (f.label && last && last.label === f.label && last.t1 === f.t0) last.t1 = f.t1; else if (f.label) labelRuns.push({ label: f.label, t0: f.t0, t1: f.t1 }); }
  const all = [...fr.map((f) => f.text ?? ''), ...labelRuns.map((r) => r.label)].join(' ');
  const item = (text, t0, t1, load) => { const need = th.reading_base_s + words(text) / th.reading_wps; const pide = need + (th.margen_guion_s ?? 0) + (t0 > 0 ? th.fundido_s ?? 0 : 0); return { t0, words: words(text), shown: +(t1 - t0).toFixed(2), need: +need.toFixed(2), pide: +pide.toFixed(2), ok: t1 - t0 + 1e-6 >= pide && load <= th.max_words_on_screen }; };
  const reading = [...fr.filter((f) => f.text).map((f) => item(f.text, f.t0, f.t1, words(f.text) + words(f.label))), ...labelRuns.map((r) => ({ ...item(r.label, r.t0, r.t1, words(r.label)), label: true }))];
  const brandAt = brand ? fr.find((f) => (f.text ?? '').toLowerCase().includes(brand.toLowerCase()))?.t0 ?? null : null;
  const screen = fr.filter((f) => f.screen).reduce((a, f) => a + (f.t1 - f.t0), 0);
  const density = words(all) / (sb.seconds || 1);
  const marcaLibre = fundamentada(sb.decision_marca); const estructuraLibre = fundamentada(sb.decision_estructura);
  const checks = {
    lectura: reading.every((r) => r.ok),
    densidad: density <= 2.5,
    funciones: Array.isArray(sb.features) && sb.features.length >= 1 && sb.features.length <= th.max_features,
    ...(!brand ? {} : marcaLibre ? { marca_presente: brandAt !== null } : { marca_temprana: brandAt !== null && brandAt <= th.brand_by_s }),
    gancho_en_primer_segundo: !!fr[0] && fr[0].t0 === 0 && (estructuraLibre || sb.formato === 'imagen' || fr[0].t1 <= 3) && !!fr[0].visual,
    pantallas_max_50: screen / (sb.seconds || 1) <= 0.5,
    sin_afirmaciones_prohibidas: !BANNED.test(all),
    concepto_nuevo: !activeExhausted(sb.retiradas ?? []).some((r) => r.test(all) || r.test(sb.hook ?? '')),
    rotulo_datos_de_ejemplo: fr.filter((f) => f.screen || f.example_data).every((f) => /datos de ejemplo/i.test(`${f.text ?? ''} ${f.label ?? ''}`)),
  };
  const gate = deceptionCheck(fr.map((f) => f.text ?? '').filter(Boolean));
  if (gate.ok === false) issues.push(...gate.blocked.map((b) => `engaño: ${b.rule} («${b.match}»)`));
  for (const [k, v] of Object.entries(checks)) if (!v) issues.push(k);
  const cortos = reading.filter((r) => !r.ok).map((r) => `${r.t0} s: ${r.shown} s de ${r.pide} s`);
  return { ok: issues.length === 0, checks, reading, density: +density.toFixed(2), brand_at: brandAt, screen_share: +(screen / (sb.seconds || 1)).toFixed(2), deception: gate, issues, cortos };
}

export function storyboardViewerPrompt(sb) {
  const lines = sb.frames.map((f) => `${f.t0.toFixed(1)}–${f.t1.toFixed(1)} s · SE VE: ${f.visual}${f.text ? ` · TEXTO EN PANTALLA: «${f.text}»` : ''}${f.label ? ` · RÓTULO CHICO: «${f.label}»` : ''}`).join('\n');
  return `Sos ${sb.publico ?? 'una persona común'}. Te aparece en Instagram un video de ${sb.seconds} s. Lo ves UNA sola vez, SIN sonido. Esto es exactamente lo que ves, cuadro por cuadro:
${lines}
No sabés nada de la marca más allá de esto. Respondé con tus palabras; si algo no se entiende, decilo y no adivines.
Respondé SOLO con JSON válido:
{"problema":"","producto":"","beneficio":"","diferencia":"","accion":"","segundo_en_que_entendi_que_se_vende":<número>,"que_me_confundio":"","me_frenaria_el_scroll":<true o false>,"por_que_frena_o_no":"","lo_volveria_a_ver_para_entender":<true o false>}`;
}

export const STORYBOARD_QUESTIONS = Object.keys(QUESTIONS);

export function explorationChecks(content, brand = '') {
  const p = []; const avisos = []; const x = content?.exploracion ?? {}; const list = content?.conceptos ?? [];
  const txt = (v, n = 12) => typeof v === 'string' && v.trim().length >= n;
  const conDatos = (v, a, b) => Array.isArray(v) && v.length > 0 && v.every((i) => txt(i?.[a], 8) && txt(i?.[b], 8));
  if (!conDatos(x.referencias, 'que_me_freno', 'mecanica') && !txt(x.sin_referencias_porque)) p.push('exploracion.referencias (que_me_freno, mecanica) o sin_referencias_porque');
  if (!conDatos(x.descartadas, 'idea', 'por_que_se_descarta') && !txt(x.sin_descartes_porque)) p.push('exploracion.descartadas (idea, por_que_se_descarta) o sin_descartes_porque');
  const brandRe = brand ? new RegExp(String(brand).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') : /(?!)/;
  for (const c of list) {
    const id = c?.id ?? '?'; const d = c?.decisiones ?? {};
    for (const k of ['narrativa', 'marca', 'formato', 'por_que']) if (!txt(d[k], k === 'formato' ? 3 : 12)) p.push(`${id}: falta decisiones.${k}`);
    if (['idea_en_una_frase', 'gancho_0_3s'].some((k) => brandRe.test(String(c?.[k] ?? '')))) avisos.push(`${id}: la marca está en el arranque; confirmá que se miraría igual`);
  }
  if (list.length > 1 && new Set(list.map((c) => String(c?.decisiones?.formato ?? '').toLowerCase().trim())).size < 2) avisos.push('todos los conceptos usan el mismo formato');
  return { ok: p.length === 0, issues: p, avisos };
}

export function conceptChecks(concepts) {
  const toks = (c) => new Set(String([c.idea_en_una_frase, c.gancho_0_3s, c.giro].join(' ')).toLowerCase().normalize('NFD').replace(/[^a-z ]/g, ' ').split(/\s+/).filter((w) => w.length > 3));
  const jac = (a, b) => { const i = [...a].filter((x) => b.has(x)).length; return i / (a.size + b.size - i || 1); };
  const T = concepts.map(toks);
  const per = concepts.map((c, i) => {
    const text = Object.values(c).join(' '); const issues = [];
    if (BANNED.test(text) || /\ben \d+ segundos\b|autom[aá]ticamente/i.test(text)) issues.push('afirmacion_prohibida');
    if (EXHAUSTED.some((r) => r.test(text))) issues.push('concepto_agotado');
    const maxSim = Math.max(0, ...T.map((t, j) => (j === i ? 0 : jac(T[i], t))));
    if (maxSim > 0.35) issues.push('variante_de_otro_concepto');
    return { id: c.id, ok: issues.length === 0, issues, max_similarity: +maxSim.toFixed(2) };
  });
  const mechanisms = new Set(concepts.map((c) => c.mecanismo)).size; const messages = new Set(concepts.map((c) => c.mensaje_central)).size;
  return { ok: per.every((p) => p.ok) && mechanisms === concepts.length, per, distinct_mechanisms: mechanisms, distinct_messages: messages };
}
