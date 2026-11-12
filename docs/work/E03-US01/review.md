---
id: E03-US01
verdict: approved
round: 2
reviewer: codex
updated: 2026-11-08
---

# Review · E03-US01 · vòng 2

## Tóm tắt

Review độc lập, chỉ xét thay đổi từ mốc vòng 1 và kiểm tra lại ba phát hiện cũ. Hai major #1 và #2 đã sửa; không phát hiện lỗi mới do bản sửa. #3 đã bổ sung kiểm thử membership theo version ở API, nhưng còn thiếu tình huống dữ liệu thẻ lấy từ progress ghim v1 khi bài hiện hành là v2; giữ mức minor, không chặn approved.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| 6–10 thẻ theo thứ tự xuất hiện | đạt theo vòng 1; không đổi trong vòng 2 | Diff không đổi logic tạo/sắp thẻ. |
| Audio từ thêm 150 ms hai đầu | đạt trong phạm vi vòng 2 | `src/features/vocab/use-clip-player.ts:50` kiểm biên qua timeupdate; `:53` dừng khi tab ẩn; e2e “clip dừng khi ẩn tab…” và “timeupdate vẫn chặn biên clip khi rAF bị treo”. Phép tính khoảng phát không đổi. |
| Ký hiệu đọc gần đúng | đạt theo vòng 1; không đổi trong vòng 2 | Diff không đổi logic ký hiệu. |
| Bỏ qua và lưu lựa chọn vào vocab_item | đạt trong phạm vi vòng 2 | `src/features/vocab/components/lesson-steps.tsx:12` giữ saved/saving/errors và khóa request qua chuyển bước; `:34` rollback; e2e “request lưu tồn tại qua chuyển bước…” bao phủ lưu/bỏ lưu × thành công/thất bại. |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| `node scripts/agents/verify.mjs lint types test` — lint | đạt, reviewer chạy độc lập |
| types | đạt, reviewer chạy độc lập |
| test | đạt, reviewer chạy độc lập |
| build | đạt theo xác nhận của điều phối viên; không chạy lại |
| e2e | 25/25 đạt theo xác nhận của điều phối viên; không chạy lại |

## Phát hiện

### Kiểm tra lại phát hiện vòng 1

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `src/features/vocab/components/lesson-steps.tsx:12`, `src/features/vocab/components/vocab-step.tsx:31` | Request, pending, rollback và trạng thái hiển thị đã cùng sống ở LessonSteps. VocabStep nhận trực tiếp trạng thái cha khi mount lại; khóa đồng bộ theo term ngăn request thứ hai trước khi request cũ hoàn tất. Test trì hoãn bao phủ cả hai chiều lưu và cả hai kết quả. | Không cần sửa thêm cho phát hiện này. | implementer | đã sửa |
| 2 | major | `src/features/vocab/use-clip-player.ts:50` | Đã bổ sung kiểm endMs trong timeupdate, dừng khi visibilityState hidden, chặn phát mới khi hidden và gỡ listener khi unmount. Test hồi quy bao phủ cùng nút, đổi từ sang câu, đổi thẻ, ẩn tab và rAF không chạy. | Không cần sửa thêm cho phát hiện này. | implementer | đã sửa |
| 3 | minor | `src/app/api/vocab/route.test.ts:47` | Đã kiểm gửi version=1 với term vắng trong v1 → 404/không ghi và term thuộc v1 → 204; assert query version=1. Tuy nhiên fixture chỉ có v1, không có progress ghim v1 và bài hiện hành v2; test không thực thi luồng lấy dữ liệu thẻ nên chưa chứng minh phần “thẻ lấy v1” của phát hiện cũ. Đây là khoảng trống kiểm thử còn lại, chưa có bằng chứng lỗi runtime. | Bổ sung test loader/DB với payload v1/v2 khác vocab, lesson hiện hành v2 và progress ghim v1; assert thẻ trả về thuộc v1. Giữ test API vừa thêm. | implementer | chưa sửa (đã sửa phần API) |

### Phát hiện mới

Không có.

Mốc diff của vòng này: `621b1dccc158fd210754db88f4cec84ebe331672..c9aa88ce99c8f15e5167b450be6392bccc22fbf6`, loại `docs/work/**` theo yêu cầu. Tổng phát hiện còn mở: **0 blocker, 0 major, 1 minor, 0 nit**.

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| Learn / admin preview | không chạy lại | không chạy lại | không chạy lại | Vòng 2 không đổi layout/style; kiểm tra vòng đời tương tác qua code và test hồi quy. Kết quả e2e là bằng chứng do điều phối viên cung cấp. |

Đã đối chiếu checklist bất đồng bộ, vòng đời audio và các quy tắc React liên quan trong cooking. Diff không thêm API Next.js, thư viện hoặc thay đổi hợp đồng API. Chỉ ghi báo cáo này; không sửa code, không commit.
