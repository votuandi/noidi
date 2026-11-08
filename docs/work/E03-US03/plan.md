---
id: E03-US03
status: approved
updated: 2026-11-08
---

# Plan · E03-US03 · Phụ đề nhiều chế độ và chữ chạy theo từ

## 1. Hiểu story

Người học đang nghe ở `/lesson/[slug]/learn` cần thấy chữ của bài: bấm CC để xoay Tắt → Tiếng Anh → Song ngữ, từ đang được nói sáng lên đúng lúc (lệch ≤ 100 ms ở mọi tốc độ), câu đang nói luôn trong vùng nhìn, tên người nói ở đầu mỗi lượt lời, bấm một câu để nhảy tới, và có thể bật ký hiệu nối âm/trọng âm. Admin thấy y hệt ở trang xem trước; bật **Sửa timestamp** để chọn một từ, dịch đầu/cuối từng 10 ms, nghe lại ngay, sửa chữ của câu, rồi lưu: bài đang sản xuất ghi vào `audio/transcript.json` qua CLI, bài trong DB tạo phiên bản nội dung mới (người đang học dở vẫn ở phiên bản cũ). Sau story, E03-US02 chỉ cần truyền "lượt nghe" vào trình phát để có chế độ phụ đề riêng mỗi lượt.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `src/features/player/controls.ts` | `PlayerSegment {id, speakerLabel, startMs, endMs}`, `segmentsFromPayload` (bỏ text/vi/words), `segmentIndexAt`, `keyAction` | Mở rộng segment có `text`, `vi`, `words`; tên người nói từ payload |
| `src/features/player/components/lesson-player.tsx` | Player client, vòng rAF cập nhật `currentMs` khi phát, `seek`, phím tắt | Thêm context cho phụ đề/editor, nút CC, phím C, `playRange` |
| `src/features/player/data.ts` | `getLearnLesson` đọc phiên bản hiện hành + `position_ms` | Đọc phiên bản người học đang học dở |
| `src/app/api/progress/route.ts`, `src/features/player/progress.ts` | Body `{slug, positionMs}` đúng 2 khóa; upsert `lesson_progress` | Thêm `version` để ghim phiên bản |
| `src/features/admin/data.ts` `getPreviewLesson`, `src/features/admin/preview.ts` `localSegments` | Preview local (transcript audio) / DB | Trả thêm text, words, version, thông tin để sửa |
| `src/app/admin/lessons/[slug]/preview/page.tsx` | Banner + `LessonPlayer` | Thêm phụ đề + chế độ **Sửa timestamp** |
| `src/app/admin/lessons/[slug]/audio/page.tsx` | `LessonPlayer` + `AudioTranscript` | Player tự có phụ đề (giữ `AudioTranscript` của báo cáo) |
| `packages/lesson-schema/lesson.schema.json` | Segment `text`, `vi`, `words[] {t,s,e,ipa,weak?,linkNext?}`; **không có tên người nói** | Thêm `speakers` tùy chọn |
| `content/lessons/<slug>/audio/transcript.json` | `lines[] {id, speaker, startMs, endMs, text, words[{t,s,e}]}` — `t` không kèm dấu câu, không IPA, không `vi`; duyệt bằng `approval.sha256` | Ghi bằng lệnh CLI mới |
| `pipeline/src/noidi_pipeline/lesson/cli.py` | `save`, `audio-approve --json`, `_unlocked`, `write_json_atomic`; `edits.py` reset duyệt khi nội dung đổi | Thêm lệnh `transcript-save` |
| `src/app/admin/lessons/actions.ts` | Server action gọi `runPipeline([...], stdin)` | Mẫu cho action lưu bản local |
| `db/migrations/20261107150000_baseline.sql` | `lesson.version`, `lesson_content(lesson_id, version, payload)`, RPC `save_lesson_review/publish_lesson` (security definer, `is_admin()`); `lesson_progress` không có cột phiên bản | Migration mới: RPC lưu phiên bản + cột `content_version` |
| `db/seed/lessons/*/v1/lesson.json` | 2 bài, người nói A/B, `words.t` khớp từng token của `text` | Thêm `speakers` |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Tên người nói lấy ở đâu? Gói bài DB không có | Thêm `speakers: [{id, name}]` **tùy chọn** vào `lesson.schema.json`; seed thêm tên; thiếu tên → "Người nói A". Bản local lấy từ `script.json` như hiện nay | Điều phối viên (tự chọn) |
| 2 | "Chế độ được nhớ theo từng lượt nghe" khi lượt nghe chưa có (E03-US02) | `LessonPlayer` nhận `captionScope` (mặc định `"listen"`) + `defaultCaptionMode`; chế độ lưu `localStorage` khóa `noidi.player.captions.<scope>`. E03-US02 truyền `pass1/2/3` | Điều phối viên (tự chọn) |
| 3 | Chế độ mặc định khi chưa lưu | `en` (Tiếng Anh) | Điều phối viên (tự chọn) |
| 4 | Hiện nối âm/trọng âm thế nào | Công tắc "Nối âm · trọng âm" (nhớ trong `localStorage`, mặc định tắt): từ có `ˈ` trong IPA in đậm (trọng âm câu), từ `weak` chữ nhạt, `linkNext` thêm dấu `‿` sau từ; có dòng chú giải. Bài không có IPA (bản local) → công tắc tắt kèm "Bài chưa có chú thích" | Điều phối viên (tự chọn) |
| 5 | Bấm vào câu | Tua tới `startMs` của câu và phát | Điều phối viên (tự chọn) |
| 6 | Sửa ở đâu | Chỉ ở trang xem trước (cả nguồn local và DB). Tab Audio có player kèm phụ đề + nút **Xem như người học** | Điều phối viên (tự chọn) |
| 7 | Sửa chữ của câu khi mỗi từ có timestamp | Sửa tự do chữ của câu (1–400 ký tự) và chữ của từng từ; khi lưu, các từ phải tìm thấy lần lượt trong câu (cùng thuật toán so khớp như pipeline `align_words`). Thêm/bớt từ → tạo lại audio | Điều phối viên (tự chọn) |
| 8 | Luật timestamp khi lưu | Số nguyên ms ≥ 0; mỗi từ `s < e`; từ sau không bắt đầu trước khi từ trước kết thúc (`e[i] ≤ s[i+1]`); từ nằm trong `[startMs, endMs]` của câu. Chỉ sửa timestamp từ, không sửa biên câu | Điều phối viên (tự chọn) |
| 9 | "Nghe lại ngay" | Nút **Nghe từ** phát đúng `s → e` của từ đang chọn rồi dừng; **Nghe câu** phát cả câu | Điều phối viên (tự chọn) |
| 10 | Lưu bản local | Lệnh CLI mới `transcript-save <slug> --input - --json` (web không tự ghi JSON nội dung), kiểm khóa chạy, kiểm `createdAt` khớp (audio tạo lại → từ chối), kiểm luật như #7–#8, reset duyệt audio (`status: draft`, bỏ `approval`). Cần `NOIDI_ADMIN_PIPELINE=1`; tắt cờ → nút lưu bản local bị khóa kèm gợi ý | Suy ra từ `architecture.md` + tự chọn |
| 11 | Lưu bản DB | RPC `save_lesson_content(p_lesson_id, p_version, p_payload)` security definer, `is_admin()`, khóa dòng, `stale_version` nếu phiên bản cũ; chèn `lesson_content` version+1, tăng `lesson.version`. Server action kiểm luật + `validateLesson()` trước khi gọi. Không đổi trạng thái bài, checklist duyệt tính theo phiên bản mới | Điều phối viên (tự chọn) |
| 12 | Người học đang học dở giữ phiên bản cũ | Migration thêm `lesson_progress.content_version` (null được). `/api/progress` nhận `version` (phiên bản trang đang hiển thị); dòng mới ghi `content_version = version`, dòng cũ chỉ điền khi đang null. Trang học: có tiến độ chưa `completed_at` và có `content_version` → đọc payload phiên bản đó; còn lại phiên bản hiện hành. Audio không đổi khi sửa chữ/timestamp nên dùng chung `lesson.media` | Điều phối viên (tự chọn) |
| 13 | DB local dùng chung với agent khác | Migration chỉ thêm (cột null được + hàm), chạy `npm run db:migrate`, không reset; e2e sửa DB dùng bài tạm riêng và xóa sau test | Người dùng (chỉ dẫn phiên) |

