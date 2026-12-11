---
id: E03-US05
status: approved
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
| 2 | Nguồn nghĩa tự động và thời điểm chuẩn bị | Tra khi chạm, lưu cache dùng chung; giữ nghĩa duyệt ưu tiên cao nhất | Bạn chọn khuyến nghị |
| 3 | Nguồn dịch và IPA | Đề xuất Free Dictionary API cho định nghĩa/IPA, OpenAI dịch theo ngữ cảnh qua REST; khóa OPENAI_API_KEY đã cấu hình ở workspace chính (chỉ kiểm tra có/không) | Agent, trình duyệt cùng plan |
| 4 | Chọn cụm và đóng thẻ | Cụm liên tiếp trong cùng câu, tối đa 60 ký tự theo giới hạn vocab_item; chạm giữ rồi chọn điểm cuối, thêm cách chọn bằng bàn phím. Đóng thẻ phát lại từ đầu câu được tra; rời bước/trang chỉ dọn audio, không tự phát | Suy ra từ AC và player |

## 4. Phạm vi

Trong phạm vi: tra từ/cụm, điều khiển audio, lưu snapshot để ôn tập, thống kê tổng hợp và cột admin.

Ngoài phạm vi: giao diện ôn tập E07-US02, phát âm tổng hợp mới, hồ sơ ai đã tra từ nào.

Anti-goal: làm gián đoạn lượt nghe hoặc khiến nghĩa tự động bị hiểu là nội dung đã duyệt.

## 5. Giải pháp

Server xác thực từ/cụm bằng vị trí trong transcript đúng phiên bản bài; không tin nghĩa, timestamp hay câu do client gửi. Bài đang học dùng phiên bản ghim theo cùng quy tắc DAL hiện tại, không cho client tùy chọn bản nháp. Ưu tiên mục vocab đã duyệt khớp từ/cụm trong câu, rồi cache theo lesson/version/segment/term, rồi dịch vụ ngoài. Không gộp cache theo mỗi từ vì từ đa nghĩa phụ thuộc câu.

Adapter server gọi Free Dictionary API lấy IPA và định nghĩa tiếng Anh, gọi OpenAI Responses với structured output để chọn nghĩa/dịch tiếng Việt theo câu. Không thêm npm package; dùng fetch, kiểm schema kết quả, store:false. Mặc định đề xuất model gpt-4.1-mini, cấu hình riêng NOIDI_LOOKUP_MODEL. Cụm không có mục từ điển dùng kết quả giải nghĩa theo ngữ cảnh của model, ghi rõ nguồn AI bên cạnh nhãn “tự động”; không gọi đó là định nghĩa từ điển. IPA ưu tiên chú thích sẵn có trong payload; chỉ dùng IPA tự động được đánh dấu nếu thiếu. Khi không có nghĩa đáng tin hoặc dịch vụ lỗi, hiện thông báo và Thử lại, không lưu bản lỗi vào cache.

Giới hạn tổng thời gian chờ dịch vụ, chống gọi trùng cùng cache key, giới hạn 20 cache-miss/phút/người bằng quota TTL tạm trong DB (không ghi từ/câu vào quota), tối đa 2 yêu cầu đồng thời/người. Bộ đếm tra chỉ có lesson và term chuẩn hóa cùng tổng số lần, không timestamp sự kiện, không user/session/IP. Một lần chọn hợp lệ tăng một lần; retry cùng thao tác dùng idempotency TTL không gắn danh tính, không đếm lại. Không giữ transaction DB mở khi chờ mạng.

Phương án đã loại: chỉ dùng LLM cho mọi từ (bỏ qua nghĩa duyệt và nguồn từ điển); chỉ cache theo term (sai ngữ cảnh); chuẩn bị toàn bộ trước (không đúng hướng bạn chọn và không bao phủ mọi cụm); lưu nhật ký tra theo người (trái AC).

## 6. Thiết kế mức khái niệm

