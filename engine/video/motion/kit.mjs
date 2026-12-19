// Motion helpers (easing, squash and stretch, arcs) for HTML scenes.
function build() {
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, k) => a + (b - a) * k;
  const seg = (t, a, b) => clamp((t - a) / Math.max(1e-6, b - a));
  const E = {
    lin: (k) => k, in: (k) => k * k * k, out: (k) => 1 - Math.pow(1 - k, 3), io: (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2),
    back: (k) => 1 + 2.70158 * Math.pow(k - 1, 3) + 1.70158 * Math.pow(k - 1, 2),
  };
  const hash = (i, j = 0) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
  const boil = (t, i, amp = 2.2) => (hash(i, Math.floor(t * 12 + 1e-4)) - 0.5) * 2 * amp;
  const spring = (t, t0, k = 7, w = 18) => (t < t0 ? 0 : Math.exp(-k * (t - t0)) * Math.sin(w * (t - t0)));
  const jump = (t, t0, t1, h = 200) => {
    const ant = 0.16; let dy = 0; let sy = 1;
    if (t >= t0 - ant && t < t0) sy = 1 - 0.22 * Math.sin(seg(t, t0 - ant, t0) * Math.PI * 0.5);
    else if (t >= t0 && t < t1) { const k = seg(t, t0, t1); dy = -h * 4 * k * (1 - k); sy = 1 + 0.16 * Math.abs(1 - 2 * k); }
    else if (t >= t1 && t < t1 + 0.45) sy = 1 - 0.24 * Math.cos((t - t1) * 17) * Math.exp(-(t - t1) * 8);
    return { dy, sy, sx: 1 / sy };
  };
  const arc = (p0, p1, h, k) => [lerp(p0[0], p1[0], k), lerp(p0[1], p1[1], k) - h * 4 * k * (1 - k)];
  const camera = (t, keys, W = 1080, H = 1920) => {
    const ks = keys && keys.length ? keys : [{ t: 0, x: W / 2, y: H / 2, z: 1 }];
    let a = ks[0]; let b = ks[0];
    for (let i = 0; i < ks.length; i++) { if (t >= ks[i].t) { a = ks[i]; b = ks[i + 1] || ks[i]; } }
    const k = a === b ? 0 : E.io(seg(t, a.t, b.t));
    const c = { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) };
    return { ...c, toScreen: (x, y, depth = 1) => [W / 2 + (x - lerp(W / 2, c.x, depth)) * lerp(1, c.z, depth), H / 2 + (y - lerp(H / 2, c.y, depth)) * lerp(1, c.z, depth)],
      apply: (ctx, depth = 1) => { const z = lerp(1, c.z, depth); ctx.setTransform(z, 0, 0, z, W / 2 - lerp(W / 2, c.x, depth) * z, H / 2 - lerp(H / 2, c.y, depth) * z); } };
  };
  const path = (ctx, pts, t, seed, { close = true, amp = 2.2 } = {}) => {
    ctx.beginPath();
    pts.forEach((p, i) => { const x = p[0] + boil(t, seed * 97 + i * 2, amp); const y = p[1] + boil(t, seed * 97 + i * 2 + 1, amp); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    if (close) ctx.closePath();
  };
  const subdivide = (pts, n = 6) => pts.flatMap((p, i) => { const q = pts[(i + 1) % pts.length]; return Array.from({ length: n }, (_, k) => [lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)]); });
  const transition = (ctx, t, at, kind, { color = '#2563EB', cx = 540, cy = 960, W = 1080, H = 1920, half = 0.22 } = {}) => {
    const p = (t - (at - half)) / (2 * half); if (p <= 0 || p >= 1) return false;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = color;
    if (kind === 'iris') { const R = Math.hypot(W, H); const r = p < 0.5 ? R * (1 - E.out(p * 2)) : R * E.in((p - 0.5) * 2); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(cx, cy, Math.max(0.01, r), 0, Math.PI * 2, true); ctx.fill('evenodd'); }
    else if (kind === 'barrido') { const bands = 7; const bh = H / bands + 2; for (let i = 0; i < bands; i++) { const d = hash(i, 3) * 0.12; const q = clamp((p - d) / (1 - 0.12)); const x = q < 0.5 ? lerp(-W - 260, -40, E.out(q * 2)) : lerp(-40, W + 60, E.in((q - 0.5) * 2)); ctx.beginPath(); ctx.moveTo(x, i * bh); ctx.lineTo(x + W + 200 + hash(i, 5) * 90, i * bh); ctx.lineTo(x + W + 120 + hash(i, 9) * 90, (i + 1) * bh); ctx.lineTo(x - hash(i, 7) * 90, (i + 1) * bh); ctx.closePath(); ctx.fill(); } }
    else if (kind === 'latigo') { const a = 1 - Math.abs(2 * p - 1); ctx.globalAlpha = clamp(a * 1.6); ctx.fillRect(0, 0, W, H); ctx.globalAlpha = a; ctx.fillStyle = '#ffffff'; for (let i = 0; i < 26; i++) { const y = hash(i, 11) * H; const len = 300 + hash(i, 13) * 700; const x = lerp(W + 100, -len - 100, clamp(p * 1.3 - hash(i, 17) * 0.3)); ctx.fillRect(x, y, len, 3 + hash(i, 19) * 12); } }
    ctx.restore(); return true;
  };
  return { clamp, lerp, seg, E, hash, boil, spring, jump, arc, camera, path, subdivide, transition };
}

export const K = Object.freeze(build());
export const TRANSITIONS = Object.freeze(['iris', 'barrido', 'latigo']);
export const kitSource = () => `window.PZK=(${build.toString()})();`;
