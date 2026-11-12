---
id: E01-US04
status: approved
updated: 2026-11-12
---

# Plan · E01-US04 · Sinh bài test và đưa bài lên (tab Bài test)

## 1. Hiểu story

Admin (người sản xuất nội dung) đã có kịch bản, audio và chú thích được duyệt cho một bài trong `content/lessons/<slug>/`. Story này thêm bước cuối của pipeline: LLM sinh bài test 4 phần (trắc nghiệm, điền từ, chép chính tả, đề tóm tắt) cùng gợi ý 5–8 câu shadowing, luật tự động chấm từng câu, admin sửa trong tab **Bài test**; rồi tab **Đưa lên** đóng gói `lesson.json`, kiểm schema và đẩy media + dữ liệu vào kho `lessons` và DB ở trạng thái nháp. Sau story, mọi bài làm trong admin đi được tới Thư viện (qua duyệt + xuất bản của E01-US05), và đưa lại một bài đang xuất bản không làm ảnh hưởng người học cho tới khi admin xuất bản phiên bản mới.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `pipeline/src/noidi_pipeline/lesson/cli.py` | Lệnh brief…`annotate-approve`; mẫu `pipeline_run(kind=…)`, `_emit` JSON, `_unlocked` | Thêm `tests`, `tests-save`, `tests-report`, `package`, `publish` theo cùng mẫu |
| `pipeline/.../annotations.py`, `annotate_workflow.py` | `annotations.json` (transcriptSha256, segments vi/ipa/weak/linkNext, vocab, manual, approval), `annotate_gate_or_exit` | Đầu vào của bài test và gói; mẫu cho `tests.json` (stale theo hash, giữ sửa tay) |
| `pipeline/.../providers.py`, `generator.py`, `runs.py` | Chọn provider/model/effort, provider `fake` khi `NOIDI_LLM_FAKE=1`, khóa heartbeat + `runs.jsonl` | Sinh bài test dùng lại; thêm `kind: "tests"` |
| `packages/lesson-schema/lesson.schema.json` | Đã có `Tests` (Mcq, Gap, Dictation, Summary), `Segment.shadow` | Không đổi schema; gói phải đạt schema này |
| `src/features/admin/pipeline/run.ts`, `data.ts` | `runPipeline` gọi CLI, `getCaptionsTab`, cờ `NOIDI_ADMIN_PIPELINE` | Thêm `getTestsTab`, `getPublishTab` |
| `src/features/admin/components/lesson-steps.tsx` | Tab Bài test/Đưa lên đang "Sắp có" | Bật hai tab |
| `src/app/admin/lessons/[slug]/captions/page.tsx` | Mẫu trang tab (run panel, poller, history) | Mẫu cho `tests/` và `publish/` |
| `src/lib/storage/objects.ts` | `putObject(bucket, path, data, {overwrite})`, `lessonMediaUrl` | Ghi `lessons/<slug>/v<N>/audio.m4a` |
| `src/lib/db` | `system(fn)`, `withUser` | Ghi gói bằng `system()` sau `requireAdmin` |
| `db/migrations/*` | `lesson.version` (một phiên bản hiện hành), `lesson_content`, `save_lesson_content`, `publish_lesson`, `archive_lesson`, `lesson_review` theo phiên bản | Thêm `published_version`, hàm ingest, sửa publish/save |
| `src/features/player/data.ts`, `src/features/library/*`, `src/app/api/progress`, `src/app/api/vocab` | Người học đọc `lesson.version`, audio từ `lesson.media` (không theo phiên bản) | Đổi sang `published_version`; audio theo phiên bản payload |
| `db/scripts/lib.mjs` | `pg`, `putLocalObject`, Ajv | Script Node cho CLI `publish --draft` |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Đưa lại slug đang xuất bản? | Thêm `lesson.published_version`: đưa lại tạo phiên bản mới chờ duyệt; người học vẫn dùng phiên bản đã xuất bản tới khi xuất bản lại | Bạn |
| 2 | Lưu thứ tự câu shadowing? | Không; chỉ bật/tắt, thứ tự theo bài. Không đổi schema. Bước "đổi thứ tự" trong user journey bỏ | Bạn |
| 3 | Luật về nghĩa kiểm thế nào? | Luật cố định + bằng chứng do LLM trả (trích câu, id câu cho ý chính); không thêm lượt LLM | Bạn |
| 4 | Đo "≥ 8/10 đạt lần đầu"? | Ghi `firstPass` mỗi lần sinh vào `runs.jsonl`, lệnh `lesson tests-report` in tỷ lệ; đo thật khi đủ 10 bài, PR ghi rõ chưa đo | Bạn |
| 5 | Mở tab Bài test khi nào? | Khi chú thích đã duyệt (`annotate_gate_or_exit`), như các bước sau chú thích | Suy ra từ kiến trúc pipeline |
| 6 | Bài test có bước duyệt riêng? | Không. Còn lỗi luật thì không đóng gói được; duyệt con người là ô "tests" trong checklist E01-US05 | Suy ra từ story (không có bước duyệt) |
| 7 | CLI `publish --draft` ghi DB bằng gì? | Python đóng gói rồi gọi `node db/scripts/lesson-publish.mjs` (đã có `pg`); logic phiên bản nằm ở hàm SQL dùng chung cho web và CLI. Không thêm thư viện Python | Suy ra (không thêm thư viện) |
| 8 | `source`/`license` khi đóng gói? | Audio TTS → `original-tts` + `owned` | Suy ra từ pipeline (chỉ có TTS) |
| 9 | `accent` của bài khi có nhiều người nói? | Giọng của người nói nhiều từ nhất | Suy ra từ schema (`accent` = giọng chính) |
| 10 | "Làm thử" trong tab? | Không làm; E04-US01…03 thêm component thật | Story |

