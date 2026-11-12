---
id: E01-US04
verdict: approved
round: 2
reviewer: claude
updated: 2026-11-12
---

# Review · E01-US04 · vòng 2

## Tóm tắt

Phần nặng nhất của story đạt. Phân quyền đúng: `ingest_lesson_draft` không grant cho `noidi_app`, cả ba action gọi `requireAdmin` và `gate`. Anti-goal về phiên bản cũng đạt: người học tiếp tục nhận payload, audio và metadata của `published_version`, còn `/api/progress` và `/api/vocab` chặn phiên bản chưa xuất bản. File audio và DB được ghi trong cùng `system()` có khóa, đường dẫn đã kiểm. Còn **1 major**: luật `proper-noun` so với id người nói (`A`/`B` → `a`/`b`) thay vì tên người nói, nên một chỗ trống chỉ gồm mạo từ "a" mà gắn nhãn "Tên riêng" vẫn đạt luật. Tên người nói (ví dụ "Priya" đứng đầu câu) thì không bao giờ được nhận ra. Ngoài ra có vài minor về test và độ chính xác của dòng kiểm.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Sinh đủ 4 loại (trắc nghiệm, điền từ, chép chính tả, đề tóm tắt có ý chính + bài mẫu) | đạt | `tests_workflow.py:20-68`, `data/tests.schema.json`; `test_lesson_tests_workflow.py::test_generate_and_merge`, `::test_full_fake_pipeline`; e2e `e01-us04-tests-publish.spec.ts:35-39` (5 heading) |
| Chỗ trống ưu tiên âm cuối, từ đọc yếu, nối âm, số, tên riêng; có danh sách đáp án chấp nhận | đạt một phần | `tests_rules.py:57-87`, `tests_workflow.py:36-52` (đáp án đầu = chữ transcript); `test_lesson_tests_rules.py::test_gap_kinds`, `::test_bad_gap_kind`, `::test_bad_answers`. Luật `proper-noun` sai (phát hiện 1) |
| MCQ có id câu bằng chứng; nhiễu không trùng nghĩa | đạt (ở mức từ vựng, đúng phạm vi: không có lượt LLM kiểm nghĩa) | `tests_rules.py:40-52`; `test_errors[mcq-evidence]`, `test_errors[mcq-options]` ("the new page"/"the new pages") |
| Luật mục 5; còn lỗi thì không đóng gói được | đạt (trừ phát hiện 1) | `package.py:15-19`, `cli.py:661-689`; `test_lesson_package.py` (mã 1 + issues); nút ở `publish/page.tsx:46` bị khóa khi `!packOk` |
| Gợi ý 5–8 câu shadowing | đạt | `tests_rules.py:130-139`, `tests-editor.tsx:99-106`; e2e bỏ chọn còn 4 câu thì thấy lỗi, chọn lại thì đạt |
| Đưa lên: gói đạt JSON Schema; đưa lại tạo phiên bản mới, không ghi đè bản người học đang dùng; CLI `lesson tests` + `lesson publish --draft` chạy được | đạt | `publish.ts:12`, migration `ingest_lesson_draft` (nhánh published chỉ tăng `version`), `player/data.ts:13-25`; pgTAP `11_lesson_ingest` (d)(e), `publish.db.test.ts`, e2e (v2 → `published_version 1`); `test_lesson_package.py::test_publish`, `test_lesson_tests_workflow.py::test_cli` |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | ĐẠT (`node scripts/agents/verify.mjs lint types test pipeline`, reviewer chạy) |
| types | ĐẠT |
| test | ĐẠT |
| pipeline | ĐẠT |
| build | ĐẠT (điều phối viên chạy verify đầy đủ; reviewer không chạy lại) |
| DB | `db:check` + pgTAP 11 (28 ca), `NOIDI_DB_TESTS=1`: ĐẠT (điều phối viên) |
| e2e | prod build 20/21; lỗi `e02-us02-library` đã có từ trước (điều phối viên) |

## Trọng tâm review (plan mục 8)

