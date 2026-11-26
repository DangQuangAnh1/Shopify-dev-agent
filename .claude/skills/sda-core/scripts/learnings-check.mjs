#!/usr/bin/env node
// Check lessons in the experience store before they are saved / committed.
//   node .claude/skills/sda-core/scripts/learnings-check.mjs <file.md | dir> [...]
// Exit 0 = ok, 1 = problems (listed), 2 = usage.
//
// 1. Frontmatter (files under solutions/ or pending/, or any file whose frontmatter has `trang_thai`):
//    required fields of docs/shopify-dev-agent-plan.md Mục 4.2, enums theme / loai_task / trang_thai,
//    solutions/ ⇒ trang_thai: da-duyet, pending/ ⇒ trang_thai: cho-duyet.
// 2. No customer data / secrets in ANY .md (lessons, projects/<code>/index.md, rules-proposed.md):
//    emails, phone numbers, order numbers, *.myshopify.com and other store domains, Shopify / Figma / GitLab
//    tokens, password values. README.md / TEMPLATE.md only get the PII check.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, basename, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFrontmatter, fold } from './lib/frontmatter.mjs';

export const ENUMS = {
  theme: ['eurus', 'maximize', 'dawn', 'khac'],
  loai_task: ['support', 'dev', 'custom-app'],
  trang_thai: ['da-duyet', 'cho-duyet'],
};
export const REQUIRED = [
  'theme', 'version', 'phan', 'loai_task', 'trieu_chung', 'nguyen_nhan',
  'cach_sua_duoc_chap_nhan', 'cach_phong', 'nguon', 'trang_thai',
];
const NOT_LESSONS = new Set(['README.md', 'TEMPLATE.md', 'index.md', 'rules-proposed.md']);

// Hosts that may appear in a lesson (docs, tools). Anything else that looks like a domain is treated as a store domain.
const ALLOWED_HOSTS = [
  'shopify.dev', 'help.shopify.com', 'shopify.com', 'community.shopify.com', 'shopify.github.io', 'polaris.shopify.com',
  'support.omnithemes.com', 'omnithemes.com', 'pms.bssgroup.vn', 'github.com', 'gitlab.com', 'developer.mozilla.org',
  'web.dev', 'w3.org', 'www.w3.org', 'figma.com', 'www.figma.com', 'npmjs.com', 'www.npmjs.com', 'example.com',
  'schema.org', 'caniuse.com', 'fonts.google.com', 'fonts.googleapis.com', 'cdn.shopify.com',
];
const hostAllowed = (h) => ALLOWED_HOSTS.some((a) => h === a || h.endsWith('.' + a)) || /(^|\.)x-gitlab\b/.test(h);
const TLD = '(?:com|net|org|shop|store|vn|io|co|uk|us|ca|au|de|fr|in|jp|nl|it|es|eu|asia|online|site|me|info|biz|co\\.uk|com\\.au|com\\.vn)';

