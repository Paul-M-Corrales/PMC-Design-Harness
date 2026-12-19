// Scene format pmcd.scene/1: validation, drawing and production. See docs/scene-format.md.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { checkAdCopy } from '../design/claims.mjs';
import { renderVideo } from './engine.mjs';
import { mezclarConContraste } from './sound.mjs';
import { excepcionVigente } from './sonido-original.mjs';
import { PERSONAJES, GESTOS, CARAS, capasPersonaje } from './personajes.mjs';

const esExp = (id) => /^exp-[a-z]+-[0-9]+$/.test(String(id));

const ROOT = path.resolve(process.env.PMCD_ROOT || process.cwd());
export const W = 1080; export const H = 1920; export const FPS = 30;
const MAX_OBJETOS = 400; const MAX_HONDO = 4; const MAX_CLAVES = 40;
const HEX = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;
const SLUG = /^[a-z0-9][a-z0-9-]{1,50}$/;
const TRAZO = /^[MmLlHhVvCcSsQqTtAaZz0-9 ,.-]{3,3000}$/;
const CURVAS = ['lineal', 'suave', 'salida', 'rebote'];
const TIPOS = ['grupo', 'rect', 'elipse', 'trazo', 'texto', 'imagen', 'luz', 'particulas', 'panel3d'];
const MEZCLAS = ['normal', 'screen', 'multiply', 'overlay', 'soft-light', 'color-dodge', 'lighten'];
const MODOS = ['explosion', 'flotar', 'lluvia'];
export const FUENTES = ['geist', 'anton', 'bebas', 'playfair', 'grotesk', 'archivo'];
const PANTALLA = /^brands\/[a-z0-9_-]+\/design\/capturas[A-Za-z0-9._-]*\//;
const rotuloDeEjemplo = /datos de ejemplo/i;

class Mala extends Error {}
const mal = (donde, que) => { throw new Mala(`${donde}: ${que}`); };
const num = (v, a, b, donde, defecto) => { if (v === undefined && defecto !== undefined) return defecto; if (typeof v !== 'number' || !Number.isFinite(v) || v < a || v > b) mal(donde, `número entre ${a} y ${b}`); return v; };
const color = (v, donde, defecto = null) => { if (v === undefined) return defecto; if (!HEX.test(String(v))) mal(donde, 'color #rrggbb o #rrggbbaa'); return v; };
const solo = (o, claves, donde) => { if (!o || typeof o !== 'object' || Array.isArray(o)) mal(donde, 'objeto'); for (const k of Object.keys(o)) if (!claves.includes(k)) mal(donde, `campo no admitido «${String(k).slice(0, 30)}»`); };
const lista = (v, max, donde) => { if (v === undefined) return []; if (!Array.isArray(v) || v.length > max) mal(donde, `lista de hasta ${max}`); return v; };

const COMUNES = ['tipo', 'x', 'y', 'escala', 'giro', 'opacidad', 'desde', 'hasta', 'fijo', 'anim', 'vaiven', 'estirar', 'protegido', 'desenfoque', 'sombra', 'mezcla', 'revelado'];
const PINTURA = ['relleno', 'borde', 'grosor', 'brillo', 'degradado'];
const PROPIOS = { grupo: ['hijos'], rect: [...PINTURA, 'ancho', 'alto', 'radio'], elipse: [...PINTURA, 'rx', 'ry'], trazo: [...PINTURA, 'd'], texto: ['texto', 'tamano', 'peso', 'relleno', 'alineacion', 'fuente', 'interletrado', 'contorno', 'extrusion', 'degradado'], imagen: ['src', 'ancho', 'alto', 'radio', 'recorte'],
  luz: ['r', 'color'], particulas: ['n', 'semilla', 'forma', 'tam', 'colores', 'modo', 'velocidad', 'area', 'gravedad', 'vida', 'brillo'], panel3d: ['src', 'ancho', 'alto', 'radio', 'recorte', 'relleno', 'degradado', 'borde', 'grosor', 'perspectiva', 'reflejo', 'rx', 'ry'] };

export function tamanoImagen(abs) {
  try {
    const b = fs.readFileSync(abs); if (b.toString('ascii', 12, 16) === 'IHDR') return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
    if (b[0] !== 0xff || b[1] !== 0xd8) return null;
    for (let o = 2; o + 9 < b.length;) { if (b[o] !== 0xff) return null; const m = b[o + 1]; if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { w: b.readUInt16BE(o + 7), h: b.readUInt16BE(o + 5) }; o += 2 + b.readUInt16BE(o + 2); }
    return null;
  } catch { return null; }
}
let REGISTRO = null;
export const usarRegistroDeImagenes = (r) => { REGISTRO = r ?? null; };
export function tamanoPng(rel) {
  if (REGISTRO) { const e = REGISTRO[rel]; return e?.w ? { w: e.w, h: e.h } : null; }
  return tamanoImagen(path.join(ROOT, rel));
}
const BANCO = /^brands\/[a-z0-9_-]+\/design\/banco\//;
export function fotosConLicencia(brand, raiz = ROOT) {
  let l = []; try { l = JSON.parse(fs.readFileSync(path.join(raiz, 'brands', brand, 'design', 'recursos-banco.json'), 'utf8')).assets ?? []; } catch { return []; }
  return l.filter((a) => BANCO.test(a.file ?? '') && /\.(png|jpe?g)$/i.test(a.file) && a.license && a.people_identifiable === false && a.brands_visible === false && (() => { try { return crypto.createHash('sha256').update(fs.readFileSync(path.join(raiz, a.file))).digest('hex') === a.sha256; } catch { return false; } })());
}

function imagenValida(src, brand, donde) {
  if (typeof src !== 'string' || src.includes('..') || src.includes('\\') || !new RegExp(`^brands/${brand}/(assets|design/logo|design/banco|design/capturas[A-Za-z0-9._-]*)/[A-Za-z0-9._/-]+\\.(png|jpg|jpeg|svg)$`, 'i').test(src)) mal(donde, 'imagen fuera de las carpetas de la marca');
  if (REGISTRO ? !Object.hasOwn(REGISTRO, src) : !fs.existsSync(path.join(ROOT, src))) mal(donde, `no existe ${src}`);
  if (!REGISTRO && BANCO.test(src) && !fotosConLicencia(brand).some((a) => a.file === src)) mal(donde, 'esa foto no está en recursos-banco.json con licencia y la misma huella'); // el registro del Worker ya trae solo las que la tienen
  return src;
}

