# Shopify Dev Agent — Execution plan (v0.1, bản nháp chờ duyệt)

Ngày lập: 04/11/2026. Người duyệt: Ánh. Dựng bằng BMAD Toolsmith (approach `eval-first`), đo bằng `bmad-eval`.

Trạng thái: **chưa dựng**. Chưa có file skill, hook hay config nào được tạo hoặc sửa theo plan này.

## 1. Mục tiêu

Repo này (`shopify-dev-agent/agent`, nhánh `dev-agent`) là bản clone của agent support, remote `support` trỏ về repo gốc để kéo cập nhật của bản support (`git pull support master`). Repo gốc không bị sửa.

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
| 3 | `sda-figma-build` | skill | Dựng/sửa section theo Figma; so ảnh desktop + mobile với frame; Theme Check; đọc console; tự sửa ≤ `maxFixRounds` (3) | Figma + theme dev → code trong `work/`, ảnh, `checks.json` | skill `shopify` (Shopify AI Toolkit), `shot.mjs`, `theme-customize` |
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
| `scripts/pms-watch.mjs` | Chọn `/xu-ly-dev` khi task thuộc dự án dev đã đăng ký trong config | Watcher hiện chỉ gọi `/xu-ly` hoặc `/deploy` |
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
3. "AI Support Theme" ở báo cáo Mục 2.2 là công cụ có sẵn hay chính là `sda-figma-build`.
4. Agent đọc Figma bằng gì: Figma MCP/API token của team, hay ảnh export đính kèm task.
5. Danh sách mã dự án dev đưa vào `dev.projects` để watcher định tuyến.
6. Tên repo kho trên x-gitlab và ai tạo repo.

## 9. Rủi ro khi dựng

| Rủi ro | Cách xử lý |
|---|---|
| Sửa file chung (`CLAUDE.md`, watcher, push-guard) làm hỏng luồng support | Thay đổi tối thiểu; chạy `npm test` + 3 request cũ sau mỗi bước |
| `push-guard.sh` chưa cộng dồn theo task | Kiểm tra code trước khi dựng; nếu chưa có thì thêm bộ đếm theo `jobs/<JOB>/` |
| Skill ngoài cập nhật làm đổi hành vi | Ghi commit đã dùng của từng bộ; chỉ cập nhật có chủ đích |
| Hạn mức Claude Pro không đủ | Model rẻ cho đọc/tra kho và ingest; theo dõi mỗi tuần |
