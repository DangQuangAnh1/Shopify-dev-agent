// Build a BSS proposal workbook (.xlsx) from a JSON spec — Node stdlib only (zlib), no npm package.
// Usage (headless runs allow `node -e`):
//   node -e "import('./.claude/skills/estimate/proposal-xlsx.mjs').then(m=>m.cli(['jobs/<JOB>/proposal.json','jobs/<JOB>/<TASK>-proposal.xlsx']))"
// Spec format: see proposal-framework.md section 6 and proposal-example.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateRawSync, crc32 } from 'node:zlib';

// ---------- zip ----------
function zip(files) {
  const local = [], central = [];
  let offset = 0;
  for (const [name, content] of files) {
    const data = Buffer.from(content, 'utf8');
    const comp = deflateRawSync(data);
    const nameBuf = Buffer.from(name, 'utf8');
    const crc = crc32(data) >>> 0;
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(8, 8);
    h.writeUInt32LE(0, 10); h.writeUInt32LE(crc, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(data.length, 22);
    h.writeUInt16LE(nameBuf.length, 26); h.writeUInt16LE(0, 28);
    local.push(h, nameBuf, comp);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10);
    c.writeUInt32LE(0, 12); c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(data.length, 24);
    c.writeUInt16LE(nameBuf.length, 28); c.writeUInt32LE(offset, 42);
    central.push(c, nameBuf);
    offset += 30 + nameBuf.length + comp.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, cd, end]);
}