## 4. Phạm vi

**Trong phạm vi:**

- CLI: `lesson tests <slug> [--part mcq|gaps|dictation|summary|shadow]`, `tests-save --json`, `tests-report`, `package <slug> [--json]`, `publish <slug> --draft`.
- `content/lessons/<slug>/tests.json` (commit): 4 phần + bằng chứng + `shadow` (id câu) + cờ sửa tay từng phần + `transcriptSha256` + generator; stale khi transcript/chú thích đổi.
- Bộ luật kiểm tra tự động (lỗi chặn đóng gói / cảnh báo không chặn).
- Tab **Bài test**: sinh, xem 4 phần với kết quả luật từng câu, sửa, sinh lại riêng một phần, bật/tắt câu shadowing, lịch sử chạy.
- Tab **Đưa lên**: kiểm schema toàn gói, nút **Đưa lên bản nháp**, kết quả (phiên bản, link sang bài "Trên hệ thống").
- DB: `published_version`, hàm ingest nháp, `publish_lesson` đặt `published_version` và đồng bộ metadata từ payload; truy vấn phía người học dùng `published_version`; audio theo phiên bản.

**Ngoài phạm vi:**

- Bài test phía người học, "Làm thử" (E04-US01…03); chấm tóm tắt (E04-US04).
- Thứ tự câu shadowing; video; kho S3 thật (E08).
- Đo thật 8/10 bài (cần đủ 10 bài); lượt LLM kiểm nghĩa.
- Xóa phiên bản cũ / dọn media cũ.

**Anti-goal:** đưa lại một bài đang xuất bản làm người học (mới hoặc đang học dở) thấy nội dung hoặc audio chưa duyệt, hay audio lệch phụ đề.

## 5. Giải pháp

**Sinh bài test (Python).** `tests_workflow.generate_tests(transcript, annotations, script, brief, generator, part=None, previous=None)` gọi LLM một lần (hoặc một phần) với prompt mới `prompts/tests.md`; LLM trả JSON có bằng chứng (`evidence` trích nguyên văn cho trắc nghiệm, `segmentIds` cho ý chính, `segmentId` + cụm từ cho chỗ trống). Code — không phải LLM — điền `startMs/endMs` từ transcript, đổi cụm từ chỗ trống thành `wordStart/wordCount`, đánh số id. Sinh lại một phần chỉ thay phần đó, giữ phần khác; sinh lại cả bài giữ phần có cờ sửa tay trừ khi `--overwrite-manual`. `tests_rules.check(tests, transcript, annotations, cefr, focus)` trả danh sách `{code, severity, part, itemId, message}`.

**Đóng gói + đưa lên.** `lesson package` dựng `lesson.json` từ brief + script + transcript + annotations + tests (`segments[].shadow` từ danh sách shadow), kiểm JSON Schema, từ chối nếu còn lỗi luật hoặc thiếu duyệt chú thích; ghi `.pipeline/package/lesson.json` (không commit) và in JSON. Web: server action `uploadDraft(slug)` → `requireAdmin` → cờ pipeline → `package --json` → `validateLesson()` (Ajv TS) → trong `system()` một transaction: khóa dòng `lesson` theo slug, tính phiên bản kế, `putObject('lessons', '<slug>/v<N>/audio.m4a')` (ghi đè chỉ khi phiên bản N chưa có trong `lesson_content` — file mồ côi từ lần lỗi trước), gọi `public.ingest_lesson_draft(payload, media_path)`. CLI `publish --draft` làm cùng việc qua `db/scripts/lesson-publish.mjs`.

