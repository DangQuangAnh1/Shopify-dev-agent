#!/usr/bin/env node
// Effective config for the dev agent: <agent root>/scripts/config.mjs (support agent) + defaults of the dev keys below.
// config/agent.json is operator-edited; missing keys fall back to SDA_DEFAULTS.
//   node .claude/skills/sda-core/scripts/config.mjs dev.push.maxFiles   → prints the value
//   import { config } from './config.mjs'
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ROOT } from './lib/root.mjs';

export const SDA_DEFAULTS = {
  dev: {
    projects: [],                                    // PMS task-key prefixes routed to /xu-ly-dev
    push: { maxFiles: 10, maxLines: 300, cumulative: true },
    postToPms: false,                                // false = draft jobs/<JOB>/pms-reply.md only
    pushToLive: false,                               // dev tasks never push to live
    requireApprovalForLarge: true,
  },
  learnings: { repoPath: 'knowledge' },
};

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const merge = (a, b) => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b || {})) out[k] = isObj(v) && isObj(a[k]) ? merge(a[k], v) : v;
  return out;
};

// Support agent config (its own defaults + config/agent.json); without it, read config/agent.json directly.
let base = {};
const supportConfig = join(ROOT, 'scripts', 'config.mjs');
if (existsSync(supportConfig)) base = (await import(pathToFileURL(supportConfig).href)).config;
else { try { base = JSON.parse(readFileSync(join(ROOT, 'config', 'agent.json'), 'utf8')); } catch { /* defaults only */ } }
// Project mode (project.local.json, written by project.mjs setup): lessons go straight into the MAIN agent's store.
let projectLocal = {};
try { projectLocal = JSON.parse(readFileSync(join(ROOT, 'project.local.json'), 'utf8')); } catch { /* not in project mode */ }
export const config = merge(merge(SDA_DEFAULTS, base),
  projectLocal.learningsRepoPath ? { learnings: { repoPath: projectLocal.learningsRepoPath } } : {});

export const get = (key) => key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), config);

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const key = process.argv[2];
  if (!key) { console.log(JSON.stringify(config, null, 2)); process.exit(0); }
  const v = get(key);
  if (v === undefined) { console.error(`unknown config key: ${key}`); process.exit(2); }
  console.log(typeof v === 'object' ? JSON.stringify(v) : v);
}
