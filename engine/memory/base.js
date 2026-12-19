// Project root and JSON storage for specialist memory.
import fs from 'node:fs';
import path from 'node:path';

export const root = () => path.resolve(process.env.PMCD_ROOT || process.cwd());
export const nowIso = () => new Date().toISOString();
export function dataDir(brand) {
  if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(String(brand))) throw new Error(`invalid brand id: ${String(brand).slice(0, 40)}`);
  return path.join(root(), 'brands', brand, 'data');
}
export function atomicWrite(file, content) { const tmp = `${file}.${process.pid}.tmp`; fs.writeFileSync(tmp, content); fs.renameSync(tmp, file); }