export function validarEscena(entrada, { copy = checkAdCopy } = {}) {
  try {
    solo(entrada, ['format', 'brand', 'id', 'seconds', 'fondo', 'objetos', 'camara', 'cortes', 'sonido', 'experimento', 'grano', 'vineta', 'imagen', 'lienzo'], 'escena');
    const fija = entrada.imagen === true; if (entrada.imagen != null && !fija) mal('imagen', 'solo true (o ausente)');
    if (fija && entrada.sonido != null) mal('sonido', 'una imagen no lleva sonido');
    if (entrada.experimento != null && entrada.experimento !== true) mal('experimento', 'solo true (o ausente)');
    if (entrada.format !== 'pmcd.scene/1') mal('format', 'debe ser pmcd.scene/1');
    if (!/^[a-z0-9_-]{1,40}$/.test(entrada.brand ?? '')) mal('brand', 'marca inválida');
    if (!SLUG.test(entrada.id ?? '')) mal('id', 'letras minúsculas, números y guiones');
    const seconds = num(entrada.seconds, 8, 40, 'seconds');
    const fondo = lista(entrada.fondo, 2, 'fondo').map((c, i) => color(c, `fondo[${i}]`)); if (fondo.length !== 2) mal('fondo', 'dos colores (arriba y abajo)');
    if (entrada.lienzo !== undefined) solo(entrada.lienzo, ['ancho', 'alto'], 'lienzo');
    const lienzo = entrada.lienzo === undefined ? null : { ancho: num(entrada.lienzo.ancho, 360, 3840, 'lienzo.ancho'), alto: num(entrada.lienzo.alto, 360, 3840, 'lienzo.alto') };
    if (lienzo && (lienzo.ancho % 2 || lienzo.alto % 2)) mal('lienzo', 'ancho y alto pares (H.264)');
    const grano = num(entrada.grano, 0, 0.4, 'grano', 0); const vineta = num(entrada.vineta, 0, 1, 'vineta', 0);
    const textos = []; const imagenes = []; let n = 0;
    const degradado = (d, donde) => {
      solo(d, ['tipo', 'colores', 'angulo'], donde); if (!['lineal', 'radial'].includes(d.tipo)) mal(`${donde}.tipo`, 'lineal | radial');
      const cs = lista(d.colores, 4, `${donde}.colores`).map((c, i) => color(c, `${donde}.colores[${i}]`)); if (cs.length < 2) mal(`${donde}.colores`, 'de 2 a 4 colores');
      return { tipo: d.tipo, colores: cs, angulo: num(d.angulo, -360, 360, `${donde}.angulo`, 90) };
    };
    const objeto = (o, donde, hondo) => {
      if (o?.tipo === 'personaje') {
        solo(o, ['tipo', 'nombre', 'x', 'y', 'alto', 'tramos'], donde);
        const tramos = lista(o.tramos, 12, `${donde}.tramos`).map((t, i) => { const d = `${donde}.tramos[${i}]`; solo(t, ['t0', 't1', 'gesto', 'cara', 'habla'], d);
          const t0 = num(t.t0, 0, seconds, `${d}.t0`); const t1 = num(t.t1, 0, seconds, `${d}.t1`); if (t1 <= t0) mal(d, 'termina antes de empezar');
          if (!GESTOS.includes(t.gesto)) mal(`${d}.gesto`, GESTOS.join(' | ')); if (!CARAS.includes(t.cara)) mal(`${d}.cara`, CARAS.join(' | '));
          return { t0, t1, gesto: t.gesto, cara: t.cara, habla: num(t.habla, 0, 8, `${d}.habla`, 0) }; });
        if (!PERSONAJES.includes(o.nombre)) mal(`${donde}.nombre`, PERSONAJES.join(' | ')); if (!tramos.length) mal(`${donde}.tramos`, 'al menos uno');
        o = capasPersonaje(o.nombre, { carpeta: `brands/${entrada.brand}/assets/characters`, x: num(o.x, -3000, 3000, `${donde}.x`), y: num(o.y, -3000, 4000, `${donde}.y`), alto: num(o.alto, 200, 1600, `${donde}.alto`, 700), tramos });
      }
      if (++n > MAX_OBJETOS) mal(donde, `más de ${MAX_OBJETOS} objetos`);
      if (!TIPOS.includes(o?.tipo)) mal(donde, `tipo: ${TIPOS.join(' | ')}`);
      solo(o, [...COMUNES, ...PROPIOS[o.tipo]], donde);
      const r = { tipo: o.tipo, x: num(o.x, -3000, 3000, `${donde}.x`, 0), y: num(o.y, -3000, 4000, `${donde}.y`, 0), s: num(o.escala, 0, 20, `${donde}.escala`, 1), r: num(o.giro, -3600, 3600, `${donde}.giro`, 0), o: num(o.opacidad, 0, 1, `${donde}.opacidad`, 1), desde: num(o.desde, 0, seconds, `${donde}.desde`, 0), hasta: num(o.hasta, 0, seconds + 1, `${donde}.hasta`, seconds + 1), fijo: o.fijo === true };
      if (r.hasta <= r.desde) mal(donde, 'termina antes de empezar');
      r.desenfoque = num(o.desenfoque, 0, 80, `${donde}.desenfoque`, 0);
      if (o.sombra !== undefined && o.tipo !== 'texto') { solo(o.sombra, ['dx', 'dy', 'blur', 'color'], `${donde}.sombra`); r.sombra = { dx: num(o.sombra.dx, -200, 200, `${donde}.sombra.dx`, 0), dy: num(o.sombra.dy, -200, 200, `${donde}.sombra.dy`, 20), blur: num(o.sombra.blur, 0, 150, `${donde}.sombra.blur`, 30), color: color(o.sombra.color, `${donde}.sombra.color`, '#000000aa') }; }
      if (o.mezcla !== undefined) { if (!MEZCLAS.includes(o.mezcla)) mal(`${donde}.mezcla`, MEZCLAS.join(' | ')); r.mezcla = o.mezcla; }
      if (o.revelado !== undefined) { solo(o.revelado, ['dir'], `${donde}.revelado`); if (!['izquierda', 'derecha', 'arriba', 'abajo'].includes(o.revelado.dir)) mal(`${donde}.revelado.dir`, 'izquierda | derecha | arriba | abajo'); r.revelado = { dir: o.revelado.dir }; }
      if (o.estirar !== undefined) solo(o.estirar, ['x', 'y'], `${donde}.estirar`);
      r.sx = num(o.estirar?.x, 0.05, 20, `${donde}.estirar.x`, 1); r.sy = num(o.estirar?.y, 0.05, 20, `${donde}.estirar.y`, 1);
      if (o.protegido !== undefined) { if (!['accion', 'marca'].includes(o.protegido)) mal(`${donde}.protegido`, 'accion | marca'); r.protegido = o.protegido; }
      r.anim = lista(o.anim, MAX_CLAVES, `${donde}.anim`).map((k, i) => {
        const d = `${donde}.anim[${i}]`; solo(k, ['t', 'x', 'y', 's', 'sx', 'sy', 'r', 'o', 'b', 'rv', 'ls', 'rx', 'ry', 'curva'], d);
        const z = { t: num(k.t, 0, seconds, `${d}.t`), curva: k.curva === undefined ? 'salida' : CURVAS.includes(k.curva) ? k.curva : mal(d, `curva: ${CURVAS.join(' | ')}`) };
        for (const [p, a, b] of [['x', -3000, 3000], ['y', -3000, 4000], ['s', 0, 20], ['sx', 0.05, 20], ['sy', 0.05, 20], ['r', -3600, 3600], ['o', 0, 1], ['b', 0, 80], ['rv', 0, 1], ['ls', -0.2, 2], ['rx', -85, 85], ['ry', -85, 85]]) if (k[p] !== undefined) z[p] = num(k[p], a, b, `${d}.${p}`);
        return z;
      }).sort((a, b) => a.t - b.t);
      if (o.vaiven !== undefined) { solo(o.vaiven, ['x', 'y', 'r', 'periodo'], `${donde}.vaiven`); r.vaiven = { x: num(o.vaiven.x, -300, 300, `${donde}.vaiven.x`, 0), y: num(o.vaiven.y, -300, 300, `${donde}.vaiven.y`, 0), r: num(o.vaiven.r, -45, 45, `${donde}.vaiven.r`, 0), periodo: num(o.vaiven.periodo, 0.2, 20, `${donde}.vaiven.periodo`) }; }
      if (PROPIOS[o.tipo].includes('borde')) { r.relleno = color(o.relleno, `${donde}.relleno`); r.borde = color(o.borde, `${donde}.borde`); r.grosor = num(o.grosor, 0, 200, `${donde}.grosor`, r.borde ? 6 : 0); r.brillo = num(o.brillo, 0, 80, `${donde}.brillo`, 0); if (o.degradado !== undefined) r.degradado = degradado(o.degradado, `${donde}.degradado`); }
      if (o.tipo === 'grupo') { if (hondo >= MAX_HONDO) mal(donde, 'demasiados grupos anidados'); r.hijos = lista(o.hijos, MAX_OBJETOS, `${donde}.hijos`).map((h, i) => objeto(h, `${donde}.hijos[${i}]`, hondo + 1)); }
      if (o.tipo === 'rect') Object.assign(r, { ancho: num(o.ancho, 1, 4000, `${donde}.ancho`), alto: num(o.alto, 1, 5000, `${donde}.alto`), radio: num(o.radio, 0, 2000, `${donde}.radio`, 0) });
      if (o.tipo === 'elipse') Object.assign(r, { rx: num(o.rx, 1, 3000, `${donde}.rx`), ry: num(o.ry, 1, 3000, `${donde}.ry`) });
      if (o.tipo === 'trazo') { if (!TRAZO.test(String(o.d ?? ''))) mal(`${donde}.d`, 'trazo SVG solo con comandos y números'); r.d = o.d; }
      if (o.tipo === 'texto') {
        if (typeof o.texto !== 'string' || !o.texto.trim() || o.texto.length > 160 || /[\u0000-\u0009\u000b-\u001f‪-‮⁦-⁩]/.test(o.texto)) mal(`${donde}.texto`, 'texto de 1 a 160 caracteres');
        Object.assign(r, { texto: o.texto, tamano: num(o.tamano, 30, 220, `${donde}.tamano (30 como mínimo: se lee en un celular)`), peso: [400, 600, 800].includes(o.peso) ? o.peso : 800, relleno: color(o.relleno, `${donde}.relleno`, '#ffffff'), alineacion: ['izquierda', 'centro', 'derecha'].includes(o.alineacion) ? o.alineacion : 'centro', sombra: o.sombra === true || (o.sombra && typeof o.sombra === 'object' ? (solo(o.sombra, ['dx', 'dy', 'blur', 'color'], `${donde}.sombra`), { dx: num(o.sombra.dx, -200, 200, `${donde}.sombra.dx`, 0), dy: num(o.sombra.dy, -200, 200, `${donde}.sombra.dy`, 8), blur: num(o.sombra.blur, 0, 150, `${donde}.sombra.blur`, 16), color: color(o.sombra.color, `${donde}.sombra.color`, '#000000cc') }) : false),
          fuente: o.fuente === undefined ? 'geist' : FUENTES.includes(o.fuente) ? o.fuente : mal(`${donde}.fuente`, FUENTES.join(' | ')), interletrado: num(o.interletrado, -0.2, 2, `${donde}.interletrado`, -0.02) });
        if (o.contorno !== undefined) { solo(o.contorno, ['color', 'grosor'], `${donde}.contorno`); r.contorno = { color: color(o.contorno.color, `${donde}.contorno.color`, '#ffffff'), grosor: num(o.contorno.grosor, 1, 30, `${donde}.contorno.grosor`, 3) }; }
        if (o.extrusion !== undefined) { solo(o.extrusion, ['profundidad', 'color', 'dx', 'dy'], `${donde}.extrusion`); r.extrusion = { profundidad: num(o.extrusion.profundidad, 1, 60, `${donde}.extrusion.profundidad`, 12), color: color(o.extrusion.color, `${donde}.extrusion.color`, '#000000'), dx: num(o.extrusion.dx, -3, 3, `${donde}.extrusion.dx`, 0.6), dy: num(o.extrusion.dy, -3, 3, `${donde}.extrusion.dy`, 1) }; }
        if (o.degradado !== undefined) r.degradado = degradado(o.degradado, `${donde}.degradado`);
        textos.push(o.texto.replace(/\n/g, ' '));
      }
      if (o.tipo === 'imagen') { Object.assign(r, { src: imagenValida(o.src, entrada.brand, `${donde}.src`), ancho: num(o.ancho, 1, 4000, `${donde}.ancho`), alto: num(o.alto, 1, 6000, `${donde}.alto`), radio: num(o.radio, 0, 400, `${donde}.radio`, 0) }); imagenes.push(r.src);
        const t = tamanoPng(r.src);
        if (o.recorte !== undefined) {
          if (!t) mal(`${donde}.recorte`, 'solo se recorta un PNG o un JPG'); solo(o.recorte, ['x', 'y', 'w', 'h'], `${donde}.recorte`);
          const c = { x: num(o.recorte.x, 0, t.w - 1, `${donde}.recorte.x`), y: num(o.recorte.y, 0, t.h - 1, `${donde}.recorte.y`), w: num(o.recorte.w, 1, t.w, `${donde}.recorte.w`), h: num(o.recorte.h, 1, t.h, `${donde}.recorte.h`) };
          if (c.x + c.w > t.w || c.y + c.h > t.h) mal(`${donde}.recorte`, `se sale de la captura (${t.w}×${t.h})`); r.recorte = c;
        }
        if (t) { const k = r.recorte ?? (() => { const e = Math.max(r.ancho / t.w, r.alto / t.h); return { x: (t.w - r.ancho / e) / 2, y: (t.h - r.alto / e) / 2, w: r.ancho / e, h: r.alto / e }; })(); Object.assign(r, { nw: t.w, nh: t.h, ver: k }); }
      }
      if (o.tipo === 'luz') Object.assign(r, { r2: num(o.r, 20, 3000, `${donde}.r`), color: color(o.color, `${donde}.color`, '#ffffff') });
      if (o.tipo === 'particulas') {
        const cs = lista(o.colores, 4, `${donde}.colores`).map((c, i) => color(c, `${donde}.colores[${i}]`)); const tam = lista(o.tam, 2, `${donde}.tam`).map((v, i) => num(v, 1, 300, `${donde}.tam[${i}]`));
        if (o.area !== undefined) solo(o.area, ['ancho', 'alto'], `${donde}.area`);
        Object.assign(r, { n: num(o.n, 1, 150, `${donde}.n`), semilla: num(o.semilla, 1, 99999, `${donde}.semilla`, 1), forma: ['elipse', 'rect'].includes(o.forma) ? o.forma : 'elipse', tam: tam.length === 2 ? tam : [6, 18], colores: cs.length ? cs : ['#ffffff'], modo: o.modo === undefined ? 'flotar' : MODOS.includes(o.modo) ? o.modo : mal(`${donde}.modo`, MODOS.join(' | ')), velocidad: num(o.velocidad, 0, 3000, `${donde}.velocidad`, 300), gravedad: num(o.gravedad, -3000, 3000, `${donde}.gravedad`, 0), vida: num(o.vida, 0.2, 20, `${donde}.vida`, 3), brillo: num(o.brillo, 0, 60, `${donde}.brillo`, 0), area: { ancho: num(o.area?.ancho, 10, 4000, `${donde}.area.ancho`, 1080), alto: num(o.area?.alto, 10, 5000, `${donde}.area.alto`, 1920) } });
      }
      if (o.tipo === 'panel3d') {
        Object.assign(r, { ancho: num(o.ancho, 20, 4000, `${donde}.ancho`), alto: num(o.alto, 20, 5000, `${donde}.alto`), radio: num(o.radio, 0, 400, `${donde}.radio`, 24), relleno: color(o.relleno, `${donde}.relleno`, '#111111'), borde: color(o.borde, `${donde}.borde`), grosor: num(o.grosor, 0, 40, `${donde}.grosor`, 0), perspectiva: num(o.perspectiva, 400, 6000, `${donde}.perspectiva`, 1400), reflejo: o.reflejo === true });
        if (o.degradado !== undefined) r.degradado = degradado(o.degradado, `${donde}.degradado`);
        if (o.src !== undefined) {
          r.src = imagenValida(o.src, entrada.brand, `${donde}.src`); imagenes.push(r.src); const t = tamanoPng(r.src);
          if (o.recorte !== undefined) { if (!t) mal(`${donde}.recorte`, 'solo se recorta un PNG o un JPG'); solo(o.recorte, ['x', 'y', 'w', 'h'], `${donde}.recorte`); const c = { x: num(o.recorte.x, 0, t.w - 1, `${donde}.recorte.x`), y: num(o.recorte.y, 0, t.h - 1, `${donde}.recorte.y`), w: num(o.recorte.w, 1, t.w, `${donde}.recorte.w`), h: num(o.recorte.h, 1, t.h, `${donde}.recorte.h`) }; if (c.x + c.w > t.w || c.y + c.h > t.h) mal(`${donde}.recorte`, 'se sale de la imagen'); r.recorte = c; }
          if (t) { const k = r.recorte ?? (() => { const e = Math.max(r.ancho / t.w, r.alto / t.h); return { x: (t.w - r.ancho / e) / 2, y: (t.h - r.alto / e) / 2, w: r.ancho / e, h: r.alto / e }; })(); Object.assign(r, { nw: t.w, nh: t.h, ver: k }); }
        }
        r.rx = num(o.rx, -85, 85, `${donde}.rx`, 0); r.ry = num(o.ry, -85, 85, `${donde}.ry`, 0);
      }
      return r;
    };
    const objetos = lista(entrada.objetos, MAX_OBJETOS, 'objetos').map((o, i) => objeto(o, `objetos[${i}]`, 0));
    if (!objetos.length) mal('objetos', 'al menos uno');
    const camara = lista(entrada.camara, MAX_CLAVES, 'camara').map((k, i) => { const d = `camara[${i}]`; solo(k, ['t', 'x', 'y', 'z', 'r'], d); return { r: num(k.r, -45, 45, `${d}.r`, 0), t: num(k.t, 0, seconds, `${d}.t`), x: num(k.x, -2000, 3000, `${d}.x`), y: num(k.y, -2000, 4000, `${d}.y`), z: num(k.z, 0.3, 6, `${d}.z`) }; }).sort((a, b) => a.t - b.t);
    const cortes = lista(entrada.cortes, 20, 'cortes').map((t, i) => num(t, 0, seconds, `cortes[${i}]`));
    const s = fija ? { musica: null, ambiente: [], efectos: [] } : entrada.sonido; solo(s, ['musica', 'ambiente', 'efectos'], 'sonido'); if (!fija) solo(s.musica, ['id', 'desde', 'volumen'], 'sonido.musica');
    const id = (v, d) => (/^[A-Za-z0-9_-]{3,60}$/.test(String(v)) ? v : mal(d, 'id del banco de sonido'));
    const sonido = {
      musica: fija ? null : { id: id(s.musica.id, 'sonido.musica.id'), desde: num(s.musica.desde, 0, 600, 'sonido.musica.desde', 0), volumen: num(s.musica.volumen, 0, 1, 'sonido.musica.volumen', 0.55) },
      ambiente: lista(s.ambiente, 6, 'sonido.ambiente').map((a, i) => { const d = `sonido.ambiente[${i}]`; solo(a, ['id', 't0', 't1', 'volumen'], d); return { id: id(a.id, `${d}.id`), t0: num(a.t0, 0, seconds, `${d}.t0`), t1: num(a.t1, 0, seconds, `${d}.t1`), volumen: num(a.volumen, 0, 1, `${d}.volumen`, 0.7) }; }),
      efectos: lista(s.efectos, 60, 'sonido.efectos').map((a, i) => { const d = `sonido.efectos[${i}]`; solo(a, ['id', 't', 'volumen', 'rol'], d); return { id: id(a.id, `${d}.id`), t: num(a.t, 0, seconds, `${d}.t`), volumen: num(a.volumen, 0, 1, `${d}.volumen`, 0.6), rol: /^[a-z]{3,20}$/.test(a.rol ?? '') ? a.rol : 'corte' }; }),
    };
    for (const t of [...textos, textos.join(' ')]) { const v = copy(entrada.brand, t); if (v && v.ok === false) mal('texto', `afirmación no verificada (${v.blocked.map((b) => b.rule).join(', ')})`); }
    if (imagenes.some((i) => PANTALLA.test(i)) && !textos.some((t) => rotuloDeEjemplo.test(t))) mal('texto', 'hay una captura de la aplicación: falta el rótulo «datos de ejemplo»');
    const usados = [sonido.musica?.id, ...sonido.ambiente.map((a) => a.id), ...sonido.efectos.map((a) => a.id)];
    if (usados.some(esExp) && entrada.experimento !== true) mal('sonido', 'un sonido original generado por código solo se usa en una escena declarada experimento:true');
    return { ok: true, textos, escena: { ...(lienzo ? { lienzo } : {}), ...(fija ? { imagen: true } : {}), format: entrada.format, brand: entrada.brand, id: entrada.id, seconds, fondo, grano, vineta, objetos, camara, cortes, sonido, ...(entrada.experimento === true ? { experimento: true } : {}) } };
  } catch (e) { if (e instanceof Mala) return { ok: false, motivo: e.message }; return { ok: false, motivo: 'escena ilegible' }; }
}

