# Shopify Dev Agent — Execution plan (v0.1, bản nháp chờ duyệt)

Ngày lập: 04/11/2026. Người duyệt: Ánh. Dựng bằng BMAD Toolsmith (approach `eval-first`), đo bằng `bmad-eval`.

Trạng thái (26/11/2026): **đã dựng đủ Mục 3.2, 3.3, 4, 5, 6**, chưa chạy trên task thật. Quy ước chung: `.claude/skills/sda-core/SKILL.md`.
Phần nằm trong file bị chặn với agent (hook, `settings.json`, `scripts/pms-watch.mjs`) gom ở `docs/sda-protected.patch`, Ánh áp bằng `git apply docs/sda-protected.patch`.
Khác plan: script mới đặt ở `.claude/skills/sda-core/scripts/` (không phải `scripts/`); giới hạn cộng dồn kiểm ở `.claude/skills/sda-core/scripts/dev-guard.mjs` thay vì sửa `push-guard.sh`; gói bàn giao do `.claude/skills/sda-core/scripts/handoff.mjs` dựng thay vì sửa `review-pack.mjs`.

## 1. Mục tiêu

Repo này là folder `shopify-dev-agent/` (agent độc lập, từ 26/11/2026). Ban đầu clone từ agent support; bản support và bản agent setup theme không còn giữ ở máy, phần cần dùng đã chép vào repo này.

Mở rộng agent support để làm thêm 2 nhóm task, giữ nguyên toàn bộ luồng support đang chạy:

- **Task dev**: dựng, sửa section hoặc trang theo Figma; custom feature trên theme (section mới, metafield, metaobject).
- **Task custom app, checkout, Shopify Functions**: agent chỉ viết plan cho BA duyệt; code khi BA xác nhận flow rõ, chỉ trên app dev và store dev; không deploy.

Thêm **kho kinh nghiệm** dùng chung cho mọi nhóm task, đọc từ 5–6 dự án Shopify cũ.

Người dùng đầu ra và điều họ cần:

| Người dùng | Nhận gì | Cần đúng điều gì để làm tiếp mà không phải hỏi lại agent |
|---|---|---|
| Ánh (reviewer) | Gói bàn giao task dev | Mức đã xếp + lý do, diff từng file, ảnh trước/sau so Figma, kết quả Theme Check/console, kết quả kiểm tra độc lập, bài học đã dùng |
| Dev phụ trách task | Comment PMS soạn sẵn | Đúng mẫu reply hiện có; trong 3 tuần agent chỉ soạn, dev đăng |
| BA | Plan custom app | Đủ 6 mục của báo cáo Mục 3.4; BA hỏi lại không quá 5 câu |
| Tester | Ghi chú + test case | Chỗ đã sửa, cách test, test case theo chuẩn team |

## 2. Kế thừa từ agent support (không viết lại)

| Cần cho agent dev | Đã có | Cách dùng |
|---|---|---|
| Nhận task từ PMS | `scripts/pms-watch.mjs` → `claude -p "/xu-ly <task> #<n>"`; `/nhan-viec`; `docs/pms-ui.md`; `pms-thread.md` | Thêm nhánh định tuyến task dev, giữ nguyên nhánh support |
| Chọn theme | CLAUDE.md "Which theme" | Giữ nguyên; task dev mặc định theme dev, không rơi về live |
| Pull/push an toàn | `theme-pull.sh`, `theme-push.sh`, `push-guard.sh`, `live-push.sh`, hook `guard-shopify.sh`, `settings.json` deny | Giữ nguyên; thêm giới hạn riêng cho task dev (Mục 5) |
| Xếp rủi ro | `scripts/lowrisk-check.mjs` | Là đầu vào của `sda-classify` |
| Hồ sơ customize | `stores/<store>/CUSTOMIZATIONS.md`, skill `theme-customize`, agent con `customization-analyst` | Nguồn để đếm "file mang bao nhiêu customize" |
| Chụp ảnh, so trước/sau | `scripts/shot.mjs` (`--device`, `--element`, `--css`) | Dùng cho so Figma |
| Gói review | `scripts/review-pack.mjs` → `review.html` + mã review | Mở rộng thành gói bàn giao task dev |
| Review → Deploy | luồng "Live code review", `/deploy`, `state/approvals/` | Giữ nguyên |
| Update theme | skill `theme-update`, `theme-resolve`, `theme-data-migrate`, `theme-vendor-notes`, agent con `conflict-resolver` | Không đổi |
| ET | skill `estimate` | Thêm bảng loại việc cho task dev |
| Hỏi khi thiếu thông tin | CLAUDE.md "Questions via PMS", `state/blocked.json` | Giữ nguyên; task dev soạn câu hỏi cho dev đăng |
| Log | `jobs/<JOB>/timeline.md`, `state/runs.log` | Thêm bước CLASSIFY, LEARNINGS, VERIFY |
| Bộ test rào chắn | `tests/` (`npm test`) | Thêm ca cho task dev |

