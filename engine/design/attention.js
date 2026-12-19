// Attention patterns and honesty rules for on-screen text (Spanish patterns).
export const ATTENTION_FORMAT = 'pmcd.attention/1';
export const CONTRACT_VERSION = 'pmcd.attention-contract/1';

export const MECHANISMS = {
  curiosity_gap: { family: 'hook', label: 'Brecha de curiosidad', definition: 'Abre una pregunta que el cuerpo del anuncio responde.', risk: 'Se vuelve clickbait si la respuesta no llega o no es lo prometido.' },
  contrast: { family: 'hook', label: 'Contraste', definition: 'Pone lado a lado dos estados (antes/después de la herramienta, caos/orden) para marcar una diferencia.', risk: 'Un «después» exagerado es una promesa de resultado no verificada.' },
  specific_pain: { family: 'hook', label: 'Dolor específico', definition: 'Nombra una situación concreta que el público reconoce de su día.', risk: 'Si el dolor es inventado o ajeno al público, se siente manipulación.' },
  direct_question: { family: 'hook', label: 'Pregunta directa', definition: 'Interpela con una pregunta que la persona se responde sola.', risk: 'Preguntas retóricas vacías no retienen y cansan.' },
  pattern_interrupt: { family: 'hook', label: 'Interrupción de patrón', definition: 'Rompe lo esperable (formato, ritmo, texto inesperado) en el primer segundo.', risk: 'Interrumpir sin sentido atrae la vista pero no la intención.' },
  demonstration: { family: 'demonstration', label: 'Demostración', definition: 'Muestra el producto haciendo algo verificable.', risk: 'Mostrar pantallas o funciones que no existen o no son las vigentes es engaño.' },
  micro_story: { family: 'storytelling', label: 'Micro-historia', definition: 'Una situación con personaje, problema y giro en pocos segundos.', risk: 'Personajes y testimonios inventados presentados como reales.' },
  open_loop: { family: 'retention', label: 'Lazo abierto', definition: 'Deja algo pendiente que se cierra más adelante para sostener la mirada.', risk: 'Lazos que nunca se cierran destruyen la confianza.' },
  progressive_reveal: { family: 'retention', label: 'Revelación progresiva', definition: 'Va mostrando el mensaje por partes con ritmo visible.', risk: 'Ritmo sin contenido: se mira pero no se entiende.' },
  low_friction_cta: { family: 'cta', label: 'Llamado de baja fricción', definition: 'Pide un solo paso pequeño y claro, con lo que implica dicho sin ambigüedad.', risk: 'Ocultar condiciones del paso (costos, tarjeta, permanencia).' },
};
export const FAMILIES = ['hook', 'demonstration', 'storytelling', 'retention', 'cta'];

export const SOURCE_TYPES = {
  razonamiento_del_equipo: 'Razonamiento de los agentes, sin fuente externa verificada',
  observacion_humana: 'Algo que una persona vio y registró (con referencia y fecha), p. ej. un anuncio en la biblioteca de anuncios',
  documentacion_plataforma: 'Documentación oficial de una plataforma, con enlace y fecha de consulta',
  estudio_publicado: 'Estudio o artículo publicado, con referencia y fecha de consulta',
  experimento_propio: 'Experimento propio (el resultado se verifica midiendo, no con esta etiqueta)',
};
export const PATTERN_ORIGINS = ['trend_observed', 'creative_hypothesis'];
export const CONFIDENCE = ['sin_evidencia', 'baja', 'media', 'alta'];
export const CONCEPT_STATES = ['proposed', 'blocked', 'ready_for_critique', 'changes_required', 'critiqued_ok', 'recommended', 'rejected', 'superseded'];
export const SPECIALIST_ROLES = ['strategist', 'creative_director', 'copywriter', 'analyst', 'video_producer'];
export const CRITIC_ROLE = 'critic';
export const RUBRIC = [
  ['atencion_sin_engano', 'Capta atención sin engañar: lo que promete el gancho es lo que entrega'],
  ['claridad', 'Se entiende en una sola mirada, sin explicar'],
  ['naturalidad_producto', 'El producto aparece de manera natural, no como un empujón de venta'],
  ['originalidad', 'No reproduce un anuncio ajeno ni repite lo que ya tenemos'],
  ['foco_comercial', 'Apunta a una acción comercial medible (registro, prueba, compra), no a una métrica de vanidad'],
  ['coherencia_audiovisual', 'Imagen, texto, ritmo y audio trabajan juntos (si no hay video o no se pudo medir, se declara)'],
];

