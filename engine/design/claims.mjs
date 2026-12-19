// Opt-in honesty gate for on-screen text, enabled by brands/<brand>/design/claims.json.
import fs from 'node:fs';
import path from 'node:path';
import { explain } from './restricciones.mjs';

export function checkAdCopy(brand, text, root = process.env.PMCD_ROOT || process.cwd()) {
  let enabled = false;
  try { enabled = JSON.parse(fs.readFileSync(path.join(root, 'brands', brand, 'design', 'claims.json'), 'utf8')).enabled === true; } catch { /* not configured */ }
  if (!enabled) return { ok: true, blocked: [] };
  const blocked = explain(text).filter((r) => r.vigente && r.clase === 'veracidad').map((r) => ({ rule: r.id, match: r.texto }));
  return { ok: blocked.length === 0, blocked };
}
