---
id: E01-US09
status: approved
updated: 2026-11-06
---

# Plan · E01-US09 · Admin: tạo brief và sinh kịch bản

## 1. Hiểu story

Người sản xuất nội dung (bạn) làm trọn bước brief → kịch bản đã duyệt ngay trong `/admin/lessons`, không cần nhớ lệnh CLI. Web không tự viết logic pipeline: mọi thao tác ghi file đều gọi CLI Python `lesson …` (thêm vài lệnh/cờ có đầu ra JSON), nên file sinh ra giống hệt khi chạy CLI và CLI vẫn dùng song song được. Trang bài có thanh bước Brief · Kịch bản · Audio · Chú thích · Bài test · Đưa lên — đây là khung cho mọi story sản xuất sau (mỗi bước một trang con, có nút chạy, trạng thái, lịch sử). Kết quả: tạo bài mới bằng form, sinh kịch bản bằng Gemini, đọc báo cáo kiểm tra, sửa, duyệt; `lesson check <slug>` trong terminal ra cùng kết quả.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `pipeline/src/noidi_pipeline/lesson/cli.py` | `new` (chép brief mẫu), `script` (`--force --provider --model`), `check`, `approve` (`--by --accept-warnings`); in chữ cho người | Thêm cờ `--json`, `--effort`, `--run-id`, lệnh `providers`, `brief`, `save`; thêm khóa + lịch sử lượt chạy |
| `pipeline/.../lesson/generator.py` | `PROVIDERS` (key_env, default_model), `generator_from_env`, `GenerationError` thông báo tiếng Việt cho 401/429/503/sai schema | Nguồn danh sách nhà cung cấp; `effort` hiện chỉ đọc env |
| `pipeline/.../lesson/brief.py` | `load_brief` + `brief.schema.json`, danh mục `focus.yaml`; dạng bài suy từ số người nói | Kiểm tra brief từ form dùng lại logic này |
| `pipeline/.../lesson/approval.py` | `content_hash`, `approval_state`, `gate_or_exit` | Cổng duyệt giữ nguyên |
| `pipeline/.../lesson/workflow.py` | `generate_script`, `write_*_atomic`, `render_markdown` | Không đổi hành vi |
| `src/app/admin/lessons/page.tsx`, `[slug]/page.tsx` | Danh sách + trang chi tiết chỉ đọc (E01-US08), gợi ý lệnh CLI | Thêm nút "Tạo bài mới"; trang bài thành layout có thanh bước + trang con |
| `src/features/admin/content-dir.ts`, `script-state.ts`, `data.ts` | Đọc `brief.yaml`/`script.json`, trạng thái nháp/duyệt/sửa sau duyệt (hash khớp Python), DAL `requireAdmin` | Dùng lại để hiển thị; thêm đọc khóa + lịch sử |
| `src/content/admin.ts` | Chữ giao diện admin | Thêm chữ mới |
| `src/lib/auth/session.ts` | `requireAdmin` | Mọi server action mới gọi đầu hàm |
| `.env.example` | Biến pipeline LLM | Thêm cờ bật pipeline |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Chọn story | E01-US09 | Bạn |
| 2 | Lịch sử lượt chạy + khóa một lượt/bài lưu ở đâu | File trong thư mục bài `content/lessons/<slug>/.pipeline/` (gitignore): `lock.json` + `runs.jsonl`. CLI tự ghi, nên chạy từ terminal cũng bị khóa và hiện trong lịch sử. Không có migration | Bạn |
| 3 | Sửa brief sau khi tạo | Có, cùng form ở tab Brief, khóa slug; đã có kịch bản thì nhắc "Sinh lại kịch bản để áp dụng brief mới" | Bạn |
| 4 | Sửa kịch bản tới đâu | Sửa chữ từng câu (không thêm/xóa/đổi người nói, giữ id câu); từ vựng và ý chính sửa/thêm/xóa. Đổi cấu trúc → sinh lại | Bạn |
| 5 | Duyệt khi còn cảnh báo | Còn cảnh báo → bắt buộc nhập "Lý do chấp nhận cảnh báo" (= `--accept-warnings`); còn lỗi → khóa nút. Người duyệt = email admin đăng nhập | Bạn |
| 6 | Web gọi pipeline thế nào | `uv --directory pipeline run lesson <lệnh> … --root <thư mục tuyệt đối> --json` bằng `child_process` với mảng tham số (không qua shell). Dữ liệu form đi qua stdin dạng JSON. Lệnh nhanh (providers, brief, save, check, approve) chạy đồng bộ, đọc JSON stdout. Lệnh `script` chạy tách rời (detached, `unref`) để Next restart không giết lượt chạy | Suy ra từ AC 1 + rủi ro roadmap |
| 7 | Tên cờ bật pipeline | `NOIDI_ADMIN_PIPELINE` — chỉ giá trị `1` mới bật; thiếu/khác → đóng. Cờ kiểm ở server (ẩn nút **và** server action từ chối), không chỉ ẩn nút | Suy ra từ AC 2 |
| 8 | Nhà cung cấp, model, effort | Lệnh `lesson providers --json` trả tên + model mặc định + có khóa hay không (không trả giá trị khóa); web chỉ hiện nhà cung cấp có khóa. Model: ô chữ điền sẵn model mặc định, nhận `[A-Za-z0-9._:-]`, tối đa 100 ký tự. Effort: `low`/`medium`/`high`/`xhigh`/`max`, mặc định theo `NOIDI_LLM_EFFORT` hoặc `medium`; thêm cờ `lesson script --effort` | Suy ra từ AC 3 + code `generator.py` |
| 9 | Khóa treo khi tiến trình chết | Lượt chạy ghi `heartbeatAt` vào `lock.json` mỗi 10 giây; khóa có heartbeat cũ hơn 60 giây coi là treo, được thay và ghi lượt cũ là "bị gián đoạn". Không dùng `os.kill(pid, 0)` vì trên Windows lệnh này kết thúc tiến trình | Suy ra (Windows) |
| 10 | Trạng thái "Đang sinh…" hiện ngay | Web tạo `lock.json` nguyên tử (`wx`) với `runId` **trước** khi spawn, truyền `--run-id`; CLI nhận khóa có đúng `runId` thay vì tạo mới. CLI chạy từ terminal tự tạo khóa | Suy ra |
| 11 | Lệnh ghi khác khi đang sinh | `brief`, `save`, `approve` từ chối khi bài đang có khóa ("Bài đang chạy một lượt khác"); `check` chỉ đọc kịch bản và ghi `script.md` nên cũng phải chờ | Suy ra từ AC 4 |
| 12 | Sửa sau duyệt | Lệnh `save` ghi nội dung mới; nếu nội dung đổi so với bản đã duyệt → `status: draft`, bỏ `approval`. Sửa tay file từ terminal vẫn ra "Đã sửa sau duyệt" như cũ | Suy ra từ story ("về draft") |
| 13 | Tab đặt ở đâu | Route con: `/admin/lessons/[slug]` = tab Brief, `/admin/lessons/[slug]/script` = tab Kịch bản; layout `[slug]/layout.tsx` vẽ thanh bước. Bốn bước sau hiện xám, chữ "Sắp có", không phải link. Story sau thêm `audio/page.tsx`… | Suy ra từ kiến trúc ("mỗi tính năng một trang con") |
| 14 | Cập nhật trạng thái khi đang chạy | Component client gọi `router.refresh()` mỗi 3 giây khi tab đang ở trạng thái chạy; dừng khi xong hoặc khi rời trang | Suy ra |
| 15 | Slug `new` | Bị chặn ở form và lệnh `brief` (trùng route `/admin/lessons/new`) | Suy ra |
| 16 | Lịch sử ghi những gì | Mỗi lượt `script`: `runId`, nguồn (`web`/`cli`), nhà cung cấp, model, effort, có `--force`, thời điểm bắt đầu/kết thúc, kết quả (`ok`/`failed`/`interrupted`), số lỗi/cảnh báo, token, thông báo lỗi. Hiện 10 lượt mới nhất trong tab Kịch bản | Suy ra từ AC 4 |

