---
id: E01-US09
verdict: approved
round: 2
reviewer: claude
updated: 2026-11-06
---

# Review · E01-US09 · vòng 2

## Tóm tắt

Phần cốt lõi vững: mọi server action gọi `requireAdmin` → cờ → slug → model/provider/effort trước khi spawn; `execFile`/`spawn` dùng mảng argv, không shell; khóa + `runs.jsonl` cùng hình dạng giữa Python và TS, mỗi lượt đúng một dòng lịch sử; `save` không thêm/xóa câu hay đổi người nói và đưa về `draft` khi nội dung đổi; cổng duyệt dùng chung code với CLI. Vòng 1 còn **1 major**: khi cờ tắt, tab Kịch bản vẫn chạy lệnh pipeline `check` mỗi lần mở trang (cổng không thật sự đóng; trên máy không có `uv` sẽ hiện lỗi đỏ). Còn vài minor về race khóa và UI dialog.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| 1. Dùng đúng code pipeline, file giống CLI, CLI chạy song song | đạt | `briefs.py` kiểm bằng `brief.schema.json` rồi `write_text_atomic`; `cli.py` `script` vẫn gọi `generate_script` + `write_json_atomic`; pytest `test_lesson_briefs.py::test_roundtrip`, `test_lesson_cli.py::test_json_brief_and_warning_approval`; điều phối viên đã so `npm run lesson -- check` với trang (175 từ, 78,6 giây) |
| 2. Cờ môi trường, thiếu biến → đóng, nút ẩn + ghi chú | đạt một phần | `flag.ts:1-3` chỉ `"1"`; `flag.test.ts`; `actions.ts:15-19` `gate`; `actions.test.ts` "cờ tắt và slug sai không gọi pipeline"; `page.tsx` `ListHeading`; e2e (a). **Nhưng** `data.ts:110` vẫn chạy `check` khi cờ tắt — xem phát hiện 1 |
| 3. Chỉ hiện nhà cung cấp có khóa, không gửi khóa | đạt | `providers.py` `options_payload` chỉ trả `hasKey`; `test_json_options` (`SECRET` không có trong stdout); `actions.ts:57-59` từ chối provider không có khóa; `script-run-panel.tsx:39` lọc `hasKey` |
| 4. Một lượt/bài, chạy nền, lịch sử đủ trường | đạt | `runs.py:85-137`, `runs.ts:42-73` (`open "wx"`, `detached` + `unref`); `test_lesson_runs.py::test_lock_and_failure` (đủ khóa `RunEntry`), `test_stale_and_adoption`, `test_heartbeat`; `runs.test.ts` (khóa treo, 10 dòng, song song đúng một ok, spawn lỗi dọn khóa) |
| 5. Lỗi LLM → tiếng Việt + "Thử lại", không mất dữ liệu | đạt | `cli.py:232-235` `run.fail(str(error), True)` trước khi ghi; `test_run_history_and_web_failure` (`script.json` giữ nguyên byte, `failed`, `retryable`, khóa bị xóa); `script-run-panel.tsx` `RetryRun` |
| 6. Form brief kiểm dữ liệu, lỗi cạnh ô | đạt | `briefs.py:14-81`; `test_lesson_briefs.py::test_errors`, `test_reserved_slug`; `brief-form.tsx` `Field` + `aria-describedby`; e2e (b) slug trùng → `aria-describedby="slug-error"` |
| 7. Cổng duyệt giữ nguyên CLI | đạt | `cli.py` `approve` dùng chung `check_script` + `approve_script`, JSON chỉ khác cách in; `edits.py:39-41` hash đổi → `draft` + bỏ `approval`; `test_lesson_edits.py::test_approval_reset` (`gate_or_exit` mã 3); e2e (b) sửa sau duyệt → "Nháp" |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt (reviewer chạy lại) |
| types | đạt (reviewer chạy lại) |
| test | đạt (reviewer chạy lại) |
| pipeline (pytest) | đạt (reviewer chạy lại) |
| build | đạt (theo điều phối viên; reviewer không chạy lại) |
| e2e e01-us08 + e01-us09, cờ bật/tắt | đạt (theo điều phối viên) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `src/features/admin/data.ts:108-112` | `getScriptTab` gọi `runPipeline(["check", …, "--no-write"])` bất kể `pipelineEnabled()`. Cờ tắt (mặc định, kể cả khi deploy) vẫn spawn `uv` mỗi lần admin mở tab Kịch bản; máy không có `uv` thì mỗi lần mở trang đều hiện `StateNotice` đỏ "Không chạy được pipeline: kiểm tra uv…". Trái AC2 ("thiếu cờ thì mặc định đóng") và mục 6 của spec (cờ tắt → chỉ đọc). e2e (a) không bắt được vì máy local có `uv`. | Thêm `pipelineEnabled() &&` vào điều kiện ở dòng 109 (import đã có). Khi cờ tắt, `report = null` → trang đã sẵn có nhánh `ApprovalReadOnly` và ẩn `CheckReport`. Thêm 1 ca unit (mock `runPipeline`, cờ tắt → không gọi) hoặc 1 dòng e2e (a): không thấy "Báo cáo kiểm tra". | điều phối viên | đã sửa (`data.ts:109` thêm `pipelineEnabled() &&`; chưa có test riêng, chấp nhận vì `server-only`; e2e cờ tắt chưa chạy lại) |
| 2 | minor | `src/features/admin/pipeline/runs.ts:10-17,55-58`; `pipeline/src/noidi_pipeline/lesson/runs.py:34-35,98-108` | Khóa không parse được bị coi là treo, trong khi tạo khóa không nguyên tử (`open "wx"`/`os.open O_EXCL` rồi mới ghi). Bên thứ hai đọc đúng lúc file còn rỗng → coi là treo → ghi dòng `interrupted` giả và `unlink` khóa mới của bên thứ nhất → hai lượt chạy song song. Tương tự, hai bên cùng dọn một khóa treo có thể xóa khóa mới của nhau. Cửa sổ rất hẹp (hai tab / CLI + web cùng lúc), nên chỉ minor. | Chỉ coi khóa không parse được là treo khi `mtime` của `lock.json` cũ hơn 60 s (cả TS lẫn Python), và trước khi `unlink` khóa treo đọc lại để chắc `runId`/`heartbeatAt` chưa đổi. | implementer | đã sửa một phần (khóa rỗng tính theo mtime ở TS và Python, có test `runs.test.ts` và `test_empty_lock_counts_as_live_until_old`; không thêm đọc lại trước unlink, cửa sổ race còn rất hẹp, chấp nhận) |
| 3 | minor | `src/features/admin/components/script-run-panel.tsx:53,65` | Bấm "Sinh lại" trong dialog đặt `force.value = "1"` vĩnh viễn. Nếu action trả lỗi (vd đang khóa, provider sai) và form vẫn hiện, lần bấm "Sinh lại kịch bản" tiếp theo bỏ qua hộp xác nhận. | Đặt lại `force.current.value = "0"` ngay sau `requestSubmit()` (FormData đã chụp lúc submit), hoặc trong `onSubmit` sau khi qua cổng. | điều phối viên | đã sửa (`script-run-panel.tsx:65`; `onSubmit` và FormData của React chạy đồng bộ trong `requestSubmit()` nên giá trị "1" đã được chụp) |
| 4 | minor | `pipeline/src/noidi_pipeline/lesson/cli.py:207` (trước `script_run` ở dòng 216); `runs.ts:62-65` | Tiến trình con thoát trước khi vào `script_run` (uv sync lỗi, lỗi import, `_lesson_dir` thất bại) → không có dòng lịch sử, trang hiện "Đang sinh…" đến 60 s rồi "Bị gián đoạn (tiến trình dừng giữa chừng)" — lý do thật mất vì `stdio: "ignore"`. | Chấp nhận được cho S0; nếu sửa: khi có `--run-id`, bọc phần trước `script_run` để nhận khóa và `fail(...)` với thông báo thật. Có thể hoãn. | implementer | hoãn (chấp nhận cho S0) |
| 5 | minor | `src/features/admin/components/brief-form.tsx:47`; `pipeline/src/noidi_pipeline/lesson/briefs.py:29` | Chế độ sửa: lỗi `fieldErrors.slug` ("Chưa có brief để sửa.") không hiện ở đâu — slug không phải ô nhập trong chế độ sửa, còn `known` chứa `slug` nên `StateNotice` chung bị ẩn. Người dùng bấm lưu mà không thấy phản hồi. | Trong chế độ `update` loại `slug` khỏi `known` (hoặc hiện `errors.slug` dưới dòng slug chỉ đọc). | điều phối viên | đã sửa (`brief-form.tsx:47`) |
| 6 | nit | `src/features/admin/data.ts:56-60,102-106` | Chuẩn hóa `readScriptView` lặp hai lần (đã làm trong `getProductionLesson`); `getScriptTab` còn ghi đè `lesson.data.script` trên object được `cache()` dùng chung với `LessonHeader` — đúng nhờ thứ tự render, nhưng dễ vỡ. | Bỏ khối lặp ở `getScriptTab`; trả `state` đã kiểm riêng thay vì sửa object cache. | điều phối viên | không sửa |
| 7 | nit | `src/features/admin/components/run-history.tsx:5,11` | Nhãn nhà cung cấp viết cứng (trùng `PROVIDER_INFO`), chữ `"effort "` nằm ngoài `adminCopy`. | Đưa nhãn/chuỗi vào `adminCopy` (hoặc truyền `options.providers` xuống). | điều phối viên | không sửa |
| 8 | nit | `pipeline/src/noidi_pipeline/lesson/cli.py:162,180` | `--input` được nhận nhưng bỏ qua (luôn đọc stdin). | Chỉ chấp nhận `-` (khác → lỗi JSON) hoặc ghi rõ trong help. | điều phối viên | không sửa |
| 9 | nit | `src/features/admin/components/script-editor.tsx:44` | Hàng từ vựng/ý chính có thể xóa nhưng dùng `key={i}` → focus nhảy sai hàng sau khi xóa. | Gán id tạm cho mỗi hàng khi thêm/khởi tạo. | điều phối viên | không sửa |

