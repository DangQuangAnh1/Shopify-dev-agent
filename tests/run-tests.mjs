#!/usr/bin/env node
// `npm test` entry: runs tests/run.sh with Git Bash, so it works from PowerShell/cmd too
// (Windows PowerShell has no `bash` on PATH even when Git for Windows is installed).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const candidates = process.platform === 'win32'
  ? [
      process.env.GIT_BASH,
      'C:\\Program Files\\Git\\bin\\bash.exe',
      'C:\\Program Files (x86)\\Git\\bin\\bash.exe',
      join(process.env.LOCALAPPDATA || '', 'Programs', 'Git', 'bin', 'bash.exe'),
    ]
  : ['bash'];
const bash = candidates.find((c) => c && (c === 'bash' || existsSync(c)));
if (!bash) {
  console.error('Git Bash not found. Install Git for Windows or set GIT_BASH=<path to bash.exe>.');
  process.exit(1);
}
const r = spawnSync(bash, ['tests/run.sh'], { cwd: root, stdio: 'inherit' });
process.exit(r.status ?? 1);