### Quyết định tự chọn — chưa được người dùng duyệt

Người dùng ủy quyền trước cho phiên này: không hỏi lại, tự chọn phương án khuyến nghị. Các quyết định #1–#12 (trừ phần suy ra từ tài liệu) là lựa chọn của điều phối viên, cần người dùng xem lại khi review PR. Đáng chú ý nhất:

- **#1** thêm trường `speakers` tùy chọn vào schema gói bài (đổi hợp đồng dữ liệu; pipeline chưa sinh trường này cho tới story Đưa lên).
- **#2/#3** chế độ phụ đề nhớ theo `captionScope` trong `localStorage` (theo trình duyệt, không đồng bộ thiết bị), mặc định Tiếng Anh.
- **#7/#8** luật sửa: không thêm/bớt từ, không sửa biên câu.
- **#10** sửa bản local làm audio về trạng thái *chưa duyệt* (phải duyệt lại ở tab Audio).
- **#11** bài published sửa xong có hiệu lực ngay cho người học mới, không qua checklist lại.
- **#12** migration thêm cột `lesson_progress.content_version`.
- Cổng duyệt plan và cổng duyệt cooking: tự duyệt.

## 4. Phạm vi

**Trong phạm vi:**

- Phụ đề trong `LessonPlayer`: nút CC (Tắt/Tiếng Anh/Song ngữ) + phím `C`; danh sách câu cuộn trong khung, câu hiện tại tự cuộn vào vùng nhìn; tô từ đang nói theo vòng rAF; tên người nói ở đầu mỗi lượt lời; bản dịch nhỏ hơn dưới câu; công tắc nối âm/trọng âm; bấm câu để nhảy.
- `segmentsFromPayload` mở rộng (text, vi, words + chú thích, tên người nói), `localSegments` mở rộng.
- Schema: `speakers` tùy chọn + fixture + kiểu sinh; seed thêm tên.
- Trang xem trước admin: chế độ **Sửa timestamp** (chọn từ, ±10 ms đầu/cuối, Nghe từ/Nghe câu, sửa chữ câu và chữ từ, Lưu/Hủy, lỗi luật hiện tại chỗ), banner hiện phiên bản DB.
- Lưu local: lệnh CLI `transcript-save` + pytest + server action. Lưu DB: migration RPC + cột `content_version` + pgTAP + server action.
- `/api/progress` + trang học ghim phiên bản.
- Unit, pytest, pgTAP, e2e (người học + admin sửa bài DB tạm).