- Dữ liệu: thêm snapshot `content_version`, `context_text`, `start_ms`, `end_ms`, `ipa`, `meaning_vi`, `meaning_source` vào vocab_item; cột nullable cho dữ liệu cũ. Khoảng audio là toàn câu; nghe từ dùng biên từ đã chọn. Giữ unique user/lesson/term hiện có; lưu lại cập nhật snapshot lần lưu gần nhất, không tạo bản sao.
- Bảng `vocab_lookup_cache`: khóa lesson/version/segment/term, IPA/nghĩa/nguồn/provider-model và thời hạn cache. Bảng `vocab_lookup_count`: khóa lesson/term chuẩn hóa, tổng số lần. Cache và count không có danh tính người tra. RPC giới hạn quyền ghi; noidi_app không tự sửa nghĩa cache hay tăng count tùy ý ngoài đường kiểm hợp lệ. Admin đọc số tổng hợp qua requireAdmin và withUser. Không dùng system cho đường request học viên.
- API POST `/api/vocab/lookup`: nhận slug/version/segmentId/fromWord/toWord/requestId; kiểm Origin, phiên, body giới hạn, transcript, phiên bản được phép; trả nghĩa/IPA/nguồn, trạng thái đã lưu và khoảng từ/câu. POST `/api/vocab` giữ tương thích bước Từ vựng, thêm biến thể lưu lựa chọn transcript, server tự lấy snapshot. Mọi trả lời request có phiên dùng no-store.
- UI: thẻ tra trong player, hiện trên phụ đề desktop và trong vùng nhìn mobile, loading/IPA/nghĩa/nguồn/Nghe trong bài/Lưu/Đã lưu/Đóng/lỗi/Thử lại. Tạm dừng ngay khi chọn, không chờ mạng; chỉ nhận phản hồi của lựa chọn mới nhất. Chặn phím tắt player trong thẻ, trả focus về từ khi đóng, Escape đóng. Không thay hành vi editor admin hiện có. Lượt nghe tắt phụ đề không mở tra; lượt 2/3 có thể tra. Preview không ghi vocab hay thống kê thật.
- Admin: tab Chú thích có cột “Số lần người học tra” cho vocab, thêm bảng từ ngoài danh sách để admin biết nên bổ sung từ nào; tổng hợp qua các phiên bản theo bài, không hiển thị ai tra. Không phụ thuộc cờ ghi pipeline để xem thống kê.
- File chính: player-context.tsx, lesson-player.tsx, captions.tsx, learner-player.tsx, listening/components/listen-pass-view.tsx; vocab/lookup.ts, lookup-provider.ts, lookup-data.ts, components/word-lookup.tsx; api/vocab/lookup/route.ts, api/vocab/route.ts; admin/lessons/[slug]/captions/page.tsx, admin/components/annotation-editor.tsx, admin/lookup-data.ts; content/player.ts và content/admin.ts; migration, pgTAP, db/types.ts và test liên quan. Không đổi schema gói bài ở hướng này.
- Môi trường: dùng OPENAI_API_KEY server-only đã có; thêm NOIDI_LOOKUP_ENABLED (chỉ 1 mới bật mạng, mặc định tắt), NOIDI_LOOKUP_MODEL vào .env.example. Khi tắt/thiếu khóa vẫn tra nghĩa duyệt/cache được; cache miss báo chưa khả dụng. Chưa gọi dịch vụ trả phí ở pha plan; kiểm thử thật chỉ khi cấu hình bật. Không sao chép khóa vào worktree hay commit.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC / kỳ vọng | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Từ duyệt ưu tiên; từ khác IPA/nghĩa tự động | Resolver ưu tiên payload rồi cache/provider; ghi nguồn rõ | Unit precedence, API provider giả; kiểm tay nghĩa thực |
| Chạm giữ chọn cụm | Chọn khoảng từ liên tiếp trong cùng câu; bàn phím tương đương | Unit biên chọn, E2E pointer/keyboard và thiết bị cảm ứng |
| Lưu câu và khoảng audio | Snapshot server từ đúng bản ghim, không nhận câu/timestamp client | API chống giả mạo, DB snapshot/RLS, E2E lưu và kiểm DB |
| Đóng thẻ tiếp từ đầu câu | pause khi mở, đóng dùng vị trí đầu câu và play; nghe từ không đổi câu gốc | E2E đang phát/đang dừng, Escape, lỗi play |
| Số lần tra không lưu ai | Counter tổng hợp độc lập sổ từ, admin cả từ ngoài vocab | pgTAP quyền, test schema không identity, E2E admin |
| Tra dưới 2 giây | Đo từ pointer/key đến IPA/nghĩa hoàn chỉnh, tách duyệt/cache/miss | Mỗi nhánh 30 mẫu, p95 <2000ms trên Chrome local, ghi mạng/provider/model; Safari kiểm tay. Loading/timeout không tính là đạt |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client tự gọi API bằng phiên của mình, giả phiên bản/câu/timestamp | Không đọc draft, không lưu snapshot bịa, không đọc sổ từ người khác | API và pgTAP hai người học + admin |
| Chọn A rồi B, đóng thẻ khi request chưa xong | Phản hồi A không đè B hay tự mở/phát lại | E2E mạng chậm/đảo thứ tự |
| SDK/framework tự gắn URL query/hash/header/cookie/thuộc tính người dùng vào payload | fetch server chỉ gửi term/câu/định nghĩa; không chuyển tiếp cookie, identity hay URL trình duyệt; không ghi nội dung vào telemetry | Test request body/headers và mock logger |
| Thiếu biến môi trường | Cổng mạng đóng; nghĩa duyệt/cache vẫn dùng được, lỗi rõ và không treo audio | Unit flag và API thiếu khóa |
| Refresh/retry/double click, lỗi provider và abuse | Không tăng trùng cùng request, quota có hiệu lực qua nhiều worker; không cache lỗi, vẫn đóng thẻ được | DB concurrency và API timeout/429 |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Tra lần đầu gồm từ điển và dịch có thể vượt 2 giây | Không tuyên bố đạt dựa trên cache/mock; đo thật trước đóng story. Nếu không đạt, báo số đo và trình điều chỉnh kiến trúc thay vì hạ AC |
| Cụm không có mục từ điển; nghĩa AI có thể sai | Nhãn nguồn rõ; không bịa nghĩa duyệt; fixture đa nghĩa và kiểm tay mẫu |
| Quyền SQL cache/counter rộng làm sai dữ liệu | Hàm SQL có kiểm lesson/version/selection, GRANT tối thiểu, test gọi trực tiếp bằng role app |
| Chạm giữ xung đột cuộn và chọn văn bản trên mobile | Hủy khi pointer di chuyển/cuộn; kiểm thiết bị cảm ứng và giữ focus/keyboard |
| Chi phí mạng | Chỉ bật rõ ràng, cache theo ngữ cảnh, quota cache-miss, payload ngắn; không tạo dịch vụ hay khóa mới |

