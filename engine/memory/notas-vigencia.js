// Expiry of notes: hypotheses lapse on their own.
const DIA = 86400_000;
export const DIAS_ERROR_DEBIL = 14; export const DIAS_ERROR_MAXIMO = 30;
export function notaVigente(n, desde, ahora = Date.now()) {
  if (n?.clase !== 'error_a_evitar') return true;
  const t = Date.parse(desde); if (!Number.isFinite(t)) return false; // sin fecha no se puede saber si venció: no queda como prohibición
  return ahora - t <= (n.evidencia === 'fuerte' || n.evidencia === 'media' ? DIAS_ERROR_MAXIMO : DIAS_ERROR_DEBIL) * DIA;
}