**Ngoài phạm vi:**

- Thanh bước/lượt nghe (E03-US02), chạm từ để tra (E03-US01).
- Sửa biên câu, thêm/bớt từ, sửa bản dịch, IPA, cờ nối âm (tab Chú thích sau này).
- Sinh `speakers` từ pipeline vào gói bài (story Đưa lên).
- Đồng bộ chế độ phụ đề giữa thiết bị.

**Anti-goal:** chữ chạy "có vẻ" theo nhưng trễ thấy rõ ở 0.5×/1.25× hoặc làm trình phát giật/khó bấm trên điện thoại — người học tắt phụ đề vì nó rối hơn là giúp.

## 5. Giải pháp

Logic thuần mới ở `src/features/player/captions.ts` (vòng chế độ, từ hiện tại theo thời gian, lượt lời, chú thích từ IPA, so khớp từ trong câu) và `src/features/player/transcript-edit.ts` (dịch ±10 ms, kiểm luật, áp sửa lên payload DB / tạo input CLI). `LessonPlayer` giữ vai trò engine audio + điều khiển, cung cấp context `usePlayer()` (`segments`, `currentMs`, `seek`, `playRange`, chế độ phụ đề) và render `children ?? <Captions />`, nên trang người học dùng mặc định còn editor admin truyền `<Captions onWord selected />` + bảng sửa mà không thêm cờ boolean vào player. Tô từ dùng `currentMs` sẵn có từ vòng rAF (~16 ms), không dùng `timeupdate`; mỗi câu là component memo chỉ render lại khi chỉ số từ đang sáng của nó đổi.

