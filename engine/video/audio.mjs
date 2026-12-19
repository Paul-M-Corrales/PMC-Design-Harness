// WAV reading, writing and mixing helpers.
const SR = 48000;

export function synthTrack(spec) {
  const n = Math.ceil(spec.seconds * SR); const L = new Float32Array(n); const R = new Float32Array(n);
  const add = (t, buf, g = 1, pan = 0) => { const s = Math.round(t * SR); const gl = g * (1 - Math.max(0, pan)); const gr = g * (1 + Math.min(0, pan)); for (let i = 0; i < buf.length && s + i < n; i++) { if (s + i < 0) continue; L[s + i] += buf[i] * gl; R[s + i] += buf[i] * gr; } };
  const env = (i, len, a, r) => Math.min(1, i / (a * SR + 1)) * Math.exp(-i / (r * SR)) * (i < len ? 1 : 0);
  const tone = (f, len, { type = 'sine', a = 0.004, r = 0.2, slide = 0, vol = 1, noise = 0 } = {}) => { const m = Math.ceil(len * SR); const b = new Float32Array(m); let ph = 0; for (let i = 0; i < m; i++) { const fr = f + slide * (i / m); ph += (2 * Math.PI * fr) / SR; let v = type === 'sine' ? Math.sin(ph) : type === 'tri' ? (2 / Math.PI) * Math.asin(Math.sin(ph)) : type === 'saw' ? ((ph / Math.PI) % 2) - 1 : Math.sign(Math.sin(ph)); if (noise) v = v * (1 - noise) + (Math.random() * 2 - 1) * noise; b[i] = v * env(i, m, a, r) * vol; } return b; };
  const noiseBurst = (len, { a = 0.002, r = 0.08, lp = 0.3, vol = 1 } = {}) => { const m = Math.ceil(len * SR); const b = new Float32Array(m); let y = 0; for (let i = 0; i < m; i++) { y += lp * ((Math.random() * 2 - 1) - y); b[i] = y * env(i, m, a, r) * vol; } return b; };
  const rnd = mulberry(7);
  const beat = 60 / spec.bpm; const m0 = spec.music?.start ?? 0; const m1 = Math.min(spec.seconds, spec.music?.end ?? spec.seconds); const mg = spec.music?.gain ?? 0.5;
  const root = spec.key ?? 55; // La1 por defecto
  const prog = [1, 0.8909, 0.7492, 0.8409]; // I – VII♭ – V♭… (relativas, estilo electrónico simple); se multiplican por la raíz
  const chord = [1, 1.2599, 1.4983]; // menor (aprox.)
  if (spec.sections) musicSections(spec, { add, tone, noiseBurst, rnd });
  else for (let bt = 0; bt * beat < m1 - m0; bt++) {
    const t = m0 + bt * beat; const bar = Math.floor(bt / 4) % 4; const fr = root * prog[bar];
    const fade = Math.min(1, (t - m0) / 1.2) * Math.min(1, (m1 - t) / 1.0);
    if (bt % 4 === 0 || bt % 4 === 2) add(t, tone(58, 0.28, { a: 0.002, r: 0.09, slide: -30, vol: 0.9 }), mg * fade);          // bombo
    add(t + beat / 2, noiseBurst(0.05, { r: 0.018, lp: 0.9, vol: 0.5 }), mg * 0.35 * fade, 0.25);                                     // hi-hat a contratiempo
    if (bt % 4 === 1 || bt % 4 === 3) add(t, noiseBurst(0.14, { r: 0.05, lp: 0.5, vol: 0.55 }), mg * 0.4 * fade, -0.15);              // caja
    add(t, tone(fr * 2, beat * 0.9, { type: 'tri', a: 0.01, r: beat * 0.55, vol: 0.55 }), mg * fade * 0.8);                           // bajo
    if (bt % 4 === 0) for (const c of chord) add(t, tone(fr * 4 * c, beat * 3.6, { type: 'sine', a: 0.25, r: beat * 2.4, vol: 0.12 }), mg * fade, rnd() - 0.5); // acorde suave
    const arp = fr * 8 * chord[(bt + bar) % 3]; add(t + beat / 4, tone(arp, 0.18, { type: 'tri', a: 0.003, r: 0.07, vol: 0.14 }), mg * fade, 0.3 * (bt % 2 ? 1 : -1));   // arpegio
  }
  for (const e of spec.events ?? []) {
    const g = e.gain ?? 1;
    if (e.type === 'pop') { add(e.t, tone(520, 0.12, { a: 0.001, r: 0.035, slide: 520, vol: 0.9 }), 0.8 * g); add(e.t + 0.01, tone(1040, 0.08, { type: 'tri', a: 0.001, r: 0.03, vol: 0.4 }), 0.5 * g); }
    else if (e.type === 'tick') add(e.t, noiseBurst(0.03, { r: 0.008, lp: 0.9, vol: 0.9 }), 0.55 * g, (rnd() - 0.5) * 0.3);
    else if (e.type === 'whoosh') { const m = Math.ceil((e.len ?? 0.45) * SR); const b = new Float32Array(m); let y = 0; for (let i = 0; i < m; i++) { const x = i / m; const lp = 0.04 + 0.5 * Math.sin(Math.PI * x) ** 2; y += lp * ((Math.random() * 2 - 1) - y); b[i] = y * Math.sin(Math.PI * x) ** 1.5; } add(e.t, b, 0.9 * g, 0); }
    else if (e.type === 'slam') { add(e.t, tone(75, 0.4, { a: 0.001, r: 0.14, slide: -45, vol: 1 }), 1 * g); add(e.t, noiseBurst(0.18, { r: 0.05, lp: 0.45, vol: 0.9 }), 0.7 * g); }
    else if (e.type === 'ding') { for (const [m, v] of [[1, 1], [2.01, 0.45], [3.02, 0.2]]) add(e.t, tone((e.f ?? 1318) * m, 0.9, { a: 0.002, r: 0.28, vol: v * 0.5 }), 0.7 * g); }
    else if (e.type === 'error') { add(e.t, tone(180, 0.22, { type: 'saw', a: 0.004, r: 0.09, vol: 0.5 }), 0.6 * g); add(e.t + 0.14, tone(140, 0.28, { type: 'saw', a: 0.004, r: 0.12, vol: 0.5 }), 0.6 * g); }
    else if (e.type === 'note') add(e.t, tone(e.f, e.len ?? 0.3, { type: e.wave ?? 'tri', a: 0.003, r: e.r ?? 0.12, vol: 0.55 }), 0.7 * g, e.pan ?? 0);
    else if (e.type === 'chord') { for (const f of e.f) add(e.t, tone(f, e.len ?? 1.5, { type: 'tri', a: 0.01, r: e.r ?? 0.7, vol: 0.4 }), 0.55 * g, (rnd() - 0.5) * 0.4); }
    else if (e.type === 'paper') add(e.t, noiseBurst(0.16, { a: 0.002, r: 0.05, lp: 0.22, vol: 1 }), 0.9 * g);
    else if (e.type === 'riser') { const m = Math.ceil((e.len ?? 0.8) * SR); const b = new Float32Array(m); let ph = 0; for (let i = 0; i < m; i++) { const x = i / m; ph += (2 * Math.PI * (200 + 1400 * x * x)) / SR; b[i] = Math.sin(ph) * x * 0.4 + (Math.random() * 2 - 1) * x * 0.15; } add(e.t, b, 0.6 * g); }
  }
  let peak = 0; for (let i = 0; i < n; i++) { L[i] = Math.tanh(L[i]); R[i] = Math.tanh(R[i]); peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
  const k = peak > 0 ? 0.8 / peak : 1; const data = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) { data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i] * k)) * 32767), i * 4); data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i] * k)) * 32767), i * 4 + 2); }
  const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}
