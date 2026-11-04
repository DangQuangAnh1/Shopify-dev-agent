import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { die } from './args.mjs';

// Project root. THEME_AGENT_HOME overrides it (used by tests).
export const ROOT = process.env.THEME_AGENT_HOME
  ? path.resolve(process.env.THEME_AGENT_HOME)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..'); // scripts/update/lib → project root

export const TOOL_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..'); // scripts/update/lib → project root

export const rel = (p) => path.relative(ROOT, p).replace(/\\/g, '/');

export function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}

export function themeConfig(name) {
  const file = path.join(ROOT, 'config', 'themes.json');
  if (!fs.existsSync(file)) die(`missing ${rel(file)}`);
  const all = readJson(file);
  const cfg = all[name];
  if (!cfg) die(`theme "${name}" not found in config/themes.json (have: ${Object.keys(all).join(', ')})`);
  const workspace = path.resolve(ROOT, cfg.workspace || `workspaces/${name}`);
  return {
    name,
    srcDir: 'src',
    pushExclude: [],
    ...cfg,
    workspace,
    repo: path.join(workspace, 'repo'),
    worktrees: path.join(workspace, 'stores'),
    dist: path.join(workspace, 'dist'),
    pulls: path.join(workspace, 'pulls'),
  };
}

export const storeDir = (handle) => path.join(ROOT, 'stores', handle);
export const storeFile = (handle) => path.join(storeDir(handle), 'store.json');

export function loadStore(handle) {
  const f = storeFile(handle);
  if (!fs.existsSync(f)) die(`store "${handle}" unknown (missing ${rel(f)}); run scripts/update/update.mjs first`);
  return readJson(f);
}

export function saveStore(store) {
  writeJson(storeFile(store.handle), store);
}

/** Resolve everything needed to work on a store. */
export function storeContext(handle) {
  const store = loadStore(handle);
  const tc = themeConfig(store.theme);
  const wt = path.join(tc.worktrees, handle);
  return { store, tc, wt, src: path.join(wt, tc.srcDir) };
}

export function updateDir(handle, to) {
  return path.join(storeDir(handle), 'updates', to);
}
