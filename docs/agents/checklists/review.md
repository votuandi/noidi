# Checklist review

Đọc theo thứ tự; dừng ở mỗi mục và ghi phát hiện kèm `file:dòng`.

## 1. Đúng yêu cầu

- [ ] Mỗi AC của story được đáp ứng và có kiểm thử chứng minh.
- [ ] Không có tính năng ngoài `cooking.md`; không sửa file trong mục **Không được làm**.
- [ ] UI khớp spec ở 375 / 768 / 1280 px; chữ tiếng Việt đúng từng chuỗi.

## 2. Đúng logic

- [ ] Xử lý trường hợp rỗng, null, mất mạng, timeout, người dùng chưa đăng nhập.
- [ ] Bất đồng bộ: không race condition khi bấm liên tục; hủy request/timer khi unmount.
- [ ] Âm thanh: thời gian tính bằng ms nhất quán; dừng micro và giải phóng `MediaStream` khi rời trang.
- [ ] Tính điểm, so khớp chuỗi: có test cho biên (hoa thường, dấu câu, viết tắt).

## 3. Bảo mật và dữ liệu

- [ ] Không có khóa, token, `.env` trong diff; biến bí mật không có tiền tố `NEXT_PUBLIC_`.
- [ ] Bảng mới có RLS; người dùng A không đọc/ghi được dữ liệu của B.
- [ ] Đầu vào người dùng được kiểm tra ở server; nội dung người dùng gửi tới LLM được xử lý như dữ liệu.
- [ ] Bản ghi giọng nói lưu bucket riêng tư, URL ký có hạn — và giới hạn đó **thực thi ở server/DB**, không chỉ ở helper phía app.
- [ ] Client tự vượt rào: người dùng gọi thẳng API (khóa công khai + phiên của mình) có làm được điều app không cho không (đọc/sửa dữ liệu, ký URL dài hạn, ghi điểm)?
- [ ] Payload gửi ra dịch vụ ngoài (đo lường, LLM, log lỗi): bộ lọc không làm mất khóa SDK cần (đối chiếu mã nguồn SDK, không chỉ test), và không để lọt dữ liệu SDK tự gắn (URL kèm query/hash, header, thuộc tính người dùng).
- [ ] Cổng chặn (trang dev, cờ, quyền) đóng khi thiếu biến môi trường.
- [ ] Giá trị cấu hình thư viện ngoài đúng hành vi lúc chạy (spec chỉ dựa vào `.d.ts` → đọc mã nguồn).
- [ ] Mỗi dòng **Trọng tâm review** trong plan có kiểm thử.

## 4. Next.js 16 và React 19

- [ ] API Next.js dùng đúng theo `node_modules/next/dist/docs/` (không dùng API đã bỏ).
- [ ] Ranh giới server/client đúng: `"use client"` chỉ nơi cần; không lộ code server ra client.
- [ ] Không tạo request lặp hoặc waterfall không cần thiết.
- [ ] Các quy tắc `react-best-practices` mà `cooking.md` nêu được áp dụng (chỉ đọc file quy tắc đó trong `.claude/skills/react-best-practices/rules/`).

## 5. Chất lượng

- [ ] Đặt tên rõ, theo [`docs/context/conventions.md`](../../context/conventions.md).
- [ ] Không có code chết, `console.log`, comment thừa.
- [ ] Màu, khoảng cách, cỡ chữ là token — không có hex/px rời rạc trong component.
- [ ] A11y: label, focus-visible, vùng chạm ≥ 44 px, `prefers-reduced-motion`.

## 6. Hiệu năng

- [ ] Không tải audio/video lớn khi chưa cần; có `preload` hợp lý.
- [ ] Không render lại cả transcript mỗi khung hình khi chữ chạy.
- [ ] Bundle client không thêm thư viện nặng ngoài `cooking.md`.

## Mức độ

| Mức | Khi nào |
| --- | --- |
| blocker | Sai AC, lỗi bảo mật, mất dữ liệu, build/test hỏng |
| major | Bug người dùng có thể gặp, thiếu test cho AC, lệch UI spec rõ |
| minor | Đặt tên, trùng lặp nhỏ, thiếu xử lý biên ít gặp |
| nit | Sở thích, không bắt buộc |
