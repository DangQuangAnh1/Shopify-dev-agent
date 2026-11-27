#!/usr/bin/env bash
# Test the estimate skill scripts: sheet-copy.mjs (check / fill, in-place backup) and proposal-xlsx.mjs (evidence
# columns, extra totals). Builds its own small workbooks — no network, no client files.
set -u
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EST="$ROOT/.claude/skills/estimate"
[ -f "$EST/sheet-copy.mjs" ] || { echo "estimate: SKIPPED (skill not installed)"; exit 0; }
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
cat > "$TMP/t.mjs" <<'EOF'
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
const [est, tmp] = process.argv.slice(2);
const P = await import(`${est}/proposal-xlsx.mjs`);
const S = await import(`${est}/sheet-copy.mjs`);
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  FAIL: ' + m); } };
const quiet = (fn) => { const l = console.log; let out = ''; console.log = (s) => { out += s + '\n'; }; try { return [fn(), out]; } finally { console.log = l; } };

// fixture: header row 2, ET col C (one "0,5" stored as text), D empty but formatted, merged C3:C4, SUM total
const sh = new P.Sheet('WBS', [8, 30, 10, 10]);
sh.add(['Title']);
sh.add(['ID', 'Item', 'ET (h)', ''], 1);              // D2 = formatted empty cell
sh.add(['1', 'Header', 2, ''], 2);
sh.add(['2', 'Footer', '', ''], 2);
sh.add(['3', 'Toast', '0,5', ''], 2);
sh.add(['4', 'Menu', 1, ''], 2);
sh.add(['5', 'Search', 3, ''], 2);
sh.add(['', 'Total', { v: 6, f: 'SUM(C3:C7)' }, ''], 5);
sh.merges.push('C3:C4');
const src = `${tmp}/in.xlsx`;
writeFileSync(src, P.workbook([sh]));

// check
const [r] = quiet(() => S.check([src, 'WBS']));
const types = r.warnings.map((w) => w.type);
ok(r.warnings.some((w) => w.type === 'textNumber' && w.ref === 'C5'), 'check: text number "0,5" in C5');
ok(types.includes('mergedRows'), 'check: merged C3:C4');
const sm = r.warnings.find((w) => w.type === 'sumMismatch');
ok(sm && sm.skippedText.length === 1, 'check: SUM skips the text number');

// fill auto: formatted empty D must not push the columns to the right → D, E
writeFileSync(`${tmp}/f.json`, JSON.stringify({ sheet: 'WBS', headerRow: 2, columns: ['AI ET (h)', 'AI Note'], rows: { 3: [1.5, 'a'], 8: [{ f: 'SUM(D3:D7)' }, 'total'] }, styleFrom: ['C', 'B'] }));
const [, o1] = quiet(() => S.fill([src, `${tmp}/out.xlsx`, `${tmp}/f.json`]));
const j1 = JSON.parse(o1.trim().split('\n').pop());
ok(j1.ok && j1.columns === 'D–E', `fill auto → D–E (got ${j1.columns})`);
const [, d1] = quiet(() => S.dump(`${tmp}/out.xlsx`));
ok(/^3: .*D=1\.5 \| E=a/m.test(d1), 'fill: values in row 3');
ok(/^2: .*D=AI ET \(h\) \| E=AI Note/m.test(d1), 'fill: header row');
const x = readFileSync(`${tmp}/out.xlsx`);
ok(x.length > 0, 'fill: file written');

// totals: AI SUM + PM + Open expected + rows without ET + dev total counting "0,5" + ratio flag
writeFileSync(`${tmp}/t.json`, JSON.stringify({ sheet: 'WBS', headerRow: 2, columns: ['AI ET (h)', 'AI Expected (h)', 'AI Note'],
  rows: { 3: [2, '', 'a'], 4: ['', 3, 'chưa ET'], 5: ['0,5', '', 'b'], 6: [1, '', 'c'], 7: [0, 2, 'Open'] },
  totals: { devCol: 'C', expectedColumn: 'AI Expected (h)' } }));
const [, o4] = quiet(() => S.fill([src, `${tmp}/t.xlsx`, `${tmp}/t.json`]));
const tj = JSON.parse(o4.trim().split('\n').pop()).totals;
ok(tj.aiDev === 3.5 && tj.pm === 0.7 && tj.aiTotal === 4.2, `totals: AI 3.5 + 20 % = 4.2 (got ${JSON.stringify(tj)})`);
ok(tj.openExpected === 5 && tj.rowsWithoutEt.join() === '4', 'totals: Open expected 5, row 4 without ET');
ok(tj.dev === 6.5 && tj.devTextNumbers.join() === 'C5', 'totals: dev total counts the text "0,5" (6.5), skips the SUM row');
ok(tj.ratio === 0.54 && tj.ratioOk === false, 'totals: ratio 0.54 flagged outside 0.7–1.3');
const [, d4] = quiet(() => S.dump(`${tmp}/t.xlsx`));
ok(/^10: B=AI dev total \(h\) \| D=3\.5/m.test(d4) && /^5: .*D=0\.5/m.test(d4), 'totals: rows under the table, "0,5" written as a number');

// tabsRead: undeclared tabs → warning; verdict vs numbers → verdictMismatch
writeFileSync(`${tmp}/v.json`, JSON.stringify({ sheet: 'WBS', headerRow: 2, columns: ['AI ET (h)', 'AI Verdict', 'AI Note'],
  rows: { 3: [2, 'Khớp', 'a'], 4: [1, 'Điều chỉnh ↓', 'b'], 6: [2, 'Khớp', 'c'], 7: [2, 'Open', 'd'] },
  totals: { devCol: 'C', pmPct: 0 } }));