## 10. Chia bước lớn

1. Chốt migration, resolver/version authorization và API, fixture dịch vụ ngoài.
2. Thêm provider, cache, quota, kiểm độ trễ thật khi bật cấu hình; dừng báo nếu không đạt AC.
3. Gắn tra từ/chọn cụm vào player, lưu snapshot; bảo vệ tiến độ, phím tắt và preview.
4. Hiển thị thống kê admin, kiểm AC unit/API/DB/E2E và UI 375/768/1280.
5. Chạy checks/build, lập báo cáo, PR và review chéo theo playbook.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết bảng/trường, API và file dự kiến đụng tới
- [x] Biết UI học viên/admin, trạng thái và nội dung chính
- [x] Biết dịch vụ/biến môi trường; đã kiểm sự hiện diện khóa mà không đọc ra giá trị
- [x] Có ngoài phạm vi và anti-goal
- [x] Có trọng tâm review, quyền, payload ngoài và cổng cấu hình
- [x] Ràng buộc dưới 2 giây có cách đo, rủi ro và cổng xử lý khi không đạt
- [x] Không còn câu hỏi mở; các đề xuất dịch vụ nằm trong plan chờ duyệt

## Nguồn tham khảo

- https://dictionaryapi.dev/ — API trả phonetics và definitions tiếng Anh.
- https://developers.openai.com/api/docs/guides/structured-outputs — schema đầu ra có cấu trúc; vẫn cần xử lý lỗi/refusal và kiểm nội dung.
- https://developers.openai.com/api/docs/models/gpt-4.1-mini — model được đề xuất cấu hình riêng cho lookup.
- Docs Next.js cục bộ `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md`: POST không cache mặc định; cache nghĩa là cache DB chủ động, không cache response cá nhân.

## Ghi chú khảo sát ban đầu

- Unit: chuẩn hóa từ, khớp cụm liên tiếp cùng câu, ưu tiên nghĩa duyệt.
- API và DB: phiên, Origin, bài published, snapshot đúng phiên bản, RLS sổ từ; bộ đếm không lưu user_id.
- E2E: chạm từ, chọn cụm, Lưu, đóng thẻ trở lại đầu câu; tra khi audio đang dừng; phản hồi cũ không đè lựa chọn mới.
- UI: mobile/desktop, bàn phím, focus, trạng thái đang tra/không có kết quả/lưu lỗi; admin thấy cả từ ngoài vocab.
- Hiệu năng: đo từ thao tác đến nội dung thẻ, ngưỡng dưới 2 giây; cách đo cụ thể phụ thuộc nguồn tra đã chọn.