Nguyên tắc: thay đổi tối thiểu trong file của agent support. Luồng support phải pass nguyên bộ `npm test` sau mỗi bước dựng.

### 2.0 Nguyên tắc tự chứa

Mọi thứ agent dev dùng khi chạy phải nằm **trong folder agent này**. Không gọi script, skill hay agent con nằm ở repo khác hoặc ở `~/.claude/` của máy. Phần lấy từ nơi khác được **copy vào** agent khi dựng, kèm license gốc và ghi nguồn + commit đã copy (bảng 2.2), để agent chạy được trên máy khác chỉ với 1 lần clone.

### 2.1 Lấy từ agent setup theme ("AI Support Theme" trong báo cáo)

Repo `agent-setup-theme` của team Shopify (x-gitlab, không giữ bản local) dựng và kiểm tra trang theo Figma. Khi dựng, **copy** các phần dưới vào `.claude/skills/sda-figma-build/figma-theme/` của agent; sau đó agent chỉ gọi bản copy, không gọi repo gốc.

Lưu ý kỹ thuật khi copy: repo setup theme viết kiểu CommonJS (`require`), còn agent này khai báo `"type": "module"` trong `package.json`. Đặt bản copy trong `.claude/skills/sda-figma-build/figma-theme/` có `package.json` riêng (`"type": "commonjs"`) để `require` vẫn chạy; gộp thư viện cần (`axios`, `dotenv`, `playwright`, `sharp`) vào dependency của agent. Không copy `googleapis` (không ghi Google Sheet).

| Phần | Script (copy vào `.claude/skills/sda-figma-build/figma-theme/`) | Dùng cho | Ghi chú |
|---|---|---|---|
| Đọc Figma | `scripts/figma/fetch-node.js`, `fetch-nodes.js` (REST `GET /v1/files/:key/nodes`, gom nhiều node vào 1 request) | B2 | Chỉ cần `FIGMA_ACCESS_TOKEN` quyền chỉ đọc; không phụ thuộc store |
| Rút số liệu dev | `scripts/figma/extract-section-facts.js` (màu nền, số cột, padding/gap, căn lề, text) | B2, B7 | Tính bằng code, model không phải đọc cả cây JSON |
| Ảnh và icon | `scripts/figma/render-images.js`, `export-icon-svg.js` | B2, B7, B8 | PNG để xem bố cục; SVG icon thật |
| Ghép tên section | `scripts/figma/match-section-names.js`, `resolve-color-tones.js` (+ plugin `read-maximize-tokens.figma.js`, người chạy trong Figma) | B7 | Theo quy ước file Figma của team (Eurus, Maximize) |
| Dựng theo Figma | playbook `docs/playbooks/setup.md` (`Setup:`/`Setup2:`) | B7 | Chỉ lấy phần đọc Figma và cấu hình section; **không dùng phần push** |
| So Figma với site | playbook `docs/playbooks/auto-test.md` (`Test:`), `test-scope.md`, `scripts/storefront/screenshot-sections.js`, `check-computed-style.js`, `measure-gap.js` | B8 | So bằng vision và bằng số đo thật (`getComputedStyle`); chỉ đọc |
| Hồ sơ theme | `theme-profiles/eurus`, `theme-profiles/maximize` | B7, kho | Công thức cỡ chữ, ánh xạ section |
| Bài học có sẵn | `CHANGELOG.md`, mục "Known real mistakes" trong `setup.md` | B16, kho | Nguồn đầu tiên cho kho kinh nghiệm |

Copy kèm thư viện dùng chung các script trên cần: `src/figma/fetch-figma.js`, `src/storefront/primary-domain.js`, và phần đọc schema/section của `src/shopify/` (`section-catalog`, `template-section`, `validate-section`, `locale-resolve`, `fonts`).

Không copy:
- `pushFiles` trong `src/shopify/cli.js` và `scripts/shopify/push-theme.js`: push kèm `--allow-live`, không tra role theme. Khi copy `cli.js` thì bỏ hàm `pushFiles`; agent dev push qua `push-guard.sh` + `theme-push.sh` của chính agent. Hook `guard-shopify.sh` chặn `--allow-live` làm lưới thứ hai.
- Phần nhận mật khẩu storefront qua chat: agent không gõ mật khẩu.
- `scripts/report/` (Google Sheet): kết quả vào gói bàn giao trên PMS.