## 4. Phạm vi

**Trong phạm vi:**

- Pipeline: cờ `--json` cho `new`/`script`/`check`/`approve`; lệnh mới `providers`, `brief` (tạo/cập nhật brief từ JSON), `save` (lưu sửa kịch bản); `script --effort --run-id`; khóa + heartbeat + `runs.jsonl`; pytest cho mọi phần mới. Đầu ra chữ hiện có của CLI giữ nguyên khi không có `--json`.
- Web: nút "Tạo bài mới" ở `/admin/lessons`; trang `/admin/lessons/new` (form brief); layout trang bài với thanh bước; tab Brief (xem + sửa); tab Kịch bản (chọn nhà cung cấp/model/effort, sinh, sinh lại có xác nhận, trạng thái chạy, lỗi + Thử lại, kịch bản theo người nói, báo cáo kiểm tra có màu, sửa + lưu, duyệt, lịch sử).
- Cờ `NOIDI_ADMIN_PIPELINE` trong `.env.example`; `.gitignore` thêm `content/lessons/*/.pipeline/`.
- Cập nhật `docs/context/architecture.md`.

**Ngoài phạm vi:**

- Giao diện các bước Audio, Chú thích, Bài test, Đưa lên (story E01-US02, -US03, -US04, -US05).
- Lưu cấu hình AI mặc định trên giao diện (E04-US06 `/admin/settings/ai`).
- Thêm/xóa/đổi thứ tự câu, đổi người nói, sửa trọng tâm phát âm (`focus.lineIds`) trên giao diện.
- Xóa bài, đổi slug.
- Chạy pipeline ở bản deploy; hủy lượt chạy đang chạy.
- Ghi dữ liệu vào Supabase (bài đang sản xuất chỉ ở file local).