**Phiên bản.** `lesson.version` = phiên bản mới nhất (admin làm việc), `lesson.published_version` = phiên bản người học thấy (null khi chưa xuất bản). Ingest: bài mới → tạo `lesson` draft v1; bài draft/archived → v+1, trạng thái `draft`, cập nhật metadata; bài published → v+1, giữ `published`, **không** đổi metadata/media đang hiển thị. `publish_lesson(id, version)` cho phép cả khi `status='published'` và `version > published_version`, đặt `published_version = version` và chép metadata (title, situation, topic, cefr, accent, duration_ms, wpm, media, source, license) từ payload. Người học đọc payload theo `published_version` (hoặc `content_version` đã ghim) và audio từ `<slug>/v<version đọc>/<payload.media.audio>`.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| CLI Python ghi thẳng DB (psycopg) | Thêm thư viện, lặp logic phiên bản ở hai ngôn ngữ |
| Web gọi CLI `publish` thay vì ghi bằng `system()` | Story yêu cầu ghi bằng `system()` sau `requireAdmin`; web có sẵn `putObject` |
| Chặn đưa lại khi đang xuất bản / có hiệu lực ngay | Bạn chọn `published_version` (câu 1) |
| Lượt LLM thứ hai kiểm nghĩa | Bạn chọn luật cố định (câu 3) |
| Lưu `lesson.json` vào git | Là file sinh ra từ các nguồn đã commit; dựng lại được |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:** migration mới: `lesson.published_version integer null check (>=1, <= version)`; backfill `published_version = version` cho bài đang published/archived đã từng xuất bản; ràng buộc `status='published' → published_version is not null`. Hàm `ingest_lesson_draft(p_payload jsonb, p_media jsonb) returns integer` (security definer, chỉ owner, **không** grant `noidi_app`). Sửa `publish_lesson` (như mục 5) và `save_lesson_content` (bài published không có bản nháp chờ, tức `published_version = version` → tăng cả hai như cũ; ngược lại chỉ tăng `version`). `archive_lesson` giữ nguyên. Test pgTAP cho các chuyển trạng thái và quyền. `npm run db:types`.
- **File local:** `tests.json` (commit); `.pipeline/package/lesson.json` (gitignore sẵn).
- **API / server:** server actions trong `src/app/admin/lessons/[slug]/tests/actions.ts` (`startTests`, `saveTests`) và `publish/actions.ts` (`uploadDraft`), đều `requireAdmin` + cờ `NOIDI_ADMIN_PIPELINE`. DAL `getTestsTab`, `getPublishTab` trong `src/features/admin/data.ts`. Người học: `published_version` trong `player/data.ts`, library DAL, `/api/progress`, `/api/vocab`; admin preview `?source=db` vẫn đọc `version` mới nhất.
- **UI:** `/admin/lessons/[slug]/tests` — khóa khi chú thích chưa duyệt; panel chạy (provider/model/effort như Chú thích); 4 thẻ phần, mỗi câu có huy hiệu Đạt / Lỗi + lý do, ô sửa, nút "Sinh lại phần này"; danh sách câu với công tắc shadowing (đếm x/5–8); thanh lưu. `/admin/lessons/[slug]/publish` — bảng kiểm (chú thích duyệt, luật bài test, schema) đạt/lỗi, nút **Đưa lên bản nháp**, kết quả "Đã đưa lên phiên bản N" + link `/admin/lessons/system/<slug>`; trang hệ thống hiện "Có phiên bản N chờ xuất bản" khi `version > published_version`.
- **Dịch vụ ngoài, biến môi trường:** LLM đã có (`ANTHROPIC_API_KEY`… , `NOIDI_LLM_FAKE=1` cho e2e); `DATABASE_URL`, `STORAGE_DIR` đã có. Không biến mới.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Sinh đủ 4 loại theo bảng thiết kế | `generate_tests` + luật đếm (3–5 / 6–10 / 3–5 / 1 đề có 3–5 ý chính, bài mẫu 40–60 từ, `lang` theo CEFR) | pytest với provider fake; e2e tab Bài test thấy 4 phần |
| Chỗ trống ưu tiên âm cuối, từ yếu, nối âm, số, tên riêng; có đáp án chấp nhận | Luật kiểm `kind` khớp từ thật (đuôi -s/-ed, danh sách từ yếu/`weak`, `linkNext`, chữ số/số đếm, viết hoa giữa câu); `answers[0]` = từ trong transcript đúng vị trí; sửa danh sách đáp án trong UI | pytest từng luật (đúng/sai); vitest/e2e sửa đáp án |
| Trắc nghiệm có id câu bằng chứng; nhiễu không trùng nghĩa | `segmentId` tồn tại, `evidence` có trong câu đó; 4 phương án khác nhau sau chuẩn hóa và không gần trùng (Jaccard token ≥ 0,8); số câu theo loại (1 ý chính, 2–3 chi tiết, 1 suy luận từ B1) | pytest |
| Luật mục 5; còn lỗi thì không đóng gói | `package` và `uploadDraft` từ chối khi có lỗi `severity=error` | pytest `package` exit 1; e2e nút Đưa lên bị khóa khi có lỗi |
| Gợi ý 5–8 câu shadowing | LLM gợi ý; luật 5–8 câu có thật; bật/tắt trong UI; gói đặt `shadow` | pytest; e2e bật/tắt |
| Gói đạt schema; đưa lại cùng slug tạo phiên bản mới, không ghi đè; CLI chạy được | Ajv ở cả Python (jsonschema) và TS; ingest tăng phiên bản; `putObject` không ghi đè phiên bản đã có; `published_version` | pgTAP ingest/publish; `*.db.test.ts` upload 2 lần; pytest CLI `tests`, `package`; chạy tay `npm run lesson -- publish <slug> --draft` |
| Kỳ vọng: tự kiểm từ tab tới Thư viện | Luồng đầy đủ | e2e (Postgres local + fake LLM/TTS): sinh → sửa → đưa lên → duyệt/xuất bản → người học mở bài nghe được, có chữ chạy + từ vựng |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Đưa lại bài đang published rồi người học mới / đang học dở mở bài | Cả hai vẫn nhận payload + audio + tiêu đề của `published_version` (hoặc bản ghim); không lẫn audio v mới với phụ đề v cũ | `*.db.test.ts` + pgTAP |
| Client tự gọi server action / RPC bằng phiên của mình (không phải admin), hoặc gọi `ingest_lesson_draft` qua role `noidi_app` | Bị từ chối (`requireAdmin`; hàm không grant cho `noidi_app`) | test action + pgTAP |
| Thiếu `NOIDI_ADMIN_PIPELINE` | Nút sinh/lưu/đưa lên ẩn và action từ chối (cổng đóng) | vitest action |
| Slug lạ / đường dẫn (`../`), media không phải m4a | `isValidSlug` + `isValidObjectPath`; từ chối | vitest |
| Audio/chú thích đổi sau khi sinh bài test | `tests.json` thành stale, `package` từ chối, UI báo sinh lại | pytest |
| Lần đưa lên lỗi giữa chừng (file đã ghi, DB lỗi) rồi đưa lại | Lần sau ghi đè file mồ côi của phiên bản chưa có trong DB, không lỗi "đã tồn tại" | `*.db.test.ts` |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Đổi truy vấn người học sang `published_version` sót chỗ | Grep mọi `lesson.version`/`l.version` phía người học trong cooking; test db cho thư viện + bài học |
| LLM trả chỗ trống không khớp từ | Code tự tìm cụm trong câu; không khớp → lỗi luật rõ ràng, sinh lại phần đó |
| Story lớn (8 + ~1 điểm do `published_version`) | Chia cooking theo bước dưới, mỗi bước có test riêng |
| Chưa có bài local nào có chú thích để thử thật | e2e dùng fake; bạn thử tay với clarify-requirement-b1 sau khi duyệt chú thích |

## 10. Chia bước lớn

1. Migration `published_version` + `ingest_lesson_draft` + sửa `publish_lesson`/`save_lesson_content` + pgTAP + types; đổi truy vấn người học và audio theo phiên bản.
2. Python: `tests.json`, prompt, `generate_tests`, luật, CLI `tests`/`tests-save`/`tests-report`, pytest.
3. Python: `package` + `publish --draft` (+ `db/scripts/lesson-publish.mjs`), pytest.
4. Web: tab Bài test (DAL, actions, UI), bật bước trong `lesson-steps`.
5. Web: tab Đưa lên (DAL, `uploadDraft`, UI), nhãn "chờ xuất bản" ở trang hệ thống.
6. E2E đầy đủ luồng; cập nhật `docs/context/architecture.md`.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (6 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