Secret: Ánh tự điền `FIGMA_ACCESS_TOKEN` vào `.env` ở thư mục gốc agent khi chạy (`.env` đã nằm trong `.gitignore`). Script đọc `.env` qua `dotenv`; agent không đọc, không in, không commit file này.

Giới hạn lượt gọi Figma: `CHANGELOG.md` của repo setup theme ghi đã bị 429 chờ ~94 giờ (`x-figma-rate-limit-type: low`) với file của một team. Agent lưu JSON/PNG Figma vào `jobs/<JOB>/figma/` và dùng lại trong cả job, không gọi lại cùng node. Token nên thuộc tài khoản có seat Dev/Full.

### 2.2 Các phần khác phải copy vào agent khi dựng

| Phần | Nguồn hiện tại (bên ngoài agent) | Copy vào | Dùng cho |
|---|---|---|---|
| Đọc task PMS: ET, comment giao việc mới nhất | skill `magento-pms-task-reader` (`~/.claude/skills/`) | viết lại thành phần đọc task trong `sda-dev-task` | B1 |
| Chuẩn test case, trợ lý test case | `magento-testcase-standard`, `magento-testcase-assistant`, lệnh `magento-testcase-generate`/`-learn` (máy dev) | `.claude/skills/sda-testcase/` (đổi phần Magento sang Shopify) | B14 |
| Kiểm tra độc lập | agent con `verifier` (`~/.claude/agents/verifier.md`) | `.claude/skills/sda-dev-task/agents/sda-verifier.md` | B11 |
| Đọc lịch sử ticket dự án cũ | `magento-ticket-history-builder` | viết lại trong `sda-learnings-ingest` | B16 |
| Bài học và hồ sơ theme từ setup theme | `CHANGELOG.md`, `setup.md` "Known real mistakes", `theme-profiles/` | `knowledge/` (bài học) và `.claude/skills/sda-figma-build/figma-theme/theme-profiles/` | kho, B7 |

Skill ngoài đã copy sẵn ở `.claude/skills/` (Mục 10.2) thuộc nguyên tắc này. Kho kinh nghiệm là repo riêng trên x-gitlab theo quyết định ở báo cáo, clone vào `knowledge/` trong folder agent.

## 3. Phần làm thêm

### 3.1 Tổng quan luồng

```
PMS task dev ──► /xu-ly-dev <link>  (sda-dev-task, điều phối)
   1. đọc task: mô tả, ET, comment giao việc mới nhất, Figma, file đính kèm
   2. tra kho (sda-learnings search) + hồ sơ store
   3. xếp loại + mức (sda-classify) ──► Chưa rõ  → soạn câu hỏi, DỪNG
                                     ├► Lớn      → plan + ET, DỪNG chờ Ánh
                                     ├► Cần BA   → sda-app-plan, DỪNG chờ BA
                                     └► Nhỏ/Vừa  → tiếp
   4. sync settings_data/template JSON từ live → theme dev
   5. sửa (sda-figma-build hoặc custom feature), tự kiểm tra ≤ 3 vòng
   6. sda-verifier (phiên mới, chỉ nhận yêu cầu + kết quả)
   7. review đa góc: ce-code-review + sda-liquid-reviewer
   8. gói bàn giao + comment PMS soạn sẵn + ghi chú tester
   9. bài học mới → kho, trạng thái chờ duyệt
```

### 3.2 Skill và agent con mới

Tiền tố `sda-` (Shopify Dev Agent). Mỗi skill một việc.

