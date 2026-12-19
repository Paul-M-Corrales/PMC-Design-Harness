// Finds and launches a headless Chromium-based browser over the DevTools protocol.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { killTree, treeSpawnOptions } from './kill-tree.mjs';
import { entornoDeRender } from './entorno-render.mjs';

const CANDIDATES = [process.env.PMCD_CHROME, '/usr/bin/chromium-browser', 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
export const findChrome = () => CANDIDATES.find((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } }) ?? null;

export const SIN_PRIVILEGIOS = 65534;
export function ordenDelNavegador({ exe, args, perfil, platform = process.platform, uid = process.getuid?.(), env = process.env }) {
  if (platform !== 'linux' || uid !== 0) return { cmd: exe, args, env: entornoDeRender(env), baja: false };
  return { cmd: 'setpriv', args: [`--reuid=${SIN_PRIVILEGIOS}`, `--regid=${SIN_PRIVILEGIOS}`, '--clear-groups', exe, ...args], env: entornoDeRender(env, { HOME: perfil }), baja: true };
}
export async function launchBrowser({ allowLoopback = false } = {}) {
  const exe = findChrome(); if (!exe) throw new Error('No hay Chrome ni Edge instalado: sin navegador no se pueden producir imágenes ni videos locales');
  const udd = fs.mkdtempSync(path.join(os.tmpdir(), 'pmcd-render-'));
  const argumentos = ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking', '--autoplay-policy=no-user-gesture-required', `--host-resolver-rules=MAP * ~NOTFOUND${allowLoopback ? ', EXCLUDE 127.0.0.1, EXCLUDE localhost' : ''}`, `--user-data-dir=${udd}`, '--remote-debugging-port=0', 'about:blank'];
  const o = ordenDelNavegador({ exe, args: argumentos, perfil: udd }); if (o.baja) fs.chownSync(udd, SIN_PRIVILEGIOS, SIN_PRIVILEGIOS);
  const proc = spawn(o.cmd, o.args, { ...treeSpawnOptions(), env: o.env, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  const wsUrl = await new Promise((res, rej) => { let b = ''; const t = setTimeout(() => rej(new Error('El navegador no abrió su canal de control')), 20000); proc.on('exit', () => rej(new Error('El navegador se cerró al iniciar'))); proc.stderr.on('data', (d) => { b += d; const m = /DevTools listening on (ws:\/\/\S+)/.exec(b); if (m) { clearTimeout(t); res(m[1]); } }); });
  const ws = new WebSocket(wsUrl); await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', () => j(new Error('No se pudo conectar al navegador'))); });
  let id = 0; const pend = new Map(); const events = []; // eventos del protocolo (para pruebas que los necesitan: avisos, service workers)
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } else if (m.method) for (const f of events) f(m); });
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });
  const version = (await send('Browser.getVersion')).product;
  const close = async () => { try { ws.close(); } catch { /* */ } if (proc.exitCode === null && proc.signalCode === null) killTree(proc.pid); await new Promise((r) => setTimeout(r, 600)); try { fs.rmSync(udd, { recursive: true, force: true }); } catch { /* */ } };
  async function page(width, height) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' }); const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const S = (m, p) => send(m, p, sessionId); await S('Page.enable'); await S('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    return { S, sessionId, targetId, load: async (html) => { await S('Page.navigate', { url: `data:text/html;charset=utf-8,${encodeURIComponent(html)}` }); await new Promise((r) => setTimeout(r, 500)); await S('Runtime.evaluate', { expression: 'document.fonts.ready.then(() => true)', awaitPromise: true }); }, shot: async () => Buffer.from((await S('Page.captureScreenshot', { format: 'png' })).data, 'base64'), eval: (expression, timeout = 30000) => Promise.race([S('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, timeout }), new Promise((_, rej) => setTimeout(async () => { let at = ''; try { at = (await Promise.race([S('Runtime.evaluate', { expression: 'String(window.__p)', returnByValue: true }), new Promise((q) => setTimeout(() => q({}), 3000))])).result?.value ?? ''; } catch { /* */ } rej(new Error(`El navegador no respondió en ${Math.round(timeout / 1000)} s (etapa: ${at || 'desconocida'})`)); }, timeout + 5000))]) };
  }
  return { version, page, close, pid: proc.pid, send, onEvent: (f) => events.push(f) };
}

const lum = (hex) => { const n = parseInt(hex.slice(1), 16); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
