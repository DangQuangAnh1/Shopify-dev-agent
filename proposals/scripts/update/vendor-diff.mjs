#!/usr/bin/env node
// Summarize breaking-ish vendor changes between two versions: renamed/deleted files,
// removed snippets, section schema setting/block changes, global settings changes.
// Output feeds themes/<theme>/KNOWLEDGE.md and JSON data migrations.
//
// Usage: node scripts/update/vendor-diff.mjs --theme eurus --from 7.2.0 --to 8.0.0
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs, need, die } from './lib/args.mjs';
import { themeConfig, ROOT, rel } from './lib/config.mjs';
import { git, parseNameStatusZ, showFile, refExists, tagRef } from './lib/git.mjs';
import { extractSchema } from './lib/liquid.mjs';

const args = parseArgs();
need(args, 'theme', 'from', 'to');
const tc = themeConfig(args.theme);
const A = tagRef(args.from);
const B = tagRef(args.to);
for (const r of [A, B]) if (!refExists(tc.repo, r)) die(`${r} not found`);
const S = tc.srcDir.replace(/\/$/, '');
const strip = (p) => p.slice(S.length + 1);

const changes = parseNameStatusZ(git(['diff', '--name-status', '-z', '-M', A, B, '--', S], { cwd: tc.repo }).out);
const by = (s) => changes.filter((c) => c.status === s);

const schemaAt = (ref, p) => {
  const t = showFile(tc.repo, ref, p);
  return t ? extractSchema(t).schema || null : null;
};
const ids = (sch) => new Set((sch?.settings || []).map((s) => s.id).filter(Boolean));
const types = (sch) => new Set((sch?.blocks || []).map((b) => b.type));
const minus = (a, b) => [...a].filter((x) => !b.has(x));

const schemaChanges = [];
for (const c of changes) {
  if (!/\/(sections|blocks)\/[^/]+\.liquid$/.test(c.path) || !['M', 'R'].includes(c.status)) continue;
  const a = schemaAt(A, c.oldPath || c.path);
  const b = schemaAt(B, c.path);
  if (!a || !b) continue;
  const d = {
    file: strip(c.path),
    settingsRemoved: minus(ids(a), ids(b)),
    settingsAdded: minus(ids(b), ids(a)),
    blocksRemoved: minus(types(a), types(b)),
    blocksAdded: minus(types(b), types(a)),
  };
  if (d.settingsRemoved.length || d.settingsAdded.length || d.blocksRemoved.length || d.blocksAdded.length) schemaChanges.push(d);
}

const globalIds = (ref) => {
  try {
    const arr = JSON.parse(showFile(tc.repo, ref, `${S}/config/settings_schema.json`) || '[]');
    return new Set(arr.flatMap((g) => (g.settings || []).map((s) => s.id)).filter(Boolean));
  } catch {
    return new Set();
  }
};
const ga = globalIds(A);
const gb = globalIds(B);

const L = [`# ${tc.name} ${args.from} → ${args.to}: vendor changes`, '', `Generated ${new Date().toISOString()} by scripts/vendor-diff.mjs`, ''];
L.push(`Files: added ${by('A').length}, modified ${by('M').length}, deleted ${by('D').length}, renamed ${by('R').length}`, '');
const list = (title, arr, f) => {
  if (!arr.length) return;
  L.push(`## ${title} (${arr.length})`, '');
  arr.forEach((x) => L.push(`- ${f(x)}`));
  L.push('');
};
list('Renamed files', by('R'), (c) => `\`${strip(c.oldPath)}\` → \`${strip(c.path)}\` (${c.score}%)`);
list('Deleted files (store code referencing these will break)', by('D'), (c) => `\`${strip(c.path)}\``);
list('Global settings removed (settings_data values become orphaned)', minus(ga, gb), (x) => `\`${x}\``);
list('Global settings added', minus(gb, ga), (x) => `\`${x}\``);
if (schemaChanges.length) {
  L.push(`## Section / block schema changes (${schemaChanges.length})`, '');
  for (const d of schemaChanges) {
    L.push(`### \`${d.file}\``);
    if (d.settingsRemoved.length) L.push(`- settings removed: ${d.settingsRemoved.map((x) => `\`${x}\``).join(', ')}`);
    if (d.settingsAdded.length) L.push(`- settings added: ${d.settingsAdded.map((x) => `\`${x}\``).join(', ')}`);
    if (d.blocksRemoved.length) L.push(`- block types removed: ${d.blocksRemoved.map((x) => `\`${x}\``).join(', ')}`);
    if (d.blocksAdded.length) L.push(`- block types added: ${d.blocksAdded.map((x) => `\`${x}\``).join(', ')}`);
    L.push('');
  }
}
L.push('## Likely renames to confirm', '', '_Removed + added setting ids in the same file are candidates for a rename. Confirm in the vendor changelog/code, then record them in KNOWLEDGE.md → "Setting / section renames"._', '');

const outDir = path.join(ROOT, 'themes', tc.name, 'version-notes');
fs.mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, `${args.from}_to_${args.to}.md`);
fs.writeFileSync(out, L.join('\n'));
console.log(`Wrote ${rel(out)}`);
console.log(`renamed ${by('R').length}, deleted ${by('D').length}, schema changes ${schemaChanges.length}, global settings -${minus(ga, gb).length}/+${minus(gb, ga).length}`);