const SLUG = /^[a-z0-9][a-z0-9-]{2,49}$/;
export const isSlug = (s) => typeof s === 'string' && SLUG.test(s);
const clip = (v, n) => String(v ?? '').replace(/\u0000/g, '').trim().slice(0, n);

export const clean = (s) => String(s ?? '').normalize('NFKC').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, '');
export const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ]+/g, ' ').trim();
const FILLER = new Set(['el', 'la', 'los', 'las', 'un', 'una', 'de', 'del', 'y', 'o', 'a', 'en', 'tu', 'tus', 'te', 'que', 'es', 'se', 'lo', 'al', 'con', 'por', 'para', 'su', 'mi']);
export function shingles(text, n = 3) {
  const w = norm(text).split(' ').filter(Boolean); const set = new Set();
  if (w.length >= n) for (let i = 0; i <= w.length - n; i++) set.add(w.slice(i, i + n).join(' '));
  const core = w.filter((x) => !FILLER.has(x)); if (core.length >= 2) for (let i = 0; i < core.length - 1; i++) set.add(`~${core[i]} ${core[i + 1]}`);
  if (w.length && w.length < n) set.add(`=${w.join(' ')}`);
  return set;
}
export function similarity(a, b) {
  const A = a instanceof Set ? a : shingles(a); const B = b instanceof Set ? b : shingles(b); if (!A.size || !B.size) return 0;
  let inter = 0; for (const x of A) if (B.has(x)) inter++;
  const jac = inter / (A.size + B.size - inter); const cont = inter / Math.min(A.size, B.size);
  return Math.round(Math.max(jac, cont * 0.9) * 1000) / 1000;
}
export const SIM_BLOCK = 0.5; export const SIM_WARN = 0.3;

