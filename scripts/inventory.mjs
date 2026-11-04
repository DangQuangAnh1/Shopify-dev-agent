#!/usr/bin/env node
// FR-05: liệt kê custom code sẵn có trong theme đã pull, để fix mới không xung đột.
//   node scripts/inventory.mjs <work_dir> [--out <file.md>]
// Quét:
//   - config/settings_data.json: mọi key có tên chứa "css" / "liquid" / "custom_code" / "script" có giá trị
//   - templates/*.json, sections/*-group.json: section/block type custom-liquid / custom_liquid,
//     và setting custom_css của từng section
//   - mọi file có marker /* AI ... */ của các lần sửa trước
import { readFileSync, readdirSync, existsSync, writeFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const args = process.argv.slice(2);
const work = args[0];
const outIdx = args.indexOf('--out');
const out = outIdx >= 0 ? args[outIdx + 1] : null;
if (!work || !existsSync(work)) {
  console.error('usage: node scripts/inventory.mjs <work_dir> [--out file.md]');
  process.exit(2);
}

// File JSON của theme có thể bắt đầu bằng comment /* ... */ do Shopify tự thêm.
function readThemeJson(path) {
  const text = readFileSync(path, 'utf8').replace(/^﻿/, '').replace(/^\s*\/\*[\s\S]*?\*\/\s*/, '');
  return JSON.parse(text);
}

// Không dùng "custom" trần: Eurus có rất nhiều setting kiểu button_custom_color.
// Khớp theo từng đoạn tên key (tách bởi _ / -), để "description" không dính "script".
const KEY_RE = /(^|[_-])(css|liquid|custom_code|custom_html|script|scripts)([_-]|$)/i;
const findings = [];

function isEmpty(v) {
  return v == null || v === '' || v === false || (Array.isArray(v) && v.length === 0);
}
function show(v) {
  const s = Array.isArray(v) ? v.join('\n') : typeof v === 'string' ? v : JSON.stringify(v);
  return s.length > 4000 ? s.slice(0, 4000) + '\n…(cắt bớt)' : s;
}

function walk(node, path, file) {
  if (Array.isArray(node)) return node.forEach((v, i) => walk(v, `${path}[${i}]`, file));
  if (!node || typeof node !== 'object') return;
  if (typeof node.type === 'string' && /custom[-_]?liquid|custom[-_]?html|custom[-_]?code/i.test(node.type)) {
    const s = node.settings ?? {};
    const values = Object.values(s).filter((v) => typeof v === 'string' && v.trim());
    findings.push({ file, path, kind: `section/block type "${node.type}"${node.disabled ? ' (disabled)' : ''}`, value: values.length ? values.join('\n---\n') : show(s) });
    return;
  }
  for (const [k, v] of Object.entries(node)) {
    const p = path ? `${path}.${k}` : k;
    if (KEY_RE.test(k) && typeof v !== 'object' && !isEmpty(v) && typeof v !== 'boolean') {
      findings.push({ file, path: p, kind: `setting "${k}"`, value: show(v) });
    } else if (k === 'custom_css' && !isEmpty(v)) {
      findings.push({ file, path: p, kind: 'custom_css', value: show(v) });
    } else {
      walk(v, p, file);
    }
  }
}

function listFiles(dir, pred) {
  const d = join(work, dir);
  if (!existsSync(d)) return [];
  return readdirSync(d).filter(pred).map((f) => join(d, f));
}

const jsonFiles = [
  join(work, 'config', 'settings_data.json'),
  ...listFiles('templates', (f) => f.endsWith('.json')),
  ...listFiles('templates/customers', (f) => f.endsWith('.json')),
  ...listFiles('sections', (f) => f.endsWith('.json')),
].filter(existsSync);

for (const f of jsonFiles) {
  try {
    walk(readThemeJson(f), '', relative(work, f).replace(/\\/g, '/'));
  } catch (e) {
    findings.push({ file: relative(work, f), path: '', kind: 'PARSE ERROR', value: e.message });
  }
}

// Marker của các lần AI sửa trước.
const markers = [];
function scanMarkers(dir) {
  for (const name of readdirSync(dir)) {
    if (name === '.git' || name === 'node_modules') continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { scanMarkers(p); continue; }
    if (!/\.(liquid|css|js|json)$/.test(name)) continue;
    const lines = readFileSync(p, 'utf8').split('\n');
    lines.forEach((l, i) => { if (/\/\*\s*AI\s+[\w-]+#/.test(l)) markers.push(`${relative(work, p).replace(/\\/g, '/')}:${i + 1}: ${l.trim()}`); });
  }
}
scanMarkers(work);

let md = `# Inventory custom code\n\nWork dir: \`${work}\`\n\n`;
md += `## Custom CSS / Custom Liquid (${findings.length})\n\n`;
if (!findings.length) md += '_Không có._\n\n';
for (const f of findings) {
  md += `### ${f.file} — ${f.kind}\n\`${f.path}\`\n\n\`\`\`\n${f.value}\n\`\`\`\n\n`;
}
md += `## Marker "/* AI … */" từ lần sửa trước (${markers.length})\n\n`;
md += markers.length ? markers.map((m) => `- ${m}`).join('\n') + '\n' : '_Không có._\n';

if (out) {
  writeFileSync(out, md);
  console.log(`OK: ${findings.length} mục custom code, ${markers.length} marker → ${out}`);
} else {
  process.stdout.write(md);
}
