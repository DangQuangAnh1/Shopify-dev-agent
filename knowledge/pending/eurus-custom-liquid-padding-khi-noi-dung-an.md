---
theme: eurus
version: "10.1.0"
phan: [custom-liquid, collection-template]
loai_task: dev
app_lien_quan: []
trieu_chung: Trang collection có khoảng trắng lớn (~100px+) giữa header và lưới sản phẩm dù không thấy section nào ở giữa.
nguyen_nhan: Section Custom liquid có nội dung bọc trong điều kiện (VD `{% if collection.handle == '...' %}`) chỉ hiện ở 1 collection, nhưng wrapper section vẫn render padding_top/padding_bottom (28px mỗi bên) trên MỌI collection dùng template đó. Vài section như vậy chồng lên nhau thành khoảng trắng lớn.
cach_sua_duoc_chap_nhan: Kiểm nội dung custom liquid đã có padding riêng bên trong (VD .xxx-sec{padding:48px 0}) thì đặt padding section = 0 (cả mobile) trong template JSON; chụp lại cả collection có nội dung đó để chắc không bị dính.
cach_da_hong:
cach_phong: Khi task là "đẩy sản phẩm lên / bớt khoảng trắng" trên collection, liệt kê order của template và các section custom-liquid có điều kiện trước khi chỉnh CSS header.
et: 0.25h
gio_thuc_te: 10 min
so_vong_test: 0
nguon: [PMS-P62-31]
trang_thai: cho-duyet
---

# Khoảng trắng thừa trên collection do Custom liquid có điều kiện

## Triệu chứng
Khoảng trắng lớn giữa header collection và sản phẩm ở các collection không có nội dung đặc biệt.

## Nguyên nhân
Section custom-liquid ẩn nội dung bằng Liquid `if` nhưng padding của section vẫn render.

## Cách sửa được chấp nhận
Padding section = 0 khi nội dung bên trong đã tự có padding; kiểm lại collection có nội dung.

## Cách đã hỏng

## Cách phòng
Đọc order + settings template JSON trước khi chỉnh spacing.

## Nguồn
PMS-P62-31 (chưa qua tester/PM).
