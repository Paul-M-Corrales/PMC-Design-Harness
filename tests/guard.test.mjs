import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { decide, loadRules } from '../hooks/guard.mjs';

const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'pmcd-guard-'));
const rules = loadRules(empty);
const act = (tool_name, tool_input) => decide({ tool_name, tool_input }, rules).action;

test('secrets are never read', () => {
  for (const file_path of ['/p/.env', '/p/.env.local', 'C:\\p\\secrets\\a.txt', '/home/u/.ssh/id_rsa', '/p/key.pem']) assert.equal(act('Read', { file_path }), 'deny', file_path);
  assert.equal(act('Read', { file_path: '/p/.env.example' }), 'pass');
  assert.equal(act('Bash', { command: 'cat .env' }), 'deny');
});
test('search filters count as paths', () => {
  assert.equal(act('Grep', { path: '.', glob: '.env*', pattern: 'x' }), 'deny');
  assert.equal(act('Glob', { pattern: '**/*.pem' }), 'deny');
  assert.equal(act('Glob', { pattern: '*.{pem,key}' }), 'deny');
  assert.equal(act('Bash', { command: 'cat .env*' }), 'deny');
  assert.equal(act('Grep', { pattern: '.env', glob: '*.py' }), 'pass');
});
test('destructive commands are blocked, publishing and installs ask', () => {
  for (const command of ['rm -rf out', 'git push --force', 'git reset --hard', 'Remove-Item x -Recurse']) assert.equal(act('Bash', { command }), 'deny', command);
  for (const command of ['git push origin main', 'npm install x', 'pip install y', 'curl https://example.com']) assert.equal(act('Bash', { command }), 'ask', command);
  assert.equal(act('Bash', { command: 'ffmpeg -i a.wav b.mp3' }), 'pass');
  assert.equal(act('Bash', { command: 'node bin/pmcd.mjs render scene.json' }), 'pass');
});
test('a project can add rules but not remove the defaults', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'pmcd-guard-')); fs.mkdirSync(path.join(d, '.claude'));
  fs.writeFileSync(path.join(d, '.claude', 'guard.json'), JSON.stringify({ denyRead: [], denyCommands: ['\\bshutdown\\b'] }));
  const r = loadRules(d);
  assert.equal(decide({ tool_name: 'Bash', tool_input: { command: 'shutdown now' } }, r).action, 'deny');
  assert.equal(decide({ tool_name: 'Read', tool_input: { file_path: '.env' } }, r).action, 'deny');
});
test('as a hook it exits 2 on deny and fails closed on bad input', () => {
  const run = (input) => spawnSync(process.execPath, [path.resolve(import.meta.dirname, '..', 'hooks', 'guard.mjs')], { input, encoding: 'utf8' });
  assert.equal(run(JSON.stringify({ cwd: empty, tool_name: 'Read', tool_input: { file_path: '.env' } })).status, 2);
  assert.equal(run(JSON.stringify({ cwd: empty, tool_name: 'Read', tool_input: { file_path: 'a.txt' } })).status, 0);
  assert.equal(run('not json').status, 2);
});