// ---------- sheet model ----------
// Styles (cellXfs index): 0 plain · 1 header · 2 text (wrap, border) · 3 group row · 4 number · 5 total label · 6 total number · 7 title · 8 internal header · 9 input cell (yellow)
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="0.0#"/></numFmts>
<fonts count="4"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font><font><b/><sz val="14"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts>
<fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF1F4E78"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFDDEBF7"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF7F7F7F"/></patternFill></fill></fills>
<borders count="2"><border/><border><left style="thin"><color rgb="FFBFBFBF"/></left><right style="thin"><color rgb="FFBFBFBF"/></right><top style="thin"><color rgb="FFBFBFBF"/></top><bottom style="thin"><color rgb="FFBFBFBF"/></bottom></border></borders>
<cellStyleXfs count="1"><xf/></cellStyleXfs>
<cellXfs count="10">
<xf/>
<xf fontId="3" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>
<xf borderId="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
<xf fontId="1" fillId="3" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="164" borderId="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf>
<xf fontId="1" fillId="4" borderId="1" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="164" fontId="1" fillId="4" borderId="1" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
<xf fontId="2" applyFont="1"/>
<xf fontId="3" fillId="5" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>
<xf fillId="4" borderId="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
</cellXfs></styleSheet>`;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const colName = (i) => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };

class Sheet {
  constructor(name, widths) { this.name = name.slice(0, 31); this.widths = widths; this.rows = []; this.freeze = 0; this.merges = []; this.validations = []; }
  // cell: string | number | null | {v, s, f} (f = formula without "=")
  add(cells, style) { this.rows.push({ cells, style }); return this.rows.length; } // returns 1-based row number
  xml() {
    const out = [];
    this.rows.forEach((r, ri) => {
      const cs = r.cells.map((c, ci) => {
        if (c === null || c === undefined || c === '') return r.style === undefined ? '' : `<c r="${colName(ci)}${ri + 1}" s="${r.style}"/>`;
        const o = typeof c === 'object' ? c : { v: c };
        const s = o.s ?? (typeof o.v === 'number' ? (r.style === 5 ? 6 : r.style === 3 ? 3 : 4) : r.style ?? 0);
        const ref = `${colName(ci)}${ri + 1}`;
        if (o.f) return `<c r="${ref}" s="${s}"><f>${esc(o.f)}</f>${o.v !== undefined ? `<v>${o.v}</v>` : ''}</c>`;
        if (typeof o.v === 'number') return `<c r="${ref}" s="${s}"><v>${o.v}</v></c>`;
        return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(o.v)}</t></is></c>`;
      }).join('');
      out.push(`<row r="${ri + 1}">${cs}</row>`);
    });
    const pane = this.freeze ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${this.freeze}" topLeftCell="A${this.freeze + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` : '';
    const cols = `<cols>${this.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`;
    const merges = this.merges.length ? `<mergeCells count="${this.merges.length}">${this.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '';
    // Dropdown lists: {sqref: 'K5:K40', list: ['A', 'B']}
    const dv = this.validations.length ? `<dataValidations count="${this.validations.length}">${this.validations.map((d) => `<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="${d.sqref}"><formula1>${esc(`"${d.list.join(',')}"`)}</formula1></dataValidation>`).join('')}</dataValidations>` : '';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${pane}${cols}<sheetData>${out.join('')}</sheetData>${merges}${dv}</worksheet>`;
  }
}

function workbook(sheets) {
  const files = [
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', STYLES],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, s.xml()]),
  ];
  return zip(files);
}

// ---------- proposal ----------
const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const sum = (a) => Math.round(a.reduce((t, x) => t + (num(x) || 0), 0) * 100) / 100;

const OVERVIEW_DEFAULT = [
  ['Project scope', 'The project scope is defined by the "Requirements & ET" tab. Requirements not listed there are out of scope.'],
  ['Change request', 'Out-of-scope requirements are handled as change requests: assessed, estimated and scheduled after approval, and recorded in the project documents.'],
  ['Risk', 'Risks are identified as early as possible, assessed by impact and probability, and prioritised.'],
  ['Quality', 'Coding follows BSS coding standards. Responsive QC on Windows (Chrome, Firefox), Mac (Safari), iPad (Safari), iPhone (Safari). Other devices on request.'],
  ['Document', 'BSS provides a user guide after development.'],
  ['Communication', 'Timezone GMT+7. 8:30 AM–6 PM: response within 15–30 min · 6 PM–10 PM: within 2h · 10 PM–8:30 AM: next day 8 AM · weekend: within 4h (8:30 AM–6 PM).'],
  ['Warranty', 'BSS warrants its work for 60 days after launch: bugs caused by our code and delivered functions. After that, support / maintenance is quoted separately.'],
  ['Quotation validity', '60 days'],
];

// Status dropdown values (Requirements & ET, column K).
export const STATUSES = ['Confirmed', 'TBD', 'Open', 'Pending data', 'Client-owned', 'Out of scope'];
// Solution type dropdown values (Requirements & ET, column E).
export const SOLUTION_TYPES = ['Supported', 'App', 'Customize', 'Integration', 'Merchant', 'Out of scope'];
// App audit decision dropdown.
export const APP_DECISIONS = ['Keep', 'Remove', 'Replace', 'Ask client'];
const GUIDE = [
  ['Tabs', 'Overview (estimate totals, summary, scope, assumptions, client actions, access) · Requirements & ET (one row per requirement, with questions) · Apps & running cost (+ installed apps audit) · long format only: Questions, decision matrices, Current → Target, Client brief, this Guide.'],
  ['Requirement row', 'Client requirement (client words + source) → Solution type → Solution ("what + where => decision") → App / tool (cost) → ET → Status → Question + our default → Client can self-handle? → internal note (hide before sending).'],
  ['Solution type', 'Supported = theme / Shopify feature, setup only · App = third-party app with default features · Customize = theme code · Integration = connection with another system · Merchant = the client does it · Out of scope.'],
  ['Phase', 'ET Phase 1 = in the launch total · ET Optional = add-on the client can choose · ET Phase 2 = after launch, indicative. Only Phase 1 is in the total.'],
  ['Status', 'Confirmed · TBD (our default applies until the client answers) · Open (needed before the final quote) · Pending data (waiting for client data) · Client-owned (the client does it) · Out of scope.'],
  ['Options', 'Two ways with different cost: "Option 1 … · Option 2 … => Option N is preferred"; only the preferred one is counted. Bigger choices: a decision-matrix tab ending with a Recommendation row.'],
  ['Totals', 'Dev hours + 20 % PM / QA / QC / BA (+ discovery when used). High-level estimate ±30 % (±40 % before discovery). Apps and services are paid by the client to the vendors.'],
  ['Questions', 'Every open point has a question, our default answer and why we ask. Please answer in the "Client\'s answer" column; the quote is updated after your answers.'],
];

// Vietnamese labels (spec.lang === 'vi'): fixed texts only; the content comes from proposal.json.
const VI = {
  'Project scope': 'Phạm vi dự án', 'Change request': 'Yêu cầu thay đổi', 'Risk': 'Rủi ro', 'Quality': 'Chất lượng',
  'Document': 'Tài liệu', 'Communication': 'Liên lạc', 'Warranty': 'Bảo hành', 'Quotation validity': 'Hiệu lực báo giá',
  'Executive summary': 'Tóm tắt', 'Overview': 'Tổng quan', 'Project purpose & strategy': 'Mục tiêu & chiến lược',
  'Stakeholders': 'Các bên liên quan', 'Timeline': 'Thời gian', 'Assumptions': 'Giả định', 'Out of scope': 'Ngoài phạm vi',
  'Client actions required': 'Việc khách cần làm', 'Access required': 'Quyền truy cập cần cấp',
  'Estimate': 'Ước lượng', 'Discovery': 'Discovery', 'Development — Phase 1': 'Phát triển — Phase 1',
  'TOTAL Phase 1': 'TỔNG Phase 1', 'No': 'STT', 'Information': 'Thông tin', 'Detail': 'Chi tiết',
  'ID': 'ID', 'Area / item': 'Hạng mục', 'Client requirement (source)': 'Yêu cầu của khách (nguồn)',
  'Scope / deliverable': 'Phạm vi / kết quả', 'Solution type': 'Loại giải pháp', 'Solution': 'Giải pháp',
  'App / tool (cost)': 'App / công cụ (phí)', 'ET Phase 1 (h)': 'ET Phase 1 (h)', 'ET Optional (h)': 'ET Tuỳ chọn (h)',
  'ET Phase 2 (h)': 'ET Phase 2 (h)', 'Status': 'Trạng thái', 'Question for client': 'Câu hỏi cho khách',
  'Our default if no answer': 'Mặc định nếu khách chưa trả lời', "Client's answer": 'Trả lời của khách',
  'Client can self-handle?': 'Khách tự làm được?', 'BSS note (internal)': 'Ghi chú BSS (nội bộ)',
  'TOTAL dev (h)': 'TỔNG dev (h)', 'TOTAL (h)': 'TỔNG (h)', 'Pricing plan & running cost': 'Gói & chi phí hàng tháng',
  'Item': 'Hạng mục', 'Purpose': 'Mục đích', 'Link': 'Link', 'Cost (USD)': 'Phí (USD)', 'Payment scheme': 'Cách tính phí',
  'Installed apps — keep / remove / replace': 'App đang cài — giữ / gỡ / thay', 'App': 'App',
  'What it does on the store': 'Đang làm gì trên store',
  'Decision (Keep / Remove / Replace / Ask client) — replacement or reason': 'Quyết định (Giữ / Gỡ / Thay / Hỏi khách) — thay bằng gì hoặc lý do',
  'Cost / month': 'Phí / tháng', 'Note': 'Ghi chú',
  'Level': 'Mức', 'Confidence': 'Độ tin cậy', 'Verified in': 'Đã kiểm ở', 'Expected if confirmed (h)': 'Dự kiến nếu chốt (h)',
};
const VI_OVERVIEW = {
  'Project scope': 'Phạm vi dự án là các dòng trong tab "Yêu cầu & ET". Yêu cầu không có trong tab này nằm ngoài phạm vi.',
  'Change request': 'Yêu cầu ngoài phạm vi được xử lý như yêu cầu thay đổi: đánh giá, ước lượng và lên lịch sau khi được duyệt, ghi vào tài liệu dự án.',
  'Risk': 'Rủi ro được phát hiện sớm nhất có thể, đánh giá theo mức ảnh hưởng và khả năng xảy ra, rồi ưu tiên xử lý.',
  'Quality': 'Code theo chuẩn của BSS. QC responsive trên Windows (Chrome, Firefox), Mac (Safari), iPad (Safari), iPhone (Safari). Thiết bị khác theo yêu cầu.',
  'Document': 'BSS cung cấp hướng dẫn sử dụng sau khi phát triển xong.',
  'Communication': 'Múi giờ GMT+7. 8:30–18:00: phản hồi trong 15–30 phút · 18:00–22:00: trong 2 giờ · 22:00–8:30: 8:00 sáng hôm sau · cuối tuần: trong 4 giờ (8:30–18:00).',
  'Warranty': 'BSS bảo hành 60 ngày sau go-live cho lỗi do code của BSS và các chức năng đã bàn giao. Sau đó hỗ trợ / bảo trì báo giá riêng.',
  'Quotation validity': '60 ngày',
};
// Evidence columns (internal): level L0–L3, confidence, what the verdict was checked against, hours expected for Open rows.
export const LEVELS = ['L0', 'L1', 'L2', 'L3', '-'];
export const CONFIDENCE = ['High', 'Medium', 'Low'];
// Lines shown under the totals, never added to them.
export function extraTotals(rows) {
  const openExpected = sum(rows.filter((r) => /^(open|cần làm rõ)$/i.test(r.status || '')).map((r) => r.expected));
  const integrationPending = rows.filter((r) => /^(integration|tích hợp)$/i.test(r.type || '') && num(r.p1) === null && num(r.optional) === null && num(r.p2) === null
    && !/out of scope|ngoài phạm vi/i.test(r.status || '')).length;
  const confidence = { High: 0, Medium: 0, Low: 0, missing: 0 };
  for (const r of rows) {
    if (r.group && !r.id && !r.item) continue;
    const c = CONFIDENCE.find((x) => x.toLowerCase() === String(r.confidence || '').toLowerCase());
    confidence[c || 'missing']++;
  }
  const lows = rows.filter((r) => /^low$/i.test(r.confidence || '')).map((r) => r.id).filter(Boolean);
  const confidenceText = rows.some((r) => r.confidence)
    ? `High ${confidence.High} · Medium ${confidence.Medium} · Low ${confidence.Low}${confidence.missing ? ` · not set ${confidence.missing}` : ''}${lows.length ? ` (Low: ${lows.join(', ')})` : ''}`
    : '';
  return { openExpected, integrationPending, confidence, confidenceText };
}
export const STATUSES_VI = ['Đã chốt', 'Chờ trả lời', 'Cần làm rõ', 'Chờ dữ liệu', 'Khách làm', 'Ngoài phạm vi'];
export const SOLUTION_TYPES_VI = ['Có sẵn', 'App', 'Tuỳ biến', 'Tích hợp', 'Khách làm', 'Ngoài phạm vi'];

export function build(spec) {
  const vi = spec.lang === 'vi';
  const t = (s) => (vi && VI[s] !== undefined ? VI[s] : s);
  const L = spec.lang === 'vi'
    ? { req: 'Yêu cầu & ET', ov: 'Tổng quan', est: 'Ước lượng', apps: 'App & chi phí', q: 'Câu hỏi KH' }
    : { req: 'Requirements & ET', ov: 'Overview', est: 'Estimation', apps: 'Apps & running cost', q: 'Questions' };
  const rows = spec.rows || [];
  const pm = spec.estimation?.pmPct ?? 20;
  const discovery = num(spec.estimation?.discovery);
  const deviation = spec.estimation?.deviation || '±30%';

  // Requirements & ET (built first: Estimation refers to its totals)
  const R = new Sheet(L.req, [7, 18, 38, 40, 13, 46, 24, 9, 9, 9, 12, 38, 30, 24, 18, 34, 7, 11, 30, 10]);
  R.add([{ v: spec.title || 'Proposal', s: 7 }]);
  R.add([vi ? `Phase 1 = phạm vi trước go-live (tính vào tổng) · Tuỳ chọn = phần khách có thể thêm · Phase 2 = sau go-live (ước lượng sơ bộ). Trạng thái: Đã chốt / Chờ trả lời (áp dụng mặc định của BSS) / Cần làm rõ (cần trước báo giá cuối) / Chờ dữ liệu / Khách làm / Ngoài phạm vi. Ẩn các cột nội bộ (P–T) trước khi gửi khách.` : `Phase 1 = launch scope (in total) · Optional = add-on the client can choose · Phase 2 = after launch (indicative). Status: Confirmed / TBD (our default applies) / Open (needed before final quote) / Pending data (waiting for client data) / Client-owned (client does it) / Out of scope. Hide the internal columns (P–T) before sending.`]);
  R.merges.push('A2:T2');
  const HEAD = ['ID', 'Area / item', 'Client requirement (source)', 'Scope / deliverable', 'Solution type', 'Solution', 'App / tool (cost)', 'ET Phase 1 (h)', 'ET Optional (h)', 'ET Phase 2 (h)', 'Status', 'Question for client', 'Our default if no answer', "Client's answer", 'Client can self-handle?', 'BSS note (internal)', 'Level', 'Confidence', 'Verified in', 'Expected if confirmed (h)'];
  const hr = R.add(HEAD.map((h, i) => ({ v: t(h), s: i >= 15 ? 8 : 1 })));
  R.freeze = hr;
  const first = hr + 1;
  let group = null;
  for (const r of rows) {
    if (r.group && r.group !== group) { group = r.group; R.add([group, '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''], 3); }
    const src = [r.requirement, r.source ? `(${r.source})` : ''].filter(Boolean).join(' ');
    R.add([r.id || '', r.item || '', src, r.scope || '', r.type || '', r.solution || '', r.app || '',
      num(r.p1), num(r.optional), num(r.p2), r.status || '', r.question || '', r.default || '', r.answer || '', r.self || '', r.note || '',
      r.level || '', r.confidence || '', r.verifiedIn || '', num(r.expected)], 2);
  }
  const last = R.rows.length;
  if (last >= first) R.validations.push({ sqref: `E${first}:E${last}`, list: vi ? SOLUTION_TYPES_VI : SOLUTION_TYPES }, { sqref: `K${first}:K${last}`, list: vi ? STATUSES_VI : STATUSES },
    { sqref: `Q${first}:Q${last}`, list: LEVELS }, { sqref: `R${first}:R${last}`, list: CONFIDENCE });
  const p1 = sum(rows.map((r) => r.p1)), opt = sum(rows.map((r) => r.optional)), p2 = sum(rows.map((r) => r.p2));
  const extra = extraTotals(rows);
  const tot = R.add(['', t('TOTAL dev (h)'), '', '', '', '', '', { v: p1, f: `SUM(H${first}:H${last})` }, { v: opt, f: `SUM(I${first}:I${last})` }, { v: p2, f: `SUM(J${first}:J${last})` }, '', '', '', '', '', ''], 5);
  const pmRow = R.add(['', vi ? `PM / QA / QC / BA (${pm}% giờ dev)` : `PM / QA / QC / BA (${pm}% of dev)`, '', '', '', '', '', { v: Math.round(p1 * pm) / 100, f: `ROUND(H${tot}*${pm}/100,2)` }, { v: Math.round(opt * pm) / 100, f: `ROUND(I${tot}*${pm}/100,2)` }, { v: Math.round(p2 * pm) / 100, f: `ROUND(J${tot}*${pm}/100,2)` }, '', '', '', '', '', ''], 5);
  R.add(['', t('TOTAL (h)'), '', '', '', '', '', { v: Math.round(p1 * (100 + pm)) / 100, f: `H${tot}+H${pmRow}` }, { v: Math.round(opt * (100 + pm)) / 100, f: `I${tot}+I${pmRow}` }, { v: Math.round(p2 * (100 + pm)) / 100, f: `J${tot}+J${pmRow}` }, '', '', '', '', '', ''], 5);
  const reqRef = `'${L.req}'`;

  // Overview (estimate totals on top, then the project information)
  const O = new Sheet(L.ov, [6, 26, 110]);
  O.add([{ v: spec.title || 'Proposal', s: 7 }]);
  O.add(['', t('Estimate'), vi ? `Ước lượng sơ bộ ${deviation} · giờ` : `High-level estimate ${deviation} · hours`].map((v) => ({ v, s: 1 })));
  const estRows = [];
  if (discovery) estRows.push(O.add(['', 'Discovery', discovery], 2));
  estRows.push(O.add(['', t('Development — Phase 1'), { v: p1, f: `${reqRef}!H${tot}` }], 2));
  estRows.push(O.add(['', `PM, QA, QC & BA (${pm}%)`, { v: Math.round(p1 * pm) / 100, f: `ROUND(C${estRows[estRows.length - 1]}*${pm}/100,2)` }], 2));
  const totalP1 = Math.round((p1 * (100 + pm)) / 100 * 100) / 100 + (discovery || 0);
  const tRow = O.add(['', t('TOTAL Phase 1'), { v: totalP1, f: `SUM(C${estRows[0]}:C${estRows[estRows.length - 1]})` }], 5);
  if (opt) O.add(['', vi ? 'Tuỳ chọn (nếu chọn, gồm PM)' : 'Optional (if chosen, incl. PM)', { v: Math.round(opt * (100 + pm)) / 100, f: `${reqRef}!I${tot + 2}` }], 2);
  if (p2) O.add(['', vi ? 'Phase 2 (sơ bộ, gồm PM)' : 'Phase 2 (indicative, incl. PM)', { v: Math.round(p2 * (100 + pm)) / 100, f: `${reqRef}!J${tot + 2}` }], 2);
  if (extra.openExpected) O.add(['', vi ? 'Nếu các dòng Open được chốt theo dự kiến (dev, chưa gồm PM)' : 'If Open rows are confirmed as expected (dev, excl. PM)', { v: extra.openExpected, f: `SUM(${reqRef}!T${first}:T${last})` }], 2);
  if (extra.integrationPending) O.add(['', vi ? 'Tích hợp chưa ước lượng (chờ dev backend)' : 'Integration not estimated yet (backend dev)', `${extra.integrationPending} ${vi ? 'dòng' : 'rows'}`], 2);
  if (extra.confidenceText) O.add(['', vi ? 'Độ tin cậy (số dòng)' : 'Confidence (rows)', extra.confidenceText], 2);
  const rate = num(spec.estimation?.rate);
  if (rate) O.add(['', vi ? `Chi phí BSS (${rate} USD / giờ)` : `BSS cost (${rate} USD / h)`, { v: Math.round(totalP1 * rate), f: `ROUND(C${tRow}*${rate},0)` }], 2);
  O.add([]);
  O.add(['No', 'Information', 'Detail'].map((v) => ({ v: t(v), s: 1 })));
  const ovMap = new Map(vi ? Object.entries(VI_OVERVIEW) : OVERVIEW_DEFAULT);
  const custom = spec.overview || {};
  const items = [
    ['Executive summary', custom.summary || ''],
    ['Overview', custom.overview || ''],
    ['Project purpose & strategy', custom.purpose || ''],
    ['Stakeholders', custom.stakeholders || (vi ? 'Nhà tài trợ dự án · Quản lý dự án · Business analyst · Trưởng nhóm kỹ thuật & developer · QC có chứng chỉ ISTQB' : 'Project sponsor · Project manager · Business analyst · Technical leader & developers · ISTQB-certified QC')],
    ['Project scope', custom.scope || ovMap.get('Project scope')],
    ['Change request', ovMap.get('Change request')],
    ['Risk', ovMap.get('Risk')],
    ['Timeline', custom.timeline || (vi ? `Phase 1 ≈ ${Math.round(p1 * (100 + pm)) / 100} giờ gồm PM / QC / BA. Ước lượng sơ bộ ${deviation}; chốt sau khi khách trả lời.` : `Phase 1 ≈ ${Math.round(p1 * (100 + pm)) / 100}h incl. PM / QC / BA${discovery ? ` + discovery ${discovery}h` : ''}. High-level estimate ${deviation}; final after the client's answers${discovery ? ' and discovery' : ''}.`)],
    ['Quality', ovMap.get('Quality')],
    ['Document', ovMap.get('Document')],
    ['Communication', ovMap.get('Communication')],
    ['Warranty', custom.warranty || ovMap.get('Warranty')],
    ['Assumptions', (spec.assumptions || []).map((a) => `• ${a}`).join('\n')],
    ['Out of scope', (spec.outOfScope || []).map((a) => `• ${a}`).join('\n')],
    ['Client actions required', (spec.clientActions || []).map((a) => `• ${a}`).join('\n')],
    ['Access required', (spec.access || []).map((a) => `• ${a}`).join('\n')],
    ['Quotation validity', custom.validity || ovMap.get('Quotation validity')],
  ].filter(([, d]) => d);
  items.forEach(([k, d], i) => O.add([i + 1, t(k), d], 2));

  // Apps & running cost (+ the app audit of an existing store, same tab)
  const A = new Sheet(L.apps, [26, 50, 46, 14, 30]);
  A.add([{ v: t('Pricing plan & running cost'), s: 7 }]);
  A.add(['Item', 'Purpose', 'Link', 'Cost (USD)', 'Payment scheme'].map((v) => ({ v: t(v), s: 1 })));
  A.freeze = 2;
  for (const a of spec.apps || []) {
    if (a.group) { A.add([a.group, '', '', '', ''], 3); continue; }
    A.add([a.name || '', a.purpose || '', a.link || '', a.cost ?? '', a.scheme || ''], 2);
  }
  if ((spec.appAudit || []).length) {
    A.add([]);
    A.add([{ v: t('Installed apps — keep / remove / replace'), s: 7 }]);
    A.add(['App', 'What it does on the store', 'Decision (Keep / Remove / Replace / Ask client) — replacement or reason', 'Cost / month', 'Note'].map((v) => ({ v: t(v), s: 1 })));
    for (const a of spec.appAudit) A.add([a.app || '', a.purpose || '', [a.decision, a.replacement].filter((x) => x && x !== '—').join(' — '), a.cost ?? '', a.note || ''], 2);
  }

  // Default = 3 tabs. Questions, options and the client's words already live in the Requirements rows.
  const sheets = [O, R, A];
  const totals = { p1, optional: opt, p2, pmPct: pm, p1WithPm: Math.round(p1 * (100 + pm)) / 100, discovery: discovery || 0, totalP1,
    openExpected: extra.openExpected, integrationPending: extra.integrationPending, confidence: extra.confidence };
  if (!spec.extraTabs) return { buffer: workbook(sheets), totals };

  // extraTabs: true → the long format (Questions, decision matrices, Current → Target, Client brief, Guide)
  const qs = [...rows.filter((r) => r.question).map((r) => [r.id || '', r.item || '', r.question, r.default || '', r.why || '', r.answer || '']),
    ...(spec.questions || []).map((q) => (typeof q === 'string' ? ['', '', q, '', '', ''] : [q.id || '', q.item || '', q.question || '', q.default || '', q.why || '', '']))];
  if (qs.length) {
    const Q = new Sheet(L.q, [7, 26, 60, 40, 36, 40]);
    Q.add(['ID', 'Item', 'Question for client', 'Our default if no answer', 'Why we ask', "Client's answer"].map((v) => ({ v, s: 1 })));
    Q.freeze = 1;
    qs.forEach((q) => Q.add(q, 2));
    sheets.push(Q);
  }

  // Decision matrices (integration options)
  for (const m of spec.matrices || []) {
    const cols = m.columns || [];
    const M = new Sheet(m.name || 'Decision matrix', [26, ...cols.slice(1).map(() => 48)]);
    M.add([{ v: m.title || m.name || 'Decision matrix', s: 7 }]);
    M.add(cols.map((v) => ({ v, s: 1 })));
    (m.rows || []).forEach((r) => M.add(r, 2));
    if (m.verdict) M.add([{ v: 'Recommendation', s: 5 }, { v: m.verdict, s: 5 }]); // every matrix ends with our verdict
    sheets.push(M);
  }

  // Current → Target → Gap (migrations, revamps)
  if ((spec.gap || []).length) {
    const G = new Sheet('Current → Target', [22, 44, 44, 44, 30]);
    G.add([{ v: 'Current state → target → gap', s: 7 }]);
    G.add(['Area', 'Current (today)', 'Target (on Shopify / new theme)', 'Gap', 'Action (row ID in Requirements)'].map((v) => ({ v, s: 1 })));
    G.freeze = 2;
    for (const g of spec.gap) G.add([g.area || '', g.current || '', g.target || '', g.gap || '', g.action || ''], 2);
    sheets.push(G);
  }

  // Original brief (client text as given)
  if (spec.brief) {
    const B = new Sheet('Client brief', [140]);
    B.add([{ v: 'Client brief (as received)', s: 7 }]);
    String(spec.brief).split('\n').forEach((l) => B.add([l], 0));
    sheets.push(B);
  }
  // Guide: how to read / fill this workbook
  if (spec.guide !== false) {
    const H = new Sheet('Guide', [24, 110]);
    H.add([{ v: 'How to read this proposal', s: 7 }]);
    for (const [k, d] of GUIDE) H.add([{ v: k, s: 1 }, d], 2);
    sheets.push(H);
  }
  return { buffer: workbook(sheets), totals };
}

export function cli([inPath, outPath]) {
  if (!inPath || !outPath) { console.error('usage: cli([spec.json, out.xlsx])'); process.exitCode = 2; return; }
  const spec = JSON.parse(readFileSync(inPath, 'utf8'));
  const { buffer, totals } = build(spec);
  writeFileSync(outPath, buffer);
  console.log(JSON.stringify({ ok: true, out: outPath, ...totals }));
}

if (import.meta.url === `file://${process.argv[1]}`) cli(process.argv.slice(2));
export { Sheet, workbook, zip };
