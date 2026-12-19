// Stops a child process together with its children.
import { execFileSync } from 'node:child_process';

export const treeSpawnOptions = (platform = process.platform) => (platform === 'win32' ? {} : { detached: true });
export function killTree(pid, { platform = process.platform, run = execFileSync, kill = process.kill.bind(process) } = {}) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    if (platform === 'win32') { run('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }); return true; }
    try { kill(-pid, 'SIGKILL'); return true; } catch { kill(pid, 'SIGKILL'); return true; } // grupo propio; si no existe, solo el proceso
  } catch { return false; }
}
export const venvPython = (root = 'tools/venv-tts', platform = process.platform) => (platform === 'win32' ? `${root}/Scripts/python.exe` : `${root}/bin/python`);
