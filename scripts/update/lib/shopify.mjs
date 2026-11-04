// Shopify CLI helpers for push.mjs: run the CLI, list themes, parse the error boxes `theme push` prints.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { readThemeInfo } from './theme-files.mjs';

const ANSI = /\x1b\[[0-9;]*[A-Za-z]/g;
// On Windows the CLI is shopify.cmd, which Node can only spawn through a shell: quote every argument.
const q = (a) => (process.platform === 'win32' ? `"${String(a).replace(/"/g, '""')}"` : `'${String(a).replace(/'/g, `'\\''`)}'`);

/** Run `shopify <args>` non-interactively. Returns { status, out } with ANSI codes stripped. */
export function shopify(args, { timeout = 20 * 60 * 1000 } = {}) {
  const r = spawnSync(['shopify', ...args.map(q)].join(' '), {
    shell: true,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout,
    maxBuffer: 1e8,
    env: { ...process.env, SHOPIFY_CLI_NO_ANALYTICS: '1' },
  });
  return { status: r.status ?? 1, out: `${r.stdout || ''}\n${r.stderr || ''}`.replace(ANSI, '') };
}

/** Themes of a store: [{ id, name, role }]. */
export function listThemes(shop) {
  const { status, out } = shopify(['theme', 'list', '--store', shop, '--json'], { timeout: 120000 });
  const i = out.indexOf('[');
  const j = out.lastIndexOf(']');
  if (status !== 0 || i < 0 || j < i) throw new Error(`shopify theme list failed:\n${out.trim()}`);
  return JSON.parse(out.slice(i, j + 1));
}

/**
 * Problems reported by `shopify theme push`. Each is printed as a box:
 *   ╭─ error ──╮
 *   │  templates/collection.json  │
 *   │  Setting 'x' is invalid. …  │
 *   ╰──────────╯
 * Returns [{ level: 'error' | 'warning', file, message }].
 */
export function parsePushProblems(text) {
  const problems = [];
  for (const m of text.replace(ANSI, '').matchAll(/╭─\s*(\w+)[^\n]*\n([\s\S]*?)╰/g)) {
    const lines = m[2]
      .split('\n')
      .map((l) => l.replace(/^\s*│/, '').replace(/│\s*$/, '').trim())
      .filter(Boolean);
    if (!lines.length) continue;
    const hasFile = /^[\w.-]+\/[^\s]+\.\w+$/.test(lines[0]);
    problems.push({
      level: /warn/i.test(m[1]) ? 'warning' : 'error',
      file: hasFile ? lines[0] : null,
      message: (hasFile ? lines.slice(1) : lines).join(' '),
    });
  }
  // JSON lines: {"type":"diagnostic","level":"error",…} and the final {"theme":{…,"warning":"… was pushed with errors"}}.
  // The CLI exits 0 even when files were rejected, so this is the safety net if the box format changes.
  for (const line of text.split('\n')) {
    if (!line.trim().startsWith('{')) continue;
    let j;
    try {
      j = JSON.parse(line.trim());
    } catch {
      continue;
    }
    if (j.type === 'diagnostic' && j.level === 'error') problems.push({ level: 'error', file: null, message: j.message });
    const w = j.theme?.warning;
    if (w && /with errors/i.test(w) && !problems.some((p) => p.level === 'error')) problems.push({ level: 'error', file: null, message: `${w} (see push.log)` });
  }
  return problems;
}

/**
 * Copies Shopify made with the admin "Update" button ("Updated copy of <name>", possibly cut to "..." by
 * the CLI) of any of the given themes. Only unpublished copies that finished processing.
 */
export function updatedCopies(themes, ofNames) {
  const wanted = ofNames.filter(Boolean).map((n) => `Updated copy of ${n}`);
  const matches = (name) => wanted.some((w) => name === w || (name.endsWith('...') && w.startsWith(name.slice(0, -3))));
  return themes.filter((t) => t.role === 'unpublished' && !t.processing && matches(t.name));
}

/** theme_info ({ name, version, author }) of a theme on the store, read by pulling only settings_schema.json. */
export function remoteThemeInfo(shop, themeId) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'theme-info-'));
  try {
    const pull = shopify(['theme', 'pull', '--store', shop, '--theme', String(themeId), '--path', tmp, '--only', 'config/settings_schema.json'], { timeout: 300000 });
    const info = readThemeInfo(tmp);
    if (!info) throw new Error(`could not read theme_info of theme ${themeId} (pull exit ${pull.status}):\n${pull.out.trim().split('\n').slice(-5).join('\n')}`);
    return info;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/** Theme id from `theme push --json` output ({"theme":{"id":…}}), or null. */
export function pushedThemeId(text) {
  const m = text.match(/"theme"\s*:\s*\{[^}]*?"id"\s*:\s*(\d+)/);
  return m ? m[1] : null;
}