const DIBUJO = `
(function(){
const D=JSON.parse(document.getElementById('datos').textContent), NS='http://www.w3.org/2000/svg', XH='http://www.w3.org/1999/xhtml';
const el=(n,a)=>{const e=document.createElementNS(NS,n);for(const k in a)if(a[k]!==null&&a[k]!==undefined)e.setAttribute(k,a[k]);return e;};
const mundo=document.getElementById('mundo'), fijo=document.getElementById('fijo'), defs=document.getElementById('defs'), vivos=[]; let id=0;
const g=document.getElementById('g0'), g1=document.getElementById('g1'); g.setAttribute('stop-color',D.fondo[0]); g1.setAttribute('stop-color',D.fondo[1]);
const FW={geist:null,anton:400,bebas:400,playfair:800,grotesk:700,archivo:400};
const hexa=(c)=>c.length===9?c.slice(0,7):c;
function degr(d){const n='gr'+(++id);const a=d.angulo*Math.PI/180;const e=d.tipo==='radial'?el('radialGradient',{id:n,cx:.5,cy:.5,r:.5}):el('linearGradient',{id:n,x1:.5-.5*Math.cos(a),y1:.5-.5*Math.sin(a),x2:.5+.5*Math.cos(a),y2:.5+.5*Math.sin(a)});
 d.colores.forEach((c,i)=>e.appendChild(el('stop',{offset:i/(d.colores.length-1),'stop-color':hexa(c),'stop-opacity':c.length===9?parseInt(c.slice(7),16)/255:1})));defs.appendChild(e);return 'url(#'+n+')';}
function relleno(o){return o.degradado?degr(o.degradado):(o.relleno||'none');}
function pintura(o){return {fill:relleno(o),stroke:o.borde,'stroke-width':o.borde?o.grosor:null,'stroke-linecap':'round','stroke-linejoin':'round',style:o.brillo?'filter:drop-shadow(0 0 '+o.brillo+'px '+(o.relleno||o.borde||'#ffffff')+')':null};}
function rng(s){let a=s>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
function armar(o,padre){
 const caja=el('g',{'data-protegido':o.protegido||null}); padre.appendChild(caja); const v={o:o,caja:caja,fx:[],ts:[]}; vivos.push(v);
 o.b=o.desenfoque; if(o.rv===undefined)o.rv=1; if(o.tipo==='texto')o.ls=o.interletrado;
 if(o.sombra&&o.tipo!=='texto')v.fx.push('drop-shadow('+o.sombra.dx+'px '+o.sombra.dy+'px '+o.sombra.blur+'px '+o.sombra.color+')');
 if(o.mezcla||o.tipo==='luz')caja.style.mixBlendMode=o.mezcla||'screen';
 if(o.revelado){const n='cv'+(++id);const cp=el('clipPath',{id:n,clipPathUnits:'objectBoundingBox'});v.cv=el('rect',{x:0,y:0,width:1,height:1});cp.appendChild(v.cv);defs.appendChild(cp);caja.setAttribute('clip-path','url(#'+n+')');}
 if(o.tipo==='grupo')o.hijos.forEach(h=>armar(h,caja));
 else if(o.tipo==='rect')caja.appendChild(el('rect',Object.assign({x:-o.ancho/2,y:-o.alto/2,width:o.ancho,height:o.alto,rx:o.radio},pintura(o))));
 else if(o.tipo==='elipse')caja.appendChild(el('ellipse',Object.assign({cx:0,cy:0,rx:o.rx,ry:o.ry},pintura(o))));
 else if(o.tipo==='trazo')caja.appendChild(el('path',Object.assign({d:o.d},pintura(o))));
 else if(o.tipo==='texto'){
  const fam=o.fuente==='geist'?'G':'F_'+o.fuente, fw=FW[o.fuente]||o.peso, fill=o.degradado?degr(o.degradado):o.relleno;
  const mk=(f,extra)=>{const t=el('text',Object.assign({fill:f,'font-size':o.tamano,'font-weight':fw,'font-family':fam+', Arial','text-anchor':o.alineacion==='izquierda'?'start':o.alineacion==='derecha'?'end':'middle'},extra||{}));
   o.texto.split('\\n').forEach((l,i)=>{const s=el('tspan',{x:0,dy:i?o.tamano*1.12:0});s.textContent=l;t.appendChild(s);});v.ts.push(t);return t;};
  if(o.extrusion){const e=o.extrusion;for(let i=e.profundidad;i>=1;i--){const c=mk(e.color,{transform:'translate('+(e.dx*i)+' '+(e.dy*i)+')','data-ext':'1'});caja.appendChild(c);}}
  const t=mk(fill);if(o.contorno){t.setAttribute('stroke',o.contorno.color);t.setAttribute('stroke-width',o.contorno.grosor);t.setAttribute('paint-order','stroke');t.setAttribute('stroke-linejoin','round');}
  if(o.sombra){const s=o.sombra===true?{dx:0,dy:6,blur:14,color:'rgba(0,0,0,.8)'}:o.sombra;v.fx.push('drop-shadow('+s.dx+'px '+s.dy+'px '+s.blur+'px '+s.color+')');}
  caja.appendChild(t);}
 else if(o.tipo==='imagen'){const c='r'+(++id), cp=el('clipPath',{id:c});cp.appendChild(el('rect',{x:-o.ancho/2,y:-o.alto/2,width:o.ancho,height:o.alto,rx:o.radio}));caja.appendChild(cp);
  if(!o.ver)caja.appendChild(el('image',{href:D.base+o.src,x:-o.ancho/2,y:-o.alto/2,width:o.ancho,height:o.alto,'clip-path':'url(#'+c+')',preserveAspectRatio:'xMidYMid slice'}));
  else{const m=el('g',{'data-marco':'1','clip-path':'url(#'+c+')'});caja.appendChild(m);m.appendChild(el('rect',{class:'marco',x:-o.ancho/2,y:-o.alto/2,width:o.ancho,height:o.alto,fill:'none'}));
   const w=el('svg',{x:-o.ancho/2,y:-o.alto/2,width:o.ancho,height:o.alto,viewBox:[o.ver.x,o.ver.y,o.ver.w,o.ver.h].join(' '),preserveAspectRatio:'xMidYMid meet'});m.appendChild(w);
   w.appendChild(el('image',{href:D.base+o.src,x:0,y:0,width:o.nw,height:o.nh,preserveAspectRatio:'none','data-src':o.src,'data-nw':o.nw}));}}
 else if(o.tipo==='luz'){const n='lz'+(++id);const rg=el('radialGradient',{id:n,cx:.5,cy:.5,r:.5});rg.appendChild(el('stop',{offset:0,'stop-color':o.color,'stop-opacity':1}));rg.appendChild(el('stop',{offset:.45,'stop-color':o.color,'stop-opacity':.35}));rg.appendChild(el('stop',{offset:1,'stop-color':o.color,'stop-opacity':0}));defs.appendChild(rg);
  caja.appendChild(el('circle',{cx:0,cy:0,r:o.r2,fill:'url(#'+n+')'}));}
 else if(o.tipo==='particulas'){
  const R=rng(o.semilla);v.ps=[];const grp=el('g',{style:o.brillo?'filter:drop-shadow(0 0 '+o.brillo+'px '+o.colores[0]+')':null});caja.appendChild(grp);
  for(let i=0;i<o.n;i++){const a=R()*Math.PI*2,sp=.35+R()*.65,sz=o.tam[0]+R()*(o.tam[1]-o.tam[0]),c=o.colores[Math.floor(R()*o.colores.length)];
   const n=o.forma==='rect'?el('rect',{x:-sz/2,y:-sz/3,width:sz,height:sz*.66,fill:c}):el('circle',{r:sz/2,fill:c});grp.appendChild(n);
   v.ps.push({n:n,a:a,sp:sp,ph:R(),x0:(R()-.5)*o.area.ancho,y0:(R()-.5)*o.area.alto,w:(R()-.5)*720});}}
 else if(o.tipo==='panel3d'){
  const fo=el('foreignObject',{x:-o.ancho/2,y:-o.alto/2,width:o.ancho,height:o.alto,style:'overflow:visible'});caja.appendChild(fo);
  const d=document.createElementNS(XH,'div');const S=d.style;S.width=o.ancho+'px';S.height=o.alto+'px';S.borderRadius=o.radio+'px';S.overflow='hidden';S.position='relative';S.boxSizing='border-box';S.transformOrigin='50% 50%';
  S.background=o.degradado?(o.degradado.tipo==='radial'?'radial-gradient(circle,':'linear-gradient('+(o.degradado.angulo+90)+'deg,')+(o.degradado.tipo==='radial'?'':'')+o.degradado.colores.join(',')+')':o.relleno;
  if(o.degradado&&o.degradado.tipo==='radial')S.background='radial-gradient(circle,'+o.degradado.colores.join(',')+')';
  if(o.borde&&o.grosor)S.border=o.grosor+'px solid '+o.borde;
  if(o.src){const e=o.ver?Math.max(o.ancho/o.ver.w,o.alto/o.ver.h):1;S.backgroundImage='url('+D.base+o.src+')';if(o.ver){S.backgroundSize=(o.nw*e)+'px '+(o.nh*e)+'px';S.backgroundPosition=(-o.ver.x*e)+'px '+(-o.ver.y*e)+'px';}else{S.backgroundSize='cover';S.backgroundPosition='center';}S.backgroundRepeat='no-repeat';
   if(o.ver){const u=o.ver,mk=o.borde&&o.grosor?o.grosor:0;d.setAttribute('data-panel',o.src);d.setAttribute('data-ver',[u.x,u.y,(o.ancho-2*mk)/e,(o.alto-2*mk)/e,e].join(' ')); // dónde caen sus cuatro esquinas en pantalla (con giro y cámara): para medir la letra de la captura
    for(const q of ['0 0','1 0','0 1','1 1']){const z=document.createElementNS(XH,'i'),f=q.split(' ');z.style.cssText='position:absolute;width:0;height:0;left:'+f[0]*100+'%;top:'+f[1]*100+'%';z.setAttribute('data-esquina','');d.appendChild(z);}}}
  if(o.reflejo){const r=document.createElementNS(XH,'div');r.style.cssText='position:absolute;inset:0;background:linear-gradient(115deg,rgba(255,255,255,.28) 0%,rgba(255,255,255,.06) 32%,rgba(255,255,255,0) 55%)';d.appendChild(r);}
  fo.appendChild(d);v.d=d;}
}
D.objetos.forEach(o=>armar(o,o.fijo?fijo:mundo));
const curva={lineal:k=>k,suave:k=>k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2,salida:k=>1-Math.pow(1-k,3),rebote:k=>{const c=1.9;return 1+(c+1)*Math.pow(k-1,3)+c*Math.pow(k-1,2)}};
function valor(o,p,t){let t0=o.desde,v=o[p];for(const k of o.anim){if(k[p]===undefined)continue;if(t>=k.t){v=k[p];t0=k.t;continue;}const q=Math.max(0,Math.min(1,(t-t0)/Math.max(1e-6,k.t-t0)));return v+(k[p]-v)*curva[k.curva](q);}return v;}
const grano=document.getElementById('grano');
PZ.H(t=>{
 for(const V of vivos){const o=V.o,n=V.caja;const vis=t>=o.desde&&t<o.hasta;n.style.display=vis?'':'none';if(!vis)continue;
  let x=valor(o,'x',t),y=valor(o,'y',t),r=valor(o,'r',t);const s=valor(o,'s',t);
  if(o.vaiven){const f=Math.sin(2*Math.PI*t/o.vaiven.periodo);x+=o.vaiven.x*f;y+=o.vaiven.y*f;r+=o.vaiven.r*f;}
  n.setAttribute('transform','translate('+x+' '+y+') rotate('+r+') scale('+(s*valor(o,'sx',t))+' '+(s*valor(o,'sy',t))+')');n.setAttribute('opacity',valor(o,'o',t));
  const b=valor(o,'b',t);const f=(b>.05?'blur('+b+'px) ':'')+V.fx.join(' ');if(V.f!==f){n.style.filter=f||'';V.f=f;}
  if(V.cv){const q=Math.max(0,Math.min(1,valor(o,'rv',t)));const d=o.revelado.dir;V.cv.setAttribute('x',d==='derecha'?1-q:0);V.cv.setAttribute('y',d==='abajo'?1-q:0);V.cv.setAttribute('width',d==='izquierda'||d==='derecha'?q:1);V.cv.setAttribute('height',d==='arriba'||d==='abajo'?q:1);}
  if(o.tipo==='texto'&&V.ts.length){const ls=valor(o,'ls',t)*o.tamano;for(const e of V.ts)e.style.letterSpacing=ls+'px';}
  if(V.d)V.d.style.transform='perspective('+o.perspectiva+'px) rotateX('+valor(o,'rx',t)+'deg) rotateY('+valor(o,'ry',t)+'deg)';
  if(V.ps){const tt=t-o.desde;for(const p of V.ps){let px,py,op=1,sc=1;
   if(o.modo==='explosion'){const a=tt;const dr=1-Math.min(.6,a*.25);px=Math.cos(p.a)*o.velocidad*p.sp*a*dr;py=Math.sin(p.a)*o.velocidad*p.sp*a*dr+.5*o.gravedad*a*a;const k=a/o.vida;op=k>=1?0:1-k*k;sc=1-.5*k;}
   else{const a=((tt+p.ph*o.vida)%o.vida)/o.vida;px=p.x0+Math.cos(p.a)*o.velocidad*.1*a;
    if(o.modo==='lluvia'){py=-o.area.alto/2+a*o.area.alto+p.y0*0;px=p.x0;}else{py=p.y0-o.velocidad*.15*a+.5*o.gravedad*a*a*o.vida*o.vida;}op=Math.sin(Math.PI*a);}
   p.n.setAttribute('transform','translate('+px+' '+py+') rotate('+(p.w*(tt+p.ph))+') scale('+sc+')');p.n.setAttribute('opacity',Math.max(0,op));}}
 }
 const c=D.camara;if(c.length){let i=0;while(i<c.length-1&&t>=c[i+1].t)i++;const a=c[i],b=c[Math.min(i+1,c.length-1)];const k=b.t>a.t?curva.suave(Math.max(0,Math.min(1,(t-a.t)/(b.t-a.t)))):0;
  const x=a.x+(b.x-a.x)*k,y=a.y+(b.y-a.y)*k,z=a.z+(b.z-a.z)*k,r=a.r+(b.r-a.r)*k;mundo.setAttribute('transform','translate('+(D.W/2)+' '+(D.H/2)+') rotate('+r+') scale('+z+') translate('+(-x)+' '+(-y)+')');}
 if(grano)grano.setAttribute('seed',1+Math.floor(t*24));
});
})();`;

