# Shopify Dev Agent — Plan flow bộ skill theo từng bước (v0.1, chờ chọn)

Ngày: 04/11/2026. Đi kèm `docs/shopify-dev-agent-plan.md` (luồng ở Mục 3.1 của file đó).

Mục đích: ở mỗi bước của luồng, ghi rõ dùng skill/repo nào. Bước có 2 lựa chọn thì để **Ánh chọn** (cột "Chọn"). Chưa cài repo nào trong file này.

Ký hiệu nguồn:
- **Có sẵn**: đã có trong agent support hoặc đã clone ở `~/Atk/Nghiencuu/search/repos/`.
- **Web**: tìm trên web 04/11/2026, chưa clone, chưa đọc code. Số sao/cách cài lấy từ trang tổng hợp, phải kiểm tra lại trên GitHub trước khi cài.

Nguyên tắc chọn (theo `canon.md` của Toolsmith): bước nào một script hoặc lệnh CLI làm được thì không làm skill; skill chỉ giữ phần model không tự biết.

## Luồng và skill từng bước

### B1. Nhận task từ PMS

| Dùng | Nguồn | Ghi chú |
|---|---|---|
| `pms-watch.mjs`, `/xu-ly`, `docs/pms-ui.md`, `pms-thread.md` | Có sẵn | Thêm nhánh định tuyến `/xu-ly-dev` |
| Cách đọc ET + comment giao việc mới nhất của `magento-pms-task-reader` | Có sẵn (team Magento) | Lấy cách làm, viết lại cho task Shopify |

Không cần repo mới.

### B2. Đọc Figma — **đã chốt (04/11): script REST của agent setup theme**

Đã chốt dùng `scripts/figma/*` của repo `agent-setup-theme` (xem `shopify-dev-agent-plan.md` Mục 2.1). Bảng dưới giữ lại làm phương án dự phòng.

| Lựa chọn | Repo | Ưu | Nhược |
|---|---|---|---|
| A | Figma MCP chính thức — `github.com/figma/mcp-server-guide` (remote `https://mcp.figma.com/mcp`) | Nhiều tool nhất: design context, screenshot frame, biến/token; Figma bảo trì | Cần seat Dev/Full gói trả phí; đăng nhập OAuth qua trình duyệt (agent không tự đăng nhập); mã nguồn đóng; có giới hạn lượt gọi |
| B | Framelink — `github.com/GLips/Figma-Context-MCP` | Mã nguồn mở, miễn phí, chỉ đọc; gọn dữ liệu layout/style cho code | Cần Figma personal access token (để trong biến môi trường, không commit); chỉ dữ liệu REST, không có screenshot frame chính chủ |
| C (dự phòng) | Ảnh export frame đính kèm task | Không cần quyền Figma | Mất số đo chính xác (khoảng cách, font) |

Đề xuất: A nếu team có seat Dev; không thì B. Giữ C làm dự phòng khi không có quyền.

### B3. Tra kho kinh nghiệm + hồ sơ store — **cần chọn**

| Lựa chọn | Repo | Ưu | Nhược |
|---|---|---|---|
| A | `ce-learnings-research` (bản bọc của Compound Engineering) + `grep` frontmatter | Có sẵn, đã chạy thử trên kho mẫu; không cài gì thêm | Tìm theo từ khóa, kém khi mô tả lỗi khác chữ |
| B | A + `qmd` — `github.com/tobi/qmd` (tìm hybrid BM25 + vector, chạy local, có MCP) | Tìm được bài học diễn đạt khác chữ; chạy hoàn toàn trên máy | Thêm 1 công cụ phải cài; vector khởi động chậm ~1 phút; trang tổng hợp ghi trạng thái repo mâu thuẫn, phải kiểm tra |

Đề xuất: A trong 3 tuần (kho còn nhỏ); xét B khi kho vượt vài trăm bài.

### B4. Xếp loại + mức

