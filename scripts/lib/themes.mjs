// Đọc output JSON của Shopify CLI từ stdin (thay cho jq).
//   node themes.mjs role <theme_id>   → in role (live|unpublished|development|...), exit 3 nếu không có
//   node themes.mjs name <theme_id>   → in tên theme
//   node themes.mjs count             → in số theme
//   node themes.mjs table             → in "id<TAB>role<TAB>name" từng dòng
//   node themes.mjs created-id        → in id theme mới từ output của `theme duplicate --json`
import { readFileSync } from 'node:fs';

const [mode, arg] = process.argv.slice(2);
const raw = readFileSync(0, 'utf8');

// CLI có thể in thêm dòng cảnh báo trước JSON → cắt từ ký tự JSON đầu tiên.
function parseJson(text) {
  const start = text.search(/[[{]/);
  if (start < 0) throw new Error('không thấy JSON trong output của Shopify CLI');
  return JSON.parse(text.slice(start));
}

function fail(msg, code = 1) {
  process.stderr.write(msg + '\n');
  process.exit(code);
}

let data;
try {
  data = parseJson(raw);
} catch (e) {
  fail(`ERROR: ${e.message}\n--- output ---\n${raw.slice(0, 2000)}`);
}

const themes = Array.isArray(data) ? data : data.themes ?? [];

switch (mode) {
  case 'role':
  case 'name': {
    const t = themes.find((x) => String(x.id) === String(arg));
    if (!t) fail(`ERROR: không tìm thấy theme ${arg}`, 3);
    console.log(mode === 'role' ? String(t.role).toLowerCase() : t.name);
    break;
  }
  case 'count':
    console.log(themes.length);
    break;
  case 'table':
    for (const t of themes) console.log(`${t.id}\t${String(t.role).toLowerCase()}\t${t.name}`);
    break;
  case 'created-id': {
    const id = data?.theme?.id ?? data?.id ?? data?.data?.theme?.id;
    if (!id) fail(`ERROR: không đọc được id theme mới\n${raw.slice(0, 2000)}`);
    console.log(id);
    break;
  }
  default:
    fail(`usage: themes.mjs role|name <id> | count | table | created-id`, 2);
}
