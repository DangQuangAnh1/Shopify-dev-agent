#!/usr/bin/env node
// B6: copy the live theme's content JSON into the dev work dir so the dev theme shows the real store content.
//   1. bash scripts/theme-pull.sh <store> <live_id> jobs/<JOB>/live     (read-only pull of live → live/work)
//   2. bash scripts/theme-pull.sh <store> <dev_id>  jobs/<JOB>          (dev theme → work)
//   3. node .claude/skills/sda-core/scripts/sync-live.mjs jobs/<JOB>                           → copies, commits "sync from live", writes sync.json
// Copied: config/settings_data.json, templates/**/*.json, sections/*.json (section groups).
// A file is SKIPPED when it uses a section or block type the dev theme does not have (sections/<type>.liquid,
// blocks/<type>.liquid for theme blocks) — pushing it would break the dev template. App blocks (shopify://apps/…) are kept.
// Synced files equal the live copy, so .claude/skills/sda-core/scripts/dev-guard.mjs does not count them in the task's size.
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname, relative } from 'node:path';

const job = process.argv[2];
if (!job) { console.error('usage: node .claude/skills/sda-core/scripts/sync-live.mjs <job_dir>'); process.exit(2); }
const live = join(job, 'live', 'work');
const work = join(job, 'work');
for (const d of [live, work]) if (!existsSync(join(d, '.git'))) { console.error(`missing pulled theme: ${d}`); process.exit(2); }

const list = (dir, re) => {
  const out = [];
  const walk = (d) => { if (!existsSync(d)) return; for (const e of readdirSync(d)) { const p = join(d, e); statSync(p).isDirectory() ? walk(p) : re.test(p) && out.push(relative(live, p).split('\\').join('/')); } };
  walk(join(live, dir));
  return out;
};
const candidates = [
  ...(existsSync(join(live, 'config/settings_data.json')) ? ['config/settings_data.json'] : []),
  ...list('templates', /\.json$/), ...list('sections', /\.json$/),
];
const parse = (t) => JSON.parse(t.replace(/^\uFEFF/, '').replace(/^\s*\/\*[\s\S]*?\*\/\s*/, ''));

function typesIn(node, sections, blocks) {
  if (Array.isArray(node)) { node.forEach((n) => typesIn(n, sections, blocks)); return; }
  if (!node || typeof node !== 'object') return;
  if (node.sections && typeof node.sections === 'object') {
    for (const s of Object.values(node.sections)) {
      if (s?.type && !String(s.type).startsWith('shopify://')) sections.add(s.type);
      for (const b of Object.values(s?.blocks || {})) collectBlocks(b, blocks);
    }
  }
  for (const v of Object.values(node)) if (v && typeof v === 'object') typesIn(v, sections, blocks);
}
function collectBlocks(b, blocks) {
  if (!b?.type) return;
  if (!String(b.type).startsWith('shopify://') && !b.type.startsWith('@')) blocks.add(b.type);
  for (const c of Object.values(b.blocks || {})) collectBlocks(c, blocks);
}

const copied = []; const skipped = []; const same = [];
for (const f of candidates) {
  const src = readFileSync(join(live, f), 'utf8');
  const dst = join(work, f);
  if (existsSync(dst) && readFileSync(dst, 'utf8') === src) { same.push(f); continue; }
  if (f !== 'config/settings_data.json') {
    let j; try { j = parse(src); } catch (e) { skipped.push({ file: f, why: `invalid JSON on live: ${e.message}` }); continue; }
    const sections = new Set(); const blocks = new Set();
    typesIn(j, sections, blocks);
    const missingS = [...sections].filter((t) => !existsSync(join(work, 'sections', `${t}.liquid`)));
    // Block types are either section-local (defined in the section schema) or theme blocks (blocks/<type>.liquid):
    // only flag a type when the dev theme has a blocks/ folder and the live theme has that file there.
    const missingB = [...blocks].filter((t) => existsSync(join(live, 'blocks', `${t}.liquid`)) && !existsSync(join(work, 'blocks', `${t}.liquid`)));
    if (missingS.length || missingB.length) {
      skipped.push({ file: f, why: `dev theme lacks ${[...missingS.map((t) => 'sections/' + t), ...missingB.map((t) => 'blocks/' + t)].join(', ')}` });
      continue;
    }
  }
  mkdirSync(dirname(dst), { recursive: true });
  writeFileSync(dst, src);
  copied.push(f);
}
if (copied.length) {
  execFileSync('git', ['-C', work, 'add', '-A', '--', ...copied]);
  execFileSync('git', ['-C', work, '-c', 'user.name=ai-agent', '-c', 'user.email=ai-agent@local', 'commit', '-qm', 'sync from live']);
}
writeFileSync(join(job, 'sync.json'), JSON.stringify({ at: new Date().toISOString(), copied, skipped, unchanged: same.length }, null, 2) + '\n');
console.log(`SYNC: ${copied.length} copied, ${skipped.length} skipped, ${same.length} already equal`);
for (const s of skipped) console.log(`  SKIP ${s.file}: ${s.why}`);