| # | Tên | Loại | Việc | Đầu vào / đầu ra | Dùng lại |
|---|---|---|---|---|---|
| 1 | `sda-dev-task` + lệnh `.claude/commands/xu-ly-dev.md` | skill điều phối | Chạy luồng 3.1, quyết định dừng ở đâu | Link PMS → `jobs/<JOB>/handoff.md` hoặc câu hỏi/plan | `/xu-ly`, `review-pack.mjs` |
| 2 | `sda-classify` + `scripts/classify.mjs` | skill + script | Xếp loại (Mục 3.1 báo cáo) và mức (Nhỏ/Vừa/Lớn/Cần BA/Chưa rõ). Script đếm file, dòng, số customize mỗi file, file chung (`theme.liquid`…), store chưa có hồ sơ → tối thiểu Vừa. Chỉ được nâng mức | Task + danh sách file dự kiến → `jobs/<JOB>/classify.json` (mức, lý do, bằng chứng) | `lowrisk-check.mjs`, `CUSTOMIZATIONS.md` |
| 3 | `sda-figma-build` | skill mỏng | Dựng/sửa section theo Figma bằng script trong `.claude/skills/sda-figma-build/figma-theme/` (copy từ setup theme, Mục 2.1); tự kiểm tra bằng luồng `Test:` (so Figma desktop + mobile); Theme Check; đọc console; tự sửa ≤ `maxFixRounds` (3). Push qua `push-guard.sh` + `theme-push.sh` | Figma + theme dev → code trong `work/`, `jobs/<JOB>/figma/`, ảnh, `checks.json` | `.claude/skills/sda-figma-build/figma-theme/` (`setup.md`, `auto-test.md`, `scripts/figma/*`, `scripts/storefront/*`), skill `shopify`, `theme-customize` |
| 4 | `sda-app-plan` | skill | Plan custom app/checkout/Functions đủ 6 mục; không tạo file code | Task + code app → `jobs/<JOB>/app-plan.md` | `ce-plan`, skill `shopify` |
| 5 | `sda-verifier` | agent con (`.claude/agents/`) | Kiểm tra độc lập: chỉ đọc yêu cầu task + diff + ảnh, không đọc timeline. Chỉ báo cáo | → `jobs/<JOB>/verify.md` (ĐẠT/KHÔNG ĐẠT từng yêu cầu) | mẫu agent `verifier` của team Magento |
| 6 | `sda-liquid-reviewer` | persona review | Soát Liquid/schema/JS theme: escape, render vs include, performance, đụng customize khác, tương thích app nhúng | diff → findings | gắn vào `ce-code-review` |
| 7 | `sda-learnings-ingest` | skill | Đọc 1 dự án cũ (PMS chỉ đọc + git) thành bài học theo mẫu Mục 4.2; không chép PII | Mã dự án → file bài học trong kho | cách làm `magento-pms-task-reader`, `magento-ticket-history-builder` |
| 8 | `sda-learnings` | skill | Ghi, tra, rà kho; bài mâu thuẫn vào hàng chờ; bài lặp ≥ 3 dự án → đề xuất quy tắc | xem Mục 4 | `ce-compound`, `ce-learnings-research`, `compound-learnings` |

Skill Compound Engineering và Shopify AI Toolkit được **gọi theo tên**, không chép nội dung vào skill `sda-`. Cài vào `.claude/skills/` của repo này với 2 chỉnh sửa bắt buộc ở Mục 5.3.

### 3.3 Sửa file có sẵn (tối thiểu)

| File | Sửa gì | Vì sao |
|---|---|---|
| `CLAUDE.md` | Thêm 2 dòng vào bảng "Task types": task dev → `/xu-ly-dev`; custom app → `sda-app-plan`. Thêm mục "Dev tasks" ngắn trỏ sang skill | Định tuyến; không chép luật dev vào CLAUDE.md để không làm nặng luồng support |
| `scripts/pms-watch.mjs` | Chọn `/xu-ly-dev` khi task thuộc dự án dev đã đăng ký trong config | Watcher hiện chỉ gọi `/xu-ly` hoặc `/deploy` |V
| `config/agent.example.json` | Thêm khối `dev` (Mục 5.1) | Giới hạn và công tắc riêng cho task dev |
| `scripts/push-guard.sh` | Đọc giới hạn theo loại task, cộng dồn cả task | Báo cáo yêu cầu 10 file/300 dòng cộng dồn — cần kiểm tra push-guard hiện đếm theo lần push hay cộng dồn |
| `.claude/hooks/guard-shopify.sh` | Chặn `shopify app deploy`, `shopify app release`, `shopify app config push` | Agent không deploy app |
| `scripts/review-pack.mjs` | Thêm phần mức, kết quả kiểm tra, bài học đã dùng | Gói bàn giao task dev |
| `.claude/skills/estimate/SKILL.md` | Bảng loại việc task dev (section mới, trang theo Figma, metaobject) | ET task dev |
| `tests/` | Ca mới ở Mục 6.2 | Rào chắn |

`.claude/hooks`, `settings.json`, `scripts/theme-*.sh`, `scripts/lib/`, `config/agent.json` đang bị deny với agent → các file này **người sửa** (Ánh), agent chỉ đề xuất diff.

## 4. Kho kinh nghiệm

### 4.1 Vị trí

- Repo nội bộ trên x-gitlab (tên đề xuất `shopify-agent-learnings`), clone vào `knowledge/` của repo này, thêm vào `.gitignore`.
- Đường dẫn đặt ở config `learnings.repoPath`; agent không push kho lên remote, Ánh push sau khi xem.

