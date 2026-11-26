#!/usr/bin/env node
// Search the experience store (knowledge/solutions + knowledge/pending). Read-only.
//   node .claude/skills/sda-core/scripts/learnings-search.mjs "<query>" [--theme eurus] [--phan header] [--loai dev] [--limit 10] [--root <dir>]
// Matching: every query word (diacritics ignored) found in frontmatter or body counts 1 point; frontmatter
// filters must match exactly (phan = one of the list). Prints the best matches first:
//   <score> | <path> | <trang_thai> | <trieu_chung>
// Pending lessons are marked "CHO DUYET — không dùng làm hướng dẫn" (show both options in the handoff instead).
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, dirname, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFrontmatter, fold } from './lib/frontmatter.mjs';

import { ROOT } from './lib/root.mjs';
const args = process.argv.slice(2);
const opt = {};
const words = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a.startsWith('--')) { opt[a.slice(2)] = args[++i]; continue; }
  words.push(a);
}
const query = words.join(' ').trim();
if (!query && !opt.theme && !opt.phan && !opt.loai) {
  console.error('usage: node .claude/skills/sda-core/scripts/learnings-search.mjs "<query>" [--theme x] [--phan y] [--loai support|dev|custom-app] [--limit n] [--root dir]');
  process.exit(2);
}

let repo = opt.root;
if (!repo) {
  try { repo = (await import('./config.mjs')).get('learnings.repoPath'); } catch { repo = 'knowledge'; }
}
const base = isAbsolute(repo) ? repo : join(ROOT, repo);
if (!existsSync(base)) { console.log(`Kho chưa có (${base}). Chạy node .claude/skills/sda-core/scripts/learnings-init.mjs hoặc clone kho vào đó.`); process.exit(0); }

const files = [];
const walk = (p) => {
  if (!existsSync(p)) return;
  for (const e of readdirSync(p)) {
    if (e.startsWith('.')) continue;
    const f = join(p, e);
    if (statSync(f).isDirectory()) walk(f); else if (e.endsWith('.md') && e !== 'README.md') files.push(f);
  }
};
walk(join(base, 'solutions'));
walk(join(base, 'pending'));

const terms = [...new Set(fold(query).split(/[^a-z0-9_.-]+/).filter((w) => w.length >= 2))];
const eqf = (a, b) => fold(a) === fold(b);
const results = [];
for (const f of files) {
  const text = readFileSync(f, 'utf8');
  const fm = parseFrontmatter(text);
  const d = fm ? fm.data : {};
  if (opt.theme && !eqf(d.theme || '', opt.theme)) continue;
  if (opt.loai && !eqf(d.loai_task || '', opt.loai)) continue;
  if (opt.phan) {
    const ph = Array.isArray(d.phan) ? d.phan : [d.phan || ''];
    if (!ph.some((p) => eqf(p, opt.phan))) continue;
  }
  const hay = fold(text);
  const score = terms.filter((t) => hay.includes(t)).length;
  if (terms.length && score === 0) continue;
  const pending = d.trang_thai === 'cho-duyet' || relative(base, f).startsWith('pending');
  results.push({ score, path: relative(ROOT, f), status: pending ? 'CHO DUYET — không dùng làm hướng dẫn' : (d.trang_thai || '?'), symptom: String(d.trieu_chung || '').replace(/\s+/g, ' ').slice(0, 140) });
}
results.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
const limit = Number(opt.limit || 10);
if (!results.length) { console.log('Không có bài học phù hợp.'); process.exit(0); }
for (const r of results.slice(0, limit)) console.log(`${r.score} | ${r.path} | ${r.status} | ${r.symptom}`);
if (results.length > limit) console.log(`… ${results.length - limit} bài nữa (--limit để xem thêm)`);