| Tình huống | Kết luận | Bằng chứng |
| --- | --- | --- |
| Đưa lại bài published, người học mới hoặc đang học dở | đạt | Người học mới dùng `coalesce(published_version, version)`. Người đang học dở được ghim khi `content_version <= version` và nhận media của đúng dòng `lesson_content` (`player/data.ts:13-25`). Thư viện dùng `lesson.media` và metadata, hai thứ này không đổi khi ingest vào bài published. Test: pgTAP (d)(e), `publish.db.test.ts` |
| Client không phải admin / `noidi_app` gọi ingest | đạt | `revoke … from public`, không có grant; pgTAP (a) 42501. Các action `requireAdmin` ở `actions.ts:230,243,268` có test |
| Thiếu `NOIDI_ADMIN_PIPELINE` | đạt | `gate(slug)` có trong cả ba action; `actions.test.ts` kiểm cờ `0` thì không gọi CLI. Nút bị ẩn hoặc disable (`publish-panel.tsx:21`, `editable` ở `tests/page.tsx:84`) |
| Slug lạ / `../` / media không phải m4a | đạt | `gate` → `isValidSlug`; `isValidObjectPath` (`publish.ts:21`); schema `media.audio` `^[a-z0-9._-]+\.m4a$`; `putLocalObject` kiểm đường dẫn; `lstat().isFile()` (`actions.ts:276`) |
| Audio/chú thích đổi sau khi sinh | đạt cho audio; chú thích xem phát hiện 4 | `tests_state` so hash transcript; `test_lesson_tests_workflow.py` (`stale`) |
| File mồ côi từ lần lỗi trước | đạt (code); test chỉ ở mức mock | `putObject(..., { overwrite: true })` trong transaction có khóa; `publish.test.ts`. Ruling của implementer bỏ ca DB, chấp nhận được vì path `v<next>` chưa có dòng `lesson_content` nào tham chiếu |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `pipeline/src/noidi_pipeline/lesson/tests_rules.py:19-20,84` | `speakers` lấy từ `transcript.lines[].speaker`, đó là **id** (`"A"`, `"B"`). Sau `normalize` id thành `{"a","b"}`. `transcript.json` không có khóa `speakers`, nên dòng 20 không thêm được tên nào. Hậu quả: chỗ trống chỉ gồm mạo từ "a" mà gắn `kind: "proper-noun"` vẫn đạt luật (đã chạy thử: không có `gap-kind`). Tên người nói như "Priya" đứng đầu câu thì không được nhận là tên riêng, trái spec ("trùng tên người nói"). | Cho `check_tests` thêm tham số `speakers: list[str]` (tên trong `script["speakers"][].name`) và bỏ tập id người nói. Truyền tên này ở cả 5 chỗ gọi (`tests_workflow.py:66`, `cli.py:599,620,638,670`). Thêm 2 ca vào `test_lesson_tests_rules.py`: gap trên "a" gắn `proper-noun` phải ra `gap-kind`; gap trên "Priya" ở từ đầu câu phải đạt. | điều phối viên | đã sửa: `speakers` từ script.json, 5 chỗ gọi, 2 ca pytest mới (mạo từ "a" bị chặn; "Priya" đầu câu đạt, không truyền speakers thì lỗi) |
| 2 | minor | `src/app/api/progress/route.ts:32` | Nhánh mới `body.version > lesson.published` → 400 chưa có test. Mock trong `route.test.ts` không trả `published`, nên `version > undefined` luôn sai và test vẫn đạt. Cooking mục 8 có yêu cầu ca này. | Trong `route.test.ts` thêm ca: `mock.one` lần 1 trả `{ id, duration_ms: 100, published: 1 }`, lần 2 trả `{}`, gửi `version: 2` → 400 và `mock.query` không được gọi. | điều phối viên | đã sửa: ca test `version > published` (`route.test.ts`), mock mặc định có `published: 1` |
| 3 | minor | `src/app/admin/lessons/[slug]/publish/page.tsx:29,38` | `testsOk` được suy ra từ việc thông điệp lỗi có chứa "bài test" hay không. Khi chú thích chưa duyệt, `package` trả "Chú thích hoặc audio chưa được duyệt.", nên dòng "Bài test đạt mọi luật" hiện ✓ dù chưa kiểm được. | `testsOk = captions && pack !== null && (packOk \|\| !messages.some(...))`. Nếu muốn tách bạch, cho `package --json` trả thêm `code` (`tests`/`schema`/`gate`) thay cho so chữ. | điều phối viên | đã sửa: `captions && …` (`publish/page.tsx:24`) |
| 4 | minor | `pipeline/src/noidi_pipeline/lesson/tests_workflow.py:106-117` | `tests_state` chỉ so hash transcript, nên chạy lại chú thích (đổi `weak`/`linkNext`) không làm bài test thành `stale` như plan mục 8 ghi "Audio/chú thích đổi". Rủi ro thấp vì `tests-check` và `package` luôn chạy lại luật với chú thích hiện tại. | Ghi hash của `annotations.json` vào `tests.json` và so cả hai. Nếu không làm, ghi một câu Ruling trong `architecture.md` rằng chú thích đổi thì luật chạy lại chứ không đánh dấu stale. | implementer | hoãn: đồng ý, luật chạy lại với chú thích hiện tại và `package` đòi chú thích đã duyệt |
| 5 | minor | `db/migrations/20261107150000_baseline.sql:469` (chính sách cũ) cùng kho `lessons` công khai | Phòng thủ nhiều lớp: RLS `lesson_content` cho người học đọc **mọi** phiên bản của bài published, kể cả bản chờ. Việc chặn hiện chỉ nằm ở route app (`progress`, `vocab`, `player`). Audio bản chờ `slug/vN/audio.m4a` cũng đọc được qua `/media/lessons` nếu đoán đúng path. Client không truy cập DB trực tiếp nên hiện chưa khai thác được. | Ghi vào backlog: siết policy thành `version <= coalesce(published_version, version)` (migration mới). Kho riêng cho bản nháp để E08 (S3) xử lý. Không chặn story này. | implementer (story sau) | hoãn: đồng ý, client không có DB; cần đưa vào backlog |
| 6 | nit | `pipeline/src/noidi_pipeline/lesson/tests_rules.py:32` | `focused()` dùng `all(...)`: câu phải chứa **mọi** điểm trọng tâm. Spec để ngỏ; với 2 trọng tâm, cảnh báo sẽ hiện khá nhiều. | Cân nhắc đổi sang `any`, hoặc giữ nguyên và ghi Ruling. | điều phối viên | đã sửa: `any` trên các điểm kiểm được (`tests_rules.py:33-34`) |
| 7 | nit | `src/features/admin/components/publish-panel.tsx:23` | Khi `uploadDraft` lỗi do `package`, `state.issues` không được hiển thị (chỉ có `state.error`). | Hiện tối đa 10 `issues[].message` dưới notice lỗi, như dòng kiểm gói. | điều phối viên | bỏ qua: đồng ý (nit) |
| 8 | nit | `pipeline/src/noidi_pipeline/lesson/tests_rules.py:79` | `final-ed` nhận mọi từ tận cùng "d" (`and`, `good`). Code đúng chữ spec nhưng luật lỏng. | Sau này có thể siết thành `ed`, hoặc `d` sau nguyên âm (`used`, `saved`). | điều phối viên | bỏ qua: đồng ý, đúng spec đã duyệt |

