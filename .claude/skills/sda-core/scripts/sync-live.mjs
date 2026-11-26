#!/usr/bin/env node
// B6: copy the live theme's content JSON into the dev work dir so the dev theme shows the real store content.
//   1. bash scripts/theme-pull.sh <store> <live_id> jobs/<JOB>/live     (read-only pull of live → live/work)
//   2. bash scripts/theme-pull.sh <store> <dev_id>  jobs/<JOB>          (dev theme → work)
//   3. node .claude/skills/sda-core/scripts/sync-live.mjs jobs/<JOB>    → copies, commits "sync from live", writes sync.json
// Copied: config/settings_data.json, templates/**/*.json, sections/*.json (section groups).
// A file is SKIPPED when it uses a section or theme block type the dev theme does not have — pushing it would break
// the dev template. App blocks (shopify://apps/…) are kept.
// Synced files equal the live copy, so dev-guard.mjs does not count them in the task's size.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { contentFiles, usableWith } from './lib/theme-json.mjs';

const job = process.argv[2];
if (!job) { console.error('usage: node .claude/skills/sda-core/scripts/sync-live.mjs <job_dir>'); process.exit(2); }
const live = join(job, 'live', 'work');
const work = join(job, 'work');
for (const d of [live, work]) if (!existsSync(join(d, '.git'))) { console.error(`missing pulled theme: ${d}`); process.exit(2); }

const copied = []; const skipped = []; const same = [];
for (const f of contentFiles(live)) {
  const src = readFileSync(join(live, f), 'utf8');
  const dst = join(work, f);
  if (existsSync(dst) && readFileSync(dst, 'utf8') === src) { same.push(f); continue; }
  const u = usableWith(f, src, work, live);
  if (!u.ok) { skipped.push({ file: f, why: u.why.replace(/^code lacks/, 'dev theme lacks') }); continue; }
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