const [, o6] = quiet(() => S.fill([src, `${tmp}/v.xlsx`, `${tmp}/v.json`]));
const w6 = JSON.parse(o6.trim().split('\n').pop()).warnings;
ok(w6.some((w) => w.type === 'tabsNotRead' && w.tabs.includes('WBS')), 'tabsRead missing → tabsNotRead warning');
const vm = (w6.find((w) => w.type === 'verdictMismatch') || { rows: [] }).rows.map((x) => x.row).sort();
ok(vm.join() === '6,7', `verdict check flags row 6 (Khớp, AI 2 ≠ dev 1) and row 7 (Open with hours) (got ${vm.join()})`);
writeFileSync(`${tmp}/v2.json`, JSON.stringify({ sheet: 'WBS', headerRow: 2, columns: ['AI ET (h)', 'AI Verdict'], tabsRead: ['WBS'],
  rows: { 3: [2, 'Khớp'] }, totals: { devCol: 'C', pmPct: 0 } }));
const [, o7] = quiet(() => S.fill([src, `${tmp}/v2.xlsx`, `${tmp}/v2.json`]));
ok(!JSON.parse(o7.trim().split('\n').pop()).warnings.some((w) => w.type === 'tabsNotRead' || w.type === 'verdictMismatch'), 'all tabs read + consistent verdict → no warning');

// note style: long note / dash → noteStyle warning; short plain note → none
writeFileSync(`${tmp}/n.json`, JSON.stringify({ sheet: 'WBS', headerRow: 2, columns: ['AI ET (h)', 'AI Note'], tabsRead: ['WBS'],
  rows: { 3: [1, 'Có sẵn trong theme [ED]. CSS 1h.'], 4: [1, 'Dòng này — rất dài. ' + 'Câu. '.repeat(6)] } }));
const [, o8] = quiet(() => S.fill([src, `${tmp}/n.xlsx`, `${tmp}/n.json`]));
const ns = (JSON.parse(o8.trim().split('\n').pop()).warnings.find((w) => w.type === 'noteStyle') || { rows: [] }).rows.map((x) => x.row);
ok(ns.join() === '4', `noteStyle flags only the long / dashed note (got ${ns.join()})`);

// totals with pmPct 0 (dev hours only): no PM / incl. PM rows
writeFileSync(`${tmp}/t0.json`, JSON.stringify({ sheet: 'WBS', headerRow: 2, columns: ['AI ET (h)', 'AI Note'],
  rows: { 3: [2, 'a'], 6: [1, 'c'] }, totals: { pmPct: 0 } }));
const [, o5] = quiet(() => S.fill([src, `${tmp}/t0.xlsx`, `${tmp}/t0.json`]));
const t0 = JSON.parse(o5.trim().split('\n').pop()).totals;
const [, d5] = quiet(() => S.dump(`${tmp}/t0.xlsx`));
ok(t0.aiDev === 3 && t0.pm === 0 && !/PM \/ QA/.test(d5) && !/incl\. PM/.test(d5), 'totals pmPct 0: dev total only, no PM rows');

// refuse writing into the original without inPlace; with inPlace → backup made
let threw = false;
try { quiet(() => S.fill([src, src, `${tmp}/f.json`])); } catch { threw = true; }
ok(threw, 'fill: in = out refused without inPlace');
writeFileSync(`${tmp}/g.json`, JSON.stringify({ sheet: 'WBS', headerRow: 2, after: 'C', columns: ['AI ET (h)'], rows: { 3: [1] }, inPlace: true }));
const [, o2] = quiet(() => S.fill([src, src, `${tmp}/g.json`]));
const j2 = JSON.parse(o2.trim().split('\n').pop());
ok(j2.backup && existsSync(j2.backup), 'fill inPlace: backup file exists');
ok(readdirSync(tmp).some((f) => /^in\.bak-\d{8}-\d{6}\.xlsx$/.test(f)), 'fill inPlace: backup name');

// target column with values → refused unless overwrite
writeFileSync(`${tmp}/h.json`, JSON.stringify({ sheet: 'WBS', headerRow: 2, after: 'B', columns: ['X'], rows: { 3: [9] } }));
threw = false;
try { quiet(() => S.fill([src, `${tmp}/o3.xlsx`, `${tmp}/h.json`])); } catch { threw = true; }
ok(threw, 'fill: refuses to overwrite a used column');

// proposal: evidence columns + extra totals
const spec = { title: 'T', rows: [
  { group: 'D', id: 'D1', item: 'Home', type: 'Supported', p1: 2, status: 'Confirmed', level: 'L0', confidence: 'High', verifiedIn: 'x' },
  { id: 'D2', item: 'Menu', type: 'Customize', p1: 0, status: 'Open', expected: 4, level: 'L2', confidence: 'Low' },
  { id: 'J1', item: 'ERP orders', type: 'Integration', status: 'Open', confidence: 'Medium' } ] };
const b = P.build(spec);
ok(b.totals.p1 === 2, 'proposal: p1 unchanged by Open / integration rows');
ok(b.totals.openExpected === 4, 'proposal: openExpected');
ok(b.totals.integrationPending === 1, 'proposal: integration rows without hours');
ok(b.totals.confidence.Low === 1 && b.totals.confidence.High === 1, 'proposal: confidence count');
writeFileSync(`${tmp}/p.xlsx`, b.buffer);
const [, d2] = quiet(() => S.dump(`${tmp}/p.xlsx`));
ok(/Expected if confirmed \(h\)/.test(d2) && /Low: D2/.test(d2), 'proposal: columns + Low list in Overview');
console.log(`estimate: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
EOF
node "$TMP/t.mjs" "$EST" "$TMP"
