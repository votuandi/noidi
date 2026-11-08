---
id: E03-US04
status: approved
updated: 2026-11-08
---

# Plan · E03-US04 · Điều khiển phát: tốc độ, từng câu, lặp lại

## 1. Hiểu story

Người học cần một trình phát luyện nghe thật: đổi tốc độ mà giọng không méo, nhảy từng câu, lặp một câu hoặc một đoạn nhiều câu, thao tác bằng một chạm hoặc một phím, và quay lại đúng câu khi mở lại bài. Admin dùng **chính component đó** ở tab Audio và ở trang xem trước `/admin/lessons/[slug]/preview` (đọc được cả gói bài local đang sản xuất lẫn bài trong DB, không ghi tiến độ). Sau story: nút **Bắt đầu** ở trang giới thiệu bài mở `/lesson/[slug]/learn` có trình phát đầy đủ; đây là khung mà E03-US02 (thanh bước), E03-US03 (phụ đề), E03-US01 (từ vựng) gắn thêm vào.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `src/app/(app)/lesson/[slug]/page.tsx` | Trang giới thiệu bài, nút **Bắt đầu** đang tắt ("Sắp có") | Bật nút → `/lesson/[slug]/learn` |
| `src/features/library/data.ts` | `getPublishedLesson(slug)` (lọc `published`, trả `audioUrl`, không có câu) | Thêm hàm đọc `lesson_content.payload.segments` + `lesson_progress` cho trang học |
| `src/features/library/components/preview-player.tsx` | Trình nghe thử 10 giây | Giữ nguyên (không phải trình phát học) |
| `src/app/admin/lessons/[slug]/audio/page.tsx` | `<audio controls>` tạm của E01-US02 + `AudioTranscript` | Thay bằng trình phát chung; thêm nút **Xem như người học** |
| `src/features/admin/audio-state.ts` | `AudioView.lines[]` có `id, speaker, startMs, endMs, text, words` | Nguồn câu cho bài local |
| `src/app/admin/lessons/[slug]/audio/file/[name]/route.ts` | Phát `audio.m4a` local, chỉ admin, hỗ trợ Range | URL audio cho bài local ở trang xem trước |
| `src/features/admin/data.ts` | `getAudioTab`, `getProductionLesson`, `getSystemLesson` (đều `requireAdmin`) | Thêm `getPreviewLesson(slug, source)` |
| `src/app/admin/lessons/system/[slug]/page.tsx` | Trang bài trong DB | Thêm nút **Xem như người học** (`?source=db`) |
| `db/migrations/20261107150000_baseline.sql` | `lesson_progress(user_id, lesson_id, step, position_ms, listen_passes, completed_at)`; insert chỉ cho bài published, update chủ nhân | Lưu vị trí, không cần migration |
| `src/lib/auth/cookie.ts` | Cookie phiên `sameSite: lax` | Route lưu tiến độ dùng cookie phiên + kiểm `Origin` |
| `src/lib/storage` | `/media/lessons/...` công khai, Range, cache immutable | URL audio bài DB |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Route trang học | `/lesson/[slug]/learn`; E03-US02 gắn thanh bước vào đây | Bạn |
| 2 | Lặp đoạn A–B chọn thế nào | Theo câu: bấm A ở câu i, B ở câu j → lặp `startMs(min) … endMs(max)`; bấm lại A–B khi đang lặp thì hủy | Bạn |
| 3 | Có hiện chữ câu đang phát | Không. Chỉ "Câu 3/12" + tên người nói; chừa vùng cho phụ đề E03-US03 | Bạn |
| 4 | Xem trước khi trùng slug local/DB; nút ở đâu | Local ưu tiên; `?source=db` để xem bản DB (có link chuyển khi có cả hai). Nút ở tab Audio và trang bài hệ thống | Bạn |
| 5 | Lưu tiến độ khi rời trang | `navigator.sendBeacon` tới route handler `POST /api/progress` (server action không chạy tin cậy lúc `pagehide`); mỗi 5 giây khi đang phát cũng gọi cùng route bằng `fetch(keepalive)` | Suy ra từ AC |
| 6 | Giá trị `step` | `'listen'` (E03-US02 mở rộng). Chỉ ghi `position_ms`, không đụng `listen_passes`, `completed_at` | Suy ra từ schema |
| 7 | Mở lại tiếp tục ở đâu | Đầu câu chứa `position_ms` đã lưu (không giữa câu), trạng thái dừng; người học bấm phát | Suy ra từ "tiếp tục đúng câu" |
| 8 | Nhớ tốc độ | `localStorage` theo trình duyệt (tiện ích, không phải dữ liệu bắt buộc); lỗi storage → 1× | Điều phối viên |
| 9 | Phím S | Xoay vòng 0.5 → 0.75 → 0.9 → 1 → 1.1 → 1.25 → 0.5. Shift+S không cần | Suy ra từ AC |
| 10 | Bài local chưa có audio / audio invalid | Trang xem trước báo "Bài chưa có audio" + link tab Audio, không vỡ trang | Điều phối viên |

