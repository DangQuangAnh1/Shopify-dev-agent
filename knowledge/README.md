# Kho kinh nghiệm Shopify

Bài học từ các dự án Shopify cũ và từ task agent làm. Chỉ agent đọc; Ánh duyệt và push.

| Thư mục / file | Nội dung |
|---|---|
| `solutions/<theme>/<phan>/<slug>.md` | Bài đã duyệt (`trang_thai: da-duyet`) |
| `pending/<slug>.md` | Bài chờ duyệt: mâu thuẫn hoặc agent chưa chắc (`trang_thai: cho-duyet`). Không dùng làm hướng dẫn |
| `projects/<ma-du-an>/index.md` | Danh sách task đã đọc của một dự án cũ: mã task, tiêu đề, có code hay không |
| `rules-proposed.md` | Bài lặp ở 3 dự án trở lên, đề xuất thành quy tắc |
| `TEMPLATE.md` | Mẫu một bài học |

Không ghi tên khách, email, số điện thoại, số đơn hàng, domain store, token, mật khẩu.
Kiểm tra trước khi lưu: `node tools/sda/learnings-check.mjs knowledge` (chạy từ thư mục agent).
Tra cứu: `node tools/sda/learnings-search.mjs "<từ khoá>" [--theme eurus] [--phan header]`.
