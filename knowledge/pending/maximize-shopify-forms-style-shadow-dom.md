---
theme: maximize
version: "2.1.0"
phan: [app-shopify-forms, page-template, custom-liquid]
loai_task: dev
app_lien_quan: [shopify-forms]
trieu_chung: Thay form Hulk bằng Shopify Forms (block inline) thì form ra giao diện kiểu "Sign up" (nút Continue with Shop, label trôi trong ô, căn giữa) và CSS của theme / section custom_css không tác động được vào form.
nguyen_nhan: Shopify Forms render trong shadow DOM (mode open) của thẻ `shopify-forms-embed`; CSS trang không xuyên vào. Setting của block chỉ có màu chữ/nút/link/lỗi, căn lề, padding. Class bên trong là CSS-module có hash (`_formHeader_1196m_42`). Mỗi lần gửi form tạo/cập nhật customer (bản chất app lead-capture).
cach_sua_duoc_chap_nhan: File asset riêng `assets/bss-<trang>-form.css` + section Custom liquid ngay dưới section Apps chứa script nhỏ (<1KB) tìm `[id$="__<apps section id>"] shopify-forms-embed`, chờ `shadowRoot` (poll 200ms, tối đa 20s), thêm `<link rel=stylesheet href={{ 'bss-...css' | asset_url | json }}>` vào shadowRoot, gắn placeholder cho input (theo `data-testid`, vd `field-custom#full_name`), và MutationObserver(childList, subtree) trên shadowRoot để thêm lại khi app render lại. Selector dùng `[class*="_formHeader_"]`, `[class*="_formInputField_"]`… (bỏ hash). Ẩn `shop-lead-capture` VÀ div bọc nó (`form>div:has(>shop-lead-capture)`, nếu không vẫn dư 1 gap của form). Label trôi → `order:-1;position:static;transform:none` + ẩn `[class*="_formFieldContainer_"]::before` (lớp trắng che label textarea). Checkbox: `appearance:none` + nền SVG khi `:checked`. Ô upload: label absolute phủ cả khung, nên vẽ thêm nút giả bằng `::after` trên `_formFileInputContent_` với `pointer-events:none` vẫn mở chọn file. Chữ tiêu đề/mô tả/nút submit đổi trong app Forms, không đổi bằng CSS.
cach_da_hong: Style theo thông số block cũ (Hulk) khi chưa đọc Figma → lệch design; CSS >5KB inline trong custom_liquid (vượt giới hạn inline 5KB, khó bảo trì) → tách asset; `width:100%` + padding trên input/pseudo không có `box-sizing:border-box` → tràn / cao sai.
cach_phong: Trước khi style app nhúng kiểm `host.shadowRoot` có tồn tại không; đo trong shadowRoot (Playwright locator xuyên open shadow root). Nếu Shopify đổi tên class, form về giao diện mặc định nhưng vẫn gửi được → ghi vào handoff.
et: 2h
gio_thuc_te: 3h
so_vong_test: 3
nguon: [p66-chat-2026-11-27]
trang_thai: cho-duyet
---

# Style form Shopify Forms (shadow DOM) cho khớp design

## Triệu chứng
Form Shopify Forms nhìn như form đăng ký (nút Continue with Shop, tiêu đề Sign up, label trôi), CSS theme không ăn.

## Nguyên nhân
Form nằm trong open shadow DOM của `shopify-forms-embed`; block chỉ có vài setting màu/căn lề.

## Cách sửa được chấp nhận
Asset CSS riêng nạp vào `shadowRoot` bằng `<link>` từ 1 section Custom liquid (script nhỏ + MutationObserver), selector `[class*="_xxx_"]`, placeholder gắn bằng JS theo `data-testid`. Đổi chữ trong app Forms.

## Cách đã hỏng
Style khi chưa đọc design; CSS inline >5KB; thiếu box-sizing.

## Cách phòng
Đo trong shadowRoot, so cạnh nhau với Figma ở đúng độ rộng frame.

## Nguồn
p66, chat 2026-11-27 (chưa có PMS id, chưa commit).
