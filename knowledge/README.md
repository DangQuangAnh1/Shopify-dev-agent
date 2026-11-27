# Kho kinh nghiệm Shopify

Bài học từ các dự án Shopify cũ và từ task agent làm. Chỉ agent đọc; Ánh duyệt và push.

| Thư mục / file | Nội dung |
|---|---|
| `solutions/<theme>/<phan>/<slug>.md` | Bài đã duyệt (`trang_thai: da-duyet`) |
| `pending/<slug>.md` | Bài chờ duyệt: mâu thuẫn hoặc agent chưa chắc (`trang_thai: cho-duyet`). Không dùng làm hướng dẫn |
| `projects/<ma-du-an>/index.md` | Danh sách task đã đọc của một dự án cũ: mã task, tiêu đề, có code hay không |
| `rules-proposed.md` | Bài lặp ở 3 dự án trở lên, đề xuất thành quy tắc |
| `TEMPLATE.md` | Mẫu một bài học |

Kiến thức không phải bài học lỗi (không để trong `knowledge/`, vì không theo mẫu bài học):
| Ở đâu | Nội dung |
|---|---|
| `themes/<theme>/KNOWLEDGE.md` | Kiến thức chung về một theme: vendor, version, nguồn tham chiếu, kiến trúc, điểm hay xung đột |
| `.claude/skills/estimate/themes/<theme>/FEATURES.md` | Bản đồ tính năng theme cho presale / ET (section, setting, giới hạn, có từ version nào) |
| `.claude/skills/estimate/presale.md` mục 4 | Sự thật Shopify ảnh hưởng ET: giới hạn theo plan, POS nhiều chi nhánh, thị trường, hàng bị kiểm soát |
| `.claude/skills/estimate/calibration.md` | ET của AI so với dev và giờ thực tế |
Tìm hiểu xong một điều dùng lại được (theme mới, giới hạn plan, app) → ghi vào đúng chỗ ở bảng trên, không để lại
chỉ trong job.

Không ghi tên khách, email, số điện thoại, số đơn hàng, domain store, token, mật khẩu.
Kiểm tra trước khi lưu: `node tools/sda/learnings-check.mjs knowledge` (chạy từ thư mục agent).
Tra cứu: `node tools/sda/learnings-search.mjs "<từ khoá>" [--theme eurus] [--phan header]`.
