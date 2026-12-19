#!/usr/bin/env node
// PreToolUse guard for PMC Design Harness. Deterministic, zero tokens. Defence in depth, NOT a sandbox.
// Exit 2 = blocked (reason on stderr). "ask" = the person decides. Configuration: .claude/guard.json in the project (optional).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const DEFAULTS = Object.freeze({
  denyRead: ['(^|/)\\.env(\\.(?!example)[^/]*)?$', '\\.(pem|key|p12|pfx|token)$', '(^|/)secrets?(/|$)', '(^|/)credentials[^/]*\\.json$', '(^|/)\\.ssh(/|$)'],
  denyCommands: ['\\brm\\s+(-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r)\\b', '\\bRemove-Item\\b.*-Recurse', '\\bgit\\s+push\\b.*(--force|\\s-f\\b)', '\\bgit\\s+reset\\s+--hard\\b', '\\bgit\\s+clean\\s+-[a-z]*f'],
  askCommands: ['\\bgit\\s+push\\b', '\\b(npm|pnpm|yarn)\\s+(i|install|add|publish)\\b', '\\bpip3?\\s+install\\b', '\\b(curl|wget|Invoke-WebRequest)\\b'],
});

export function loadRules(cwd) {
  let extra = {}; try { extra = JSON.parse(fs.readFileSync(path.join(cwd, '.claude', 'guard.json'), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw new Error(`guard.json is unreadable: ${e.message}`); }
  // A project can only ADD rules; it cannot remove the defaults.
  return Object.fromEntries(Object.entries(DEFAULTS).map(([k, v]) => [k, [...v, ...(extra[k] ?? [])].map((s) => new RegExp(s, 'i'))]));
}
const plain = (p) => String(p).replace(/\\/g, '/').replace(/[*?{}]/g, '');
// "*.{pem,key}" is tested as ".pem" and ".key".
const expand = (p) => { const m = /^(.*)\{([^{}]*)\}(.*)$/.exec(String(p)); return m ? m[2].split(',').flatMap((x) => expand(m[1] + x + m[3])) : [plain(p)]; };
export function decide(input, rules) {
  const tool = input.tool_name ?? ''; const ti = input.tool_input ?? {};
  // Search filters count as paths: wildcards are dropped so ".env*" or "**/*.pem" still match.
  const paths = [ti.file_path, ti.path, ti.notebook_path, ti.glob, tool === 'Glob' ? ti.pattern : null].filter(Boolean).flatMap(expand);
  if (paths.some((p) => rules.denyRead.some((r) => r.test(p)))) return { action: 'deny', reason: 'secret or credential file' };
  if (tool === 'Bash' || tool === 'PowerShell') {
    const c = String(ti.command ?? '');
    if (rules.denyCommands.some((r) => r.test(c))) return { action: 'deny', reason: 'destructive command' };
    if (c.split(/[\s"'=<>|;&()]+/).some((w) => w && expand(w).some((v) => rules.denyRead.some((r) => r.test(v))))) return { action: 'deny', reason: 'command touches a secret or credential file' };
    if (rules.askCommands.some((r) => r.test(c))) return { action: 'ask', reason: 'publishes, installs or downloads: needs your confirmation' };
  }
  return { action: 'pass' };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  let raw = ''; for await (const chunk of process.stdin) raw += chunk;
  try {
    const input = JSON.parse(raw); const d = decide(input, loadRules(input.cwd ?? process.cwd()));
    if (d.action === 'deny') { console.error(`PMC guard: ${d.reason}`); process.exit(2); }
    if (d.action === 'ask') console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: `PMC guard: ${d.reason}` } }));
  } catch (e) { console.error(`PMC guard failed closed: ${e.message}`); process.exit(2); }
}