**Anti-goal:** web có một bản logic kiểm tra/ghi file riêng, nên `lesson check <slug>` trong terminal ra kết quả khác giao diện, hoặc một lần sinh lỗi làm mất brief/kịch bản đang có.

## 5. Giải pháp

Mở rộng CLI Python thành "API máy đọc được": mỗi lệnh ghi file có cờ `--json` in đúng một object JSON ra stdout (`{ok, …}` hoặc `{ok:false, error, fieldErrors?, retryable?}`), thông báo đã là tiếng Việt từ `GenerationError`/kiểm tra brief. Phía Next.js có một module server-only (`src/features/admin/pipeline/`) gọi `uv` bằng `execFile`/`spawn` với mảng tham số, đọc JSON, và các server action (`requireAdmin` + kiểm cờ đầu hàm) cho tạo brief, sửa brief, sinh, lưu, duyệt. Trạng thái chạy và lịch sử đọc thẳng từ `.pipeline/lock.json` + `runs.jsonl` cạnh `brief.yaml`, nên rời trang quay lại vẫn thấy, và CLI chạy từ terminal cũng hiện.

Lượt sinh chạy tách rời: web tạo khóa nguyên tử rồi spawn `lesson script … --run-id <id> --json` detached; CLI nhận khóa, ghi heartbeat, khi xong ghi một dòng vào `runs.jsonl` và xóa khóa. Kịch bản chỉ được ghi đè khi sinh thành công (đã có sẵn trong `cli.script`), nên lỗi LLM không làm mất bản cũ.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Web tự ghi `brief.yaml`/`script.json` bằng TypeScript | Hai bản logic kiểm tra → lệch với CLI (trái AC 1, anti-goal) |
| Bảng Supabase `pipeline_run` | Bạn chọn file: không migration, CLI terminal cũng thấy và bị khóa; cập nhật DB sau request cần khóa secret |
| Chờ lượt sinh trong server action (không tách rời) | Chặn request vài phút, Next restart giết lượt chạy, trạng thái không còn khi rời trang |
| Kiểm tiến trình sống bằng PID | `os.kill(pid, 0)` trên Windows giết tiến trình; heartbeat chạy được mọi hệ điều hành |
| Tab bằng `?tab=` | Story sau cần trang riêng cho từng bước; route con hợp với "mỗi tính năng một trang con" |