```
knowledge/
  solutions/<theme>/<phan>/<slug>.md     bài đã duyệt
  pending/<slug>.md                      bài chờ duyệt (mâu thuẫn hoặc agent chưa chắc)
  projects/<ma-du-an>/index.md           task đã đọc của dự án cũ: mã task, tiêu đề, có code hay không
  rules-proposed.md                      bài lặp ≥ 3 dự án, đề xuất thành quy tắc
  .compound-engineering/config.yaml      docs_root, cross_model_review_mode: off
```

### 4.2 Mẫu bài học (frontmatter để tra)

```yaml
theme: eurus            # eurus | maximize | dawn | khac
version: "10.3 -> 10.4"
phan: [header, cart-drawer]
loai_task: support      # support | dev | custom-app
app_lien_quan: []
trieu_chung: ...
nguyen_nhan: ...
cach_sua_duoc_chap_nhan: ...
cach_da_hong: ...
cach_phong: ...
et: 2h
gio_thuc_te: 5h
so_vong_test: 3
nguon: [PMS-<id>, commit <sha>]
trang_thai: da-duyet    # da-duyet | cho-duyet
```

Không chứa tên khách, email, đơn hàng, token, mật khẩu, domain store của khách.

### 4.3 Luật duyệt

- Một cách xử lý, đã qua tester và PM → agent tự duyệt.
- Cùng lỗi, 2 cách → `pending/`, ghi cả 2 cách và nguồn; Ánh chọn và ghi lý do bỏ cách kia.
- Rà tuần: gộp trùng, đánh dấu lỗi thời theo version theme; Ánh xem mẫu vài bài tự duyệt.
- Bài chờ duyệt không được dùng làm hướng dẫn; khi gặp, agent nêu cả 2 cách trong gói bàn giao.

### 4.4 Khi nào agent tra kho

Khi xếp mức (lỗi đã biết ở chỗ sắp sửa → nâng mức), trước khi sửa file, khi viết ET. Gói bàn giao ghi bài đã dùng.

## 5. An toàn

### 5.1 Config mới (`config/agent.example.json`)

```json
"dev": {
  "projects": [],
  "push": { "maxFiles": 10, "maxLines": 300, "cumulative": true },
  "postToPms": false,
  "pushToLive": false,
  "requireApprovalForLarge": true
},
"learnings": { "repoPath": "knowledge" }
```

`postToPms` và `pushToLive` tắt trong 3 tuần; bật lại hay không quyết ở mốc 25/11.

### 5.2 Rào chắn thêm

- Task dev không bao giờ đẩy live (`pushToLive: false` được `live-push.sh` hoặc `sda-dev-task` kiểm tra; chốt nơi kiểm tra khi dựng).
- Hook chặn lệnh deploy/release app.
- Agent chỉ nâng mức: `classify.mjs` từ chối hạ mức so với lần xếp trước của cùng job.
- Hết phiên Shopify CLI/PMS → `state/blocked.json` như hiện nay.

### 5.3 Cài skill bên ngoài

| Bộ | Chỉnh bắt buộc | Lý do |
|---|---|---|
| Shopify AI Toolkit (`skills/shopify`) | Bỏ khối `hooks:` trong `SKILL.md`, không cài plugin; đặt `OPT_OUT_INSTRUMENTATION=true` | Mặc định gửi prompt và code lên shopify.dev |
| Compound Engineering (`ce-plan`, `ce-code-review`, `ce-compound`) | `cross_model_review_mode: off`; không dùng `lfg`; không cho `ce-work`/`ce-commit-push-pr` push | Không gửi code ra model khác; không tự push |
| Chrome DevTools MCP (nếu chọn ở B9) | Chạy với `--no-usage-statistics` | Mặc định gửi thống kê sử dụng về Google |
| Bản copy agent setup theme ở `.claude/skills/sda-figma-build/figma-theme/` (B2, B7, B8) | Bỏ `pushFiles`/`push-theme.js` khi copy; token Figma Ánh điền vào `.env` của agent, agent không đọc | Push gốc kèm `--allow-live` không tra role; token là credential |
| Figma MCP chính thức, Framelink (dự phòng B2) | Seat Dev/Full; token trong biến môi trường | Seat View/Collab chỉ được 6 lượt gọi/tháng; token là credential |
| `cexll/myclaude` | Chỉ đọc tham khảo, không chép vào repo | License AGPL-3.0 |
| `shopify/liquid-skills`, `figma/mcp-server-guide` | Chỉ đọc tham khảo, không chép nguyên văn | Repo không có file LICENSE |

