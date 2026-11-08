---
id: E03-US01
status: approved
updated: 2026-11-08
---

# Plan · E03-US01 · Học từ khó trước khi nghe

## 1. Hiểu story

Người học mở một bài lần đầu sẽ gặp bước **Từ vựng** trước phần nghe: 6–10 thẻ theo thứ tự xuất hiện trong bài, mỗi thẻ có từ, IPA, nghĩa tiếng Việt, câu chứa từ, nút nghe từ (cắt từ chính audio bài, ±150 ms) và nút nghe cả câu. Cụm khó nghe (nối âm, dạng yếu) có thêm cách đọc gần đúng (`want to` → "wanna"). Người học đánh dấu **Đã biết** hoặc **Lưu vào sổ từ** (ghi `vocab_item`), rồi **Bắt đầu nghe** hoặc **Bỏ qua** cả bước. Admin thấy cùng bước này ở trang xem trước, dữ liệu lấy từ tab **Chú thích**, đánh dấu không ghi gì. Sau story: bài nào cũng có bước làm quen từ 2–3 phút trước khi nghe, và sổ từ bắt đầu có dữ liệu cho SRS ở E07.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `packages/lesson-schema/lesson.schema.json` | `vocab` bắt buộc, 6–10 `VocabItem{term, ipa, vi, segmentId, startMs, endMs}`; `Word{weak?, linkNext?}` | Nguồn thẻ; **không đổi schema** |
| `src/features/player/data.ts` | `getLearnLesson` đọc payload theo phiên bản ghim, trả `PlayerLesson` + `positionMs` | Mở rộng: trả thêm `vocab`, `savedTerms`, `hasProgress` |
| `src/features/player/controls.ts` | `segmentsFromPayload`, kiểu `PlayerLesson/PlayerSegment/PlayerWord` (có `weak`, `linkNext`) | Thêm `vocabFromPayload` cùng kiểu kiểm tay |
| `src/app/(app)/lesson/[slug]/learn/page.tsx` | Tiêu đề + `LearnerPlayer` + `ShadowingStep` | Gắn bước Từ vựng phía trên phần nghe |
| `src/app/admin/lessons/[slug]/preview/page.tsx`, `src/features/admin/data.ts` (`getPreviewLesson`), `annotation-state.ts` | Preview local (transcript + annotations) hoặc DB (payload) | Thêm bước Từ vựng; local lấy `annotations.vocab` (`startMs/endMs` có thể null) |
| `src/app/api/progress/route.ts`, `src/features/player/progress.ts` | Mẫu route: kiểm Origin, phiên, body ≤ 1 KB, RLS qua `withUser` | Mẫu cho `POST /api/vocab` |
| `db/migrations/20261107150000_baseline.sql` | `vocab_item(user_id, term, lesson_id, segment_id, ease, interval_days, due_at)`, RLS chủ nhân, chưa có ràng buộc duy nhất | Migration mới: chống trùng + giới hạn độ dài term |
| `src/lib/analytics/catalog.ts` | `step_completed{step:'vocab'}`, `vocab_saved{source:'pre_listen'}` đã khai báo | Bắn sự kiện, không đổi catalog |
| `src/features/player/components/player-context.tsx` | `playRange`, nhưng player gắn với lưu tiến độ | Bước Từ vựng dùng audio riêng để không ghi vị trí nghe |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Ký hiệu đọc gần đúng lấy từ đâu? | Tính lúc hiển thị: bảng quy tắc cố định ở web (want to→wanna, going to→gonna, got to→gotta, have to→hafta, kind of→kinda, sort of→sorta, let me→lemme, give me→gimme, out of→outta, don't know→dunno…) áp trên các từ của cụm/câu; cụm có `linkNext` hiện dấu nối `‿`, từ `weak` hiện chữ nhạt. Không đổi schema/pipeline | Bạn |
| 2 | **Đã biết** lưu ở đâu? | `localStorage` theo bài (`noidi:vocab-known:<slug>`), bọc try/catch; sổ từ chỉ chứa từ đã lưu | Bạn |
| 3 | Khi nào hiện bước? | Chưa có dòng `lesson_progress` → mở bước Từ vựng; đang học dở → vào thẳng phần nghe, có nút "Xem lại từ vựng" | Bạn |
| 4 | Cụm khó nghe ở đâu nếu term không chứa reduction? | Mỗi thẻ: ký hiệu cho chính cụm (nếu khớp quy tắc/nối âm) **và** câu ví dụ hiện các reduction/nối âm trong câu đó | Suy ra từ AC 3 |
| 5 | Audio từ phát thế nào? | `HTMLAudioElement` riêng của bước, phát `[max(0, startMs−150), min(durationMs, endMs+150)]`, dừng ở cuối bằng rAF; "Nghe cả câu" phát `[segment.startMs, segment.endMs]`. Không đi qua `LearnerPlayer` để không ghi tiến độ | Suy ra |
| 6 | Thứ tự thẻ | Sắp theo `startMs` (hòa → thứ tự segment); thẻ thiếu thời gian (preview local) đứng sau, nút nghe bị tắt | Suy ra AC 1 |
| 7 | Lưu/bỏ lưu sổ từ | Bật/tắt: lưu → `insert … on conflict do nothing`; bỏ → `delete` dòng của bài đó. Server chỉ nhận term có trong `vocab` của payload bài published (phiên bản người học đang đọc) | Suy ra |
| 8 | Hiện mấy thẻ một lúc | Lần lượt từng thẻ (Trước/Tiếp, "3/8"), phím ←/→; thẻ cuối có "Bắt đầu nghe"; "Bỏ qua" luôn ở đầu bước | Suy ra User journey bước 2 |
| 9 | Analytics | "Bắt đầu nghe" → `step_completed{step:'vocab', active_ms}`; lưu thành công → `vocab_saved{source:'pre_listen'}`. Bỏ qua không bắn `step_completed`. Preview admin không bắn sự kiện | Suy ra catalog |

## 4. Phạm vi

**Trong phạm vi:**

- Bước Từ vựng ở `/lesson/[slug]/learn` (người học) và `/admin/lessons/[slug]/preview` (admin, không lưu).
- `POST /api/vocab` lưu/bỏ lưu `vocab_item`; migration chống trùng (`unique (user_id, lesson_id, term)`) + `char_length(term) <= 60`; pgTAP.
- Hàm thuần: sắp thẻ, khoảng phát ±150 ms, ký hiệu đọc gần đúng; Vitest.
- E2E Playwright cho người học và preview.

**Ngoài phạm vi:**

- Trang sổ từ, ôn SRS (E07); lưu từ bằng chạm vào phụ đề (`source:'tap'`).
- Sửa schema, pipeline, tab Chú thích; trường `sound` sửa tay.
- Đồng bộ "Đã biết" giữa thiết bị.
- Ghi `lesson_progress.step = 'vocab'`.

**Anti-goal:** người học bấm nghe từ mà nghe cụt đầu/cuối hoặc lệch sang từ khác, hoặc bước kéo dài quá 3 phút vì phải bấm quá nhiều — khi đó họ sẽ bỏ qua bước ngay từ bài thứ hai.

## 5. Giải pháp

Server đọc `vocab` cùng lúc với segments (cùng phiên bản payload người học đang ghim) và danh sách term đã lưu của bài này, truyền xuống một client component `VocabStep` thuần hiển thị. `VocabStep` nhận `cards` đã sắp, `segments` (để lấy câu + từ), `audioUrl`, `durationMs`, `savedTerms`, và một `mode: "learner" | "preview"`. Một component cha client `LessonSteps` giữ bước hiện tại (`vocab` | `listen`), mặc định `vocab` khi chưa có tiến độ; chuyển bước chỉ đổi state (không reload), có `?step=vocab` để mở lại. Phần nghe (`LearnerPlayer` + `ShadowingStep`) chỉ mount khi ở bước nghe, tránh hai audio cùng chạy.

Ký hiệu đọc gần đúng là hàm thuần `soundHints(words)` trả các đoạn `{fromIndex, toIndex, hint}` từ bảng quy tắc và cờ `linkNext`; dùng cho cả cụm term và câu ví dụ. Lưu sổ từ đi qua route handler giống `/api/progress` (Origin, phiên, body ≤ 1 KB, `withUser`), kiểm term thuộc bài; giao diện cập nhật lạc quan, lỗi thì hoàn lại + thông báo.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Thêm trường `sound` vào schema, pipeline sinh | Bạn chọn tính lúc hiển thị; vượt cỡ 3 điểm |
| Dùng `PlayerContext.playRange` của player chính | Player tự lưu vị trí nghe → nghe từ sẽ ghi tiến độ sai |
| Route riêng `/lesson/[slug]/vocab` | Thêm một lần tải trang và một lần đọc payload; state bước trong trang đủ dùng |
| Server action thay route handler | Dự án đã có mẫu route + kiểm Origin cho ghi của người học; giữ một kiểu |
| Lưu "Đã biết" vào DB | Bạn chọn localStorage |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:** migration `db/migrations/<ts>_vocab_item_unique.sql`: `unique (user_id, lesson_id, term)`, `check (char_length(term) <= 60)`. Không bảng mới. `npm run db:types`.
- **API / server:** `POST /api/vocab` body `{slug, version, term, saved}` → 403 sai Origin, 401 chưa đăng nhập, 413 > 1 KB, 400 body sai, 404 bài không published / term không có trong vocab của phiên bản đó, 204 thành công. `getLearnLesson` trả thêm `vocab`, `savedTerms`, `hasProgress`; `getPreviewLesson` trả thêm `vocab`.
- **UI:** bước Từ vựng: đầu bước tiêu đề "Từ vựng trước khi nghe", mô tả "Khoảng 2–3 phút", nút **Bỏ qua**; một thẻ: term lớn, IPA, ký hiệu đọc gần đúng (nếu có), nghĩa, câu ví dụ với term được tô + bản dịch câu, nút **Nghe từ**, **Nghe cả câu**, **Đã biết**, **Lưu vào sổ từ** (toggle, `aria-pressed`); điều hướng Trước/Tiếp + "3/8"; thẻ cuối có **Bắt đầu nghe**. Trạng thái: đang phát, lỗi audio, lưu lỗi, thiếu thời gian (preview), không có vocab (bỏ hẳn bước). Preview: nhãn "Xem trước — đánh dấu không được lưu". Bước nghe có nút "Xem lại từ vựng".
- **Dịch vụ ngoài, biến môi trường:** không có.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| 6–10 thẻ theo thứ tự xuất hiện | `vocabFromPayload` + `sortCards` theo `startMs`; schema đã ràng buộc 6–10 | Vitest sắp thẻ; e2e đếm "1/6" trên bài seed |
| Audio từ đúng khoảng ±150 ms | `clipRange(item, durationMs)` kẹp 0 và `durationMs`; audio riêng dừng ở cuối | Vitest kẹp biên; e2e đọc `currentTime` sau khi bấm Nghe từ (bắt đầu ≈ startMs−150) |
| Cụm khó nghe có ký hiệu gần đúng | `soundHints` bảng quy tắc + `linkNext` | Vitest want to→wanna, going to→gonna, nối âm `‿`, không khớp → rỗng |
| Bỏ qua được; đánh dấu được lưu | Nút Bỏ qua → bước nghe; Đã biết → localStorage; Lưu → `POST /api/vocab` → `vocab_item` | e2e lưu rồi tải lại thấy vẫn "Đã lưu"; DB test route; pgTAP unique + RLS |
| Kỳ vọng: sửa nghĩa ở tab Chú thích → preview hiện nghĩa mới | Preview local đọc `annotations.vocab` trực tiếp | e2e preview (fixture local) |
| Admin: đánh dấu ở preview không lưu | `mode="preview"` không gọi API, không ghi localStorage, không bắn analytics | Vitest/e2e: không có request `/api/vocab` |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client tự gọi `POST /api/vocab` bằng phiên của mình với term tùy ý, slug bài draft/archived, `version` không tồn tại, term 10 KB | 404/400/413, không ghi; chỉ ghi được term có trong vocab của bài published; không ghi được cho user khác (RLS) | Vitest route + DB test; pgTAP A không đọc/xóa vocab của B |
| Nghe từ khi đang phát dở, bấm nhanh nhiều lần, chuyển thẻ khi đang phát, `startMs < 150` hoặc `endMs + 150 > durationMs` | Lần mới thay lần cũ, chuyển thẻ thì dừng; kẹp biên, không lỗi | Vitest `clipRange`; e2e bấm 2 lần |
| Bước Từ vựng phát audio có ghi tiến độ nghe không? | Không: không có `POST /api/progress` khi ở bước Từ vựng | e2e theo dõi request |
| Người đang học dở (bản ghim v1, bài đã lên v2) | Thẻ và lưu dùng vocab của phiên bản ghim; term chỉ có ở v2 bị 404 | DB test |
| localStorage bị chặn / JSON hỏng | Thẻ vẫn hiện, Đã biết vẫn bấm được trong phiên, không crash | Vitest đọc/ghi lỗi |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Timestamp từ TTS lệch nên ±150 ms vẫn cụt | 150 ms là giá trị AC; admin sửa timestamp ở preview (đã có) |
| Bảng quy tắc bỏ sót reduction | Bảng dễ mở rộng trong một file; ngoài bảng vẫn có dấu nối `‿` |
| Preview local có vocab thiếu thời gian | Nút nghe tắt kèm lý do "Chưa có thời gian — chạy lại Chú thích" |

## 10. Chia bước lớn

1. Migration + pgTAP + `db:types`.
2. Hàm thuần (`vocabFromPayload`, `sortCards`, `clipRange`, `soundHints`, known-storage) + Vitest.
3. `POST /api/vocab` + test; mở rộng `getLearnLesson`, `getPreviewLesson`.
4. UI `VocabStep` + `LessonSteps`, gắn vào trang học và preview; chuỗi chữ trong `src/content/`.
5. E2E người học + preview; cập nhật `architecture.md`.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — không có
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
