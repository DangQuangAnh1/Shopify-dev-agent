---
theme: eurus
version: "10.1.0"
phan: [main-collection-banner, truncate-text, collection-description]
loai_task: dev
app_lien_quan: []
trieu_chung: Khách muốn description collection thu gọn đúng 2 dòng, cắt bằng "…" và nút "More..." nằm cuối dòng 2 (không xuống dòng riêng); setting có sẵn của Eurus không làm được.
nguyen_nhan: Block description của main-collection-banner render qua snippet truncate-text — thu gọn bằng max-height cố định (50/70px, 90/100px…) + lớp gradient mờ, nút Read more là button riêng nằm DƯỚI khối text. Không có chế độ đếm dòng, không có ellipsis, nút không thể inline.
cach_sua_duoc_chap_nhan: Không sửa truncate-text (snippet dùng chung nhiều section). Thêm setting bss_compact_header vào section + snippet bss- riêng. Khối text dùng -webkit-line-clamp 2 trong wrapper display:flex; ::before float:right, height:100%, margin-bottom:-1lh; nút More đặt ĐẦU khối text, float:right + clear:both → nút nằm đúng cuối dòng cuối, ellipsis đứng ngay trước nút. Reset margin các <p> con bằng selector có độ đặc hiệu ≥ .rte (VD `.bss-cdesc .bss-cdesc__text > *`). Khi căn trái thì text-align:justify ở trạng thái thu gọn để lấp khoảng trống trước "More...". Mở rộng: display:block + nút "See less" riêng đặt SAU nội dung. Đo `clamped` (scrollHeight > clientHeight) lại sau document.fonts.ready và khi resize.
cach_da_hong: (1) margin-bottom cố định -1.7em cho ::before → nút lệch cao hơn dòng 2 vài px (line-height thực ~1.9em) — dùng -1lh. (2) `.bss-cdesc__text > *` margin 0 thua CSS .rte → vẫn còn ~8px giữa 2 đoạn, khối cao 3 dòng. (3) Mở rộng bằng display:flex column để đẩy nút xuống cuối → text/link/strong nằm trực tiếp trong description (không bọc <p>) bị tách thành nhiều dòng. (4) Không justify → trên mobile chữ dòng 2 ngắt theo từ, hở ~60px trước "More...". (5) justify cứng cho mọi trường hợp → ghi đè setting căn giữa của block (template corporate).
cach_phong: Đo bằng Playwright clientHeight / line-height của <p> (không phải của khối, khác nhau) = 2; chụp desktop 1440 + mobile 412; test description có link/strong ở cấp trên cùng; test block căn giữa; bấm More → See less → More.
et: 1h
gio_thuc_te: 1h
so_vong_test: 0
nguon: [PMS-P62-31]
trang_thai: cho-duyet
---

# Description collection Eurus: 2 dòng + "More..." inline cuối dòng 2

## Triệu chứng
Header collection chiếm nhiều chỗ; khách muốn description 2 dòng, "…" và "More..." ngay cuối dòng 2 (desktop + mobile), bấm vẫn mở full.

## Nguyên nhân
`snippets/truncate-text.liquid` (Eurus 10.1) chỉ cắt theo max-height + gradient, nút Read more là phần tử riêng dưới text. Không có tuỳ chọn số dòng/ellipsis/inline.

## Cách sửa được chấp nhận
Snippet riêng `bss-collection-compact-header` + setting `bss_compact_header` trong `main-collection-banner` (hook có marker, truncate-text giữ nguyên). Kỹ thuật: line-clamp + float spacer (`::before` height 100%, margin-bottom -1lh) + nút float right clear both đặt trước nội dung; justify khi căn trái; mở rộng bằng display:block và nút "See less" sau nội dung.

## Cách đã hỏng
Xem `cach_da_hong`: em cứng thay cho lh, reset margin thua `.rte`, mở rộng bằng flex column, justify cứng.

## Cách phòng
Đo số dòng theo line-height của <p>; test description có nội dung inline ở cấp trên cùng, block căn giữa, resize/xoay màn hình.

## Nguồn
PMS-P62-31 (chưa qua tester/PM).
