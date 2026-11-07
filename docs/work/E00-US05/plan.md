---
id: E00-US05
status: draft
updated: 2026-11-07
---

# Plan · E00-US05 · Spike: kiểm chứng máy chấm phát âm với giọng của bạn

## 1. Hiểu story

<3–5 câu bằng lời của mình: ai, làm gì, để được gì. Kết quả bạn dùng được sau story này.>

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `src/...` | | |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | | | Bạn / suy ra từ <nguồn> |

## 4. Phạm vi

**Trong phạm vi:**

-

**Ngoài phạm vi:**

-

**Anti-goal:** <một dòng: điều gì khiến story thất bại dù vẫn chạy đúng kỹ thuật>

## 5. Giải pháp

<Hướng làm chính, 1–3 đoạn.>

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| | |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:** <bảng/trường mới hoặc thay đổi>
- **API / server:** <route, hành vi>
- **UI:** <màn hình, luồng, trạng thái chính>
- **Dịch vụ ngoài, biến môi trường:** <tên, đã có hay chưa>

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| | | unit / e2e / tay |

## 8. Trọng tâm review

Tình huống lỗi mà AC không nhắc nhưng dễ gặp (3–5 dòng, dễ gặp nhất trước). Mỗi dòng: tình huống → hành vi mong đợi → kiểm thử. Story có phân quyền: luôn có "client tự gọi API bằng khóa công khai + phiên của mình". Story gửi dữ liệu ra dịch vụ ngoài: luôn có "dữ liệu SDK/framework tự gắn vào payload (URL kèm query/hash, header, thuộc tính người dùng)". Có cổng chặn: luôn có "thiếu biến môi trường → cổng phải đóng".

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| | | |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| | |

## 10. Chia bước lớn

1.

## 11. Checklist đủ rõ

- [ ] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [ ] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [ ] UI: biết màn hình, trạng thái, nội dung chữ chính (hoặc story không có UI)
- [ ] Biết dịch vụ ngoài, biến môi trường, khóa — đã có hay chưa
- [ ] Đã ghi phần ngoài phạm vi và anti-goal
- [ ] Đã có trọng tâm review (3–5 tình huống, mỗi tình huống có kiểm thử)
- [ ] Không còn câu hỏi mở
