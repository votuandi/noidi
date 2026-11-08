---
id: E03-US03
verdict: approved
round: 1
reviewer: claude
updated: 2026-11-08
---

# Review · E03-US03 · vòng 1

## Tóm tắt

Story đạt: phụ đề 3 chế độ, tô từ theo rAF, tên người nói, song ngữ, chú thích nối âm/trọng âm, editor admin (±10 ms, sửa chữ, lưu local qua CLI, lưu DB thành phiên bản mới) và ghim phiên bản cho người học đang học dở. Phân quyền đúng ở cả hai lớp (`requireAdmin` đầu action, `is_admin()` trong RPC security definer); `/api/progress` từ chối version không tồn tại và không đổi được `content_version` đã ghim. Không có blocker/major. Điểm còn hở lớn nhất: AC "lệch ≤ 100 ms trên Safari" chưa ai kiểm (máy không có WebKit/Mac), người dùng cần kiểm tay trước khi merge.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Từ sáng lệch ≤ 100 ms trên Chrome và Safari, mọi tốc độ | đạt (Chrome) / không kiểm được (Safari) | `captions.tsx:36` tính `wordIndexAt(segment.words, player.currentMs)` từ `tick` rAF (`lesson-player.tsx`); e2e `từ sáng bám audio ở 0.5 và 1.25 lần` (≥ 20 mẫu, 0 lệch); unit `uses half open word intervals…` (`captions.test.ts`). Safari: chưa kiểm (phát hiện #1) |
| Tên người nói ở mỗi lượt hội thoại | đạt | `captions.ts` `startsTurn`; `controls.ts` `speakerLabel` từ `payload.speakers` hoặc "Người nói X"; unit `labels each speaker turn`, `extracts captions and annotations with speaker fallback`; e2e ca 1 thấy `Linh`, `Daniel` |
| Song ngữ: bản dịch dưới câu, chữ nhỏ hơn | đạt | `captions.tsx:22` `mode === "bi"` → `span lang="vi" text-sm text-ink-soft` (tiếng Anh `text-lg sm:text-xl`); e2e ca 1 thấy câu dịch; kiểm UI 3 khổ trong implement-report |
| Tùy chọn ký hiệu nối âm và trọng âm | đạt | `lesson-player.tsx` công tắc `aria-pressed` (ẩn khi Tắt, "Bài chưa có chú thích" khi `!annotated`); `captions.tsx` `font-bold`/`text-ink-soft`/`‿`; unit `stress: true`, `annotated: true`; e2e thấy `‿` |
| Chế độ được nhớ theo từng lượt nghe | đạt (theo quyết định #2/#3: nhớ theo `captionScope` trong `localStorage`) | `lesson-player.tsx` đọc/ghi `captionStorageKey(captionScope)`; unit `parseCaptionMode`; e2e tải lại vẫn `Song ngữ` |
| Admin sửa câu + timestamp bước 10 ms; mỗi lần lưu tạo phiên bản mới; chặn sai thứ tự/chồng từ | đạt | `transcript-edit.ts` `editIssues`/`applyTranscriptEdits` (server kiểm lại); `transcript_edit.py` cho bản local; migration `save_lesson_content` tăng `version`, không `update lesson_content`; unit `reports every validation code`; pytest `test_invalid[*]`, `test_save_cli`; pgTAP `09_lesson_content_edit` (trả 2, giữ v1, có v2); e2e ca 4 (730 ms, `Đã lưu phiên bản 2.`, v1 vẫn 720, chồng từ → Lưu disabled, người học ghim thấy 720, người mới thấy 730) |

### Trọng tâm review (plan mục 8)

| Tình huống | Kết quả | Bằng chứng |
| --- | --- | --- |
| Người thường gọi `saveTranscript` / RPC | chặn | `actions.ts:12` `requireAdmin` trước khi parse; test `authenticates before accessing input, pipeline or DB`; migration dòng 8 `is_admin()` → 42501, `revoke … from public`; pgTAP `người học không sửa` |
| `version` giả ở `/api/progress` | 400; không đổi ghim | `progress.ts` đúng 3 khóa, nguyên an toàn ≥ 1; `route.ts` `select 1 from lesson_content … version = $2` → 400; upsert `coalesce(public.lesson_progress.content_version, excluded.content_version)`; test `rejects unknown content version before writing progress`, `requires a positive safe version…`. Ghim phiên bản cũ hơn chỉ ảnh hưởng chính người gửi |
| Hai admin / tab cũ | chặn | RPC `for update` + `stale_version`; action ánh xạ → `errors.stale` (test `maps stale RPC errors`); local `createdAt` lệch (pytest `stale`) |
| Re-render 60 fps | đạt | `CaptionLine = memo(...)` (`captions.tsx:11`); câu không hiện hành nhận `activeWord = -1`, `segment` cùng tham chiếu, `onWord`/`playSegment` qua `useCallback` (`transcript-editor.tsx`, `lesson-player.tsx`), `issues` mặc định hằng `emptyIssues` → chỉ câu đang sáng render lại |
| Payload lạ, local không IPA | không vỡ | `segmentsFromPayload` trả `null` cả bài khi sai; `alignWords` null → nối từ bằng khoảng trắng; local `annotated: false` |
| Phím C/Space trong ô | không đổi chế độ | `keyAction` bỏ qua `INPUT/TEXTAREA`; unit `c` trong `TEXTAREA` → null; e2e gõ `c` vào `Chữ của câu` |
| Thiếu `NOIDI_ADMIN_PIPELINE` | local đóng, DB không phụ thuộc | `actions.ts` `pipelineEnabled()`; test `rejects malformed input and disabled local saves` |
| Luật timestamp TS ↔ Python | đồng nhất (trừ biên Unicode, #3) | cùng thứ tự kiểm `text → align → order/overlap/bounds`, cùng chuỗi lỗi, cùng chuẩn hóa `’`, cắt ký tự không chữ/số hai đầu, needle rỗng = khoảng rỗng |
| E2E dọn dữ liệu | đạt | `afterAll` xóa `lesson_progress` rồi `lesson` (`lesson_content` cascade); `admin_user` xóa trong `finally` |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt |
| types | đạt |
| test | đạt |
| schema | đạt |
| seed | đạt |
| pipeline | đạt |
| build | đạt (điều phối viên chạy, implement-report) |
| db (migrate, pgTAP, types) | đạt (điều phối viên chạy; reviewer không chạy vì DB dùng chung) |
| e2e | `e03-us03-captions` 4/4, `e03-us04-player` đạt (điều phối viên, prod :8061) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | minor | AC 1 · Safari | AC yêu cầu lệch ≤ 100 ms trên cả Safari; chưa ai kiểm (máy không có WebKit/Mac). Code không phụ thuộc trình duyệt nhưng `currentTime` của Safari có độ phân giải/độ trễ khác. | Ghi rõ trong PR body là "cần kiểm tay Safari (macOS/iOS) trước merge", kèm cách đo (bật Song ngữ, 0.5× và 1.25×). Người dùng kiểm. | điều phối viên | |
| 2 | minor | `src/app/admin/lessons/[slug]/preview/actions.ts:42` | Mọi lỗi DB không phải `stale_version` (mất kết nối, timeout, `not_found`, `invalid_payload`) đều hiện "Dữ liệu sửa không hợp lệ." → admin tưởng do mình nhập sai. | Chỉ dùng `errors.shape` cho `P0001`; còn lại trả `adminCopy.databaseError` (đã có). Thêm một ca test lỗi không phải P0001. | điều phối viên | |
| 3 | minor | `pipeline/src/noidi_pipeline/lesson/transcript_edit.py:19,22` vs `src/features/player/transcript-edit.ts:6` | Luật so khớp lệch nhau ở chữ ngoài ASCII: TS coi `\p{L}\p{N}` là chữ, Python dùng `WORD` = `[A-Za-z0-9]`. Chữ như "café", "naïve" chen giữa các từ → TS báo `align`, CLI local cho qua. Hiện vô hại vì client chặn trước, nhưng "luật đồng nhất" không còn đúng khi gọi CLI trực tiếp. | Trong `transcript_edit.py` dùng mẫu Unicode riêng `LETTER = re.compile(r"[^\W_]")` thay `WORD` cho hai lần `search`; thêm một ca pytest có "café". | điều phối viên | |
| 4 | minor | `db/migrations/20261108120000_lesson_content_edit.sql:12-15` | RPC chỉ kiểm `id` và `segments` là mảng. Admin gọi thẳng RPC (bỏ qua action) ghi được payload sai schema/timestamp chồng → trang học của bài published trả "không tìm thấy" cho người học mới. Admin là tin cậy nên không phải lỗ hổng, nhưng là điểm phòng thủ mỏng. | Chấp nhận và ghi một dòng comment trên hàm ("kiểm schema ở server action; RPC chỉ chặn quyền + stale"), hoặc kiểm thêm mỗi segment có `words` mảng. | điều phối viên | |
| 5 | minor | `src/app/api/progress/route.test.ts` | Hành vi "dòng đã có `content_version` không bị đổi" chỉ được chứng minh bằng so khớp chuỗi SQL (`coalesce(`); không có kiểm thử chạy thật trên DB (e2e ca 4 chèn tiến độ trực tiếp bằng SQL, không qua API). | Thêm ca pgTAP: chèn tiến độ `content_version = 1`, chạy đúng câu upsert với `$4 = 2`, `is(content_version, 1)`. | điều phối viên | |
| 6 | nit | `src/features/player/transcript-edit.ts:33` | `String.replace(pattern, ctx.word)` diễn giải `$&`, `$'`… trong chữ của từ do admin gõ → thông báo lỗi sai chữ. | Dùng hàm thay: `.replace("{t}", () => ctx.word).replace("{n}", () => String(ctx.sentence))`. | điều phối viên | |
| 7 | nit | `src/features/player/components/lesson-player.tsx:116,192` | `stopAt` không bị xóa khi bấm Lặp câu / A–B / đổi tốc độ sau "Nghe từ"/"Nghe câu": nếu bật lặp ngay khi đang nghe đoạn, lần phát dừng ở `stopAt` thay vì lặp. Chỉ ở editor admin, hiếm. | Xóa `stopAt.current = null` trong `repeat` và nút A–B. | điều phối viên | |
| 8 | nit | `src/features/admin/data.ts:1`, `src/app/admin/lessons/[slug]/preview/actions.ts:6-9` | Import `playerCopy` đứng trước `import "server-only"` và dùng đường dẫn tương đối sâu (`../../../../../features/...`) thay alias `@/` như phần còn lại của repo. | Đưa `server-only` lên đầu; dùng `@/content/player`, `@/features/...` (sửa luôn đường mock trong `actions.test.ts`). | điều phối viên | |
| 9 | nit | `tests/e2e/e03-us03-captions.spec.ts` (ca đồng bộ) | Test chỉ tính lệch khi từ sáng sai so với cả `currentTime` khung này lẫn khung trước — nới tiêu chí AC. Lý do (Chrome headless nhảy `currentTime` ~300 ms) đã ghi trong comment và implement-report; chấp nhận. | Giữ nguyên; khi kiểm Safari tay (#1) ghi số đo thật. | — | |
| 10 | nit | worktree | File chưa track `playwright.e03us03.config.ts` ở gốc worktree. | Không commit; xóa khi dọn nhánh. | điều phối viên | |

Mốc diff của vòng này: `origin/main..3dd356b`.

## Kiểm tra UI

Reviewer không chạy lại Playwright; dựa trên mục "Kiểm tra UI" của implement-report (prod :8061, ảnh ở `docs/work/E03-US03/screens/`) và đọc code đối chiếu `design-system.md` (token `bg-sun/60`, `bg-white/60`, `text-azure`, `ring-azure`, `min-h-11`; không hex/px rời; icon lucide mặc định `aria-hidden`).

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/lesson/[slug]/learn` (CC, song ngữ, chú thích, tự cuộn) | đạt | đạt | đạt | theo implement-report |
| `/admin/lessons/[slug]/preview` (banner phiên bản, Sửa timestamp, bảng từ) | đạt | đạt | đạt | L1 (xuống dòng "phiên bản") và L2 (nút từ < 44 px ngang) đã sửa ở `d66b4ff` (` `, `min-w-11`) |

## Điều phối viên · xử lý sau vòng 1

| # | Trạng thái | Ghi chú |
| --- | --- | --- |
| 1 Safari chưa kiểm | hoãn | Ghi trong PR body: người dùng kiểm tay trên Safari trước khi merge |
| 2 Lỗi DB hiện "Dữ liệu sửa không hợp lệ" | đã sửa | Lỗi không phải P0001 → `adminCopy.databaseError` |
| 3 TS/Python lệch chữ ngoài ASCII | đã sửa | `transcript_edit.py` dùng `WORD = re.compile(r"[^\W_]")`; thêm pytest "café" |
| 4 RPC kiểm sơ payload | hoãn | Server action kiểm bằng `validateLesson` trước khi gọi; RPC chỉ admin |
| 5 Thiếu pgTAP cho `coalesce` | hoãn | Có test route kiểm câu SQL |
| 6 `replace` với `$&` | đã sửa | Dùng hàm thay thế |
| 7–10 | hoãn/bỏ qua | nit |

Xác minh lại: lint, types, test, pipeline đạt.
