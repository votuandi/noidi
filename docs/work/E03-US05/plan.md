---
id: E03-US05
status: draft
updated: 2026-11-26
---

# Plan · E03-US05 · Chạm từ để tra và lưu

## 1. Hiểu story

Người học chạm từ hoặc chọn cụm trong phụ đề để xem IPA, nghĩa tiếng Việt và nghe lại ngay trong bài. Tra từ tạm dừng audio; đóng thẻ phát tiếp từ đầu câu. Từ đã duyệt được ưu tiên, nghĩa bổ sung có nhãn “tự động”. Admin xem tổng số lượt tra theo từ, không có danh tính người tra.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện trạng |
| --- | --- |
| `src/features/player/components/captions.tsx` | Có callback chọn một từ dành cho editor; chưa chọn cụm |
| `src/features/player/components/player-context.tsx` | Có playRange/playSegment/seek; chưa public thao tác pause |
| `src/app/api/vocab/route.ts` | Chỉ lưu mục có trong vocab đã duyệt; kiểm phiên, Origin và published |
| `src/features/vocab/cards.ts` | Đọc IPA/nghĩa và khoảng audio của vocab |
| `db/migrations/20261107150000_baseline.sql` | vocab_item chưa có snapshot câu, timestamp, phiên bản và nghĩa |
| `src/features/admin/components/annotation-editor.tsx` | Có bảng vocab và danh sách từ trong từng câu; chưa có số lượt tra |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Story và nơi làm việc | E03-US05, worktree `/tmp/noidi-e03-us05`, giữ nguyên nội dung chưa commit | Bạn |
| 2 | Nguồn nghĩa tự động và thời điểm chuẩn bị | Đang chờ chọn hướng dữ liệu | Bạn |

## 4. Phạm vi

Trong phạm vi: tra từ/cụm, điều khiển audio, lưu snapshot để ôn tập, thống kê tổng hợp và cột admin.

Ngoài phạm vi: giao diện ôn tập E07-US02, phát âm tổng hợp mới, hồ sơ ai đã tra từ nào.

Anti-goal: làm gián đoạn lượt nghe hoặc khiến nghĩa tự động bị hiểu là nội dung đã duyệt.

## 5. Giải pháp dự kiến

Server xác thực từ/cụm bằng vị trí trong transcript đúng phiên bản bài; không tin nghĩa, timestamp hay câu do client gửi. Tách số lượt tra tổng hợp khỏi vocab_item có chủ sở hữu. Trước khi chốt kiến trúc dữ liệu tự động cần quyết định nguồn tra và thời điểm chuẩn bị.

## 6. Kiểm thử dự kiến

- Unit: chuẩn hóa từ, khớp cụm liên tiếp cùng câu, ưu tiên nghĩa duyệt.
- API và DB: phiên, Origin, bài published, snapshot đúng phiên bản, RLS sổ từ; bộ đếm không lưu user_id.
- E2E: chạm từ, chọn cụm, Lưu, đóng thẻ trở lại đầu câu; tra khi audio đang dừng; phản hồi cũ không đè lựa chọn mới.
- UI: mobile/desktop, bàn phím, focus, trạng thái đang tra/không có kết quả/lưu lỗi; admin thấy cả từ ngoài vocab.
- Hiệu năng: đo từ thao tác đến nội dung thẻ, ngưỡng dưới 2 giây; cách đo cụ thể phụ thuộc nguồn tra đã chọn.

## 7. Việc tiếp theo

Chốt nguồn IPA/nghĩa tự động, hoàn thiện dữ liệu/API và bảng AC theo mẫu plan, rồi trình duyệt plan trước pha cooking.