Lưu: server action `saveTranscript` (`requireAdmin`) chung cho hai nguồn — local gọi CLI `transcript-save`, DB gọi RPC `save_lesson_content`. Hai phía kiểm cùng luật (TS cho UI + server action; Python lặp lại trong CLI vì CLI cũng chạy độc lập).

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Tô từ theo `timeupdate` | ~4 Hz (250 ms) → vượt ngưỡng lệch 100 ms |
| `<track>` WebVTT / `TextTrack` cue | Không tô từng từ ổn định trên Safari, khó tùy biến song ngữ + chú thích |
| Web ghi thẳng `transcript.json` | Trái quy tắc "web không ghi JSON nội dung, mọi sửa qua CLI" |
| Sửa payload DB tại chỗ (`update lesson_content`) | Trái quy tắc "mỗi lần sửa tạo phiên bản mới"; mất phiên bản cũ của người đang học |
| Thêm prop `editable`, `onWordClick`… vào `LessonPlayer` | Phình prop boolean; composition qua context + children gọn hơn |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:** migration `db/migrations/2026110812xxxx_lesson_content_edit.sql`: `alter table public.lesson_progress add column content_version integer check (content_version >= 1)`; hàm `public.save_lesson_content(uuid, integer, jsonb) returns integer` + grant execute cho `noidi_app`. Schema gói bài thêm `speakers` tùy chọn.
- **API / server:**
  - `POST /api/progress` body `{slug, positionMs, version}`; version phải là nguyên ≥ 1 và có trong `lesson_content` của bài (không thì 400).
  - `getLearnLesson` trả thêm `version` (phiên bản đang hiển thị).
  - `getPreviewLesson` trả segments đầy đủ + `version` (DB) / `createdAt` (local) + `canEdit` (local: cờ pipeline bật và không có lượt chạy).
  - Server action `saveTranscript({slug, source, base, segments})` → `{ok, version?} | {ok:false, error, issues?}`.
  - CLI `noidi lesson transcript-save <slug> --input - [--root] --json`.
- **UI:**
  - Trong player: hàng điều khiển thêm nút CC (nhãn chế độ hiện tại), công tắc chú thích; khung phụ đề `max-h-80` cuộn trong, câu hiện tại nền trắng, từ đang nói `bg-sun/60 rounded-md`, tên người nói chữ nhỏ đậm ở đầu lượt, bản dịch `text-sm text-ink-soft`. Tắt → dòng "Phụ đề đang tắt · bấm CC hoặc phím C".
  - Preview admin: nút **Sửa timestamp** (aria-pressed); bật → từ thành nút chọn được, bảng sửa (chữ từ, đầu/cuối ±10 ms, Nghe từ, Nghe câu, chữ câu), thanh lưu cố định dưới khung: "N thay đổi" · Hủy · Lưu; lỗi luật hiện bằng `StateNotice` + đánh dấu từ lỗi (icon + chữ). Lưu DB thành công → banner "phiên bản N+1".