## 4. Phạm vi

**Trong phạm vi:**

- Component trình phát dùng chung `src/features/player/` (client): phát/dừng, ◀ ▶ câu, Lặp câu, Lặp A–B theo câu, 6 mức tốc độ giữ cao độ, thanh tiến độ có thể tua, "Câu i/n" + người nói, phím tắt Space ← → R S.
- Trang học `/lesson/[slug]/learn` (đăng nhập, chỉ bài `published`), tải trước audio, tiếp tục từ vị trí đã lưu.
- `POST /api/progress`: kiểm phiên + Origin, ghi `lesson_progress` qua `withUser` (RLS).
- Bật nút **Bắt đầu** ở trang giới thiệu.
- Admin: tab Audio dùng trình phát chung; nút **Xem như người học**; trang `/admin/lessons/[slug]/preview` (local ưu tiên, `?source=db`), không ghi tiến độ, chỉ admin.
- Test unit cho logic thuần (tìm câu theo thời gian, A–B, vòng tốc độ, chọn nguồn xem trước, xác thực body tiến độ), test route `/api/progress`, e2e Playwright cho luồng người học + đo thời gian bắt đầu phát.

**Ngoài phạm vi:**

- Phụ đề, chữ chạy theo từ (E03-US03); thanh bước, đếm lượt nghe, `completed_at` (E03-US02); từ vựng (E03-US01); nghe khi màn hình tắt / Media Session (E03-US06).
- Sửa timestamp, sửa nội dung câu.
- Đổi trình nghe thử 10 giây ở trang giới thiệu.
- Đồng bộ tốc độ giữa thiết bị.

**Anti-goal:** trình phát chạy đúng nhưng người học trên điện thoại phải nhìn kỹ, bấm trượt hoặc phải mở menu mới đổi được tốc độ/lặp — tức là thao tác phổ biến không còn "một chạm".

## 5. Giải pháp

Một component client `LessonPlayer` nhận dữ liệu tối thiểu `{ audioUrl, segments: { id, speaker, speakerName, startMs, endMs }[] }` và một callback tùy chọn `onPosition(ms)`; không biết gì về DB hay admin. Logic thuần (câu hiện tại theo thời gian, khoảng lặp, câu kế, vòng tốc độ) tách ra `src/features/player/controls.ts` để unit test. Lặp/dừng ở biên câu dùng vòng `requestAnimationFrame` khi đang phát (độ trễ ~16 ms) thay cho `timeupdate` (~250 ms, sẽ lọt sang câu sau). Tốc độ đặt `playbackRate` và `preservesPitch = true`.