Mốc diff của vòng này: `6c125d2..HEAD`. Vòng 2: không có blocker hay major; diff mới không nới lỏng test (chỉ thêm ca), không thấy hồi quy. `verify.mjs lint types test pipeline`: ĐẠT.

## Kiểm tra UI

Reviewer không chạy lại Playwright (điều phối viên đã kiểm prod build, ảnh ở `docs/work/E01-US04/screens/`). Theo đối chiếu code: lệch "radio đáp án 20×20 px" trong implement report đã sửa, radio giờ bọc trong `label` `size-11` (`tests-editor.tsx:48`). Token màu và khoảng cách đúng; trạng thái đều có icon kèm chữ; `fieldset` + `legend` "Phương án" có đủ; checkbox shadowing nằm trong `label min-h-11`.

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| /admin/lessons/[slug]/tests | đạt (theo report + code) | đạt | đạt | Chưa thấy trạng thái lỗi, stale và dialog "Sinh lại" trên màn hình thật |
| /admin/lessons/[slug]/publish | đạt | đạt | đạt | Xem phát hiện 3 về dòng "Bài test đạt mọi luật" |

## Xử lý vòng 1 (điều phối viên)

| Phát hiện | Kiểm chứng | Xử lý |
| --- | --- | --- |
| major `proper-noun` so với id người nói | Đúng: `transcript.json` không có `speakers`; fixture test tự gắn `speakers` vào transcript nên che lỗi | Sửa: `check_tests(..., *, speakers)` nhận tên từ `script.json`, truyền ở 5 chỗ gọi; 2 ca pytest (mạo từ "a" bị chặn; tên người nói đầu câu đạt) |
| minor `/api/progress` thiếu test nhánh `version > published` | Đúng | Thêm ca test; mock mặc định trả `published: 1` |
| minor `testsOk` hiện ✓ khi chú thích chưa duyệt | Đúng | `testsOk = captions && …` |
| nit `focused()` dùng `all` | Đúng, lệch spec ("không chứa điểm trọng tâm kiểm được") | Sửa: đạt khi chứa **một** điểm kiểm được; không có điểm kiểm được → đạt |
| minor `tests_state` không stale khi chú thích đổi | Luật luôn chạy với chú thích hiện tại; `package` còn yêu cầu chú thích đã duyệt | Hoãn |
| minor RLS `lesson_content` cho đọc bản chờ | Client không có DB; mọi truy vấn người học lọc `published_version` | Hoãn — đưa vào backlog (siết policy/đường dẫn media) |
| nit PublishPanel không hiện `issues`; nit `final-ed` nhận mọi từ đuôi `d` | `final-ed` đúng spec cooking đã duyệt | Bỏ qua |
