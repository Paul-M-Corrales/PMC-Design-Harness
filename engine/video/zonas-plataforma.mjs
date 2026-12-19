// Safe zones per platform, from public advertising guides; verify current values before relying on them.
export const W = 1080; export const H = 1920;

export const ZONAS = Object.freeze({
  tiktok_creator: Object.freeze({
    nombre: 'TikTok', top: 240, bottom: 660, left: 120, right: 120, columna: Object.freeze({ desde_y: 840, right: 300 }),
    tipo: 'oficial_de_anuncios', fuente: 'https://ads.tiktok.com/resources/help/article/tiktok-auction-in-feed-ads',
    nota: 'Archivo «In-Feed-Standard Version LTR.zip» (plantilla de 720×1280: 160 arriba, 440 abajo, 80 por lado y columna de 120 hasta 720 px del borde inferior), llevado a 1080×1920. TikTok aclara que la zona cambia con el largo de la descripción.',
  }),
  instagram_professional: Object.freeze({
    nombre: 'Instagram Reels', top: 269, bottom: 672, left: 65, right: 65, columna: null,
    tipo: 'oficial_de_anuncios', fuente: 'https://www.facebook.com/business/ads-guide/update/video/instagram-reels',
    nota: 'Guía de anuncios de Meta: «al menos el 14 % de la parte superior, el 35 % de la inferior y el 6 % de cada lado» libre de texto y logotipos.',
  }),
  facebook_page: Object.freeze({
    nombre: 'Facebook Reels', top: 269, bottom: 672, left: 65, right: 65, columna: null,
    tipo: 'tomada_de_instagram', fuente: 'https://www.facebook.com/business/ads-guide/update/video/instagram-reels',
    nota: 'La página equivalente de Facebook Reels no está disponible (404): se aplica la cifra que Meta publica para Instagram Reels. No está confirmada para Facebook.',
  }),
  youtube_channel: Object.freeze({
    nombre: 'YouTube Shorts', top: 288, bottom: 672, left: 48, right: 192, columna: null,
    tipo: 'oficial_de_anuncios', fuente: 'https://support.google.com/google-ads/answer/9128498',
    nota: 'Imagen «Safe zones for vertical video ads on YouTube» (1080×1920) de la ayuda de Google Ads.',
  }),
});

const mayor = (k) => Math.max(...Object.values(ZONAS).map((z) => z[k]));
export const COMUN = Object.freeze({
  nombre: 'las cuatro redes', top: mayor('top'), bottom: mayor('bottom'), left: mayor('left'), right: mayor('right'), columna: ZONAS.tiktok_creator.columna, tipo: 'combinada',
});
export const ZONA_COMUN = 'todas';

export const RECORTE_POST = Object.freeze({ ancho: 1080, alto: 1350, y: 285 });
const IMAGEN = Object.freeze({
  imagen_post: Object.freeze({ nombre: 'publicación 4:5', top: 345, bottom: 345, left: 60, right: 60, columna: null, tipo: 'propia' }),
  imagen_historia: Object.freeze({ nombre: 'historia 9:16', top: 270, bottom: 340, left: 60, right: 60, columna: null, tipo: 'propia' }),
});
export const zonaDe = (red) => (red == null ? null : red === ZONA_COMUN ? COMUN : ZONAS[red] ?? IMAGEN[red] ?? null);

const DERIVA = 1.05;
const haciaCentro = (v, centro) => Math.round(centro + (v - centro) / DERIVA);

export function caja(z) {
  const x0 = haciaCentro(z.left, W / 2); const x1 = haciaCentro(W - z.right, W / 2); const y0 = haciaCentro(z.top, H / 2); const y1 = haciaCentro(H - z.bottom, H / 2);
  return { x0, x1, y0, y1, ancho: x1 - x0, columnaY: z.columna ? haciaCentro(z.columna.desde_y, H / 2) : y1, columnaX1: z.columna ? haciaCentro(W - z.columna.right, W / 2) : x1 };
}

export function pisa(z, r, tolerancia = 6) {
  const out = []; const x1 = r.x + r.w; const y1 = r.y + r.h;
  if (r.y < z.top - tolerancia) out.push('la franja de arriba');
  if (y1 > H - z.bottom + tolerancia) out.push('la descripción de abajo');
  if (r.x < z.left - tolerancia) out.push('el borde izquierdo');
  if (x1 > W - z.right + tolerancia) out.push('el borde derecho');
  else if (z.columna && y1 > z.columna.desde_y + tolerancia && x1 > W - z.columna.right + tolerancia) out.push('la columna de botones');
  return out;
}

export function interferencias(zona, muestras, { minimo = 3 } = {}) {
  const vistos = new Map();
  for (const m of muestras) for (const e of m.elementos) {
    const lados = pisa(zona, e); if (!lados.length) continue;
    const k = `${e.tipo}|${e.texto}`; const v = vistos.get(k) ?? { tipo: e.tipo, texto: e.texto, lados: new Set(), instantes: new Set(), desde: m.t, hasta: m.t, caja: { x: e.x, y: e.y, w: e.w, h: e.h } };
    lados.forEach((l) => v.lados.add(l)); v.instantes.add(m.t); v.hasta = m.t; vistos.set(k, v);
  }
  return [...vistos.values()].filter((v) => v.instantes.size >= minimo).map(({ instantes: _i, lados, ...v }) => ({ ...v, lados: [...lados] }));
}

export const describir = (zona, h) => `${h.tipo} «${String(h.texto).slice(0, 50)}» (${h.desde.toFixed(1)}–${h.hasta.toFixed(1)} s, x ${Math.round(h.caja.x)}–${Math.round(h.caja.x + h.caja.w)}, y ${Math.round(h.caja.y)}–${Math.round(h.caja.y + h.caja.h)}) lo tapa ${h.lados.join(' y ')} de ${zona.nombre}`;