`sda-classify` + `scripts/classify.mjs` (mới), dùng `lowrisk-check.mjs`, `CUSTOMIZATIONS.md` (có sẵn). Luật xếp mức là của team, không repo ngoài nào có. Không cần repo mới.

### B5. Plan task Lớn / custom app cho BA — **cần chọn**

| Lựa chọn | Repo | Ưu | Nhược |
|---|---|---|---|
| A | `ce-plan` (Compound Engineering, có sẵn) + skill `shopify` (Shopify AI Toolkit, có sẵn) | Plan có cấu trúc, kiểm tra độ sẵn sàng; cùng bộ với review và kho | Plan khá dài, cần ép theo 6 mục của BA |
| B | `writing-plans` + `brainstorming` của Superpowers — `github.com/obra/superpowers` | Plan chia bước nhỏ, hỏi lại khi mơ hồ | Thêm 1 bộ khung nữa; thiên về TDD, khó áp cho Liquid |

Đề xuất: A. Soát plan trước khi gửi BA bằng `bmad-review` (có sẵn, góc adversarial + edge case).

### B6. Đồng bộ live → theme dev

`theme-pull.sh` + script sync `settings_data.json`/template JSON (mới, script). Không cần repo mới.

### B7. Code theme (Liquid, section, metafield) — **cần chọn**

| Lựa chọn | Repo | Ưu | Nhược |
|---|---|---|---|
| A | Skill `shopify` của Shopify AI Toolkit (có sẵn, có `references/liquid.md`, `validate.mjs` kiểm tra theme/GraphQL) | Chính chủ, cập nhật theo API; có script validate | Gửi telemetry mặc định → bắt buộc gỡ hook + `OPT_OUT_INSTRUMENTATION=true` |
| B | A + `shopify/liquid-skills` (Web; bản gốc `benjaminsehl/liquid-skills`): `liquid-theme-standards`, `liquid-theme-a11y` | Thêm chuẩn CSS/JS và checklist accessibility WCAG 2.2 cho component e-commerce | Một số nguồn ghi đã được thay bằng AI Toolkit; trùng một phần với A |

Đề xuất: A; lấy riêng `liquid-theme-a11y` của B nếu khách hay yêu cầu accessibility. Giữ nguyên skill `theme-customize` (có sẵn) cho quy ước đánh dấu customize.

### B8. Tự kiểm tra: so Figma — **đã chốt (04/11): `Test:` của agent setup theme**

Đã chốt dùng playbook `auto-test.md` + `scripts/storefront/*` của repo `agent-setup-theme` (vision + `getComputedStyle` + `measure-gap`). Bảng dưới giữ lại làm phương án dự phòng.

| Lựa chọn | Repo | Ưu | Nhược |
|---|---|---|---|
| A | `kosaki08/uimatch` (Web) — CLI Playwright + pixelmatch so Figma với UI đang chạy | Ra số chênh lệch, chấm ĐẠT/KHÔNG ĐẠT được | Ít sao, chưa rõ độ ổn định; so pixel với mock Figma dễ báo lỗi giả (font render, dữ liệu thật khác mock) |
| B | `softwaretestingtrends/snagly` skill `figma-compare` (Web) — so theo cấu trúc/ngữ nghĩa, cố ý không so pixel | Ít báo giả; liệt kê lệch bố cục, khoảng cách, font | Kết quả là nhận xét, khó chấm tự động |
| C | Tự làm: `shot.mjs` (có sẵn) chụp + agent đặt cạnh frame Figma để so | Không thêm phụ thuộc | Phụ thuộc mắt model, kém ổn định nhất |

Đề xuất: B làm chính (lỗi tester trả về chủ yếu là lệch bố cục/khoảng cách), A chỉ cho phần cần khớp tuyệt đối (header, banner). Cần dùng thử cả hai trên 1 task cũ trước khi chốt.

### B9. Tự kiểm tra: Theme Check + lỗi console — **cần chọn** (phần console)

Theme Check: lệnh `shopify theme check` của Shopify CLI. Không cần skill.

