// Original example characters drawn as SVG by code.
import fs from 'node:fs';
import path from 'node:path';

export const GESTOS = ['quieto', 'senala', 'papel', 'pulgar']; // idle, point, hold a note, thumbs up
export const PERSONAJES = ['lumo', 'pipa'];
export const CARAS = ['feliz', 'duda', 'sorpresa', 'preocupado']; // happy, unsure, surprised, worried

const CAST = { lumo: { body: '#5ec2b7', dark: '#2f7f77', belly: '#e9fbf8', period: 2.8 }, pipa: { body: '#f2a65a', dark: '#b86f2c', belly: '#fff3e3', period: 3.4 } };
const el = (cx, cy, rx, ry, fill, extra = '') => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}"${extra}/>`;
const line = (d, color, width) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

function arms(c, gesture) {
  const arm = (d) => line(d, c.dark, 52);
  if (gesture === 'senala') return arm('M170 520 C110 570 110 640 130 690') + arm('M430 500 C500 500 530 450 545 390');
  if (gesture === 'papel') return arm('M170 520 C140 600 180 640 240 630') + arm('M430 520 C460 600 420 640 360 630') + '<rect x="225" y="555" width="150" height="130" rx="10" fill="#fbf7ec"/>' + line('M250 595 L350 595 M250 625 L330 625 M250 655 L340 655', '#9a9488', 9);
  if (gesture === 'pulgar') return arm('M170 520 C110 570 110 640 130 690') + arm('M430 520 C490 560 500 540 505 500') + line('M505 495 L503 440', c.dark, 28);
  return arm('M170 520 C110 570 110 640 130 690') + arm('M430 520 C490 570 490 640 470 690');
}
function face(c, expression, talking) {
  const big = expression === 'sorpresa' ? 1.25 : 1;
  const eye = (x) => el(x, 300, 38, 42 * big, '#ffffff') + el(x, 306, 18, 22 * big, '#1c2333') + el(x + 7, 296, 6, 6, '#ffffff');
  const brows = { feliz: 'M190 238 Q230 215 270 236 M330 236 Q370 215 410 238', duda: 'M190 240 L270 240 M330 225 L410 205', sorpresa: 'M190 215 Q230 185 270 212 M330 212 Q370 185 410 215', preocupado: 'M190 252 L270 222 M330 222 L410 252' }[expression];
  const closed = { feliz: 'M250 400 Q300 445 350 400', duda: 'M265 415 L345 400', sorpresa: 'M285 405 Q300 385 315 405 Q300 440 285 405', preocupado: 'M255 425 Q300 395 345 425' }[expression];
  const mouth = talking ? el(300, 412, 34, 28, '#5b1f24') : line(closed, '#1c2333', 12);
  return line(brows, '#1c2333', 12) + eye(230) + eye(370) + mouth;
}
export function svgPersonaje(name, gesture = 'quieto', expression = 'feliz', talking = false) {
  const c = CAST[name]; if (!c || !GESTOS.includes(gesture) || !CARAS.includes(expression)) throw new Error(`personaje, gesto o cara desconocidos: ${name} ${gesture} ${expression}`);
  const crest = name === 'lumo' ? line('M300 150 L300 90', c.dark, 16) + el(300, 78, 26, 26, '#ffe066') : '<path d="M230 170 L260 80 L300 150 L340 80 L370 170 Z" fill="' + c.dark + '"/>';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900" viewBox="0 0 600 900">${el(300, 868, 180, 18, '#000000', ' opacity=".25"')}${line('M235 730 L225 850 M365 730 L375 850', c.dark, 60)}${crest}${el(300, 450, 185, 310, c.body)}${el(300, 590, 115, 140, c.belly)}${face(c, expression, talking)}${arms(c, gesture)}</svg>\n`;
}
export function capasPersonaje(name, { x, y, alto = 780, tramos, carpeta, root = process.env.PMCD_ROOT || process.cwd() }) {
  if (!CAST[name] || !tramos?.length) throw new Error('personaje desconocido o sin tramos');
  const r = (n) => Math.round(n * 100) / 100; const ancho = r((alto * 600) / 900); const PASO = 0.14; const hijos = []; const anim = [];
  fs.mkdirSync(path.join(root, carpeta), { recursive: true });
  const capa = (t, desde, hasta, talking) => {
    const file = `${carpeta}/${name}-${t.gesto}-${t.cara}${talking ? '-habla' : ''}.svg`;
    fs.writeFileSync(path.join(root, file), svgPersonaje(name, t.gesto, t.cara, talking));
    hijos.push({ tipo: 'imagen', src: file, ancho, alto, desde: r(desde), hasta: r(hasta) });
  };
  for (const t of tramos) {
    const fin = Math.min(t.t1, t.t0 + (t.habla ?? 0)); let a = t.t0; let open = true;
    while (a < fin - 0.01) { const b = Math.min(fin, a + PASO); capa(t, a, b, open); a = b; open = !open; }
    if (t.t1 - a > 0.01) capa(t, a, t.t1, false);
    anim.push({ t: r(t.t0), y, s: 1, curva: 'lineal' }, { t: r(t.t0 + 0.14), y: y - 26, s: 1.03, curva: 'salida' }, { t: r(t.t0 + 0.38), y, s: 1, curva: 'rebote' });
  }
  return { tipo: 'grupo', x, y, desde: r(tramos[0].t0), hasta: r(tramos.at(-1).t1), vaiven: { x: 0, y: 7, r: 0.6, periodo: CAST[name].period }, anim, hijos };
}
