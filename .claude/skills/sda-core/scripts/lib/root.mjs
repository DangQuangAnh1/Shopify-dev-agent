// Agent root = the folder that holds `.claude/` and the support agent's `scripts/` (theme-pull.sh, push-guard.sh…).
// Skill installed in the project (<root>/.claude/skills/…) → that root. Installed elsewhere (e.g. ~/.claude/skills)
// → the current directory, which must be the agent root (Claude Code runs from it).
import { existsSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const isAgent = (d) => existsSync(join(d, 'scripts', 'theme-info.sh'));

export function agentRoot() {
  let d = dirname(fileURLToPath(import.meta.url));
  for (;;) {
    const up = dirname(d);
    if (up === d) break;
    if (basename(d) === '.claude') { if (isAgent(up)) return up; break; }
    d = up;
  }
  return process.cwd();
}

export const ROOT = agentRoot();
