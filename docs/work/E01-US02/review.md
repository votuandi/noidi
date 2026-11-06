---
id: E01-US02
verdict: approved
round: 2
reviewer: claude
updated: 2026-11-06
---

# Review · E01-US02 · vòng 2

## Tóm tắt

**Vòng 2:** Cả 6 phát hiện được sửa (#1, #2, #3, #4, #5, #7) đều đạt; #6 và #8 (minor/nit) hoãn có lý do. Diff `5b45dbd..HEAD` không có hồi quy. Test chỉ được nới lỏng ở chỗ có lý do (e2e 307/404), và vẫn assert không trả audio. Test của route nay kiểm cổng thật (`getCurrentUser`), chặt hơn trước. Không có phát hiện mới mức major trở lên. `verify.mjs` xem mục Lệnh xác minh.

**Vòng 1:**

Phần pipeline chắc chắn. Timestamp được cộng dồn theo mẫu và chỉ làm tròn ra ms một lần. Test tích hợp ffmpeg giải mã lại m4a và dò khởi âm thật trên 24 câu. Khi lỗi giữa chừng, audio cũ được giữ nguyên, khóa được gỡ và lịch sử ghi đúng `kind: "audio"`. Server action gọi `requireAdmin` trước mọi thứ, và `NOIDI_TTS_FAKE` chỉ bật khi đúng bằng "1".

Story chưa đạt vì `verify.mjs` hỏng ở bước **test**. Điều phối viên đổi import của route phát file sang alias `@/`, nhưng vitest không resolve được alias này, nên cả file `audio-files.test.ts` không nạp được. Test handler cũng vẫn mock `requireAdmin`, trong khi route đã chuyển sang dùng `getCurrentUser`. Ngoài ra, e2e kỳ vọng sai mã trả về cho người chưa đăng nhập: proxy trả 307 về `/login`, không phải 404.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| 1. Mỗi người nói một giọng; có Mỹ, Anh, Úc, Ấn Độ, Singapore | đạt | `voices.yaml` 5 vùng × ≥2 giọng nam/nữ; `tts.py:159` `pick_voices`; `test_lesson_tts.py::test_catalog`, `::test_pick_voices`; `test_lesson_audio_cli.py::test_audio_and_approval` (sai vùng → lỗi); `admin.ts` thêm `en-SG` |
| 2. Timestamp từ word boundary, ghép câu, cộng dồn đúng | đạt | `tts_azure.py:202-206` (tick → mẫu, chỉ `Word`); `audio.py:19-42` `align_words`; `audio.py:45-71` `assemble` tính bằng mẫu, `ms()` một lần trên vị trí tuyệt đối; `test_lesson_audio.py::test_assemble_samples` (tính tay), `test_lesson_audio_ffmpeg.py::test_24_lines_no_accumulated_drift` (dò khởi âm trên m4a, lệch < 100 ms, số khởi âm = số từ) |
| 3. Khoảng nghỉ cấu hình được (mặc định 400 ms) | đạt | `thresholds.yaml` `turn_pause_ms: 400`, `turn_pause_range_ms`; `audio_workflow.py:177-179`; `actions.ts` kiểm `pauseRange`; drift test kiểm khoảng giữa câu = 600/250 ±1 ms; `actions.test.ts` pause 50 bị chặn |
| 4. ~−16 LUFS; xuất WAV và M4A | đạt | `ffmpeg.py:38-54` (loudnorm 2 lượt, AAC 64k mono); `test_lesson_audio_ffmpeg.py::test_normalize_encode` (−16 ± 1 LUFS, ffprobe aac/1 kênh); CLI test thấy đủ `audio.wav`, `audio.m4a`, `transcript.json` |
| 5. wpm vào metadata; cảnh báo khi lệch khung | đạt | `audio.py:74-97`; `audio_workflow.py:201-211`; `test_lesson_audio.py::test_wpm_warnings`; drift test kiểm `wpm == speech_wpm(...)` |
| 6. Adapter TTS đổi được; gói miễn phí | đạt | `tts.py` `TtsProvider`/`make_tts`/`resolve_tts_provider`; `tts_azure.py`, `tts_fake.py`; `test_lesson_tts.py::test_azure_errors` (8 nhánh lỗi, retry `[2, 5]`, không lộ khóa), `::test_fake_switch`, `::test_missing_keys` |
| 7. Chạy nền, lịch sử, cổng local, cổng duyệt như tab Kịch bản | chưa đạt (test hỏng) | Logic đúng: `runs.py` `pipeline_run`, `runs.ts` `startPipelineRun`/`readRunState(kind)`, `actions.ts` `gate()`, `cli.py:338` `gate_or_exit`, `test_lesson_runs.py` 3 ca audio, `actions.test.ts` 3 ca audio. Nhưng `audio-files.test.ts` (route phát file, Trọng tâm review "route phát file") không chạy được (phát hiện #1), và e2e kỳ vọng sai (phát hiện #2) |
| CLI `lesson audio` cho cùng kết quả | đạt | `cli.py` `audio`/`voice-preview`/`audio-approve`/`voices`; `test_lesson_audio_cli.py` 6 ca |
| UI tab Audio (Kỳ vọng: nghe trên trang, xem báo cáo) | không kiểm được | Playwright MCP không kết nối được (CONNECT_TIMEOUT); e2e cần Supabase + dev server. Chỉ đọc code: `audio/page.tsx`, `audio-run-panel.tsx`, `audio-report.tsx`, `audio-approve-panel.tsx` khớp chữ ở mục 6 |

## Lệnh xác minh

**Vòng 2** (HEAD `454fd31`): `node scripts/agents/verify.mjs` thoát mã 0. lint, types, test, schema, seed, skills, pipeline, build đều ĐẠT. UI chưa kiểm lại: Playwright MCP vẫn không kết nối được (CONNECT_TIMEOUT), và e2e chưa chạy.

**Vòng 1** — `node scripts/agents/verify.mjs` (log: scratchpad `verify.log`):

| Lệnh | Kết quả |
| --- | --- |
| lint | ĐẠT |
| types | ĐẠT |
| test | **LỖI**: `src/features/admin/audio-files.test.ts`: `Cannot find package '@/lib/auth/current-user' imported from .../audio/file/[name]/route.ts`. 192 test khác đạt |
| schema / seed / skills | ĐẠT |
| pipeline (pytest, ffmpeg có trên máy) | ĐẠT |
| build | ĐẠT |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | blocker | `src/app/admin/lessons/[slug]/audio/file/[name]/route.ts:4-7`, `src/features/admin/audio-files.test.ts:5-6,37-39` | Điều phối viên đổi import của route sang `@/lib/auth/current-user`, `@/features/admin/audio-files` và `@/features/admin/pipeline/run`. `vitest.config.ts` không có alias `@/`; repo chỉ dùng `@/lib/auth/session` vì module đó luôn bị `vi.mock` bằng factory. Kết quả là suite route không nạp được và `verify.mjs test` đỏ. Test cũng vẫn mock `requireAdmin` (`mockRejectedValueOnce`) trong khi route gọi `getCurrentUser` + `adminGateRedirect`, nên dù nạp được thì nó cũng không kiểm cổng admin thật. Đây là Trọng tâm review "route phát file". | (a) Route: giữ `getCurrentUser` từ `@/lib/auth/session`; đổi `adminGateRedirect`, `parseRange/resolveAudioFile`, `contentRoot` về import tương đối (`../../../../../../../lib/auth/current-user`, `../../../../../../../features/admin/audio-files`, `.../features/admin/pipeline/run`). `current-user.ts` chỉ import type nên chạy được trong vitest. (b) Test: `vi.mock("@/lib/auth/session", () => ({ getCurrentUser: auth.getCurrentUser }))`; thêm ca `null` → 404, `{ isAdmin: false }` → 404, `{ isAdmin: true }` → 200/206/416. Chạy lại `verify.mjs test`. | điều phối viên | đã sửa — `route.ts:4,6,7` import tương đối, chỉ `getCurrentUser` giữ `@/lib/auth/session` (được mock); cổng `adminGateRedirect(await getCurrentUser(), "/admin") !== null` → 404 trước khi đọc params. `audio-files.test.ts:37-41` có đủ 3 ca `null`/không admin/admin; suite chạy được, `verify test` ĐẠT |
| 2 | major | `tests/e2e/e01-us02-audio.spec.ts:42-46` | Request ẩn danh tới `/admin/.../audio/file/audio.m4a` bị `src/proxy.ts` (matcher `/admin/:path*`, `requireSession`) chuyển 307 sang `/login?next=…` trước khi tới route. Vì vậy `expect(response.status()).toBe(404)` với `maxRedirects: 0` sẽ fail khi chạy e2e. Ngoài lề: không lộ file, nên không phải lỗi bảo mật. | Đổi thành `expect([307, 404]).toContain(response.status())` và assert không có `content-type: audio/*`. Nếu muốn kiểm nhánh 404 của route ở e2e, thêm ca người dùng đã đăng nhập nhưng không phải admin. Sửa xong thì chạy e2e như mục 9 của cooking. | điều phối viên | đã sửa — `e01-us02-audio.spec.ts:45-47` nhận 307 hoặc 404 và assert content-type không phải `audio/*`. Nới lỏng có lý do (proxy), vẫn chặn được lộ file |
| 3 | minor | `pipeline/src/noidi_pipeline/lesson/cli.py:338`, `src/app/admin/lessons/actions.ts` `startAudio` | `startAudio` không kiểm kịch bản đã `approved` trước khi `startAudioRun` ghi khóa. CLI gặp `gate_or_exit` thì thoát mã 3 **trước** khi vào `pipeline_run`, nên khóa web nằm lại 60 s. Tab Audio hiện "đang tạo", sau đó lịch sử có dòng `interrupted` + `retryable` gây hiểu nhầm. Chỉ xảy ra khi có race (sửa kịch bản giữa lúc render và submit) hoặc gọi action thẳng; cổng duyệt vẫn giữ nhờ CLI. | Trong `startAudio`, đọc trạng thái kịch bản (`getProductionLesson` hoặc `scriptState` trên `script.json`) và trả `errorState(adminCopy.audioTab.locked)` khi khác `approved`. Hoặc trong CLI, khi có `--run-id` thì gọi gate bên trong `pipeline_run` và `run.fail(...)`. | điều phối viên | đã sửa — `actions.ts:101-127` thứ tự: `requireAdmin` → `gate` (cờ + slug) → provider/giọng/pause/rate → `readLesson` → `startAudioRun`. `readLesson` tự kiểm `isValidSlug` + `path.relative` (`content-dir.ts:122-131`), slug đã qua `gate`. `unavailable`/`not-found` cũng trả `locked` (đóng mặc định). Test `actions.test.ts:81-83` ca `modified` không gọi `startAudioRun` |
| 4 | minor | `pipeline/src/noidi_pipeline/lesson/audio_workflow.py:71-72`, `cli.py:370-373` | Thay thư mục xong nhưng `shutil.rmtree(old)` lỗi (Windows đang mở file trong `.pipeline/audio-old-*`) thì ném `OSError`. CLI bắt lỗi này và ghi `failed`: "Không ghi được audio…", dù `audio/` mới đã nằm đúng chỗ. Lịch sử sai và bản cũ còn sót lại. | Dùng `shutil.rmtree(old, ignore_errors=True)`: bản mới đã thay xong, rác trong `.pipeline/` không ảnh hưởng. | điều phối viên | đã sửa — `audio_workflow.py:72` `ignore_errors=True` |
| 5 | minor | `pipeline/tests/test_lesson_audio_ffmpeg.py:69` | Ngưỡng lệch < 100 ms quá lỏng so với kỳ vọng < 15 ms. Một lỗi lệch **hằng số**, chẳng hạn không bù độ trễ AAC hoặc quên trừ `cut_start` (~70 ms với FakeTts), vẫn lọt. Lỗi cộng dồn thì bắt được. | Giữ assert < 100 ms theo AC và thêm `assert max(abs(o - w["s"]) ...) < 30`. Độ phân giải khung là 5 ms nên còn dư. | điều phối viên | đã sửa — `test_lesson_audio_ffmpeg.py:72` thêm `max(...) < 30`, giữ assert < 100 theo AC |
| 6 | minor | `pipeline/tests/test_lesson_audio.py:95-98` | `test_align` chỉ kiểm số lượng và `word in text`, không kiểm thứ tự/thời điểm và không kiểm chuỗi gốc giữ `’`. Thiếu ca "TTS bỏ một từ ở giữa câu" (nhánh `WORD.search(norm[cursor:idx])`); ca hiện có chỉ phủ bỏ từ ở cuối và từ lạ. | Assert danh sách tuple đầy đủ, ví dụ `("aren’t", 200, 280)`; thêm ca `"I'm ready now"` với boundary `["I'm", "now"]` → "không khớp". | điều phối viên | hoãn |
| 7 | minor | `pipeline/src/noidi_pipeline/lesson/audio.py:55` | `e <= s` làm cả lượt chạy fail nếu Azure trả word boundary có `duration` = 0. Chưa kiểm với khóa thật (mục 9 của cooking). | Chỉ từ chối `e < s`, hoặc kẹp `e = max(e, s + 1)` trong `tts_azure._boundary`. Ghi lại khi kiểm tay với Azure. | điều phối viên | đã sửa — `audio.py:55` chỉ lỗi khi `e < s`; khớp phía đọc `audio-state.ts:25` (`w.e >= w.s`) |
| 8 | nit | `src/app/admin/lessons/[slug]/audio/page.tsx:32`, `src/features/admin/components/run-history.tsx` (nhánh audio), `audio-run-panel.tsx:75` | Chuỗi UI viết cứng trong component: "Giả lập (test)", "Azure Speech", "nghỉ", "tốc độ", "giây", "từ/phút", "cảnh báo". Nhãn nhà cung cấp lặp ở 2 nơi. | Đưa vào `adminCopy.audioTab` (ví dụ `providerLabels`, `historyLine(...)`) theo `conventions.md` ("chuỗi dùng nhiều nơi để trong `src/content/`"). | điều phối viên | hoãn |

Mốc diff vòng 1: `ab47db4..5b45dbd`. Mốc diff vòng 2: `5b45dbd..454fd31`.

### Đã kiểm, không có phát hiện

- **Timestamp:** `assemble` giữ `position` bằng mẫu và quy ra ms bằng `round(sample*1000/sr)` trên vị trí tuyệt đối. Khoảng nghỉ chèn đúng số mẫu; `startMs/endMs` lấy theo `cut_start/cut_end`. Drift test giải mã m4a (đã qua loudnorm + AAC), chia khung 5 ms, dò khởi âm sau ≥ 40 ms lặng, khớp số khởi âm = số từ.
- **Khớp token:** dấu nháy cong được chuẩn hóa 1:1 nên `text[idx:idx+len]` trả đúng chuỗi gốc. `&` sau `html.unescape` thành needle rỗng nên bị bỏ qua; `sign-up` khớp cả khi đi một boundary lẫn khi tách hai.
- **Lỗi giữa chừng:** thư mục tạm luôn bị xóa trong `finally`. Đổi tên lỗi thì khôi phục bản cũ. `pipeline_run` luôn ghi entry (lỗi không mong đợi ghi `failed` + retryable) và gỡ khóa. `test_failure_recorded_and_unlocks` và `test_generation_failure_preserves_old` kiểm điều này.
- **Bảo mật:** `resolveAudioFile` dùng danh sách cho phép (`audio.m4a`, `audio.wav`, `preview-<16hex>.wav`) và kiểm `isValidSlug`. `lstat` loại symlink/thư mục. Range chỉ nhận một khoảng, có `isSafeInteger`. `Cache-Control: private, no-store`. Cổng route `adminGateRedirect(await getCurrentUser())` đóng mặc định: `getCurrentUser` lỗi thì trả `null` → 404. Cả 3 action gọi `requireAdmin` trước, sau đó `gate` (cờ + slug), rồi kiểm provider/`hasKey`, speaker `^[A-C]$`, giọng thuộc danh mục, pause nguyên trong khoảng, rate thuộc danh sách. `previewVoice` kiểm `file` trả về. Người duyệt lấy từ phiên, không từ form. `NOIDI_TTS_FAKE` chỉ nhận "1" (test các giá trị "", "true", "0"). Thông báo Azure che khóa (test có `error_details` chứa "secret"). Biến mới không có `NEXT_PUBLIC_`.
- **Hash TS/Python:** `content_hash` (sort_keys, `ensure_ascii=False`, separators gọn) khớp `canonicalJson`; giá trị cứng giống nhau ở hai test. `lufs`/`truePeak` nguyên được ghi dạng `int`, tránh lệch `-16.0`/`-16`. Trạng thái `stale` có ở cả hai phía và `audio_gate_or_exit` thoát mã 3.

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/admin/lessons/[slug]/audio` | không kiểm được | không kiểm được | không kiểm được | Playwright MCP không kết nối (CONNECT_TIMEOUT); e2e cần Supabase local + dev server (`NOIDI_ADMIN_PIPELINE=1`, `NOIDI_TTS_FAKE=1`). Đọc code: chữ khớp mục 6 của cooking, select có `label`, nút `min-h-11`, spinner `motion-reduce:animate-none`, câu tiếng Anh `lang="en"`, chỉ dùng token màu (không hex/px). |
| `/admin/lessons/[slug]/script` (khóa audio) | không kiểm được | không kiểm được | không kiểm được | `scriptBusy` + `RunPoller` khi `active.kind === "audio"`. |

## Điều phối viên · sửa sau vòng 1

| # | Mức | Trạng thái | Ghi chú |
| --- | --- | --- | --- |
| 1 | blocker | đã sửa | Route về import tương đối (vitest không có alias `@/`); test mock `getCurrentUser`: `null` → 404, không phải admin → 404, admin → 200/206/416 |
| 2 | major | đã sửa | e2e ẩn danh chấp nhận 307 (proxy) hoặc 404 và assert không trả `audio/*` |
| 3 | minor | đã sửa | `startAudio` kiểm kịch bản `approved` qua `readLesson` trước khi tạo khóa; thêm ca test `modified` |
| 4 | minor | đã sửa | `rmtree(old, ignore_errors=True)` |
| 5 | minor | đã sửa | Drift test thêm assert < 30 ms |
| 6 | minor | hoãn | Làm chặt `test_align` — để story sau / khi kiểm Azure thật |
| 7 | minor | đã sửa | Chấp nhận boundary duration 0 (`e < s` mới lỗi) |
| 8 | nit | hoãn | Chuỗi UI viết cứng |

`node scripts/agents/verify.mjs`: đạt 8/8.