## 6. Thiết kế mức khái niệm

- **Dữ liệu (file, không DB):**
  - `content/lessons/<slug>/.pipeline/lock.json`: `{runId, kind:"script", source, provider, model, effort, force, startedAt, heartbeatAt}`.
  - `content/lessons/<slug>/.pipeline/runs.jsonl`: mỗi dòng một lượt đã kết thúc (trường ở quyết định 16).
  - `brief.yaml`, `script.json`, `script.md`: định dạng giữ nguyên như CLI hiện tại.
- **CLI (pipeline):**
  - `lesson providers --json` → `[{name, defaultModel, hasKey}]`, `defaultProvider`, `defaultEffort`, `efforts`.
  - `lesson brief <slug> --input - [--update] --json`: đọc brief JSON từ stdin, kiểm tra (schema, slug, `new` bị chặn, trùng slug khi tạo, CEFR, số người nói khớp dạng bài, mã người nói trùng, danh mục focus), trả `fieldErrors` theo tên ô bằng tiếng Việt; ghi `brief.yaml`.
  - `lesson script … --effort <mức> --run-id <id> --json`.
  - `lesson save <slug> --input - --json`: nhận `lines` (chỉ đổi `text`, id và người nói phải khớp bản cũ), `vocab`, `keyPoints`; giữ các trường khác; kiểm schema; đổi nội dung thì về `draft`; chạy kiểm tra, ghi `script.md`, trả báo cáo.
  - `lesson check|approve … --json` trả báo cáo (`metrics`, `issues[{level, code, message}]`) và trạng thái.
- **Server (Next.js):** module `src/features/admin/pipeline/` (server-only): `pipelineEnabled()`, chạy lệnh, tạo khóa, đọc khóa/lịch sử. Server action trong `src/app/admin/lessons/…/actions.ts`: `createBrief`, `updateBrief`, `startScript`, `saveScript`, `approveScript`. Mỗi action: `requireAdmin` → kiểm cờ → kiểm slug → gọi CLI → `revalidatePath`/`refresh`.
- **UI:**
  - `/admin/lessons`: nút **Tạo bài mới** (ẩn khi cờ đóng, thay bằng ghi chú "Chỉ chạy được ở máy local").
  - `/admin/lessons/new`: form brief — slug, tiêu đề, chủ đề, tình huống, CEFR, dạng bài (hội thoại/độc thoại), người nói (1 khi độc thoại, 2–3 khi hội thoại; mỗi người: tên, giọng, vai trò), trọng tâm phát âm (1–2 từ danh mục), tốc độ và ghi chú tùy chọn. Lỗi hiện cạnh ô. Lưu xong → `/admin/lessons/<slug>/script`.
  - Layout trang bài: tiêu đề + thanh bước 6 mục; mục hiện tại đậm; Kịch bản có dấu trạng thái; 4 mục sau xám "Sắp có".
  - Tab Brief: xem brief; nút **Sửa brief** mở cùng form (slug khóa).
  - Tab Kịch bản, các trạng thái: chưa có kịch bản · đang sinh ("Đang sinh…", nhà cung cấp, model, thời gian đã chạy) · lỗi (thông báo tiếng Việt + **Thử lại** cùng tham số) · có kịch bản (lời thoại theo người nói, từ vựng, ý chính, báo cáo kiểm tra: số từ, câu dài nhất, tỷ lệ từ hiếm, tốc độ + thời lượng dự kiến; cảnh báo màu `warn`, lỗi màu `bad`) · đang sửa · đã duyệt. Nút **Sinh lại** mở hộp xác nhận "Kịch bản hiện tại sẽ bị thay". Nút **Duyệt kịch bản**; còn cảnh báo → ô lý do bắt buộc. Lịch sử 10 lượt.
  - Cờ đóng: mọi trang vẫn xem được, các nút chạy/lưu ẩn, có ghi chú "Chỉ chạy được ở máy local".
