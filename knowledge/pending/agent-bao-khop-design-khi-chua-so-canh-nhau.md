---
theme: maximize
version: "2.1.0"
phan: [quy-trinh-agent, figma-compare]
loai_task: dev
app_lien_quan: []
trieu_chung: Agent báo "đã khớp design" 2 lần nhưng người duyệt mở ra thấy khác (thiếu caption, input cao hơn, khoảng cách dư 16px, ô upload thiếu nút, chữ xuống dòng trên mobile).
nguyen_nhan: Lần 1 agent style theo thông số cũ khi chưa đọc design. Lần 2 có Figma nhưng chỉ nhìn ảnh chụp ở viewport 1440 thay vì đặt cạnh Figma ở đúng độ rộng frame và đo số; chính phiên viết CSS tự xác nhận, không gọi sda-verifier vì task làm thẳng trong chat, không tạo job.
cach_sua_duoc_chap_nhan: Đọc design trước dòng CSS đầu tiên; mỗi lần thử trên DevTools render ở độ rộng frame Figma, cắt cùng vùng 2 ảnh đặt cạnh nhau (PIL), đo getBoundingClientRect từng chiều cao / khoảng cách / padding / font, lập bảng Figma vs storefront ±1px; viết code 1 lần, test lại bằng đúng phép so đó; rồi subagent sda-verifier (context mới) kiểm lại. Yêu cầu trong chat cũng tạo job tối thiểu (task.md) để chạy verifier.
cach_da_hong: Nhìn 1 ảnh chụp rồi kết luận "khớp"; so ở viewport khác độ rộng design; phiên viết code tự verify.
cach_phong: CLAUDE.md fix principle 7 (a–e), sda-core "Project mode" (job cho yêu cầu chat + sda-verifier), sda-verifier bước "Looks like Figma" (ảnh cạnh nhau + bảng đo, đo trong shadowRoot).
et: 0h
gio_thuc_te: 1.5h
so_vong_test: 2
nguon: [p66-chat-2026-11-27]
trang_thai: cho-duyet
---

# Agent báo "khớp design" khi chưa so cạnh nhau và chưa verify độc lập

## Triệu chứng
Báo khớp Figma 2 lần, người duyệt đều thấy khác.

## Nguyên nhân
Không đọc design trước; so bằng mắt ở viewport khác; tự xác nhận, bỏ qua sda-verifier vì làm ngoài job.

## Cách sửa được chấp nhận
Design trước → DevTools + ảnh cạnh nhau ở đúng độ rộng frame + bảng đo → code 1 lần → so lại → sda-verifier.

## Cách đã hỏng
Nhìn ảnh rồi kết luận; phiên code tự verify.

## Cách phòng
CLAUDE.md nguyên tắc 7 (a–e); sda-core Project mode; sda-verifier.

## Nguồn
p66, chat 2026-11-27.
