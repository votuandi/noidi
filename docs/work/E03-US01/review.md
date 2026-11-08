---
id: E03-US01
verdict: changes-requested
round: 1
reviewer: codex
updated: 2026-11-08
---

# Review · E03-US01 · vòng 1

## Tóm tắt

Review độc lập theo yêu cầu, không phải người viết code; chỉ dùng đầu vào được chỉ định và diff đã loại file sinh tự động. Luồng chính có bằng chứng unit/route/e2e, nhưng còn hai major ở vòng đời request lưu và giới hạn phát audio khi tab ẩn. Cần bổ sung kiểm thử phiên bản ghim theo trọng tâm review.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| 6–10 thẻ theo thứ tự xuất hiện | đạt | `src/features/vocab/cards.ts:12` sắp theo timestamp; `cards.test.ts` — “sorts a copy…”; `tests/e2e/e03-us01-vocab.spec.ts:23` và `:60` kiểm thẻ 1/6 đến 6/6. |
| Audio từ có thêm 150 ms hai đầu | chưa đạt | `src/features/vocab/cards.ts:24` và test “pads and clamps clips” đúng phép tính; e2e “thẻ đầu…” kiểm đường chính. Phát hiện #2: cơ chế dừng không bảo đảm khi tab ẩn. |
| Ký hiệu đọc gần đúng cho cụm khó nghe | đạt | `src/features/vocab/cards.ts:27` bảng reduction; `:43` nối âm; `cards.test.ts` kiểm wanna/gonna/dunno/linking và chồng lấn. |
| Bỏ qua và lưu lựa chọn, dùng vocab_item | chưa đạt | `tests/e2e/e03-us01-vocab.spec.ts:40` kiểm lưu/bỏ lưu/tải lại; `:76` kiểm bỏ qua; `src/features/vocab/known-storage.test.ts:4` kiểm storage hỏng/bị chặn. Phát hiện #1: trạng thái có thể sai khi chuyển bước trong lúc request chưa xong. |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| `node scripts/agents/verify.mjs` — lint | đạt |
| types | đạt |
| test | đạt |
| schema / seed / skills / pipeline | đạt |
| build | Chưa xác minh được: tiến trình verify chưa kết thúc và chưa trả kết quả build tại thời điểm chốt review; không coi là đạt. |
| Migration / pgTAP / e2e | Không chạy lại theo yêu cầu; điều phối viên xác nhận đã đạt ngoài sandbox. Đây không phải kết quả chạy độc lập của reviewer. |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa |
| --- | --- | --- | --- | --- | --- |
| 1 | major | `src/features/vocab/components/vocab-step.tsx:61`, `src/features/vocab/components/lesson-steps.tsx:24` | Saved được cập nhật lạc quan ở cha, nhưng request/pending và rollback nằm trong component con bị unmount khi Bỏ qua. Tái hiện: trì hoãn POST rồi cho lỗi; bấm Lưu → Bỏ qua → Xem lại trước khi POST kết thúc. Instance mới lấy saved=true, saving=false; lỗi từ instance cũ chỉ sửa state cha, còn state saved của instance mới không đồng bộ lại, nên nút vẫn báo đã lưu dù DB chưa lưu. Cũng có thể gửi thao tác ngược khi request cũ còn chạy, làm thứ tự ghi DB lệch với thao tác cuối. | Đưa toàn bộ trạng thái saved/pending/error và việc điều phối request lên `LessonSteps` (hoặc controller tồn tại qua chuyển bước); chỉ cho một mutation mỗi term cho tới khi hoàn tất. Thêm test response trì hoãn thành công/thất bại khi bỏ qua rồi quay lại, cả thao tác ngược. | implementer |
| 2 | major | `src/features/vocab/use-clip-player.ts:34` | Chỉ kiểm endMs trong requestAnimationFrame. Khi người học chuyển tab/khóa màn hình trong lúc nghe từ hoặc câu, rAF có thể bị treo trong khi media vẫn phát; đoạn từ tiếp tục thành phần còn lại của bài cho đến khi tab hoạt động lại hoặc audio kết thúc. `ended` chỉ dừng ở cuối file, không bảo vệ biên clip. Chưa có test hook/bấm liên tục; e2e hiện tại chỉ kiểm một lần phát ở foreground. | Dừng audio khi document chuyển sang hidden (và gỡ listener khi unmount), hoặc dùng cơ chế giới hạn đoạn vẫn có hiệu lực ngoài foreground. Bổ sung test visibility đổi giữa clip, cùng-key bấm hai lần, đổi word→sentence và đổi thẻ khi đang phát. | implementer |
| 3 | minor | `src/app/api/vocab/route.test.ts:33`, `db/tests/10_vocab_item.test.sql:1` | Trọng tâm phiên bản ghim chưa có test đúng tình huống v1/v2. Route test chỉ assert query dùng version=2 và mock một payload; pgTAP chỉ kiểm unique/length/RLS. Không có ca người ghim v1 trong khi bài lên v2, thẻ lấy v1 và term chỉ có ở v2 bị 404 khi gửi version v1. | Thêm fixture v1/v2 có vocab khác nhau, progress ghim v1; kiểm dữ liệu thẻ và lưu term thuộc v1, từ chối term chỉ có ở v2 với version v1. | implementer |

Mốc diff của vòng này: merge-base `origin/main...HEAD`; hai ref tại thời điểm review: `8df4d1880d10b2c457eb3d9ed9ccaef48574d8bb` / `621b1dccc158fd210754db88f4cec84ebe331672`.

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/lesson/standup-delay-b1/learn` | không kiểm được | không kiểm được | không kiểm được | Playwright MCP thất bại khi khởi chạy: thiếu Chrome tại `/opt/google/chrome/chrome`. |
| `/admin/lessons/standup-delay-b1/preview?source=db` | không kiểm được | không kiểm được | không kiểm được | Cùng giới hạn môi trường; báo cáo UI của implementer là bằng chứng thứ cấp. Diff đã sửa lưới thành một cột ở màn nhỏ. |

Đã đối chiếu các trọng tâm còn lại: API kiểm Origin trước phiên, giới hạn body theo byte, published và membership của term trong payload; truy vấn ghi dùng user của phiên. Bước vocab không mount children chứa player, nên không kích hoạt progress của player; preview không gọi API lưu/track/storage. Storage có try/catch và test JSON hỏng/đọc ghi bị chặn. Không sửa code hoặc commit trong vòng review này.

## Điều phối viên kiểm chứng (trước khi sửa)

- #1 đúng: `pending`, `saving`, `saveErrors` sống trong `VocabStep`, nhưng component này bị unmount khi chuyển bước. Sửa: đưa trạng thái lưu và việc gửi request lên `LessonSteps`, mỗi term chỉ có một request đang chạy.
- #2 đúng: rAF bị treo khi tab ẩn. Sửa: thêm kiểm biên trong `timeupdate` và dừng clip khi `visibilitychange` chuyển sang hidden.
- #3 đúng: thêm ca v1/v2 cho route test.
- Build: điều phối viên đã chạy `verify.mjs` ngoài sandbox, kết quả đạt (xem `implement-report.md`).