Trang người học là server component đọc bài + câu + vị trí đã lưu, render một wrapper client gắn `onPosition` → lưu mỗi 5 giây khi vị trí đổi và khi `pagehide`/`visibilitychange: hidden` bằng `sendBeacon('/api/progress')`. Trang xem trước admin render đúng `LessonPlayer` không có `onPosition`, nên không có đường nào ghi tiến độ.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Server action để lưu vị trí | Không gọi được tin cậy trong `pagehide`; `sendBeacon` cần URL route handler |
| Web Audio API (`AudioBufferSourceNode`) để lặp chính xác | Phải tải và giải mã cả file trước khi phát → vi phạm "< 1 giây"; `playbackRate` của Web Audio đổi cao độ |
| Bắt biên câu bằng `timeupdate` | Tần suất ~4 Hz, lặp câu sẽ nghe lọt đầu câu sau |
| Thư viện player (howler, wavesurfer) | Không có trong danh sách thư viện; `HTMLAudioElement` đủ (theo `architecture.md` mục Âm thanh) |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:** không migration. Đọc `lesson` + `lesson_content` (phiên bản hiện hành) + `lesson_progress` của chính người học. Ghi `lesson_progress` upsert `(user_id, lesson_id)`: `step='listen'`, `position_ms`.
- **API / server:**
  - `getLearnLesson(userId, slug)` (`src/features/library/data.ts` hoặc `src/features/player/data.ts`, server-only): bài `published` + segments + `position_ms`.
  - `POST /api/progress` body `{ slug, positionMs }` (JSON, ≤ 1 KB): `getCurrentUser` → 401; Origin khác `APP_URL`/host → 403; slug sai/không published → 404; `positionMs` nguyên 0 … `duration_ms` → 400 nếu sai; ghi qua `withUser`. Trả 204.
  - `getPreviewLesson(slug, source)` (`src/features/admin/data.ts`, `requireAdmin`): local (`readLesson` + transcript audio) trước, DB (`getSystemLesson`-tương tự, mọi trạng thái) sau; trả thêm `hasOther` để hiện link chuyển nguồn.
- **UI:**
  - `/lesson/[slug]/learn`: link quay lại trang giới thiệu, tiêu đề bài, `LessonPlayer`, vùng trống cho phụ đề sau này.
  - `LessonPlayer`: hàng nút chính (◀ câu trước · Phát/Dừng · câu sau ▶), hàng phụ (Lặp câu · A–B · tốc độ dạng nhóm 6 nút chọn một, cuộn ngang trên 375 px), thanh tiến độ tua được, "Câu i/n · <người nói>", gợi ý phím tắt chỉ hiện ≥ 1024 px. Trạng thái: đang tải, sẵn sàng, đang phát, lỗi tải (có nút thử lại). Mọi nút ≥ 44 px.
  - Admin preview: dải thông báo "Xem như người học · không lưu tiến độ" + nguồn (Bản đang sản xuất / Bản trong DB · trạng thái), link chuyển nguồn khi có cả hai, rồi đúng phần thân trang học.