- **Dịch vụ ngoài, biến môi trường:** không có mới. `NOIDI_ADMIN_PIPELINE` (đã có) gác lưu bản local.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Từ sáng lệch ≤ 100 ms, Chrome + Safari, mọi tốc độ | `currentMs` từ rAF (đã có) → `wordIndexAt`; câu memo | unit `wordIndexAt` (biên s/e, khoảng trống); e2e Chromium: phát ở 0.5× và 1.25×, lấy mẫu trong rAF `currentTime` và `data-s/data-e` của từ đang sáng, mọi mẫu nằm trong `[s−100, e+100]`; Safari: kiểm tay (ghi trong report) |
| Tên người nói mỗi lượt | `speakerTurns`: hiện tên khi người nói khác câu trước; tên từ `payload.speakers` | unit; e2e thấy tên ở câu 1 và câu đổi người nói |
| Song ngữ: bản dịch dưới câu, chữ nhỏ hơn | Mode `bi` render `vi` `text-sm` dưới câu, `lang="vi"` | e2e: chế độ Song ngữ thấy bản dịch câu 1; Tiếng Anh thì không |
| Tùy chọn ký hiệu nối âm, trọng âm | Công tắc → `‿`, chữ đậm/nhạt + chú giải | unit `wordMarks`; e2e bật thấy `‿` |
| Chế độ nhớ theo lượt nghe | `localStorage` theo `captionScope` | unit `parseCaptionMode`; e2e: chọn Song ngữ, tải lại → vẫn Song ngữ |
| Admin sửa câu + timestamp bước 10 ms; mỗi lần lưu tạo phiên bản mới; sai thứ tự bị chặn | `transcript-edit.ts` + server action + RPC + CLI | unit luật; pytest CLI; pgTAP RPC (forbidden, stale, version+1); e2e admin bài DB tạm: +10 ms → Lưu → "phiên bản 2"; e2e gây chồng từ → nút Lưu báo lỗi, DB không đổi |
| (Journey) Câu hiện tại luôn trong vùng nhìn; bấm câu để nhảy | Tự cuộn khung khi câu đổi; câu là nút | e2e: tua tới câu cuối → câu cuối nằm trong khung; bấm câu 3 → "Câu 3/n" |
| (Journey) Người đang học dở ở phiên bản cũ | `content_version` | test route; e2e: tiến độ v1 → admin lưu v2 → người học vẫn thấy chữ v1 (kiểm qua DB helper) |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Người học (không phải admin) tự gọi server action `saveTranscript` hoặc `select public.save_lesson_content(...)` bằng phiên của mình | `requireAdmin` chặn action; RPC `forbidden` 42501 | test action + pgTAP |
| Client gửi `version` giả vào `/api/progress` (phiên bản không tồn tại, âm, chuỗi; hoặc đổi version của dòng đã có) | 400; dòng có `content_version` không bị đổi | test route |
| Hai admin cùng sửa / tab cũ lưu đè | DB: `stale_version` → thông báo "Bài đã có phiên bản mới, tải lại"; local: `createdAt` khác → từ chối | pgTAP + unit action |
| Hiệu năng: bài dài ~40 câu, mỗi khung hình re-render cả danh sách | Chỉ câu đang sáng render lại; không giật trên 375 px | e2e đếm không lỗi + kiểm tay; review code `memo` |
| Payload lạ (thiếu `vi`, `words` rỗng, từ không khớp chữ câu, local không có IPA) | Không vỡ: hiện chữ câu thường, công tắc chú thích tắt kèm lý do | unit `segmentsFromPayload`, `alignWords` |
| Phím `C` hoặc Space khi focus ô sửa chữ trong editor | Không đổi chế độ/phát (gõ được bình thường) | unit `keyAction` + e2e gõ chữ "c" trong ô |
| Thiếu `NOIDI_ADMIN_PIPELINE` | Lưu bản local đóng (không gọi CLI); lưu DB không phụ thuộc cờ | unit action |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Lệch do AAC encoder delay (~20–50 ms) và độ phân giải `currentTime` Safari | Ngưỡng 100 ms vẫn dư; kiểm tay trên Safari, ghi số đo |
| Re-render 60 fps tốn CPU điện thoại | Câu memo theo `(activeWord, mode, marks)`; khung cuộn chỉ cập nhật khi câu đổi |
| Bản local sửa xong lệch chữ với `script.json` | Ghi rõ: chữ/timestamp trong transcript là nguồn cho bước sau; `scriptSha256` không đổi nên không thành "cũ" |
| Phiên bản cũ của người học dùng media hiện hành | Sửa chữ/timestamp không đổi audio; story tạo lại audio trong DB sau này phải xử lý (ghi vào architecture) |
| DB dùng chung với agent khác khi sinh `database.types.ts` | Chỉ giữ phần thay đổi của story khi diff file sinh |

## 10. Chia bước lớn

1. Schema `speakers` + fixture + seed; `captions.ts`, `transcript-edit.ts` + unit.
2. Player: context, CC/phím C, `Captions`, chú thích, tự cuộn, bấm câu, `playRange`.
3. Migration + pgTAP + types; `/api/progress` + `getLearnLesson` ghim phiên bản.
4. CLI `transcript-save` + pytest; server action `saveTranscript`; `getPreviewLesson` mở rộng; editor ở trang xem trước; tab Audio.
5. E2E + cập nhật `architecture.md`, `design-system.md` nếu thêm component.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có hay chưa
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (3–5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