| Lựa chọn | Repo | Ưu | Nhược |
|---|---|---|---|
| A | Chrome DevTools MCP — `github.com/ChromeDevTools/chrome-devtools-mcp` (Google) | Đọc console kèm stack trace map về file nguồn; có trace hiệu năng, Lighthouse | Thêm 1 MCP; mở Chrome riêng; kiểm tra tùy chọn tắt thống kê sử dụng khi cài |
| B | Mở rộng `shot.mjs` (Playwright, có sẵn) ghi `console`/`pageerror` | Không thêm phụ thuộc, chạy được trong watcher headless | Không có hiệu năng/Lighthouse; phải tự viết |

Đề xuất: B cho watcher (headless, ít phụ thuộc); A khi chạy tương tác cần soi hiệu năng.

### B10. Tự sửa khi còn lỗi (≤ 3 vòng) — **cần chọn**

| Lựa chọn | Repo | Ưu | Nhược |
|---|---|---|---|
| A | `ce-debug` (Compound Engineering, có sẵn) | Tái hiện lỗi trước rồi sửa; cùng bộ | Viết cho codebase có test tự động |
| B | `systematic-debugging` của Superpowers — `github.com/obra/superpowers` | Ép tìm nguyên nhân gốc trước khi sửa, có file truy vết nguyên nhân | Thêm bộ khung |

Đề xuất: A. Giới hạn 3 vòng đã có ở `maxFixRounds`.

### B11. Kiểm tra độc lập — **cần chọn**

| Lựa chọn | Repo | Ưu | Nhược |
|---|---|---|---|
| A | Agent con `sda-verifier`, dựng theo mẫu agent `verifier` của team Magento (có sẵn) | Phiên mới, chỉ đọc yêu cầu + kết quả; team đã dùng | Phải viết lại tiêu chí cho Shopify |
| B | A + `verification-before-completion` của Superpowers — `github.com/obra/superpowers` | Chặn agent báo "xong" khi chưa chạy lệnh kiểm tra | Trùng một phần với gate `magento-completion-gate` team đã có |

Đề xuất: A, chép ý "phải có bằng chứng lệnh trước khi báo xong" vào skill điều phối thay vì cài thêm B.

### B12. Review code đa góc — **cần chọn** (phần bảo mật)

| Dùng | Nguồn |
|---|---|
| `ce-code-review` (16 reviewer) + `sda-liquid-reviewer` (mới) | Có sẵn + mới; tắt `cross_model_review_mode` |

| Lựa chọn thêm | Repo | Ưu | Nhược |
|---|---|---|---|
| A | Không thêm; dùng `security-reviewer` có sẵn trong `ce-code-review` | Không thêm phụ thuộc | Không chuyên cho app/Function |
| B | `anthropics/claude-code-security-review` (Web) — chỉ cho nhóm custom app | Chuyên soát lỗ hổng, chính chủ Anthropic | Chủ yếu thiết kế cho GitHub Action; cần chỉnh để chạy local |

Đề xuất: A cho theme; B xét khi bắt đầu code custom app (tuần 3 trở đi).

### B13. Gói bàn giao + comment PMS + ghi chú: viết giống người — **cần chọn**

| Lựa chọn | Repo | Ưu | Nhược |
|---|---|---|---|
| A | `humanizer` — `github.com/blader/humanizer` (đã clone ở `repos/humanizer`, đã cài ở máy) | Sửa văn đã viết: 33 dấu hiệu văn AI theo Wikipedia, có ví dụ trước/sau, khớp giọng theo mẫu | Viết cho tiếng Anh, cần chỉnh cho tiếng Việt; chạy sau khi viết nên thêm 1 lượt |
| B | `stop-slop` — `github.com/hardikpandya/stop-slop` (Web) | Ngắn (1 SKILL.md + 3 file), nạp trước khi viết nên không tốn lượt sửa | Chưa đọc code; cũng viết cho tiếng Anh |
| C | `ce-noslop` (Compound Engineering, có sẵn) | Cùng bộ với các skill khác | Tập trung văn marketing/ra mắt |