export const lienzoDe = (e) => ({ ancho: e.lienzo?.ancho ?? W, alto: e.lienzo?.alto ?? H });
const leerFuentes = () => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'fuentes-libres', 'registro.json'), 'utf8')).fuentes; } catch { return []; } };
export function htmlDeEscena(e) {
  const { ancho: cw, alto: ch } = lienzoDe(e);
  const url = (p) => pathToFileURL(path.join(ROOT, p)).href;
  const libres = leerFuentes();
  const fuentes = [400, 600, 800].filter((w) => fs.existsSync(path.join(ROOT, 'brands', e.brand, 'assets', 'fonts', `Geist-${w}.ttf`))).map((w) => `@font-face{font-family:G;font-weight:${w};src:url(${url(`brands/${e.brand}/assets/fonts/Geist-${w}.ttf`)})}`).join('')
    + libres.map((f) => `@font-face{font-family:F_${f.id};font-weight:${f.peso};src:url(${url(`assets/fuentes-libres/${f.file}`)})}`).join('');
  const datos = JSON.stringify({ W: cw, H: ch, fondo: e.fondo, objetos: e.objetos, camara: e.camara, base: `${pathToFileURL(ROOT).href}/` }).replace(/</g, '\\u003c');
  const efectos = (e.vineta ? `<rect width="${cw}" height="${ch}" fill="url(#vg)"/>` : '') + (e.grano ? `<rect width="${cw}" height="${ch}" filter="url(#gn)" opacity="${e.grano}" style="mix-blend-mode:overlay"/>` : '');
  return `<!doctype html><html><head><meta charset="utf-8"><style>${fuentes}*{margin:0;padding:0}html,body{width:${cw}px;height:${ch}px;overflow:hidden}svg{display:block}</style></head><body>
<svg width="${cw}" height="${ch}" viewBox="0 0 ${cw} ${ch}"><defs id="defs"><linearGradient id="gf" x1="0" y1="0" x2="0" y2="1"><stop id="g0" offset="0"/><stop id="g1" offset="1"/></linearGradient>
<radialGradient id="vg" cx=".5" cy=".5" r=".75"><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="${e.vineta || 0}"/></radialGradient>
<filter id="gn" x="0" y="0" width="100%" height="100%"><feTurbulence id="grano" type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="1"/><feColorMatrix type="saturate" values="0"/></filter></defs>
<rect width="${cw}" height="${ch}" fill="url(#gf)"/><g id="mundo"></g><g id="fijo"></g>${efectos}</svg>
<script type="application/json" id="datos">${datos}</script><script>${DIBUJO}</script></body></html>`;
}

