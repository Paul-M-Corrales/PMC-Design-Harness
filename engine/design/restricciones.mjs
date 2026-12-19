// Classified storyboard restrictions (truthfulness rules, Spanish patterns).
export const CLASES = Object.freeze({
  veracidad: 'Veracidad: no se puede afirmar sin respaldo verificable. Se levanta solo con un hecho verificado en la oferta.',
  preferencia_propietario: 'Preferencia del propietario: decisión de marca. Solo el propietario la cambia.',
  heuristica_creativa: 'Heurística creativa: ya se probó y no sirvió. Se retira con evidencia nueva y aprobación del propietario.',
});
const R = (id, clase, re, motivo, extra = {}) => Object.freeze({ id, clase, re, motivo, ...extra });
export const RULES = Object.freeze([
  R('automatico', 'veracidad', /autom[aá]tic/i, 'Promesa de automatismo: solo si la función está verificada', { hecho: 'funcion_verificada' }),
  R('tiempo', 'veracidad', /en \d+ (?:segundos|minutos)/i, 'Promesa de tiempo: solo con medición verificada', { hecho: 'medicion_verificada' }),
  R('ahorro', 'veracidad', /ahorr[aá]/i, 'Promesa de ahorro: solo con cifra verificada', { hecho: 'cifra_verificada' }),
  R('garantia', 'veracidad', /garantizad/i, 'Garantía: no se promete sin respaldo'),
  R('superlativo', 'veracidad', /el mejor|el m[aá]s barato/i, 'Superlativo sin respaldo verificable'),
  R('competencia', 'veracidad', /que (?:otros|la competencia)/i, 'Comparación con terceros: solo con dato verificable y sin denigrar', { hecho: 'dato_verificable' }),
]);
const prohibidas = RULES.filter((r) => r.clase !== 'heuristica_creativa');
export const BANNED = new RegExp(prohibidas.map((r) => r.re.source).join('|'), 'i');
export const EXHAUSTED = RULES.filter((r) => r.clase === 'heuristica_creativa').map((r) => r.re);

export function explain(text, { hechos = {}, retiradas = [] } = {}) {
  const t = String(text ?? ''); const out = [];
  for (const r of RULES) { const m = t.match(r.re); if (!m) continue; const retirada = r.clase === 'heuristica_creativa' && retiradas.includes(r.id); const levantada = r.clase === 'veracidad' && r.hecho && hechos[r.hecho] === true;
    out.push({ id: r.id, clase: r.clase, texto: m[0], motivo: r.motivo, vigente: !(retirada || levantada), puede_cambiar: r.clase === 'heuristica_creativa' ? 'con evidencia nueva y aprobación del propietario' : r.clase === 'veracidad' ? (r.hecho ? `con el hecho verificado «${r.hecho.replace(/_/g, ' ')}»` : 'no se levanta') : 'solo el propietario' }); }
  return out;
}
export const activeExhausted = (retiradas = []) => RULES.filter((r) => r.clase === 'heuristica_creativa' && !retiradas.includes(r.id)).map((r) => r.re);
export const describe = (retiradas = []) => RULES.map((r) => ({ id: r.id, clase: r.clase, patron: r.re.source, motivo: r.motivo, vigente: !(r.clase === 'heuristica_creativa' && retiradas.includes(r.id)) }));