Mốc diff vòng 1: `c2c2c4b..e12fea4`. Vòng 2: `e12fea4..HEAD`. Lệnh vòng 2 (lint, types, test, pipeline) đều đạt, reviewer chạy lại. Không có phát hiện mới.

### Đã kiểm, không có vấn đề

- Server action gọi thẳng: `requireAdmin` đứng đầu mỗi action; cờ và slug (`isCreatableSlug`/`isValidSlug`) trước mọi lệnh; `model` khớp `MODEL_PATTERN` (không bắt đầu bằng `-`), `effort` trong danh sách, `provider` phải có trong `options` với `hasKey`; `--by` lấy từ email phiên (test "người duyệt lấy từ phiên"). `reason` đi sau `--accept-warnings` nên luôn là giá trị.
- Không lộ dữ liệu: DAL không trả `root`/đường dẫn tuyệt đối; `runPipeline` không đưa stderr/env vào `error`; `options` chỉ có `hasKey`.
- Hợp đồng stdout JSON: `_emit` in một dòng rồi `Exit`; TS lấy dòng không rỗng cuối, bỏ `\r`, bất kể mã thoát; uv build in ra stderr.
- Lịch sử: `script_run` ghi đúng một dòng ở `finally` (mọi đường kể cả `typer.Exit`), xóa khóa chỉ khi `runId` khớp; `run_id` sai → `RunLocked`, không ghi dòng nào. Thời gian Python (`isoformat` 6 chữ số + `Z`) và TS (`toISOString`) đọc chéo được.
- Windows: không dùng `os.kill`/PID; heartbeat bỏ qua `OSError`; `spawn` `detached` + `windowsHide` + `unref` (điều phối viên đã xác nhận tiến trình con sống sau khi cha thoát).
- `script.json` không đổi khi LLM lỗi (chỉ ghi sau khi sinh xong); `save` sai cấu trúc → file giữ byte (`test_json_save_check_and_lock`).

## Kiểm tra UI

Playwright MCP không kết nối được trong phiên review; dựa vào kiểm tra của điều phối viên (`implement-report.md`, ảnh `screens/`).

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/admin/lessons` | đạt | đạt | đạt | theo điều phối viên |
| `/admin/lessons/new` | đạt | đạt | đạt | theo điều phối viên |
| `/admin/lessons/[slug]` | đạt | đạt | đạt | theo điều phối viên |
| `/admin/lessons/[slug]/script` | đạt | đạt | đạt | theo điều phối viên; 375 px đạt sau sửa `whitespace-nowrap`/`field-sizing-content` |
