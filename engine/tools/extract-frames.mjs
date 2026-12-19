// Extracts still frames from a video for review.
import fs from 'node:fs';
import { launchBrowser } from '../render.mjs';
const [file, prefix, ...times] = process.argv.slice(2);
const buf = fs.readFileSync(file); const mime = file.endsWith('.webm') ? 'video/webm' : 'video/mp4';
const br = await launchBrowser(); const pg = await br.page(720, 1280); await pg.load('<!doctype html><body style="margin:0;background:#000"></body>');
const b64 = buf.toString('base64'); await pg.eval('window.__V=[];1', 5000);
for (let i = 0; i < b64.length; i += 1_000_000) await pg.eval(`window.__V.push(${JSON.stringify(b64.slice(i, i + 1_000_000))});1`, 30000);
const info = await pg.eval(`(async()=>{const bin=Uint8Array.from(atob(window.__V.join('')),c=>c.charCodeAt(0));const v=document.createElement('video');v.muted=true;v.src=URL.createObjectURL(new Blob([bin],{type:'${mime}'}));v.style.cssText='width:100vw;height:100vh;object-fit:contain';document.body.appendChild(v);await new Promise((r,j)=>{v.onloadeddata=r;v.onerror=()=>j(new Error('no se pudo decodificar'));});window.__v=v;return JSON.stringify({w:v.videoWidth,h:v.videoHeight,d:v.duration})})()`, 30000);
console.log('video', info.result?.value ?? info.exceptionDetails?.exception?.description);
for (const t of times) { await pg.eval(`new Promise((r)=>{window.__v.onseeked=r;window.__v.currentTime=${Number(t)};})`, 15000); await new Promise((r) => setTimeout(r, 200)); fs.writeFileSync(`${prefix}-${t}.png`, await pg.shot()); }
await br.close();