export function piiProblems(text) {
  const out = [];
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const hit = (n, what, s) => out.push(`line ${n}: ${what}: ${s.length > 60 ? s.slice(0, 57) + '…' : s}`);
  lines.forEach((line, i) => {
    const n = i + 1;
    const f = fold(line);
    for (const m of line.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g)) hit(n, 'email', m[0]);
    for (const m of line.matchAll(/(?<![\w.#-])(?:\+\d{1,3}[ .-]?\d{2,4}|\(?0\d{1,3}\)?)[ .-]?\d{3,4}[ .-]?\d{3,4}(?![\w.-])/g)) {
      if (m[0].replace(/\D/g, '').length >= 9) hit(n, 'phone number', m[0].trim());
    }
    for (const m of line.matchAll(/(?<![\w&])#\d{4,5}\b(?!\d)/g)) hit(n, 'order number', m[0]);
    for (const m of f.matchAll(/\b(?:order|don hang|ma don)\s*(?:#|no\.?|so|number|id)?\s*:?\s*#?\d{4,}/g)) hit(n, 'order number', m[0]);
    for (const m of line.matchAll(/\b[a-z0-9][a-z0-9-]*\.myshopify\.com\b/gi)) hit(n, 'store domain', m[0]);
    for (const m of line.matchAll(new RegExp(`\\b(?:https?://)?((?:[a-z0-9-]+\\.)+${TLD})\\b(?![\\w-])`, 'gi'))) {
      const host = m[1].toLowerCase();
      if (/\.myshopify\.com$/.test(host) || hostAllowed(host)) continue;
      hit(n, 'domain (store?)', m[0]);
    }
    for (const m of line.matchAll(/\b(?:shp(?:at|ss|ca|pa|tka)_[A-Za-z0-9]{6,}|figd_[A-Za-z0-9_-]{6,}|glpat-[A-Za-z0-9_-]{6,}|sk-[A-Za-z0-9]{16,}|gh[pousr]_[A-Za-z0-9]{16,})/g)) hit(n, 'token', m[0]);
    for (const m of f.matchAll(/\b(?:password|passwd|pass|mat khau|mk|pwd)\s*[:=]\s*\S+/g)) hit(n, 'password', m[0]);
  });
  return out;
}

const isEmpty = (v) => v === undefined || v === null || (Array.isArray(v) ? v.length === 0 : String(v).trim() === '');

export function frontmatterProblems(text, path) {
  const fm = parseFrontmatter(text);
  const out = [];
  if (!fm) return ['no frontmatter (--- … --- block with the lesson fields)'];
  const d = fm.data;
  for (const k of REQUIRED) if (isEmpty(d[k])) out.push(`missing field: ${k}`);
  for (const [k, vals] of Object.entries(ENUMS)) if (!isEmpty(d[k]) && !vals.includes(String(d[k]))) out.push(`${k} must be one of ${vals.join(' | ')} (got "${d[k]}")`);
  if (!isEmpty(d.phan) && !Array.isArray(d.phan)) out.push('phan must be a list, e.g. [header, cart-drawer]');
  if (!isEmpty(d.nguon) && !Array.isArray(d.nguon)) out.push('nguon must be a list, e.g. [PMS-123, commit abc1234]');
  const parts = path.split(sep);
  if (parts.includes('solutions') && d.trang_thai && d.trang_thai !== 'da-duyet') out.push('solutions/ holds approved lessons only (trang_thai: da-duyet) — move it to pending/');
  if (parts.includes('pending') && d.trang_thai && d.trang_thai !== 'cho-duyet') out.push('pending/ lessons must have trang_thai: cho-duyet');
  return out;
}

function walk(p, acc) {
  const st = statSync(p);
  if (st.isDirectory()) {
    for (const e of readdirSync(p)) if (!e.startsWith('.')) walk(join(p, e), acc);
  } else if (p.endsWith('.md')) acc.push(p);
  return acc;
}

export function checkFile(path) {
  const text = readFileSync(path, 'utf8');
  const problems = piiProblems(text);
  const parts = path.split(sep);
  const fm = parseFrontmatter(text);
  const isLesson = !NOT_LESSONS.has(basename(path)) && (parts.includes('solutions') || parts.includes('pending') || (fm && 'trang_thai' in fm.data));
  if (isLesson) problems.unshift(...frontmatterProblems(text, path));
  return problems;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  if (!args.length) { console.error('usage: node .claude/skills/sda-core/scripts/learnings-check.mjs <file.md|dir> [...]'); process.exit(2); }
  let files = [];
  for (const a of args) {
    if (!existsSync(a)) { console.error(`not found: ${a}`); process.exit(2); }
    files = files.concat(walk(a, []));
  }
  let bad = 0;
  for (const f of files) {
    const p = checkFile(f);
    if (p.length) { bad++; console.log(`FAIL ${f}`); for (const x of p) console.log(`  - ${x}`); }
  }
  console.log(bad ? `${bad}/${files.length} file(s) with problems — fix them before saving (no customer data in knowledge/)` : `OK: ${files.length} file(s) checked`);
  process.exit(bad ? 1 : 0);
}