const todos = (l) => l.flatMap((o) => [o, ...todos(o.hijos ?? [])]);
export const imagenesDeEscena = (e) => [...new Set(todos(e.objetos).map((o) => o.src).filter(Boolean))];
export const sonidosDeEscena = (e) => [...new Set([e.sonido.musica.id, ...e.sonido.ambiente.map((a) => a.id), ...e.sonido.efectos.map((a) => a.id)])];
export function planDeEscena(e, guion, zona) {
  return { html: htmlDeEscena(e), width: lienzoDe(e).ancho, height: lienzoDe(e).alto, seconds: e.seconds, settle: false, frames: guion, p: { zona, scenes: imagenesDeEscena(e).map((file) => ({ image: { file } })) } };
}

const huella = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
export function sonidoDeEscena(e, { bancoDir = ROOT, expDir = process.env.PMCD_SONIDO_EXP || path.join(ROOT, 'out', 'sonido-experimental') } = {}) {
  const registro = JSON.parse(fs.readFileSync(path.join(ROOT, 'brands', e.brand, 'design', 'recursos-banco.json'), 'utf8'));
  const usaExp = [e.sonido.musica.id, ...e.sonido.ambiente.map((a) => a.id), ...e.sonido.efectos.map((a) => a.id)].some(esExp);
  let exp = { assets: [] };
  if (usaExp) {
    if (e.experimento !== true) throw new Error('sonido experimental en una escena que no es experimento');
    if (!excepcionVigente(path.join(ROOT, 'brands', e.brand))) throw new Error('no hay una excepción de sonido firmada por el propietario y vigente: no se mezcla sonido generado por código');
    exp = JSON.parse(fs.readFileSync(path.join(expDir, 'registro.json'), 'utf8')); registro.assets = [...registro.assets, ...exp.assets.map((a) => ({ ...a, file: path.join(expDir, a.file) }))];
  }
  const archivo = (id) => {
    if (esExp(id)) { const a = registro.assets.find((x) => x.id === id); if (!a) throw new Error(`sonido experimental sin registro: ${id}`); if (huella(a.file) !== a.sha256) throw new Error(`el audio ${id} no es el registrado`); return a.file; }
    const a = registro.assets.find((x) => x.id === id && x.kind === 'audio'); if (!a) throw new Error(`sonido sin registro de licencia: ${id}`);
    if (a.attribution_required) throw new Error(`${id} exige atribución en el texto de la publicación: elegí otro`);
    const f = path.join(bancoDir, a.file); if (huella(f) !== a.sha256) throw new Error(`el audio ${id} no es el registrado`); return f;
  };
  const s = e.sonido;
  return { registro, spec: { seconds: e.seconds, synth: false, music: { file: archivo(s.musica.id), offset: s.musica.desde, gain: s.musica.volumen, fade_out: 1.2, dips: [] }, ambience: s.ambiente.map((a) => ({ file: archivo(a.id), t0: a.t0, t1: a.t1, gain: a.volumen })), sfx: s.efectos.map((x) => ({ file: archivo(x.id), t: x.t, gain: x.volumen, max: 1.2, role: x.rol })) } };
}