- **Dịch vụ ngoài, biến môi trường:** không có mới. `APP_URL` đã có (dùng kiểm Origin; trống ở dev → so với host của request).

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| 6 mức tốc độ, giữ cao độ | `SPEEDS` cố định; `playbackRate` + `preservesPitch = true` mỗi lần đổi và sau `loadedmetadata` | unit vòng tốc độ; e2e đọc `audio.playbackRate`, `audio.preservesPitch`; tay: nghe 0.5× |
| Câu trước/sau, lặp câu, lặp A–B | `controls.ts` thuần + vòng rAF chặn biên | unit (biên câu đầu/cuối, A > B đảo lại, hủy); e2e: bấm ▶ → "Câu 2/n", bấm Lặp → sau `endMs` quay lại `startMs` |
| Phím Space, ←/→, R, S | Listener `keydown` trên `window`, bỏ qua khi focus ở input/textarea/select/contenteditable hoặc có Ctrl/Meta/Alt; Space `preventDefault` | e2e nhấn phím; unit hàm `shouldHandleKey` |
| Lưu vị trí mỗi 5 s và khi rời trang; preview không ghi | Wrapper người học: interval 5 s khi đang phát và vị trí đổi + `pagehide`/`visibilitychange` → `sendBeacon`; preview không truyền `onPosition` | test route (401/403/400/404/204); e2e: phát, đợi > 5 s, tải lại → đúng câu; e2e admin preview → không có request `/api/progress` |
| Bắt đầu phát < 1 s trên 4G | `<audio preload="auto">` gắn ngay khi trang mở; audio m4a ~140–200 KB | e2e Chromium CDP giả lập 4G (150 ms RTT, 4 Mbps): mở trang, đợi 1 s, bấm phát → sự kiện `playing` < 1000 ms |
| Nút ≥ 44 px | Lớp `min-h-11 min-w-11` (token) cho mọi nút | e2e đo `getBoundingClientRect` mọi nút trong player ở 375 px |
| Preview chỉ admin; đọc local và DB | `requireAdmin` trong `getPreviewLesson`; local trước, `?source=db` | e2e: người học thường → bị chặn; admin → bài local có audio và bài seed DB (draft lẫn published) phát được |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client tự gọi `POST /api/progress` bằng phiên của mình cho bài nháp/archived hoặc `positionMs` âm/vượt độ dài/không phải số, hoặc từ origin khác | 404/400/403, không ghi; RLS insert vẫn chặn bài không published | test route + pgTAP hiện có |
| Space khi đang focus vào một nút của player | Chỉ phát/dừng một lần (không bị nút + listener cùng xử lý thành bật rồi tắt) | e2e: Tab tới nút ▶, nhấn Space → đang phát |
| Lặp câu khi đang ở câu cuối / A–B khi chọn B trước A / đổi câu khi đang lặp | Không văng ra ngoài; A–B tự sắp thứ tự; ◀ ▶ khi Lặp câu thì lặp câu mới | unit `controls.ts` |
| Vị trí đã lưu lớn hơn độ dài bài mới (bài đổi phiên bản) hoặc rơi vào khoảng nghỉ giữa hai câu | Kẹp về câu cuối / câu kế tiếp, không lỗi | unit `segmentAt` |
| Preview admin cho bài local thiếu audio hoặc transcript hỏng; thiếu quyền admin | Thông báo trạng thái + link tab Audio; người thường bị `requireAdmin` chặn, không lộ file audio local (route file vẫn kiểm admin) | e2e + unit `getPreviewLesson` |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Safari iOS bỏ qua `preload="auto"` (chỉ tải khi có thao tác) | Chấp nhận trên iOS; đo AC trên Chromium; ghi chú trong report. Không thêm hack |
| `seek` trên m4a lớn chậm nếu server không hỗ trợ Range | Cả `/media/lessons` và route audio admin đã hỗ trợ Range |
| `sendBeacon` gửi `text/plain` khi truyền chuỗi | Gửi `Blob` `application/json`; route chấp nhận cả hai, giới hạn kích thước |
| Upsert trên bài đã archived bị RLS insert chặn | Trang học chỉ mở bài published nên không gặp; route trả 404 trước khi ghi |

## 10. Chia bước lớn

1. `src/features/player/`: `controls.ts` (+ test), `LessonPlayer` client, copy chữ trong `src/content/`.
2. Trang học `/lesson/[slug]/learn` + DAL `getLearnLesson` + bật nút **Bắt đầu**.
3. `POST /api/progress` + test; wrapper lưu vị trí (5 s, `pagehide`).
4. Admin: `getPreviewLesson`, trang `/admin/lessons/[slug]/preview`, nút ở tab Audio và trang bài hệ thống, thay `<audio controls>` ở tab Audio.
5. E2E Playwright (luồng người học, phím tắt, tiếp tục, 4G, 44 px, preview admin không ghi tiến độ) + cập nhật `architecture.md`.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính (hoặc story không có UI)
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có hay chưa
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (3–5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