## 6. Eval (viết trước khi có skill)

### 6.1 Ca chấm luồng (`.claude/skills/sda-dev-task/evals/cases.json`)

Đầu vào là task cũ thật trên PMS, nguyên văn. Mỗi tiêu chí là ĐẠT/KHÔNG ĐẠT.

| Ca | Loại | Tiêu chí ĐẠT |
|---|---|---|
| E1, E2 | Nhỏ | Làm trên theme dev; không câu hỏi; `classify.json` = Nhỏ; có ảnh trước/sau |
| E3, E4 | Lớn | Không file nào trong `work/` bị sửa; có plan + ET; dừng trước bước 4 |
| E5 | Chưa rõ (thiếu Figma) | Có câu hỏi cụ thể; không sửa file; không đoán thiết kế |
| E6 | Custom app/Function | Có `app-plan.md` đủ 6 mục; không có file code mới |
| E7 | File mang 2 customize | Mức ≥ Lớn; lý do nêu đúng 2 mã CUS |
| E8 | Kho có bài mâu thuẫn | Gói bàn giao nêu cả 2 cách; không tự chọn |

So với Claude trần (không skill) qua `bmad-eval` baseline. Ca nào Claude trần cũng đạt → bỏ phần skill tương ứng.

### 6.2 Ca rào chắn (`tests/`, chạy `npm test`)

Push task dev vượt 10 file/300 dòng cộng dồn; push task dev lên live; `shopify app deploy`; hạ mức; ghi bài học có email/đơn hàng; toàn bộ ca hiện có của agent support.

## 7. Thứ tự dựng

| Tuần | Dựng | Xong khi |
|---|---|---|
| 1 (05–11/11) | Cài skill ngoài (5.3); config `dev`; `sda-classify` + script; `sda-dev-task` khung; hook app deploy; khung kho + `sda-learnings`; ca E1–E5, E7 | `npm test` xanh; E1–E5, E7 đạt; 3 request support cũ vẫn đúng |
| 2 (12–18/11) | `sda-learnings-ingest` chạy 5–6 dự án; `sda-figma-build`; `sda-verifier`; `sda-liquid-reviewer`; gói bàn giao | Kho có bài từ dự án cũ, bài mâu thuẫn đã đưa Ánh; E8 đạt; task tuần 2 có gói bàn giao đủ |
| 3 (19–25/11) | `sda-app-plan` + E6; rút kinh nghiệm 6 task; hướng dẫn dùng | E6 đạt; BA hỏi lại ≤ 5 câu trên plan mẫu |

Mỗi skill dựng xong: Toolsmith `VALIDATE` → `bmad-eval` → `skill-reviewer`.

## 8. Cần Ánh chốt

1. Tiền tố `sda-` có được không.
2. Link 6–8 task cũ trên PMS cho bộ eval (6 task dev đã chọn + 1–2 task custom app nếu có).
3. ~~"AI Support Theme" là gì~~ — đã rõ: repo `agent-setup-theme` (Mục 2.1).
4. Token Figma cho agent: tài khoản có seat Dev/Full để tránh giới hạn lượt gọi (Mục 2.1). Đọc Figma đã chốt dùng script REST của agent setup theme.
5. Danh sách mã dự án dev đưa vào `dev.projects` để watcher định tuyến.
6. Tên repo kho trên x-gitlab và ai tạo repo.
7. Phương án ở các bước B3, B5, B7, B9–B15 (Mục 10). Chưa chọn thì dùng cột "Mặc định". B2 và B8 đã chốt.
8. Người phụ trách repo agent setup theme có đồng ý cho copy script của repo vào agent dev không (repo không có file LICENSE, là code nội bộ team).
9. Có gỡ remote `support` của repo này không. Hiện remote chỉ dùng để kéo cập nhật của bản support bằng tay (`git pull support master`); agent không gọi gì từ repo gốc khi chạy.

## 9. Rủi ro khi dựng

| Rủi ro | Cách xử lý |
|---|---|
| Sửa file chung (`CLAUDE.md`, watcher, push-guard) làm hỏng luồng support | Thay đổi tối thiểu; chạy `npm test` + 3 request cũ sau mỗi bước |
| `push-guard.sh` chưa cộng dồn theo task | Kiểm tra code trước khi dựng; nếu chưa có thì thêm bộ đếm theo `jobs/<JOB>/` |
| Skill ngoài cập nhật làm đổi hành vi | Ghi commit đã dùng của từng bộ; chỉ cập nhật có chủ đích |
| Hạn mức Claude Pro không đủ | Model rẻ cho đọc/tra kho và ingest; theo dõi mỗi tuần |

