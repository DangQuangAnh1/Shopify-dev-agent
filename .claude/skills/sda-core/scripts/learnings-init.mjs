#!/usr/bin/env node
// Create the experience-store layout (docs/shopify-dev-agent-plan.md Mục 4.1) — only what is missing.
//   node .claude/skills/sda-core/scripts/learnings-init.mjs [--root <dir>]      default: config learnings.repoPath (knowledge)
// Never overwrites an existing file; `git init` only when the folder is not a git repo yet.
// The store is TRACKED in the agent repo (knowledge/), so it travels with every clone; this only adds missing
// folders. Lessons are committed by learnings-commit.mjs; the agent never pushes (Ánh pushes after review).
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

import { ROOT } from './lib/root.mjs';
const i = process.argv.indexOf('--root');
let repo = i > 0 ? process.argv[i + 1] : null;
if (!repo) {
  try { repo = (await import('./config.mjs')).get('learnings.repoPath'); } catch { repo = 'knowledge'; }
}
const base = isAbsolute(repo) ? repo : join(ROOT, repo);

const FILES = {
  'README.md': `# Kho kinh nghiệm Shopify

Bài học từ các dự án Shopify cũ và từ task agent làm. Chỉ agent đọc; Ánh duyệt và push.

| Thư mục / file | Nội dung |
|---|---|
| \`solutions/<theme>/<phan>/<slug>.md\` | Bài đã duyệt (\`trang_thai: da-duyet\`) |
| \`pending/<slug>.md\` | Bài chờ duyệt: mâu thuẫn hoặc agent chưa chắc (\`trang_thai: cho-duyet\`). Không dùng làm hướng dẫn |
| \`projects/<ma-du-an>/index.md\` | Danh sách task đã đọc của một dự án cũ: mã task, tiêu đề, có code hay không |
| \`rules-proposed.md\` | Bài lặp ở 3 dự án trở lên, đề xuất thành quy tắc |
| \`TEMPLATE.md\` | Mẫu một bài học |

Không ghi tên khách, email, số điện thoại, số đơn hàng, domain store, token, mật khẩu.
Kiểm tra trước khi lưu: \`node .claude/skills/sda-core/scripts/learnings-check.mjs knowledge\` (chạy từ thư mục agent).
Tra cứu: \`node .claude/skills/sda-core/scripts/learnings-search.mjs "<từ khoá>" [--theme eurus] [--phan header]\`.
`,
  'TEMPLATE.md': `---
theme: eurus            # eurus | maximize | dawn | khac
version: "10.3 -> 10.4" # version theme khi gặp lỗi (hoặc "10.4")
phan: [header]          # phần bị ảnh hưởng: section, snippet, app nhúng…
loai_task: support      # support | dev | custom-app
app_lien_quan: []
trieu_chung: <điều người dùng / tester thấy>
nguyen_nhan: <nguyên nhân gốc>
cach_sua_duoc_chap_nhan: <cách đã qua tester và PM>
cach_da_hong: <cách đã thử nhưng hỏng, và vì sao>   # bỏ trống nếu không có
cach_phong: <bước kiểm tra để lần sau không lặp lại>
et: 2h
gio_thuc_te: 5h
so_vong_test: 3
nguon: [PMS-<id>, commit <sha>]
trang_thai: cho-duyet   # da-duyet (solutions/) | cho-duyet (pending/)
---

# <Tiêu đề ngắn: triệu chứng ở đâu>

## Triệu chứng
## Nguyên nhân
## Cách sửa được chấp nhận
## Cách đã hỏng
## Cách phòng
## Nguồn
`,
  'rules-proposed.md': `# Quy tắc đề xuất

Bài học lặp ở 3 dự án trở lên. Mỗi mục: quy tắc đề xuất, các bài nguồn (đường dẫn), dự án, trạng thái (chờ Ánh duyệt / đã đưa vào skill <tên>).
`,
  '.compound-engineering/config.yaml': `# Compound Engineering config of the experience store.
# ce-* skills run from the agent root, whose .compound-engineering/config.yaml sets docs_root: knowledge
# (ce-compound refuses docs_root = the repo root itself, so it is not set to "." here).
# docs_root: knowledge
# Never send code or lessons to another model or vendor for review.
cross_model_review_mode: off
`,
};
const DIRS = ['solutions', 'pending', 'projects'];

const made = [];
mkdirSync(base, { recursive: true });
for (const d of DIRS) {
  const p = join(base, d);
  if (!existsSync(p)) { mkdirSync(p, { recursive: true }); writeFileSync(join(p, '.gitkeep'), ''); made.push(d + '/'); }
}
for (const [rel, content] of Object.entries(FILES)) {
  const p = join(base, rel);
  if (existsSync(p)) continue;
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, content);
  made.push(rel);
}
// knowledge/ is tracked in the agent repo: no separate repo when the folder already sits inside a git work tree.
const inRepo = spawnSync('git', ['-C', existsSync(base) ? base : dirname(base), 'rev-parse', '--is-inside-work-tree'], { encoding: 'utf8' }).stdout.trim() === 'true';
if (!inRepo && !existsSync(join(base, '.git'))) {
  const r = spawnSync('git', ['init', '-q', base], { encoding: 'utf8' });
  if (r.status !== 0) { console.error(`git init failed: ${r.stderr}`); process.exit(1); }
  made.push('.git (git init)');
}
console.log(made.length ? `OK: ${base} — created ${made.join(', ')}` : `OK: ${base} — already complete, nothing created`);
