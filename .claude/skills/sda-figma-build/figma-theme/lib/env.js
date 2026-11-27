// Loaded first by every script in .claude/skills/sda-figma-build/figma-theme (replaces the source repo's `require('dotenv').config()`).
// 1. Loads `.env` from the AGENT ROOT (the folder holding `.claude/`; skill installed elsewhere → the cwd). The agent never reads/prints it.
// 2. Accepts a global `--theme-dir=<path>` flag anywhere on the command line (removed from argv before the script
//    parses its positional args) → process.env.SDA_THEME_DIR. Every theme read/write then goes to that folder
//    (the job's `jobs/<JOB>/work`) instead of the source repo's `themes/<store>/<id>/` convention.
const path = require('path');
const fs = require('fs');
function agentRoot() {
  let d = __dirname;
  for (;;) {
    const up = path.dirname(d);
    if (up === d) break;
    if (path.basename(d) === '.claude') { if (fs.existsSync(path.join(up, 'scripts', 'theme-info.sh'))) return up; break; }
    d = up;
  }
  return process.cwd();
}
const AGENT_ROOT = agentRoot();
require('dotenv').config({ quiet: true, path: path.join(AGENT_ROOT, '.env') });
// Several Figma tokens in .env → use one, switch to the next on a 429 (lib/figma-token.js).
require('./figma-token').setup(AGENT_ROOT);
const i = process.argv.findIndex((a) => a.startsWith('--theme-dir='));
if (i !== -1) {
  process.env.SDA_THEME_DIR = path.resolve(process.argv[i].slice('--theme-dir='.length));
  process.argv.splice(i, 1);
}
module.exports = { AGENT_ROOT };