export async function producirEscena(entrada, { bancoDir = ROOT, cuadros = null, copy } = {}) {
  const v = validarEscena(entrada, copy ? { copy } : {}); if (!v.ok) return v;
  const e = v.escena; const dir = path.join(process.env.PMCD_SALIDA ? path.resolve(process.env.PMCD_SALIDA) : path.join(ROOT, 'out', 'escenas'), e.experimento ? `experimento-${e.id}` : e.id); fs.mkdirSync(dir, { recursive: true });
  const base = { html: htmlDeEscena(e), width: lienzoDe(e).ancho, height: lienzoDe(e).alto, fps: FPS, seconds: e.seconds };
  if (cuadros) {
    const archivos = [];
    await renderVideo({ ...base, stillsOnly: true, probes: cuadros, out: path.join(dir, 'x.mp4'), probe: async (pg, t) => { const s = await pg.S('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); const f = path.join(dir, `c-${t.toFixed(1).padStart(4, '0')}.jpg`); fs.writeFileSync(f, Buffer.from(s.data, 'base64')); archivos.push(f); return {}; } });
    return { ok: true, cuadros: archivos };
  }
  const { spec, registro } = sonidoDeEscena(e, { bancoDir });
  if (e.experimento) fs.writeFileSync(path.join(dir, 'EXPERIMENTAL.json'), JSON.stringify({ experimento: true, nota: 'Prueba con sonido generado por código: no es producción comercial; requiere evaluación humana y no se entrega ni se publica.', escena: e.id }));
  const wav = path.join(dir, 'mezcla.wav'); const { qa } = mezclarConContraste(spec, wav, { bank: registro, cuts: e.cortes });
  const salida = path.join(dir, `${e.id}.mp4`);
  const r = await renderVideo({ ...base, audio: wav, out: salida, crf: 20 });
  return { ok: true, video: salida, sha256: huella(salida), bytes: fs.statSync(salida).size, segundos: e.seconds, cuadros: r.frames, textos: v.textos, sonido: qa.checks };
}