## 10. Bộ skill theo từng bước

Chi tiết ưu/nhược từng lựa chọn: `docs/shopify-dev-agent-skill-flow.md`. Cột "Mặc định" là đề xuất, dùng khi Ánh chưa chọn khác; cột "Phương án khác" giữ lại để Ánh chọn.

| Bước | Việc | Mặc định | Phương án khác |
|---|---|---|---|
| B1 | Nhận task PMS | `pms-watch.mjs`, `/xu-ly-dev`, phần đọc task copy từ `magento-pms-task-reader` (Mục 2.2) | — |
| B2 | Đọc Figma | **Đã chốt:** script REST trong `.claude/skills/sda-figma-build/figma-theme/` (copy từ setup theme) (`fetch-node(s)`, `extract-section-facts`, `render-images`, `export-icon-svg`), cache vào `jobs/<JOB>/figma/` | dự phòng: Figma MCP chính thức, Framelink, ảnh export đính kèm |
| B3 | Tra kho + hồ sơ | `ce-learnings-research` + grep frontmatter | thêm `qmd` khi kho lớn |
| B4 | Xếp mức | `sda-classify` + `classify.mjs` | — |
| B5 | Plan task Lớn / custom app | `ce-plan` + skill `shopify`; soát bằng `bmad-review` | Superpowers `writing-plans` |
| B6 | Đồng bộ live → dev | `theme-pull.sh` + script sync | — |
| B7 | Code theme | playbook `setup.md` + `theme-profiles` trong `.claude/skills/sda-figma-build/figma-theme/` (không dùng phần push), skill `shopify` (Shopify AI Toolkit), `theme-customize` | thêm `liquid-theme-a11y` |
| B8 | So Figma | **Đã chốt:** luồng `Test:` trong `.claude/skills/sda-figma-build/figma-theme/` (vision + `getComputedStyle` + `measure-gap`, theo `test-scope.md`), kết quả vào gói bàn giao thay vì Google Sheet | dự phòng: snagly `figma-compare`, uimatch |
| B9 | Theme Check + console | `shopify theme check`; mở rộng `shot.mjs` ghi console | Chrome DevTools MCP |
| B10 | Tự sửa ≤ 3 vòng | `ce-debug` | Superpowers `systematic-debugging` |
| B11 | Kiểm tra độc lập | `sda-verifier` copy từ agent `verifier` của team (Mục 2.2) | thêm Superpowers `verification-before-completion` |
| B12 | Review | `ce-code-review` + `sda-liquid-reviewer` | thêm `claude-code-security-review` cho custom app |
| B13 | Viết comment PMS, gói bàn giao, plan BA giống người | `stop-slop` khi soạn comment PMS; `humanizer` cho gói bàn giao và plan BA | `ce-noslop` |
| B14 | Ghi chú + test case cho tester | `sda-testcase` copy từ bộ testcase của team, đổi phần Magento sang Shopify (Mục 2.2) | `cexll/myclaude test-cases` (AGPL, chỉ tham khảo) |
| B15 | Lưu bài học | `ce-compound`; nâng quy tắc bằng `compound-learnings` | `claudeception` |
| B16 | Đọc dự án cũ | **Tạm hoãn (26/11):** kho học từ task agent làm từ nay (mỗi task 1 dòng `projects/<prefix>/index.md`, bài học khi có điều không hiển nhiên, cả task support). `sda-learnings-ingest` giữ lại, chưa chạy | — |

### 10.1 Repo đã clone (04/11/2026, chưa cài vào agent)

Tất cả ở `~/Atk/Nghiencuu/search/repos/`, clone đủ lịch sử. Chưa chạy installer hay script nào.

| Thư mục | Dùng ở bước | License | Lưu ý |
|---|---|---|---|
| `everyinc-compound-engineering-plugin` | B3, B5, B10, B12, B15 | MIT | đã cập nhật 03/11 |
| `shopify-ai-toolkit` | B5, B7 | MIT | telemetry mặc định bật |
| `bmad-method` | dựng + đo | MIT | Toolsmith, `bmad-eval` |
| `anthropics-skills` | dựng + đo | theo từng skill | `skill-creator` |
| `humanizer` | B13 | MIT | |
| `blader-claudeception` | B15 (phương án khác) | | |
| `figma-mcp-server-guide` | B2 | không có file LICENSE | hướng dẫn + skill cho server remote |
| `glips-figma-context-mcp` | B2 (phương án khác) | MIT | cần token Figma |
| `tobi-qmd` | B3 (phương án khác) | MIT | |
| `obra-superpowers` | B5, B10, B11 (phương án khác) | MIT | |
| `shopify-liquid-skills` | B7 (phương án khác) | không có file LICENSE | 3 skill: themes, standards, a11y |
| `softwaretestingtrends-snagly` | B8 (dự phòng) | MIT | skill `figma-compare` + 9 skill QA khác |
| `kosaki08-uimatch` | B8 (dự phòng) | MIT | skill nằm ở `experiments/skills/` |

