---
id: E00-US03
verdict: changes-requested
round: 1
reviewer: claude
updated: 2026-11-04
---

# Review · E00-US03 · vòng 1

## Tóm tắt

Schema 12 bảng khớp mục 3 của `03-software-plan.md`. Mọi bảng bật RLS và có policy. pgTAP 98 assert đạt, kiểu DB khớp migration, seed sinh xác định và CI job `db` hợp lệ về cú pháp và tên dịch vụ. Còn **một vấn đề major**: AC 2 yêu cầu bản ghi "chỉ truy cập qua URL ký có hạn tối đa 1 giờ", nhưng giới hạn này chỉ nằm trong helper phía ứng dụng. Policy `select` trên `storage.objects` cho phép chủ nhân tải trực tiếp, và cho phép tạo URL ký với thời hạn bất kỳ khi gọi thẳng Storage API bằng khóa công khai. Người khác vẫn không truy cập được (đã có test), nên không phải blocker.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| 1 · Mọi bảng trong Mô hình dữ liệu có migration và RLS | đạt | `supabase/migrations/20261103120000_core_schema.sql` (12 bảng, khớp `docs/plan/03-software-plan.md:55-68`, RLS bật ở dòng 203-214); `20261103120100_rls_and_storage.sql:10-66`. Test: `00_schema.test.sql:4-18` (12 `has_table`, "mọi bảng public bật RLS", "mọi bảng public có ít nhất một policy"); `01_lessons.test.sql` (anon/A chỉ thấy bài published, không ghi `lesson`/`lesson_content`/`vn_error_rule`); `02_user_data.test.sql` (8 bảng × đọc/thêm/sửa/xóa của B + anon, `score_report`, check `audio_path`) |
| 2 · `lessons` công khai; `recordings` riêng tư, `user_id/`, chỉ qua URL ký ≤ 1 giờ | đạt một phần | Bucket: `20261103120100_rls_and_storage.sql:72-79`, `config.toml:122-131`, test `00_schema.test.sql:19`. Đường dẫn `user_id/`: policy dòng 81-91, test `03_storage.test.sql:69-82`. URL ký ≤ 1 giờ: `src/lib/supabase/recordings.ts:27-42` và test "giới hạn thời hạn từ 1 đến 3600 giây", "ký URL trong bucket recordings với tối đa 3600 giây". Lỗ hổng: DB chưa bắt buộc ≤ 1 giờ (phát hiện #1). Audio public trả 200 `audio/mp4`: `seed-storage.mjs:14-21` |
| 3 · Lệnh seed tạo 2 bài mẫu đầy đủ (audio, transcript, bài test) | đạt | `npm run db:reset` = `supabase db reset` (chạy `seed.sql`) + `seed-storage.mjs`. `seed-sql.mjs --check` đạt ("seed.sql khớp 2 bài seed"); `04_seed.test.sql` (15 assert: segments, words, ≥ 3 mcq, gaps, dictation, summary, đường dẫn media). Hai bài hợp lệ schema (`lib.mjs:10-41`) |
| 4 · Kiểu TS sinh từ DB nằm trong repo, CI báo lỗi khi lệch | đạt | `src/lib/supabase/database.types.ts`; `supabase/scripts/db-types.mjs:18-23` (`--check` thoát 1 khi lệch, điều phối viên đã kiểm tay); `.github/workflows/ci.yml:55-75` job `db`. Tên dịch vụ trong `-x` khớp `supabase start --help` của CLI 2.121.0; `postgres-meta` (cần cho `gen types`), `kong`, `storage-api`, `gotrue` vẫn chạy. Job chưa chạy thật trên GitHub, phải xem kết quả lần chạy đầu |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | ĐẠT |
| types | ĐẠT |
| test | ĐẠT |
| schema | ĐẠT |
| seed | ĐẠT |
| pipeline | ĐẠT |
| build | ĐẠT |
| db (pgTAP + kiểu DB) | ĐẠT (98 assert, kiểu khớp migration) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa |
| --- | --- | --- | --- | --- | --- |
| 1 | major | `supabase/migrations/20261103120100_rls_and_storage.sql:85-87` | Policy `recordings: chủ nhân đọc` cho `authenticated` quyền `select`, nên chủ nhân gọi thẳng `storage.from('recordings').download()` hoặc `createSignedUrl(path, 31536000)` bằng khóa công khai cộng JWT của mình được. Giới hạn ≤ 1 giờ chỉ có trong `createRecordingSignedUrl`, mà code nào cũng gọi vòng qua được, kể cả XSS chạy dưới danh nghĩa người dùng. AC 2 ghi "chỉ truy cập qua URL ký có hạn tối đa 1 giờ", nhưng DB không bắt buộc điều này, và URL dài hạn bị lộ thì ai cũng nghe được bản ghi. | Chọn một trong hai. **(A)** Bỏ policy `select` (và `delete`, vì Storage `remove` cần `select`) của `authenticated` trên `recordings`, chỉ giữ `insert` (upload không upsert chỉ cần `insert`). Việc ký URL và xóa làm ở server bằng client khóa bí mật, qua `createRecordingSignedUrl` với `userId` lấy từ phiên đã xác thực. Sửa `03_storage.test.sql` (A thấy 0 object, kể cả của mình), thêm ghi chú "chỉ gọi ở server" trong `recordings.ts` và `docs/context/architecture.md`. **(B)** Nếu người dùng chấp nhận giới hạn ở mức ứng dụng: ghi quyết định vào `architecture.md` và làm rõ AC 2 ("không ai ngoài chủ nhân; URL do app tạo ≤ 1 giờ"). Phải có người dùng đồng ý. | điều phối viên (cần quyết định A/B của người dùng) |
| 2 | minor | `supabase/tests/02_user_data.test.sql:35-161` | Chưa test nhánh `with check` của policy `update`: A đổi `user_id` dòng của mình thành B (`update … set user_id = B where user_id = A`) phải bị chặn (`42501`). Đây là đường ghi dữ liệu vào tài khoản người khác duy nhất chưa có test. | Thêm ít nhất 1–2 `throws_ok` (ví dụ `profile`, `speech_attempt`), cập nhật `plan()`. | điều phối viên |
| 3 | minor | `supabase/tests/03_storage.test.sql:74-78` | Chỉ kiểm tra A không xóa được object của B; ca chủ nhân xóa được object của mình chỉ mới kiểm tay. Policy `delete` sai thì không test nào báo. Bỏ qua nếu chọn (A) ở #1. | Thêm `delete` object `<A>/a.wav` bằng vai A rồi `is(count, 0)`. | điều phối viên |
| 4 | minor | `supabase/seed/lessons/standup-delay-b1/v1/lesson.json:57`, `repeat-on-call-b1/v1/lesson.json:32` (và các từ khác) | Bài `accent: "en-US"`, đọc bằng giọng US (David/Zira), nhưng IPA theo kiểu Anh: `ˈlɒɡɪn`, `ˈfləʊ`, `ˈɑːsk`, `ˌɑːftəˈnuːn`, `ˈsɒri`, `ˈɡɒt`, `ˈpəʊst`, `ˈsəʊ`, `ɒn`, `ˈjestədeɪ`. Kế hoạch dùng CMUdict (US), ví dụ mẫu `ˈjestərdeɪ` (`docs/plan/02-content-plan.md:68,119`). Seed dùng để dựng UI chú thích và phản hồi phát âm, nên lệch giọng sẽ dạy sai. | Đổi sang IPA Mỹ (`ˈlɑɡɪn`, `floʊ`, `æsk`, `ˌæftərˈnun`, `ˈsɑri`, `ɡɑt`, `poʊst`, `soʊ`, `ɑn`, `ˈjestərdeɪ`…), rồi `npm run db:seed:sql` và `npm run db:reset`. | điều phối viên |
| 5 | minor | `supabase/migrations/20261103120100_rls_and_storage.sql:39-44` | Người dùng tự ghi/sửa được điểm của mình (`speech_attempt.overall…`, `test_attempt.score`, `summary_attempt.score/feedback/model`, `phoneme_stat`, `daily_activity`). Không lộ dữ liệu người khác, nhưng điểm và streak có thể bị làm giả, và `raw` không còn là "kết quả gốc để tính lại". | Không cần sửa trong story này. Ghi chú cho story chấm điểm (E03/E04): ghi điểm bằng service role ở server, thu hẹp policy `insert`/`update` của các bảng điểm. | điều phối viên (ghi chú) |
| 6 | nit | `supabase/migrations/20261103120000_core_schema.sql:4` | Comment trỏ tới `20261103120100_rls.sql`, tên đúng là `20261103120100_rls_and_storage.sql`. | Sửa tên file trong comment. | điều phối viên |
| 7 | nit | `supabase/scripts/lib.mjs:62-64` | Nhánh ghi đè bằng env đọc `SUPABASE_URL`, nhưng `.env.example` chỉ có `NEXT_PUBLIC_SUPABASE_URL`, nên đặt env theo `.env.example` vẫn không vào nhánh này. | Đọc `process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL`, hoặc ghi `SUPABASE_URL` vào `.env.example`. | điều phối viên |
| 8 | nit | `supabase/scripts/db-types.mjs:12` | `catch {}` nuốt lỗi thật của CLI (thiếu binary, lỗi Docker…), lúc nào cũng in "Supabase local chưa chạy". Trên CI việc này làm khó tìm nguyên nhân. | Nối thêm `error.stderr` (rút gọn) vào thông báo. | điều phối viên |
| 9 | nit | `supabase/migrations/20261103120000_core_schema.sql:125` | Check `split_part(audio_path, '/', 1) = user_id::text` vẫn nhận `'<uid>'` (không có tên file) và đường dẫn lồng nhau, lỏng hơn `isOwnRecordingPath`. | Tùy chọn: `audio_path ~ ('^' \|\| user_id::text \|\| '/[A-Za-z0-9._-]+\.wav$')`. | điều phối viên |
| 10 | nit | `docs/work/E00-US03/cooking.md:293` | Bước 6 vẫn `[ ]` dù điều phối viên đã chạy pgTAP đạt. | Đánh dấu `[x]`. | điều phối viên |

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| — | — | — | — | Story không có giao diện; không chạy Playwright. |

## Ghi chú khác (không phải phát hiện)

- Không có khóa thật trong diff; `.env.example` chỉ chứa giá trị giả; khóa bí mật không mang tiền tố `NEXT_PUBLIC_`.
- `lessons`: không có policy ghi cho anon/authenticated (test `03_storage.test.sql:72`), không có policy `select` nên `list()` trả rỗng, còn tải qua URL public thì vẫn chạy.
- `score_report`: `insert` kiểm tra lượt chấm thuộc chính mình (`02_user_data.test.sql:166-169`).
- Commit `chore: run local dev and start on port 8050` là phần người dùng yêu cầu thêm, không tính là ngoài phạm vi.
- CI: gói npm `supabase` tải binary ở postinstall, nên job `web` giờ cũng tải binary này khi `npm ci`. Chấp nhận được, nhưng là thêm một điểm phụ thuộc mạng.