Đề xuất: B nạp khi soạn comment PMS (ngắn, theo mẫu reply có sẵn), A cho gói bàn giao và plan gửi BA (dài, người đọc kỹ). Mẫu reply PMS trong `CLAUDE.md` vẫn là luật chính.

### B14. Ghi chú + test case cho tester — **cần chọn**

| Lựa chọn | Repo | Ưu | Nhược |
|---|---|---|---|
| A | `magento-testcase-standard` + `magento-testcase-generate` của team (có sẵn) | Đúng chuẩn team, có cột tester quen, có vòng học từ bản tester sửa (`magento-testcase-learn`) | Viết cho Magento, cần đổi phần đặc thù sang Shopify |
| B | `cexll/myclaude` skill `test-cases` (Web, MIT) | Ra test case có tiền điều kiện, bước, kết quả, bảng truy vết yêu cầu | Không theo format tester của team |

Đề xuất: A (tester đã quen format; có sẵn vòng học).

### B15. Lưu bài học sau task — **cần chọn**

| Lựa chọn | Repo | Ưu | Nhược |
|---|---|---|---|
| A | `ce-compound` (có sẵn, đã chọn trong báo cáo) | Mẫu bài học có trường tra cứu, có chế độ rà kho (`ce-compound-refresh`) | — |
| B | `claudeception` — `github.com/blader/claudeception` (đã clone) | Tự rút skill từ phiên làm việc | Ra skill, không ra bài học theo mẫu kho; dễ sinh nhiều skill rác |

Đề xuất: A. Nâng bài lặp ≥ 3 dự án thành quy tắc bằng `compound-learnings` (có sẵn).

### B16. Đọc 5–6 dự án cũ vào kho

`sda-learnings-ingest` (mới), theo cách của `magento-pms-task-reader` + `magento-ticket-history-builder` (có sẵn). Không repo ngoài nào đọc được PMS nội bộ. Không cần repo mới.

## Bộ dùng để dựng và đo (không đổi)

BMAD Toolsmith (`BUILD`, `VALIDATE`) → `bmad-eval` (baseline so Claude trần) → `skill-reviewer`. Anthropic `skill-creator` dùng phần chấm/so sánh khi cần.

## Tóm tắt lựa chọn cần Ánh chốt

| Bước | Đề xuất | Phương án khác |
|---|---|---|
| B2 Figma | **Đã chốt:** script REST của agent setup theme | dự phòng: Figma MCP, Framelink |
| B3 Tra kho | A `ce-learnings-research` | B thêm `qmd` |
| B5 Plan | A `ce-plan` | B Superpowers `writing-plans` |
| B7 Code theme | A Shopify AI Toolkit | B thêm `liquid-skills` (a11y) |
| B8 So Figma | **Đã chốt:** `Test:` của agent setup theme | dự phòng: snagly `figma-compare`, uimatch |
| B9 Console | B mở rộng `shot.mjs` | A Chrome DevTools MCP |
| B10 Tự sửa | A `ce-debug` | B Superpowers `systematic-debugging` |
| B11 Kiểm tra độc lập | A `sda-verifier` theo mẫu team | B thêm Superpowers `verification-before-completion` |
| B12 Bảo mật | A có sẵn trong `ce-code-review` | B `claude-code-security-review` (custom app) |
| B13 Viết giống người | B `stop-slop` cho PMS + A `humanizer` cho gói bàn giao | C `ce-noslop` |
| B14 Test case | A bộ testcase của team | B `cexll/myclaude test-cases` |
| B15 Lưu bài học | A `ce-compound` | B `claudeception` |

Repo Web được chọn sẽ clone vào `~/Atk/Nghiencuu/search/repos/`, đọc code và kiểm tra telemetry/gửi dữ liệu ra ngoài trước khi cài, như đã làm với Shopify AI Toolkit.