function musicSections(spec, { add, tone, noiseBurst, rnd }) {
  const beat = 60 / spec.bpm;
  for (const sec of spec.sections) {
    const g0 = sec.gain ?? 0.5;
    for (let t = sec.t0; t < sec.t1 - 1e-6; t += beat / 2) {
      const k = Math.round((t - sec.t0) / (beat / 2)); const beatIdx = Math.floor(k / 2); const off = k % 2 === 1; const bar = Math.floor(beatIdx / 4);
      const fade = sec.fadeOut ? Math.min(1, (sec.t1 - t) / sec.fadeOut) : 1; const g = g0 * fade;
      if (sec.kind === 'tension') {
        const close = 1 - 0.55 * Math.min(1, Math.max(0, (t - 3) / 4)); // el «filtro» se va cerrando de 3 a 7 s
        add(t, tone(110, beat * 0.45, { type: 'tri', a: 0.004, r: beat * 0.22, vol: 0.9 }), g * 0.9 * close);
        add(t, tone(220, beat * 0.3, { type: 'sine', a: 0.004, r: beat * 0.12, vol: 0.35 }), g * 0.5 * close);
        if (off) add(t, noiseBurst(0.04, { r: 0.014, lp: 0.9, vol: 0.5 }), g * 0.35 * close, 0.25);
      } else {
        const ch = (spec.prog[Math.min(spec.prog.length - 1, Math.floor((t - sec.t0) / (beat * 4)))]);
        if (!off && beatIdx % 1 === 0) add(t, tone(60, 0.26, { a: 0.002, r: 0.09, slide: -30, vol: 0.95 }), g);
        if (off) add(t, noiseBurst(0.05, { r: 0.018, lp: 0.9, vol: 0.5 }), g * 0.4, 0.25);
        if (!off) add(t, tone(ch.bass, beat * 0.9, { type: 'tri', a: 0.008, r: beat * 0.5, vol: 0.7 }), g * 0.85);
        if (!off && beatIdx % 4 === 0) for (const f of ch.chord) add(t, tone(f, beat * 3.7, { type: 'sine', a: 0.2, r: beat * 2.4, vol: 0.13 }), g, rnd() - 0.5);
        const arp = ch.chord[(k) % ch.chord.length] * 2; add(t, tone(arp, 0.16, { type: 'tri', a: 0.003, r: 0.06, vol: 0.2 }), g * 0.9, (k % 4 < 2 ? -1 : 1) * 0.3);
      }
    }
  }
}
function mulberry(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