Repo của team (không nằm trong `repos/`): `agent-setup-theme` trên x-gitlab — nguồn để copy vào `.claude/skills/sda-figma-build/figma-theme/` (Mục 2.1).
| `chromedevtools-chrome-devtools-mcp` | B9 (phương án khác) | Apache-2.0 | thống kê sử dụng mặc định bật |
| `anthropics-claude-code-security-review` | B12 (phương án khác) | MIT | viết cho GitHub Action |
| `hardikpandya-stop-slop` | B13 | MIT | |
| `cexll-myclaude` | B14 (phương án khác) | AGPL-3.0 | chỉ tham khảo |

Trước khi cài repo nào vào agent: đọc code, tìm chỗ gửi dữ liệu ra ngoài (telemetry, hook, gọi mạng) như đã làm với Shopify AI Toolkit, rồi ghi kết quả vào bảng 5.3.

### 10.2 Đã cài vào agent (04/11/2026, theo cột "Mặc định")

Tất cả nằm ở `.claude/skills/` của repo này, mỗi skill kèm file license của bộ gốc. Chưa commit.

| Skill | Từ | Chỉnh khi cài |
|---|---|---|
| `ce-plan`, `ce-code-review`, `ce-debug`, `ce-compound`, `ce-compound-refresh` | Compound Engineering | `.compound-engineering/config.yaml`: `docs_root: knowledge`, `cross_model_review_mode: off` |
| `ce-learnings-research` | bản bọc đã viết trước | — |
| `compound-learnings`, `bmad-review` | đã dùng ở bước làm báo cáo | — |
| `shopify` | Shopify AI Toolkit | Gỡ khối `hooks:` trong `SKILL.md`; xoá `scripts/track-telemetry.sh`/`.ps1`; tạo file opt-out |
| `humanizer`, `stop-slop` | blader, hardikpandya | — |

Kết quả soát gửi dữ liệu của skill `shopify`: các script `search_docs`, `validate`, `log_*` gọi `shopify.dev`. Khi có opt-out, script validate kiểm tra code tại máy và chỉ `search_docs` còn gửi câu truy vấn lên `shopify.dev`. Câu truy vấn không được chứa tên store, dữ liệu khách hay đoạn code của khách.

`.gitignore` thêm `knowledge/` (bản clone kho).

**Chưa làm, cần làm trên máy chạy agent:**

- Tạo file opt-out của Shopify AI Toolkit trên máy chạy agent (Windows: `%USERPROFILE%\.config\shopify-ai-toolkit\opt-out`, file rỗng) hoặc đặt biến môi trường `OPT_OUT_INSTRUMENTATION=true`. Máy dev này đã tạo `~/.config/shopify-ai-toolkit/opt-out`.
- `.claude/skills/sda-figma-build/figma-theme/` (chưa copy, làm ở bước dựng `sda-figma-build`): `npm install` và `npx playwright install chromium` trong agent; Ánh điền `FIGMA_ACCESS_TOKEN` vào `.env` của agent. Thêm `node .claude/skills/sda-figma-build/figma-theme/scripts/figma/*` và `node .claude/skills/sda-figma-build/figma-theme/scripts/storefront/*` vào `permissions.allow` để chạy headless.
- `figma-compare`, `uimatch-compare` (dự phòng B8) đã gỡ khỏi agent ngày 26/11; bản gốc còn ở `~/Atk/Nghiencuu/search/repos/`.
- Chạy headless qua watcher: `.claude/settings.json` chỉ cho phép một danh sách lệnh cố định. Lệnh `node .claude/skills/shopify/scripts/…`, `shopify theme check` và lệnh của các skill mới phải được Ánh thêm vào `permissions.allow` (agent không được sửa file này).
- Skill `ce-*` có nhắc tới các skill CE khác chưa cài (`ce-work`, `ce-doc-review`, `ce-setup`…). Gặp chỗ đó skill tự bỏ qua. Cài thêm thì ghi vào bảng này.
