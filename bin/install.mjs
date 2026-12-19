#!/usr/bin/env node
// Installs PMC Design Harness into one project. Never touches the user's global configuration.
//   node bin/install.mjs --target <project> [--vendor] [--dry-run] [--force]
//   node bin/install.mjs --target <project> --uninstall
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const HARNESS = path.resolve(import.meta.dirname, '..');
const argv = process.argv.slice(2);
const has = (f) => argv.includes(`--${f}`);
const value = (f) => { const i = argv.indexOf(`--${f}`); return i < 0 ? null : argv[i + 1]; };
const target = value('target');
if (!target || !fs.existsSync(target) || !fs.statSync(target).isDirectory()) { console.error('usage: node bin/install.mjs --target <existing project folder> [--vendor] [--dry-run] [--force] [--uninstall]'); process.exit(2); }
const T = path.resolve(target);
if (T === HARNESS) { console.error('the target must be another project, not the harness itself'); process.exit(2); }

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
// Refuse to write through a link or junction that leaves the target project.
const inside = (f) => { let d = f; while (!fs.lstatSync(d, { throwIfNoEntry: false })) d = path.dirname(d); let r; try { r = fs.realpathSync(d); } catch { r = ''; } const t = fs.realpathSync(T); if (r !== t && !r.startsWith(t + path.sep)) { console.error(`refused: ${f} points outside the project (link or junction)`); process.exit(1); } return f; };
const manifestFile = path.join(T, '.claude', 'pmc-design.json');
const previous = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, 'utf8')) : { files: {} };

if (has('uninstall')) {
  let kept = 0;
  for (const [rel, hash] of Object.entries(previous.files)) {
    const f = path.join(T, rel); if (!path.resolve(f).startsWith(T + path.sep) || !fs.existsSync(f)) continue; inside(f);
    if (sha(fs.readFileSync(f)) !== hash) { console.log(`kept (modified by you): ${rel}`); kept++; continue; }
    if (!has('dry-run')) fs.rmSync(f);
  }
  if (!has('dry-run')) fs.rmSync(manifestFile, { force: true });
  console.log(`uninstalled${kept ? `, ${kept} modified file(s) kept` : ''}${has('dry-run') ? ' (dry run)' : ''}`);
  process.exit(0);
}

const plan = [];
const add = (from, rel) => plan.push({ rel: rel.split(path.sep).join('/'), data: fs.readFileSync(from) });
for (const f of walk(path.join(HARNESS, 'agents'))) add(f, path.join('.claude', 'agents', path.basename(f)));
for (const f of walk(path.join(HARNESS, 'skills'))) add(f, path.join('.claude', 'skills', path.relative(path.join(HARNESS, 'skills'), f)));
add(path.join(HARNESS, 'hooks', 'guard.mjs'), path.join('.claude', 'hooks', 'pmc-design-guard.mjs'));
if (has('vendor')) {
  for (const dir of ['engine', 'bin']) for (const f of walk(path.join(HARNESS, dir))) if (!f.includes('__pycache__')) add(f, path.join('.pmc-design', path.relative(HARNESS, f)));
  for (const f of ['LICENSE', 'package.json', 'docs/scene-format.md']) add(path.join(HARNESS, f), path.join('.pmc-design', f));
}

const conflicts = plan.filter((p) => { const f = path.join(T, p.rel); if (!fs.existsSync(f)) return false; const now = sha(fs.readFileSync(f)); return now !== sha(p.data) && now !== previous.files[p.rel]; });
if (conflicts.length && !has('force')) { console.error(`these files exist and differ; nothing was written (use --force to overwrite):\n  ${conflicts.map((c) => c.rel).join('\n  ')}`); process.exit(1); }
for (const p of plan) inside(path.join(T, p.rel));
for (const f of ['pmc-design.json', 'settings.json']) inside(path.join(T, '.claude', f));
for (const p of plan) { if (has('dry-run')) console.log(`would write ${p.rel}`); else { const f = path.join(T, p.rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, p.data); } }

const hook = { matcher: 'Read|Edit|Write|Grep|Glob|Bash|PowerShell', hooks: [{ type: 'command', command: 'node "$CLAUDE_PROJECT_DIR/.claude/hooks/pmc-design-guard.mjs"' }] };
const settings = path.join(T, '.claude', 'settings.json');
if (!has('dry-run')) {
  const files = Object.fromEntries(plan.map((p) => [p.rel, sha(p.data)]));
  fs.writeFileSync(manifestFile, JSON.stringify({ harness: has('vendor') ? '.pmc-design' : HARNESS.split(path.sep).join('/'), files }, null, 1) + '\n');
  if (!fs.existsSync(settings)) fs.writeFileSync(settings, JSON.stringify({ hooks: { PreToolUse: [hook] } }, null, 1) + '\n');
  else if (!fs.readFileSync(settings, 'utf8').includes('pmc-design-guard')) console.log(`\n.claude/settings.json already exists and was not changed. To enable the guard add under hooks.PreToolUse:\n${JSON.stringify(hook, null, 1)}`);
}
if (!has('vendor')) console.log('note: .claude/pmc-design.json records the local path of the harness; use --vendor if you will commit it.');
console.log(`${has('dry-run') ? 'planned' : 'installed'} ${plan.length} files into ${T}`);
