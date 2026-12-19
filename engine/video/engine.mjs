// Frame-exact renderer: asks the browser for each frame time and encodes with ffmpeg.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../render.mjs';
import { startEncoder, runFfmpeg } from './ffmpeg.mjs';

export const RUNTIME = `
(function(){
const E={lin:t=>t,out:t=>1-Math.pow(1-t,3),in:t=>t*t*t,io:t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,back:t=>{const c=1.70158;return 1+(c+1)*Math.pow(t-1,3)+c*Math.pow(t-1,2)},snap:t=>1-Math.pow(1-t,5),
 spring:t=>t===0?0:t===1?1:Math.pow(2,-9*t)*Math.sin((t*10-.75)*(2*Math.PI)/3)+1};
const tracks=new Map(), hooks=[], vises=[];
const A=(el,t0,t1,from,to,e='out')=>{ if(typeof el==='string')el=document.querySelector(el); if(!el)throw new Error('elemento no encontrado'); if(!tracks.has(el))tracks.set(el,[]); tracks.get(el).push({t0,t1,from,to,e:E[e]||E.out}); return el; };
const vis=(el,t0,t1)=>{ if(typeof el==='string')el=document.querySelector(el); vises.push({el,t0,t1}); };
const H=fn=>hooks.push(fn);
const PROPS=['x','y','s','sx','sy','r','o','blur'];
const DEF={x:0,y:0,s:1,sx:1,sy:1,r:0,o:1,blur:0};
function val(list,p,t){ const ts=list.filter(k=>k.from[p]!==undefined||k.to[p]!==undefined).sort((a,b)=>a.t0-b.t0); if(!ts.length)return null; let v=ts[0].from[p]!==undefined?ts[0].from[p]:DEF[p];
 for(const k of ts){ const a=k.from[p]!==undefined?k.from[p]:v, b=k.to[p]!==undefined?k.to[p]:a; if(t<k.t0){ if(k===ts[0])return a; return v; } const q=Math.max(0,Math.min(1,(t-k.t0)/Math.max(1e-6,k.t1-k.t0))); v=a+(b-a)*k.e(q); if(t<k.t1)return v; } return v; }
function seek(t){ for(const [el,list] of tracks){ const v={}; for(const p of PROPS){ const x=val(list,p,t); if(x!==null)v[p]=x; }
  const tf=[]; if(v.x!==undefined||v.y!==undefined)tf.push('translate('+(v.x||0)+'px,'+(v.y||0)+'px)'); if(v.r!==undefined)tf.push('rotate('+v.r+'deg)'); if(v.s!==undefined)tf.push('scale('+v.s+')'); if(v.sx!==undefined||v.sy!==undefined)tf.push('scale('+(v.sx===undefined?1:v.sx)+','+(v.sy===undefined?1:v.sy)+')');
  el.style.transform=tf.join(' '); if(v.o!==undefined)el.style.opacity=v.o; if(v.blur!==undefined)el.style.filter='blur('+v.blur+'px)'; }
 for(const w of vises){ w.el.style.display=(t>=w.t0&&t<w.t1)?'':'none'; }
 for(const f of hooks)f(t); window.__t=t; }
const tl=window.gsap?(gsap.ticker.lagSmoothing(0),gsap.timeline({paused:true})):null; if(tl)hooks.push(t=>tl.seek(t,false));
const typed=(el,text,t0,cps,t)=>{ if(typeof el==='string')el=document.querySelector(el); const n=Math.max(0,Math.min(text.length,Math.floor((t-t0)*cps))); el.textContent=text.slice(0,n); return n; };
const settle=()=>Promise.all([...document.querySelectorAll('img[data-seq]')].map(i=>i.decode().catch(()=>0))).then(()=>true);
window.PZ={A,H,vis,seek,E,typed,tl,settle,ready:()=>Promise.all([...document.images].map(i=>i.complete?1:new Promise(r=>{i.onload=i.onerror=r}))).then(()=>document.fonts.ready).then(()=>true)};
})();`;

export const GSAP_PLUGINS = Object.freeze(['SplitText', 'DrawSVGPlugin', 'MorphSVGPlugin', 'CustomEase']);
export function gsapScripts(plugins = []) {
  const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'node_modules', 'gsap', 'dist');
  const bad = plugins.filter((p) => !GSAP_PLUGINS.includes(p)); if (bad.length) throw new Error(`plugin GSAP no admitido: ${bad.join(', ')}`);
  const read = (n) => fs.readFileSync(path.join(dist, `${n}.min.js`), 'utf8');
  return [read('gsap'), ...plugins.map(read), plugins.length ? `gsap.registerPlugin(${plugins.join(',')});` : ''].map((s) => `<script>${s}</script>`).join('');
}

export async function renderVideo(spec) {
  const { width, height, fps, seconds, out } = spec; const total = Math.round(seconds * fps);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pmcd-video-')); const file = path.join(dir, 'escena.html');
  const gs = spec.gsap ? gsapScripts(Array.isArray(spec.gsap) ? spec.gsap : []) : '';
  fs.writeFileSync(file, spec.html.replace('</head>', `${gs}<script>${RUNTIME}</script></head>`));
  fs.chmodSync(dir, 0o755); fs.chmodSync(file, 0o644);
  const br = await launchBrowser(); const t0 = Date.now(); const probes = [];
  try {
    const pg = await br.page(width, height);
    await pg.S('Page.navigate', { url: `file:///${file.replace(/\\/g, '/')}` }); await new Promise((r) => setTimeout(r, 300)); for (let k = 0; k < 100; k++) { const t = await pg.S('Runtime.evaluate', { expression: "typeof PZ !== 'undefined' && document.readyState === 'complete'", returnByValue: true }); if (t.result?.value === true) break; await new Promise((r) => setTimeout(r, 200)); } // espera por condición (antes 800 ms fijos: carrera de carga con PZ sin definir)
    const ok = await pg.S('Runtime.evaluate', { expression: 'PZ.ready()', awaitPromise: true, returnByValue: true }); if (ok.exceptionDetails) throw new Error(`La escena no cargó: ${ok.exceptionDetails.exception?.description ?? ok.exceptionDetails.text}`);
    const run = async (expr) => { const r = await pg.S('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(`Error de escena: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`); return r.result.value; };
    if (spec.probes?.length && spec.probe) for (const t of spec.probes) { await run(`PZ.seek(${t})`); await run('PZ.settle()'); probes.push({ t, ...(await spec.probe(pg, t)) }); }
    if (spec.stillsOnly) return { frames: 0, seconds, ms: Date.now() - t0, probes, browser: br.version };
    const enc = startEncoder({ out, fps, audio: spec.audio, crf: spec.crf ?? 17 });
    for (let i = 0; i < total; i++) {
      await run(`PZ.seek(${(i / fps + (spec.desfase ?? 0)).toFixed(5)})`); if (spec.settle) await run('PZ.settle()');
      const s = await pg.S('Page.captureScreenshot', { format: 'jpeg', quality: spec.jpegQuality ?? 95, optimizeForSpeed: true });
      await enc.write(Buffer.from(s.data, 'base64')); if (spec.onProgress && i % 60 === 0) spec.onProgress(i, total);
    }
    const r = await enc.end(); if (r.code !== 0) throw new Error(`ffmpeg terminó con error ${r.code}: ${r.stderr.split('\n').slice(-4).join(' | ')}`);
    return { frames: total, seconds, ms: Date.now() - t0, probes, browser: br.version };
  } finally { await br.close(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* */ } }
}
export const sha256File = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
export { runFfmpeg };