- **Dịch vụ ngoài, biến môi trường:** Gemini (`GEMINI_API_KEY` bạn đã có, gói free) qua pipeline; biến mới `NOIDI_ADMIN_PIPELINE=1` (thêm vào `.env.example`, bạn tự bật trong `.env.local`). Cần `uv` trên PATH của tiến trình `npm run dev`.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Dùng đúng code pipeline; file giống CLI; CLI vẫn dùng song song | Mọi thao tác ghi gọi CLI `lesson …`; đầu ra chữ cũ không đổi | pytest: đầu ra không `--json` giữ nguyên (test hiện có xanh); pytest `brief`/`save` ghi file mà `load_brief`/`check` đọc được; unit TS: tham số lệnh dựng đúng mảng; tay: `lesson check <slug>` khớp báo cáo trên trang |
| Nút chạy chỉ khi có cờ; thiếu cờ → ẩn + ghi chú; mặc định đóng | `pipelineEnabled()` chỉ `=== "1"`; action từ chối khi đóng | unit: `undefined`, `""`, `"0"`, `"true"` → đóng, `"1"` → mở; unit action: cờ đóng → lỗi, không spawn; e2e: không cờ → không có nút, có ghi chú |
| Danh sách nhà cung cấp từ cấu hình pipeline, chỉ tên có khóa, không gửi khóa | `lesson providers --json` không có trường giá trị khóa; web lọc `hasKey` | pytest: đầu ra không chứa chuỗi khóa giả; unit TS: lọc `hasKey`; review: không prop nào chứa khóa |
| Một lượt/bài, chạy nền, lưu nhà cung cấp/model/thời điểm/kết quả/lỗi, hiện lịch sử | Khóa `wx` + heartbeat; spawn detached; `runs.jsonl` | pytest: khóa có sẵn → lệnh thứ hai từ chối; khóa treo → thay và ghi `interrupted`; ghi dòng lịch sử khi ok và khi lỗi; unit TS: tạo khóa lần hai thất bại, đọc lịch sử bỏ dòng hỏng |
| Lỗi LLM → tiếng Việt + Thử lại; brief/kịch bản cũ không mất | Lỗi lấy từ `GenerationError` ghi vào `runs.jsonl`; `script.json` chỉ ghi khi thành công | pytest với generator giả ném lỗi: `script.json` cũ nguyên vẹn, dòng lịch sử `failed` có thông báo; e2e/tay: Thử lại gửi cùng tham số |
| Form brief kiểm tra trước khi lưu, lỗi cạnh ô | Lệnh `brief` trả `fieldErrors`; form gắn vào từng ô (`aria-describedby`) | pytest: slug trùng, `new`, CEFR sai, độc thoại 2 người, hội thoại 1 người, focus ngoài danh mục; e2e: lỗi hiện cạnh ô |
| Cổng duyệt như CLI | Duyệt qua `lesson approve`; `save` đổi nội dung → `draft`; bước sau xám | pytest: sau `save` đổi chữ, `gate_or_exit` thoát mã 3; e2e/tay: duyệt → huy hiệu "Đã duyệt", sửa → "Nháp" |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client gọi thẳng server action (bằng phiên của mình) khi cờ tắt, khi không phải admin, hoặc với slug `../x` / model `--root=…` | Từ chối trước khi spawn; slug theo regex, model theo regex, tham số đi bằng mảng (không shell), không giá trị nào bắt đầu bằng `-` lọt vào vị trí tham số | unit cho từng action: không admin → redirect, cờ tắt → lỗi, slug/model xấu → lỗi, `spawn` không được gọi |
| Thiếu `NOIDI_ADMIN_PIPELINE` (hoặc `true`, `yes`) | Cổng đóng: nút ẩn, action từ chối | unit `pipelineEnabled` |
| Dữ liệu tự gắn vào payload gửi LLM / xuống trình duyệt | Chỉ brief đi vào prompt (như CLI); tiến trình con thừa hưởng env nhưng không in env; đầu ra `providers` và lỗi không chứa khóa; prop gửi client không chứa đường dẫn tuyệt đối máy hay env | pytest: lỗi khóa sai không chứa giá trị khóa; review prop client |
| Tiến trình sinh chết giữa chừng (tắt `npm run dev`, mất mạng, máy ngủ) | Khóa hết heartbeat sau 60 giây → trang hiện "Lượt chạy bị gián đoạn" + Thử lại; không kẹt "Đang sinh…" mãi | pytest khóa treo; unit TS đọc khóa có heartbeat cũ → `interrupted` |
| Hai tab bấm "Sinh" cùng lúc, hoặc bấm Lưu/Duyệt khi đang sinh | Chỉ một lượt chạy; lượt kia nhận "Bài đang chạy một lượt khác"; không ghi đè xen nhau | unit TS tạo khóa `wx` song song; pytest `save`/`approve` khi có khóa |
| `uv` không có trên PATH / pipeline in rác ra stdout trên Windows (cp1252, cảnh báo uv) | Thông báo tiếng Việt "Không chạy được pipeline: kiểm tra uv", không vỡ trang; JSON đọc ở dòng cuối stdout | unit TS: stdout có dòng thừa + JSON cuối; ENOENT → thông báo |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Spawn `uv` từ Next trên Windows lỗi (PATH, console bật lên, mã hóa) | `windowsHide`, mảng tham số, `PYTHONIOENCODING=utf-8`; test tay trên Windows ở pha 3; CLI luôn là đường dự phòng |
| Mỗi lệnh `uv run` mất 1–2 giây làm trang chậm | `providers` gọi khi vào tab Kịch bản, cache trong tiến trình 60 giây; các lệnh khác chỉ khi bấm nút |
| Gemini gói free trả 429/503 | Đã có retry trong adapter + nút Thử lại; lịch sử ghi lỗi |
| Story 5 điểm nhưng nhiều phần (CLI + 3 màn hình) | Chia bước rõ; tái dùng component E01-US08; không làm phần ngoài phạm vi |
| Lệnh `save` chặn sửa id/người nói nhưng client gửi dữ liệu tùy ý | CLI kiểm: số câu, id, người nói phải trùng bản đang có |

## 10. Chia bước lớn

1. Pipeline: khóa + heartbeat + `runs.jsonl`; `--json`, `--effort`, `--run-id`; lệnh `providers`, `brief`, `save`; pytest.
2. Web server: module `features/admin/pipeline` (cờ, chạy lệnh, khóa, lịch sử) + server action + unit test.
3. UI: nút Tạo bài mới, `/admin/lessons/new`, layout thanh bước, tab Brief (xem/sửa).
4. UI: tab Kịch bản (chạy, trạng thái, báo cáo, sửa, duyệt, lịch sử, xác nhận sinh lại).
5. E2E Playwright (form, cờ, lưu/duyệt với kịch bản mẫu, không gọi LLM) + chạy thật một lần với Gemini, đo thời gian < 10 phút.
6. Cập nhật `.env.example`, `.gitignore`, `docs/context/architecture.md`.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính (phía người học không đổi)
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có hay chưa
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (3–5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