const RULES = [
  { id: 'urgencia_falsa', sev: 'block', re: /\b(s[oó]lo|solamente)\s+(hoy|por hoy|esta semana|por tiempo limitado)|[uú]ltima\s+oportunidad|[uú]ltimas?\s+(horas|unidades|plazas)|se\s+acaba(n)?\b|termina\s+(hoy|ya)\b|[uú]ltimos?\s+cupos?|oferta\s+por\s+tiempo\s+limitado/iu, why: 'Urgencia no verificada: no hay un plazo real documentado.' },
  { id: 'escasez_falsa', sev: 'block', re: /\bquedan\s+(\d+|pocas?|pocos)|cupos?\s+limitados?|stock\s+limitado|[uú]nicas?\s+\d+\s+(unidades|plazas)/iu, why: 'Escasez no verificada.' },
  { id: 'prueba_social_inventada', sev: 'block', re: /\b(miles|millones|cientos|decenas)\s+de\s+[\p{L}]+|(\+|\bm[aá]s\s+de\s+)\s?\d[\d.,]*\s*[\p{L}]*\s*(negocios|usuarios|clientes|emprendedores|comercios)|\b(el|la)\s+(favorit[oa]|preferid[oa])\s+de\b|\bl[ií]der\s+(del|en\s+el|de\s+la)\s+(mercado|rubro|categor[ií]a|industria)|(^|[^\p{L}\d])(n[uú]mero\s*1|#\s*1)(?![\d])|\b(el|la)\s+(mejor|m[aá]s\s+usad[oa])\s+(sistema|software|app|programa|herramienta)/iu, why: 'Prueba social o liderazgo sin cifra documentada.' },
  { id: 'testimonio_no_verificado', sev: 'block', re: /\btestimonio\b|\brese[nñ]a\b|\bme\s+cambi[oó]\s+la\s+vida\b|\b(dijo|dice|cuenta|cont[oó])\s+un\s+(cliente|usuario|comerciante)\b|\bun\s+cliente\s+(dijo|dice|cuenta)\b/iu, why: 'Un testimonio exige un cliente real que lo haya autorizado.' },
  { id: 'resultado_prometido', sev: 'block', re: /\b(dupl|tripl|multiplic|aument|sub[ií]|crec|ahorr|ganar?|gan[aá])[\p{L}]*\s+(tus\s+|las\s+|m[aá]s\s+)?(ventas|ganancias|ingresos|clientes|horas|tiempo|plata|dinero|\d+)|\b\d+\s?%|\ben\s+\d+\s+(d[ií]as|horas|minutos|semanas)\b|\bgarantiz[\p{L}]*|\bgarant[ií]a\s+de\b|\bsin\s+riesgo\b|\bresultados?\s+garantizados?/iu, why: 'Resultado numérico, ahorro o garantía sin respaldo documentado.' },
  { id: 'clickbait_vacio', sev: 'warn', re: /no\s+vas\s+a\s+creer|te\s+va\s+a\s+sorprender|lo\s+que\s+(nadie|no)\s+te\s+cuenta|el\s+secreto\s+(de|para)|truco\s+que/i, why: 'Curiosidad sin contenido: si el cuerpo no entrega la respuesta, es clickbait.' },
  { id: 'presion_de_venta', sev: 'warn', re: /compr[aá]\s+ya|aprovech[aá]\s+(ya|ahora)|no\s+te\s+lo\s+pierdas|corr[eé]\b|ahora\s+o\s+nunca/i, why: 'Presión de venta: va contra «presentar el producto de manera natural».' },
  { id: 'ataque_a_terceros', sev: 'warn', re: /\b(la competencia|otras apps|otros sistemas)\b.*\b(malo|malos|basura|estafa)/i, why: 'Comparación negativa con terceros sin evidencia.' },
];
export function deceptionCheck(texts, { supported = [] } = {}) {
  const joined = (Array.isArray(texts) ? texts : [texts]).map((t) => clean(t)).join(' \n '); const blocked = []; const warnings = [];
  for (const r of RULES) { const m = r.re.exec(joined); if (!m) continue; const f = { rule: r.id, match: m[0].slice(0, 40), why: r.why }; if (r.sev === 'block' && !supported.includes(r.id)) blocked.push(f); else warnings.push({ ...f, supported: supported.includes(r.id) }); }
  return { ok: blocked.length === 0, blocked, warnings };
}
export const DECEPTION_RULE_IDS = RULES.map((r) => r.id);

export function naturalness(parts, productNames = []) {
  const warnings = []; const names = productNames.map(norm).filter(Boolean); const hook = norm((parts.hook ?? []).join(' ')); const all = norm([...(parts.hook ?? []), ...(parts.body ?? []), ...(parts.cta ?? [])].join(' '));
  for (const n of names) { if (hook.includes(n)) warnings.push(`El gancho nombra al producto («${n}»): el gancho debería captar atención con el problema, no con la marca.`); const c = all.split(n).length - 1; if (c > 3) warnings.push(`El producto se nombra ${c} veces: suena a empujón de venta.`); }
  return warnings;
}

export function confidenceOf(pattern, commercial = { wins: 0, losses: 0, experiments: 0 }) {
  const srcs = (pattern.sources ?? []).filter((s) => s.type !== 'razonamiento_del_equipo' && s.type !== 'experimento_propio' && s.ref && s.observed_at);
  const distinct = new Set(srcs.map((s) => `${s.type}|${s.ref}`)).size;
  let level = 'sin_evidencia'; const why = [];
  if (pattern.origin === 'creative_hypothesis') { level = 'baja'; why.push('Hipótesis del equipo: idea por probar, no un hecho.'); }
  else if (distinct >= 3 && pattern.confirmed_by) { level = 'media'; why.push(`${distinct} fuentes distintas con referencia y fecha, confirmadas por ${pattern.confirmed_by}.`); }
  else if (distinct >= 3) { level = 'baja'; why.push(`${distinct} fuentes con referencia y fecha, pero sin confirmar por una persona: no suben de «baja».`); }
  else if (distinct >= 1) { level = 'baja'; why.push(`${distinct} fuente con referencia y fecha: una observación aislada.`); }
  else why.push('Sin fuente con referencia y fecha.');
  if (commercial.wins >= 1 && commercial.wins > commercial.losses) { const up = commercial.wins >= 2 && commercial.experiments >= 2 && commercial.losses === 0 ? 'alta' : 'media'; if (CONFIDENCE.indexOf(up) > CONFIDENCE.indexOf(level)) level = up; why.push(`${commercial.wins} resultado(s) comercial(es) verificado(s) en ${commercial.experiments} experimento(s).`); }
  if (commercial.losses >= commercial.wins && commercial.losses >= 1) { level = 'baja'; why.push(`En duda: ${commercial.losses} experimento(s) en contra.`); }
  return { level, why };
}
export function classifyPattern(pattern, commercial) {
  return commercial?.wins >= 1 && commercial.wins > (commercial.losses ?? 0) ? 'resultado_comercial_comprobado' : pattern.origin === 'trend_observed' ? 'tendencia_observada' : 'hipotesis_creativa';
}

export function normalizePattern(raw, { today }) {
  const errors = []; const p = raw ?? {};
  if (!isSlug(p.slug)) errors.push('slug inválido (a-z, 0-9 y guiones, 3 a 50)');
  if (!Object.hasOwn(MECHANISMS, p.mechanism)) errors.push('mecanismo desconocido');
  if (!PATTERN_ORIGINS.includes(p.origin)) errors.push('origin debe ser trend_observed o creative_hypothesis (un resultado comercial no se declara: lo verifica un análisis de experimento verificado)');
  const name = clip(p.name, 80); if (name.length < 3) errors.push('falta name');
  const description = clip(p.description, 400); if (description.length < 10) errors.push('falta description');
  const sources = [];
  for (const s of Array.isArray(p.sources) ? p.sources.slice(0, 10) : []) {
    if (!s || typeof s !== 'object' || !Object.hasOwn(SOURCE_TYPES, s.type)) { errors.push('fuente con tipo desconocido'); continue; }
    if (s.type === 'experimento_propio') { errors.push('«experimento_propio» no se carga a mano: lo registra el aprendizaje con un análisis de experimento verificado'); continue; }
    const observed = s.observed_at ? Date.parse(String(s.observed_at)) : NaN;
    if (s.type !== 'razonamiento_del_equipo') { if (!clip(s.ref, 300)) errors.push('una fuente externa necesita ref (enlace o cita)'); if (Number.isNaN(observed) || observed > Date.parse(today) + 86400000) errors.push('una fuente externa necesita observed_at (fecha real, no futura)'); }
    sources.push({ type: s.type, ref: clip(s.ref, 300), observed_at: Number.isNaN(observed) ? null : new Date(observed).toISOString().slice(0, 10), note: clip(s.note, 200) });
  }
  if (p.origin === 'trend_observed' && !sources.some((s) => s.type !== 'razonamiento_del_equipo')) errors.push('una tendencia observada necesita al menos una fuente externa con ref y fecha: sin eso es una hipótesis');
  const ctx = p.context ?? {};
  const context = { platforms: (Array.isArray(ctx.platforms) ? ctx.platforms : []).map((x) => clip(x, 20)).filter(Boolean).slice(0, 5), audience: clip(ctx.audience, 120), category: clip(ctx.category, 80), language: clip(ctx.language || 'es', 10) };
  return { errors, value: { slug: p.slug, mechanism: p.mechanism, origin: p.origin, name, description, sources, context, limits: clip(p.limits, 300) } };
}

export function validateAttention(raw) {
  const empty = emptyAttention(); if (!raw || typeof raw !== 'object') return { data: empty, errors: ['Formato del laboratorio inválido'] };
  const errors = []; const out = { ...empty };
  for (const k of Object.keys(empty)) { if (Array.isArray(raw[k])) out[k] = raw[k]; else if (raw[k] !== undefined) errors.push(`${k} inválido`); }
  for (const k of Object.keys(empty)) if (out[k].length > 2000) errors.push(`${k}: demasiadas entradas`);
  const bad = (k, f) => { const n = out[k].filter((x) => !(x && typeof x === 'object' && f(x))).length; if (n) errors.push(`${k}: ${n} entrada(s) mal formada(s)`); };
  bad('patterns', (x) => typeof x.slug === 'string' && Array.isArray(x.sources) && typeof x.origin === 'string'); bad('references', (x) => typeof x.id === 'string' && Array.isArray(x.fingerprints));
  bad('concepts', (x) => typeof x.id === 'string' && Array.isArray(x.pattern_refs) && Array.isArray(x.history) && x.gates && x.specialist); bad('evaluations', (x) => typeof x.variant_id === 'string');
  bad('critiques', (x) => typeof x.concept_id === 'string' && x.reviewer && x.scores); bad('lessons', (x) => typeof x.experiment === 'string' && typeof x.concept_id === 'string');
  bad('observations', (x) => typeof x.id === 'string' && typeof x.url === 'string' && typeof x.excerpt === 'string'); bad('selections', (x) => typeof x.id === 'string' && Array.isArray(x.chosen)); bad('reviews', (x) => typeof x.id === 'string' && typeof x.variant_id === 'string' && typeof x.sha256 === 'string');
  return { data: out, errors };
}
export const emptyAttention = () => ({ patterns: [], references: [], concepts: [], evaluations: [], critiques: [], lessons: [], observations: [], selections: [], reviews: [] });
