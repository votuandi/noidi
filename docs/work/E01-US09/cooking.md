---
id: E01-US09
status: implemented
implementer: codex
updated: 2026-11-06
pr: https://github.com/votuandi/noidi/pull/13
---

# Cooking · E01-US09 · Admin: tạo brief và sinh kịch bản

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:** CLI Python có đầu ra JSON (`options`, `brief`, `save`, `check --json`, `approve --json`, `script --effort --run-id`), khóa + lịch sử lượt chạy trong `content/lessons/<slug>/.pipeline/`, import SDK LLM khi cần; module server `src/features/admin/pipeline/`; server action; nút "Tạo bài mới", `/admin/lessons/new`, `/admin/lessons/[slug]` (tab Brief), `/admin/lessons/[slug]/edit`, `/admin/lessons/[slug]/script` (tab Kịch bản); thanh bước; e2e; tài liệu.

**Không làm:** tab Audio/Chú thích/Bài test/Đưa lên (chỉ hiện "Sắp có"); thêm/xóa/đổi thứ tự câu, đổi người nói, sửa `focus`; xóa/đổi slug; hủy lượt chạy; ghi Supabase; migration; cài đặt AI mặc định.

## 2. Chuẩn bị (điều phối viên làm trước)

| Loại | Tên | Giá trị mẫu | Ghi chú |
| --- | --- | --- | --- |
| env | `NOIDI_ADMIN_PIPELINE` | `1` | thêm vào `.env.example` (bước 9); chỉ `1` mới bật |
| npm/pip | — | — | không thêm thư viện |

### Sự thật đã kiểm

- `execFile("uv", ["--directory","pipeline","run","lesson","check","standup-update-a2"], {windowsHide:true, env:{...process.env, PYTHONIOENCODING:"utf-8"}})` từ Node trên Windows chạy được, stdout UTF-8 đúng, dòng kết thúc `\r\n`. Lần đầu uv build lại gói và in ra **stderr** (không phải stdout).
- Mỗi lệnh mất ~5 s; `python -X importtime` cho thấy 4,1 s là import `anthropic`/`openai`/`google.genai` từ `generator.py` (được `cli.py` import ở đầu file). Không import các SDK đó: ~0,7 s. `uv run` chỉ tốn ~0,15 s.
- Test hiện có patch `anthropic.Anthropic`, `openai.OpenAI`, `genai.Client` trên **module SDK** (`pipeline/tests/test_lesson_generator.py:94,218,494`) → import SDK bên trong hàm vẫn qua được các test đó.
- `os.kill(pid, 0)` trên Windows kết thúc tiến trình → không dùng PID để kiểm tra khóa; dùng heartbeat.
- Next 16.4: `refresh()` từ `next/cache` chỉ gọi được trong Server Action (`node_modules/next/dist/docs/01-app/03-api-reference/04-functions/refresh.md`); `redirect()` phải gọi **ngoài** `try` (`.../redirect.md:51`); form báo lỗi dùng `useActionState` (`.../02-guides/forms.md:192`).
- Schema kịch bản: `vocab` 6–10 mục, `keyPoints` 3–5, `lines` ≥ 4 (`pipeline/src/noidi_pipeline/lesson/data/script.schema.json`).
- Mã cảnh báo của `check_script` dùng để tô ô số liệu: `wpm`, `sentence-length`, `duration`, `rare-words`, `speaker-silent`; mọi mã còn lại là lỗi.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `pipeline/src/noidi_pipeline/lesson/providers.py` | tạo | nhà cung cấp + lỗi, không import SDK | 1 |
| `pipeline/src/noidi_pipeline/lesson/generator.py` | sửa | import SDK khi cần, dùng `providers.py` | 1 |
| `pipeline/src/noidi_pipeline/lesson/runs.py` | tạo | khóa, heartbeat, `runs.jsonl` | 2 |
| `pipeline/src/noidi_pipeline/lesson/briefs.py` | tạo | kiểm tra + ghi brief từ JSON | 3 |
| `pipeline/src/noidi_pipeline/lesson/edits.py` | tạo | áp bản sửa kịch bản | 3 |
| `pipeline/src/noidi_pipeline/lesson/cli.py` | sửa | lệnh/cờ mới | 3 |
| `pipeline/tests/test_lesson_runs.py`, `test_lesson_briefs.py`, `test_lesson_edits.py`, `test_lesson_cli.py` | tạo/sửa | pytest | 2–3 |
| `src/features/admin/pipeline/*.ts` (+ `.test.ts`) | tạo | cờ, chạy lệnh, khóa, lịch sử, kiểu | 4 |
| `src/app/admin/lessons/actions.ts` (+ `actions.test.ts`) | tạo | server action | 5 |
| `src/content/admin.ts` | sửa | chữ mới | 6–8 |
| `src/features/admin/components/*.tsx` | tạo/sửa | form, thanh bước, khối kịch bản | 6–8 |
| `src/app/admin/lessons/page.tsx` | sửa | nút Tạo bài mới | 6 |
| `src/app/admin/lessons/new/page.tsx`, `[slug]/edit/page.tsx`, `[slug]/script/page.tsx` | tạo | trang | 6–8 |
| `src/app/admin/lessons/[slug]/page.tsx` | sửa | thành tab Brief | 7 |
| `tests/e2e/e01-us09-brief-script.spec.ts`, `tests/e2e/e01-us08-admin.spec.ts` | tạo/sửa | e2e | 9 |
| `.env.example`, `.gitignore`, `docs/context/architecture.md` | sửa | cờ, `.pipeline/`, kiến trúc | 9 |

## 4. Dữ liệu (file, không DB)

`content/lessons/<slug>/.pipeline/lock.json` và `runs.jsonl` (mỗi dòng một object). Python và TS cùng đọc/ghi đúng hình dạng này (camelCase, thời gian ISO UTC có `Z`):

```ts
type RunLock = { runId: string; kind: "script"; source: "web" | "cli"; provider: string; model: string;
  effort: string; force: boolean; startedAt: string; heartbeatAt: string };
type RunEntry = Omit<RunLock, "heartbeatAt"> & { finishedAt: string; result: "ok" | "failed" | "interrupted";
  errors: number | null; warnings: number | null; inputTokens: number | null; outputTokens: number | null;
  message: string | null; retryable: boolean };
```

Hằng: heartbeat mỗi 10 s; khóa **treo** khi `heartbeatAt` cũ hơn 60 s hoặc không parse được. Thông báo cố định: lượt gián đoạn `"Lượt chạy bị gián đoạn (tiến trình dừng giữa chừng)."`; đang khóa `"Bài đang chạy một lượt khác; chờ xong rồi thử lại."`.

## 5. Hợp đồng CLI (JSON)

Mọi lệnh JSON in **đúng một dòng** JSON (`ensure_ascii=False`) ra stdout; không in chữ khác ra stdout. Lỗi: `{"ok": false, "error": "<tiếng Việt>", "fieldErrors"?: {...}}`. Mã thoát giữ nguyên quy ước hiện có (0 đạt, 1 kiểm tra/duyệt bị chặn, 2 đầu vào sai). Báo cáo: `Report = {errors:int, warnings:int, metrics:{…như check_script}, issues:[{level,code,message,path}]}`; `state ∈ draft|approved|modified`.

| Lệnh | Vào | Ra khi đạt |
| --- | --- | --- |
| `lesson options --json` | — | `{ok, defaultProvider, defaultEffort, efforts:[5 mức], providers:[{name,label,defaultModel,hasKey}], focus:[{id,description}]}` |
| `lesson brief <slug> --input - [--update] [--root]` (luôn JSON) | stdin `BriefInput` | `{ok:true, slug}` |
| `lesson save <slug> --input - [--root]` (luôn JSON) | stdin `{lines:[{id,speaker,text}], vocab:[{term,lineId}], keyPoints:[str]}` | `{ok:true, state, report}` |
| `lesson check <slug> --json [--no-write]` | — | `{ok:true, state, report}` |
| `lesson approve <slug> --by <email> [--accept-warnings <lý do>] --json` | — | `{ok:true, state:"approved", report}`; bị chặn: `{ok:false, error, report}` |
| `lesson script <slug> [--force] [--provider] [--model] [--effort] [--run-id <uuid>]` | — | đầu ra chữ như cũ; kết quả ghi vào `runs.jsonl` |

`BriefInput = {topic, title, situation, cefr, form: "dialogue"|"monologue", speakers:[{name, accent, role?}], focus:[str], wpm?: int, notes?: str}` — CLI gán `id` A/B/C theo thứ tự, bỏ `form` khi ghi.

## 6. UI spec

Chung: trong `AdminPage` (`src/features/admin/components/admin-page.tsx`), khối cách nhau `gap-10` (có sẵn). Ô nhập: `min-h-11 w-full rounded-xl border border-ink/20 bg-white px-4 text-base text-ink`; textarea thêm `py-3`; nhãn `text-sm font-semibold text-ink` cách ô 6 px (`mt-1.5`); ô lỗi `border-bad` + `aria-invalid` + `<p id="<name>-error" class="mt-1.5 flex gap-1.5 text-sm text-bad">` (icon `TriangleAlert size-4`), ô trỏ `aria-describedby`. Nút dùng `Button` (`src/components/ui/button.tsx`; thêm prop `form?`/`name?`/`value?` nếu cần, giữ API cũ); nút phụ tone `outlineInk`, nút chính `blue`, Duyệt `orange`. Nút bấm có phản hồi ngay: `pending` → nút disabled + chữ đổi (vd "Đang lưu…"). Không thêm chuyển động mới ngoài `animate-spin` (tắt bằng `motion-reduce:animate-none`).

### Thanh bước — `LessonSteps` (`src/features/admin/components/lesson-steps.tsx`, server)

Props `{ slug: string; current: "brief" | "script"; scriptState: ScriptState | "missing" | "invalid" }`. `<nav aria-label="Các bước sản xuất"><ol class="flex gap-2 overflow-x-auto pb-1">`. Mục: `inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold`. Hiện tại: `bg-ink text-white` + `aria-current="page"`; link khác: `bg-mist text-ink hover:bg-azure/10`; Kịch bản đã duyệt có `CircleCheck size-4 text-good` + `<span class="sr-only"> (đã duyệt)</span>`. Bốn mục sau là `<span>` (không link): `border border-dashed border-ink/15 text-ink-soft` + `<span class="text-xs font-medium">Sắp có</span>`. Thứ tự và nhãn: `Brief · Kịch bản · Audio · Chú thích · Bài test · Đưa lên`; Brief → `/admin/lessons/<slug>`, Kịch bản → `/admin/lessons/<slug>/script`. 375 px: cuộn ngang; ≥ 768: đủ một hàng.

### Danh sách `/admin/lessons`

Bên phải đoạn mô tả (`flex flex-wrap items-center justify-between gap-4`): cờ bật → `ButtonLink` tone `blue` "Tạo bài mới" (icon `Plus`) tới `/admin/lessons/new`; cờ tắt → `<p class="text-sm text-ink-soft">Chỉ chạy được ở máy local.</p>`.

### Form brief — `BriefForm` (`src/features/admin/components/brief-form.tsx`, client)

```
Slug*            [standup-update-a2      ]  (chế độ sửa: chữ thường, không ô)
Tiêu đề*         [                        ]
Chủ đề (slug)*   [daily-update            ]
Tình huống* (en) [textarea 4 dòng          ]
Trình độ*  ( ) A2 (•) B1 ( ) B2            Dạng bài* (•) Hội thoại ( ) Độc thoại
Số người nói [2 ▾]  (ẩn khi độc thoại)
┌ Người nói 1 ───────────────────────────┐  rounded-2xl bg-mist p-5
│ Tên* [Priya]  Giọng* [en-IN ▾]  Vai trò [Developer] │  sm:grid-cols-3 gap-4
└────────────────────────────────────────┘
Trọng tâm phát âm* (chọn 1–2)  ☐ final-s — <mô tả lang=en> …
Tốc độ (từ/phút) [   ]   Ghi chú [textarea 3 dòng]
[Lưu brief]  [Hủy]
```

Một cột `max-w-2xl flex flex-col gap-6`. CEFR, dạng bài: `fieldset` + radio, mỗi lựa chọn vùng chạm `min-h-11`. Giọng (select): `en-US` "en-US · Mỹ", `en-GB` "en-GB · Anh", `en-AU` "en-AU · Úc", `en-IN` "en-IN · Ấn Độ". Focus: checkbox theo `options.focus` (mô tả `lang="en" text-sm text-ink-soft`). Tên ô form (khóa `fieldErrors` dùng chung): `slug, title, topic, situation, cefr, form, speakers, speakers.N.name, speakers.N.accent, speakers.N.role, focus, wpm, notes` (N từ 0). Mặc định khi tạo: B1, Hội thoại, 2 người. `maxLength`: slug 80, title 120, topic 80, situation 1000, tên 40, vai trò 60, notes 1000; `wpm` `type=number min=90 max=200`. Lỗi không gắn được ô → `StateNotice tone="error"` trên nút. Nút: tạo "Lưu brief" (pending "Đang lưu…"), sửa "Lưu thay đổi"; "Hủy" là link về trang trước (`/admin/lessons` hoặc `/admin/lessons/<slug>`). Sửa thành công → `StateNotice` "Đã lưu brief." Chế độ sửa khi đã có kịch bản: `StateNotice` trên form "Bài đã có kịch bản. Sau khi lưu, sinh lại kịch bản để áp dụng brief mới." Giữ giá trị đã nhập khi có lỗi (state trả `values`).

### Tab Kịch bản — `/admin/lessons/[slug]/script`

Thứ tự khối: Bảng chạy → Báo cáo kiểm tra → Kịch bản (sửa) → Duyệt → Lịch sử.

1. **Bảng chạy** (`ScriptRunPanel`, client). Cờ tắt: `StateNotice` "Chỉ chạy được ở máy local. Đặt NOIDI_ADMIN_PIPELINE=1 trong .env.local rồi khởi động lại npm run dev." Không nhà cung cấp nào có khóa: `StateNotice tone="error"` "Chưa có khóa nhà cung cấp nào. Thêm GEMINI_API_KEY (hoặc khóa khác) vào .env.local." Bình thường: lưới `sm:grid-cols-3 gap-4`: select "Nhà cung cấp" (chỉ `hasKey`, nhãn `label`, chọn sẵn `defaultProvider` nếu có khóa, không thì mục đầu), ô "Model" (đổi nhà cung cấp → điền lại `defaultModel`; `pattern` như bước 4), select "Mức effort" (chọn sẵn `defaultEffort`). Nút: chưa có kịch bản "Sinh kịch bản"; có rồi "Sinh lại kịch bản" → mở `<dialog>` (`showModal`, theo cách `admin-drawer.tsx`): tiêu đề "Sinh lại kịch bản?", nội dung "Kịch bản hiện tại sẽ bị thay.", nút "Hủy" (outlineInk, focus mặc định) và "Sinh lại" (blue, gửi `force=1`). Dialog `rounded-3xl bg-white p-6 max-w-md`, nền `backdrop:bg-ink/40`.
   **Đang chạy** (thay form): `div role="status" class="flex gap-3 rounded-2xl border border-azure/30 bg-mist p-5"`, icon `LoaderCircle size-5 animate-spin motion-reduce:animate-none text-azure`, dòng 1 `font-semibold` "Đang sinh…", dòng 2 `text-sm text-ink-soft` "<label> · <model> · đã chạy <m> phút <ss> giây" (cập nhật mỗi giây, `aria-live="off"` cho phần thời gian), dòng 3 "Bạn có thể rời trang, lượt chạy vẫn tiếp tục." Kèm `RunPoller` (gọi `router.refresh()` mỗi 3000 ms khi mount, dọn interval khi unmount).
   **Lượt mới nhất lỗi/gián đoạn** (không có lượt đang chạy): `StateNotice tone="error"` với `message`; `retryable` hoặc `interrupted` → action là nút "Thử lại" (gửi lại provider/model/effort của lượt đó, `force=1` nếu đã có kịch bản, không hỏi xác nhận).
2. **Báo cáo kiểm tra** (`CheckReport`, server). Tiêu đề "Báo cáo kiểm tra" + `text-sm text-ink-soft` "<n> lỗi · <m> cảnh báo". Lưới `grid grid-cols-2 gap-3 md:grid-cols-5`, ô `rounded-2xl bg-mist p-4`: nhãn `text-sm text-ink-soft`, số `font-display text-2xl font-bold text-ink`. Ô và mã cảnh báo tương ứng: "Số từ" (`word_count`, —), "Câu dài nhất" (`longest_sentence_words` + " từ", `sentence-length`), "Tỷ lệ từ hiếm" (`rare_ratio` % 1 chữ số thập phân, `rare-words`), "Tốc độ dự kiến" (`target_wpm` + " từ/phút", `wpm`), "Thời lượng dự kiến" (`estimated_duration_ms` → giây 1 chữ số + " giây", `duration`). Ô có cảnh báo: thêm `border border-warn/40` + `TriangleAlert size-4 text-warn` cạnh nhãn + `sr-only` " — vượt ngưỡng". Danh sách vấn đề `ul gap-2`: lỗi `CircleX text-bad` + "Lỗi: ", cảnh báo `TriangleAlert text-warn` + "Cảnh báo: ", rồi `message`. Không vấn đề: `CircleCheck text-good` "Đạt kiểm tra." Đang chạy hoặc chưa có kịch bản: không hiện khối này.
3. **Kịch bản** (`ScriptEditor`, client). Cờ tắt hoặc đang chạy: hiện chỉ đọc (lời thoại theo người nói, từ vựng dạng chip, ý chính, trọng tâm — chép cách hiển thị đang có trong `[slug]/page.tsx`). Cờ bật: form; mỗi câu: nhãn "<tên người nói> · <id>" `text-sm font-semibold text-ink-soft`, textarea `lang="en"` 2 dòng, `maxLength 400`. "Từ vựng mục tiêu": mỗi hàng ô từ (`lang="en"`, max 60) + select câu (`s1…`) + nút icon `X` (`aria-label="Xóa từ <term>"`, `size-11`); nút "Thêm từ" (outlineInk, disabled khi 10); xóa disabled khi còn 6. "Ý chính": ô (max 200) + xóa; "Thêm ý" disabled khi 5, xóa disabled khi 3. "Trọng tâm" chỉ đọc. Kịch bản đang `approved`: `p text-sm text-warn` có icon "Lưu thay đổi sẽ đưa kịch bản về Nháp, cần duyệt lại." Nút "Lưu thay đổi" (blue) disabled khi chưa sửa gì; pending "Đang lưu…"; xong `role="status"` "Đã lưu. Kiểm tra đã chạy lại."; lỗi `StateNotice tone="error"`.
4. **Duyệt** (`ApprovePanel`, client). Có `ScriptBadge`. `approved` → "Đã duyệt bởi <by> lúc <thời gian>." (dùng `adminCopy.approvedBy`). Còn lỗi → nút "Duyệt kịch bản" disabled + "Còn <n> lỗi; sửa trước khi duyệt." Còn cảnh báo → textarea bắt buộc "Lý do chấp nhận cảnh báo" (max 300). Cờ tắt → giữ gợi ý lệnh CLI hiện có (`adminCopy.approveCommand`). Đang chạy → ẩn.
5. **Lịch sử lượt chạy** (`RunHistory`, server). Rỗng: "Chưa có lượt chạy nào." `ol` các thẻ `rounded-2xl border border-ink/10 p-4`: dòng 1 icon + nhãn kết quả ("Thành công" `CircleCheck text-good` / "Lỗi" `CircleX text-bad` / "Bị gián đoạn" `TriangleAlert text-warn`) + `time` `formatAdminDate(startedAt)`; dòng 2 `text-sm text-ink-soft` "<label> · <model> · effort <effort>" + (" · từ terminal" khi `source=cli`) + (" · sinh lại" khi `force`) + (" · <errors> lỗi, <warnings> cảnh báo" khi có số); dòng 3 `message` `text-sm text-bad` khi có. Tối đa 10, mới nhất trước.

Responsive: 375 px mọi lưới một cột (trừ số liệu 2 cột); 768 lưới số liệu 5 cột; 1280 nội dung tối đa `max-w-5xl` (layout có sẵn). A11y: mọi nút ≥ 44 px, `lang="en"` cho chữ tiếng Anh, không truyền trạng thái chỉ bằng màu (luôn có icon + chữ).

## 7. Các bước thực hiện

### Bước 1 — Nhà cung cấp nhẹ, SDK import khi cần

- [x] Xong
- **File:** tạo `lesson/providers.py`; sửa `lesson/generator.py`, `lesson/workflow.py` (import), `lesson/cli.py` (import).
- **Tạo ra:** `GenerationError`, `LLM_KEYS`, `EFFORTS`, `ScriptGenerator` (chuyển từ `generator.py`, `generator.py` import lại để `from .generator import GenerationError` cũ vẫn chạy); `PROVIDER_INFO: dict[str, ProviderInfo]` với `ProviderInfo(label, key_env, default_model)` — nhãn `"Claude (Anthropic)"`, `"OpenAI"`, `"Gemini"`; `DEFAULT_PROVIDER`; `resolve_provider(provider: str|None, model: str|None, effort: str|None) -> tuple[str, str, str]` (tên, model, effort) với đúng thứ tự kiểm và thông báo của `generator_from_env` hiện tại (nhà cung cấp sai → thiếu khóa → effort sai); `default_effort() -> str`; `options_payload(catalog: dict) -> dict` (hợp đồng `options`). `generator.py`: `PROVIDERS` ghép factory với `PROVIDER_INFO`; `generator_from_env(provider=None, model=None, effort=None)` dùng `resolve_provider`; `import anthropic/openai/httpx/google.genai` chuyển vào trong hàm/method dùng chúng (kể cả `llm_output_schema` và các `except`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs pipeline` → toàn bộ pytest cũ xanh; thêm test `test_cli_import_is_light`: chạy `subprocess` `sys.executable -c "import sys, noidi_pipeline.lesson.cli; print('anthropic' in sys.modules or 'openai' in sys.modules or 'google.genai' in sys.modules)"` → in `False`.
- **AC:** 1 (tốc độ cho mọi lệnh), 3

### Bước 2 — Khóa và lịch sử (`runs.py`)

- [x] Xong
- **Tạo ra:** `class RunLocked(Exception)`; `read_lock(lesson_dir) -> dict|None`; `lock_is_stale(lock: dict, now: datetime) -> bool`; `active_lock(lesson_dir, now=None) -> dict|None`; `ensure_unlocked(lesson_dir) -> None` (raise `RunLocked` với thông báo đang khóa ở mục 4); `append_run(lesson_dir, entry: dict) -> None` (mở `a`, UTF-8, `\n`, tạo `.pipeline/` nếu thiếu); `class RunRecorder` có `succeed(report: CheckReport, usage: dict)` và `fail(message: str, retryable: bool)`; `@contextmanager script_run(lesson_dir, *, run_id, source, provider, model, effort, force, now=..., heartbeat_s=10.0) -> Iterator[RunRecorder]`.
- **Làm gì:** `run_id` có → khóa phải tồn tại, cùng `runId`, chưa treo; sai → `RunLocked("Không tìm thấy khóa của lượt chạy này.")`, không ghi lịch sử. `run_id` không có → khóa treo: ghi entry `interrupted` từ khóa cũ (`message` cố định, `retryable: true`, `finishedAt` = now) rồi xóa; khóa còn sống → `RunLocked`; tạo khóa bằng `os.open(..., O_CREAT|O_EXCL|O_WRONLY)` với `uuid4()`, `source="cli"`. Thread daemon ghi lại khóa (`write_json_atomic`) với `heartbeatAt` mới mỗi `heartbeat_s`; `OSError` (Windows khóa file khi đang đọc) → bỏ qua lần đó. Ra khỏi context (mọi đường, kể cả exception/`typer.Exit`): dừng thread, ghi **đúng một** entry (chưa gọi `succeed`/`fail` → `failed`, `"Lượt chạy dừng do lỗi không mong đợi."`, `retryable: true`), xóa khóa nếu `runId` còn khớp, rồi để exception đi tiếp.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs pipeline`; `pipeline/tests/test_lesson_runs.py`: tạo khóa lần hai → `RunLocked`; khóa treo (heartbeat 61 s trước) → được thay + 1 dòng `interrupted`; `run_id` khớp → nhận khóa; `run_id` sai → `RunLocked`, không có dòng nào; exception trong context → dòng `failed`, khóa bị xóa; heartbeat (`heartbeat_s=0.05`) làm `heartbeatAt` tăng; dòng lịch sử có đủ khóa của `RunEntry`.
- **AC:** 4

### Bước 3 — Lệnh CLI mới

- [x] Xong
- **File:** tạo `lesson/briefs.py`, `lesson/edits.py`; sửa `lesson/cli.py`.
- **Tạo ra:** `briefs.validate_brief_input(data: object, *, slug: str, content_root: Path, update: bool) -> tuple[dict, dict[str,str]]` (brief để ghi, `fieldErrors`) và `briefs.write_brief(folder: Path, brief: dict) -> None` (`yaml.safe_dump(..., allow_unicode=True, sort_keys=False)`, thứ tự khóa `topic,title,situation,cefr,speakers,focus,wpm,notes`, bỏ khóa rỗng tùy chọn, dòng đầu `# Tạo từ trang quản trị. Không ghi tên công ty, dự án, thông tin nội bộ thật.`; ghi bằng `write_text_atomic`); `edits.apply_edits(script: dict, data: object) -> dict` (raise `ValueError` tiếng Việt).
- **Thông báo `fieldErrors` (chính xác):** slug sai mẫu "Slug chỉ gồm chữ thường, số và dấu gạch nối, tối đa 80 ký tự."; slug `new` "Slug “new” dành cho trang tạo bài; chọn slug khác."; tạo mà đã có `brief.yaml` "Đã có bài với slug này."; title trống/ > 120 "Nhập tiêu đề (tối đa 120 ký tự)."; topic "Chủ đề dạng slug: chữ thường, số và dấu gạch nối."; situation < 10 hoặc > 1000 "Tình huống dài 10–1000 ký tự."; cefr "Chọn A2, B1 hoặc B2."; form sai "Chọn hội thoại hoặc độc thoại."; `speakers` độc thoại ≠ 1 "Độc thoại có đúng 1 người nói."; hội thoại ngoài 2–3 "Hội thoại có 2 hoặc 3 người nói."; `speakers.N.name` "Nhập tên người nói (tối đa 40 ký tự)."; `speakers.N.accent` không khớp `^en-[A-Z]{2}$` "Chọn giọng."; role > 60 "Vai trò tối đa 60 ký tự."; focus "Chọn 1 hoặc 2 trọng tâm trong danh mục."; wpm "Tốc độ từ 90 đến 200 từ/phút."; notes > 1000 "Ghi chú tối đa 1000 ký tự.". Có `fieldErrors` → `{"ok":false,"error":"Brief chưa hợp lệ.","fieldErrors":…}` exit 2. Sau đó vẫn kiểm `Draft7Validator(brief.schema.json)`; lỗi còn lại → error chung, không ghi.
- **`apply_edits`:** `lines` phải cùng số câu, cùng `id` và `speaker` theo thứ tự (sai → "Không được thêm, xóa hay đổi người nói của câu; hãy sinh lại kịch bản."); `text` strip, 1–400 ký tự; `vocab` 6–10 mục, term 1–60 ký tự, `lineId` thuộc các câu; `keyPoints` 3–5, mỗi ý 1–200. Chỉ thay `lines[].text`, `vocab`, `keyPoints`; giữ mọi trường khác. Nếu `content_hash` mới ≠ cũ → `status="draft"`, xóa `approval`; bằng → giữ nguyên.
- **`cli.py`:** helper `_emit(payload: dict, code: int = 0)` in JSON rồi `raise typer.Exit(code)`; `_report_json(report)`. Lệnh `options` (`--json` in hợp đồng; không cờ thì in mỗi nhà cung cấp một dòng "<name>: <có khóa|thiếu khóa> · <defaultModel>"). Lệnh `brief`, `save` đọc stdin bằng `sys.stdin.buffer.read().decode("utf-8")`; JSON hỏng → `{"ok":false,"error":"Dữ liệu gửi lên không phải JSON hợp lệ."}`. `brief --update`, `save`, `approve`, `check` (khi ghi `script.md`) gọi `ensure_unlocked` trước; `RunLocked` → lỗi (JSON khi chế độ JSON, chữ + exit 2 khi không). `save` ghi `script.json` + `script.md` rồi trả báo cáo. `check --no-write` không ghi `script.md`, không cần kiểm khóa. `approve --json`: còn lỗi → `{ok:false,error:"Kịch bản còn lỗi; sửa lỗi trước khi duyệt.",report}` exit 1; còn cảnh báo mà thiếu lý do → `error: "Còn <n> cảnh báo; nhập lý do chấp nhận cảnh báo."` exit 1. `script`: thêm `--effort` và `--run-id`; `make_generator(provider, model, effort)`; trình tự: kiểm slug → `resolve_provider` (bắt lỗi, chưa thoát) → `with script_run(..., source="web" if run_id else "cli")` → nếu resolve lỗi thì `fail(msg, False)` + exit 2 → đọc brief (lỗi: `fail("Brief chưa hợp lệ: " + lỗi đầu, False)`) → đã có kịch bản mà thiếu `--force` (`fail(<thông báo cũ>, False)`) → sinh (`GenerationError` → `fail(str(e), True)`) → ghi → `succeed(report, usage)`. `RunLocked` khi vào context → in lỗi stderr, exit 2. Đầu ra chữ cũ không đổi.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs pipeline`. Ca mới trong `test_lesson_briefs.py`, `test_lesson_edits.py`, `test_lesson_cli.py`: brief hợp lệ (2 người) → `load_brief` đọc được, `id` A/B, không có `form`; từng thông báo `fieldErrors` ở trên (ít nhất slug trùng, `new`, độc thoại 2 người, hội thoại 1 người, focus ngoài danh mục, CEFR sai); `--update` khi chưa có brief → lỗi; `save` đổi chữ một câu trên kịch bản đã duyệt → `state=draft`, rồi `gate_or_exit` thoát mã 3; `save` thêm câu → lỗi, file không đổi; `save` không đổi gì → vẫn `approved`; `check --json --no-write` không tạo `script.md`; `approve --json` khi có cảnh báo, thiếu lý do → exit 1; `options --json` với `GEMINI_API_KEY=AIza-SECRET` → `hasKey` đúng và stdout không chứa `SECRET`; `script --run-id` với generator giả ném `GenerationError("Hết hạn mức Gemini …")` → `script.json` cũ giữ nguyên byte, dòng lịch sử `failed`, `retryable: true`, khóa bị xóa; `script` thành công → dòng `ok` có `errors`, `warnings`, token; `save` khi đang có khóa → lỗi đang khóa.
- **AC:** 1, 3, 5, 6, 7

### Bước 4 — Module server `src/features/admin/pipeline/`

- [x] Xong
- **File:** `types.ts` (kiểu mục 4–5: `RunLock`, `RunEntry`, `Report`, `PipelineOptions`, `BriefInput`, `ScriptEdits`, `PipelineResult<T> = ({ok:true} & T) | {ok:false; error:string; fieldErrors?: Record<string,string>; report?: Report}`); `flag.ts`; `run.ts`; `runs.ts`; mỗi file có `.test.ts`. Không đặt `import "server-only"` trong các file này (vitest không alias gói đó); chúng chỉ được import từ `src/features/admin/data.ts` (đã `server-only`) và `actions.ts` (`"use server"`).
- **Tạo ra:**
  - `flag.ts`: `pipelineEnabled(value = process.env.NOIDI_ADMIN_PIPELINE): boolean` → chỉ `value === "1"`.
  - `run.ts`: `MODEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/`; `EFFORTS = ["low","medium","high","xhigh","max"] as const`; `isCreatableSlug(slug)` = `isValidSlug(slug) && slug !== "new"`; `runPipeline<T>(args: string[], input?: unknown): Promise<PipelineResult<T>>` — `execFile("uv", ["--directory", path.resolve(process.cwd(),"pipeline"), "run", "lesson", ...args], {cwd: process.cwd(), windowsHide: true, timeout: 60_000, maxBuffer: 1_048_576, encoding: "utf8", env: {...process.env, PYTHONIOENCODING:"utf-8", PYTHONUTF8:"1"}})`, ghi `JSON.stringify(input)` vào stdin rồi đóng; parse **dòng không rỗng cuối cùng** của stdout (bỏ `\r`) bất kể mã thoát; `ENOENT` → `{ok:false, error:"Không chạy được pipeline: kiểm tra uv đã cài và có trong PATH."}`; không parse được/timeout → `{ok:false, error:"Pipeline trả kết quả không đọc được. Thử chạy lệnh trong terminal để xem lỗi."}`. Không bao giờ đưa stderr/env vào `error`. `getPipelineOptions(): Promise<PipelineResult<PipelineOptions>>` cache trong module 60 000 ms (chỉ cache kết quả `ok`). `contentRoot()` = `resolveContentRoot(process.env.NOIDI_CONTENT_DIR, process.cwd())` (từ `content-dir.ts`); mọi lệnh truyền `--root <contentRoot()>`.
  - `runs.ts`: `readRunState(root, slug, now = new Date()): Promise<{active: RunLock | null; history: RunEntry[]}>` — khóa treo (≥ 60 000 ms hoặc hỏng) → `active: null` và đẩy một entry `interrupted` dựng tạm lên đầu `history` (không ghi file); `history` mới nhất trước, tối đa 10, bỏ dòng JSON hỏng. `startScriptRun(root, slug, p: {provider, model, effort, force}): Promise<{ok:true} | {ok:false; error:string}>` — `mkdir(.pipeline, {recursive})`; khóa sống → lỗi đang khóa; khóa treo → `appendFile` entry `interrupted` + `unlink`; `open(lock, "wx")` (EEXIST → lỗi đang khóa) ghi `RunLock` `source:"web"`, `runId = randomUUID()`, `startedAt = heartbeatAt = now`; `spawn("uv", [...prefix, "script", slug, "--root", root, "--provider", p.provider, "--model", p.model, "--effort", p.effort, ...(p.force ? ["--force"] : []), "--run-id", runId], {detached: true, stdio: "ignore", windowsHide: true, cwd, env})`; chờ sự kiện `spawn` hoặc `error`; `error` → xóa khóa, ghi entry `failed` (`message` = thông báo thiếu uv, `retryable:false`) và trả lỗi; thành công → `child.unref()`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test types`. Ca: `pipelineEnabled` với `undefined`, `""`, `"0"`, `"true"`, `"yes"`, `" 1"` → false, `"1"` → true; `runPipeline` (mock `node:child_process`): stdout `"warning\r\n{\"ok\":true}\r\n"` → ok; ENOENT → thông báo uv; stdout rác → thông báo không đọc được; tham số là mảng, không có `shell`; `readRunState` trên thư mục tạm: khóa heartbeat 61 s trước → `active null` + `interrupted` đầu; dòng hỏng bị bỏ; 12 dòng → 10, mới nhất trước; `startScriptRun` gọi hai lần song song (mock spawn) → đúng một ok; spawn phát `error` → khóa bị xóa + entry `failed`.
- **AC:** 2, 3, 4

### Bước 5 — Server action `src/app/admin/lessons/actions.ts`

- [x] Xong
- **Dùng:** bước 4; `requireAdmin` (`src/lib/auth/session.ts`); `refresh` (`next/cache`); `redirect` (`next/navigation`).
- **Tạo ra** (`"use server"`, kiểu state export từ `src/features/admin/pipeline/types.ts`): `ActionState = {status:"idle"|"saved"|"error"; error?: string; fieldErrors?: Record<string,string>; values?: Record<string, string|string[]>; report?: Report}`.
  - `saveBrief(prev: ActionState, form: FormData): Promise<ActionState>` — `mode` = `create|update`, ghép `BriefInput` từ tên ô ở mục 6; gọi `brief <slug> --input - [--update] --root …`. Lỗi → trả `fieldErrors` + `values`. Tạo thành công → `redirect(/admin/lessons/<slug>/script)` ngoài `try`; sửa thành công → `refresh()` + `{status:"saved"}`.
  - `startScript(prev, form)` — `provider` phải có trong `getPipelineOptions()` và `hasKey`; `model` khớp `MODEL_PATTERN`; `effort` trong `EFFORTS`; `force = form.get("force") === "1"`; gọi `startScriptRun`; `refresh()`.
  - `saveScript(prev, form)` — ghép `ScriptEdits`: câu từ `line:<id>` theo thứ tự `lineIds` (ô ẩn, lặp), vocab từ `vocabTerm`/`vocabLine` (`getAll`, cùng chỉ số), `keyPoint` (`getAll`); gọi `save`; ok → `refresh()` + `{status:"saved", report}`.
  - `approveScript(prev, form)` — `--by <user.email>`, `--accept-warnings <reason>` khi `reason.trim()` có; ok → `refresh()`.
  - Mỗi action, theo thứ tự: `const user = await requireAdmin(<đường dẫn trang>)` → `pipelineEnabled()` sai → `{status:"error", error:"Chỉ chạy được ở máy local."}` → slug không hợp lệ (`isCreatableSlug` khi tạo, `isValidSlug` các action khác) → `{status:"error", error:"Slug không hợp lệ."}`. Không kiểm xong thì không gọi `runPipeline`/`startScriptRun`.
- **Skill:** `react-best-practices`: `server-auth-actions`, `server-serialization` (không trả đường dẫn tuyệt đối, env).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test types`; `actions.test.ts` (mock `@/lib/auth/session`, `next/cache`, `next/navigation`, module pipeline): không phải admin (`requireAdmin` ném redirect) → không gọi pipeline; cờ tắt → lỗi, không gọi; slug `../x`, `new` (tạo) → lỗi; model `--root=x`, `a b` → lỗi; provider không có khóa → lỗi; `approveScript` truyền `--by` = email phiên; `saveBrief` create ok → `redirect` được gọi với `/admin/lessons/<slug>/script`.
- **AC:** 2, 3, 6, 7

### Bước 6 — Tạo bài mới + form brief

- [x] Xong
- **File:** sửa `src/content/admin.ts` (nhóm mới `pipeline`, `briefForm`, `steps`, `scriptTab` chứa mọi chuỗi ở mục 6; sửa `emptyProduction` thành "Chưa có bài nào đang sản xuất. Bấm Tạo bài mới hoặc dùng lệnh "); sửa `src/app/admin/lessons/page.tsx`; tạo `src/features/admin/components/brief-form.tsx`; tạo `src/app/admin/lessons/new/page.tsx` (metadata title "Tạo bài mới · Quản trị · NóiĐi"; breadcrumb Quản trị › Bài học › Tạo bài mới; cờ tắt → `StateNotice` "Chỉ chạy được ở máy local." và không có form; `getPipelineOptions` lỗi → `StateNotice tone="error"` với `error`).
- **Dùng:** `saveBrief`, `getPipelineOptions` (focus); `requireAdmin` trong trang qua một hàm DAL mới `getPipelineContext(path)` trong `src/features/admin/data.ts`: `requireAdmin(path)` rồi trả `{enabled, options}` (options chỉ khi enabled).
- **Props:** `BriefForm({ mode: "create" | "update"; slug?: string; initial?: BriefInput; focusOptions: {id:string; description:string}[]; hasScript?: boolean })`; `useActionState(saveBrief, {status:"idle"})`.
- **Skill:** `react-best-practices`: `rerender-derived-state` (số người nói suy từ dạng bài), `composition-patterns`: `patterns-explicit-variants` (không thêm cờ boolean ngoài `mode`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test`.
- **AC:** 6, 2

### Bước 7 — Thanh bước, tab Brief, trang sửa brief

- [x] Xong
- **File:** tạo `lesson-steps.tsx`, `brief-view.tsx` (chuyển hàm `Brief` từ `[slug]/page.tsx`), `lesson-header.tsx` (server: nhận `slug`, `current`, `children`; gọi `getProductionLesson`, `notFound()` khi `not-found`, dựng `AdminPage` với breadcrumb Quản trị › Bài học › <tiêu đề>, dòng meta hiện có và `LessonSteps`); sửa `[slug]/page.tsx`: chỉ còn brief + `ButtonLink` tone `outlineInk` "Sửa brief" (icon `PencilLine`, chỉ khi cờ bật) tới `/admin/lessons/<slug>/edit`; tạo `[slug]/edit/page.tsx` (`BriefForm mode="update"`, slug khóa, `initial` từ `brief`; brief đọc lỗi → `StateNotice tone="error"` `briefError`; cờ tắt → `StateNotice` "Chỉ chạy được ở máy local.").
- **Code hiện tại liên quan:** `src/app/admin/lessons/[slug]/page.tsx` — `LessonDetail` dựng `AdminPage` + các `LessonSection`; phần Kịch bản/Từ vựng/Ý chính/Trọng tâm/Approval chuyển sang bước 8.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test`.
- **AC:** 2 (khung các bước), 6

### Bước 8 — Tab Kịch bản

- [x] Xong
- **File:** tạo `src/app/admin/lessons/[slug]/script/page.tsx`; component `script-run-panel.tsx`, `run-poller.tsx`, `check-report.tsx`, `script-editor.tsx`, `approve-panel.tsx`, `run-history.tsx` trong `src/features/admin/components/`.
- **Dùng:** `getPipelineContext`; DAL mới `getScriptTab(slug)` trong `data.ts`: `requireAdmin` rồi `Promise.all` [`readLesson`, `readRunState`]; khi có kịch bản đọc được và không có `active` → `runPipeline(["check", slug, "--json", "--no-write", "--root", root])` lấy `{state, report}`. Trả cho client chỉ dữ liệu hiển thị (không đường dẫn tuyệt đối).
- **Skill:** `react-best-practices`: `async-parallel`, `server-serialization`, `rerender-functional-setstate` (thêm/xóa hàng từ vựng); `composition-patterns`: `architecture-avoid-boolean-props`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test`.
- **AC:** 3, 4, 5, 7

### Bước 9 — E2E, cấu hình, tài liệu

- [x] Xong
- **File:** `.env.example` thêm sau `NOIDI_CONTENT_DIR`: `# Bật nút chạy pipeline trong /admin (chỉ máy local). Chỉ giá trị 1 mới bật; thiếu → ẩn.` + `NOIDI_ADMIN_PIPELINE=`; `.gitignore` thêm `content/lessons/*/.pipeline/`; `docs/context/architecture.md` mục Hiện trạng: admin gọi CLI qua `src/features/admin/pipeline/`, lệnh JSON, khóa/lịch sử `.pipeline/`, cờ `NOIDI_ADMIN_PIPELINE`; mục Bí mật và môi trường thêm cờ.
- **E2E** `tests/e2e/e01-us09-brief-script.spec.ts` (theo kiểu `e01-us08-admin.spec.ts`: `loginWithCode`, `runAdminRole`): (a) `test.skip(process.env.NOIDI_ADMIN_PIPELINE === "1")` — cờ tắt: `/admin/lessons` không có link "Tạo bài mới", có "Chỉ chạy được ở máy local."; `/admin/lessons/standup-update-a2/script` không có nút "Sinh kịch bản". (b) `test.skip(process.env.NOIDI_ADMIN_PIPELINE !== "1")` — slug `e2e-us09-<Date.now()>`: gửi form với slug `standup-update-a2` → thấy "Đã có bài với slug này." cạnh ô Slug; sửa slug, gửi → URL `/admin/lessons/<slug>/script`, thấy "Chưa có kịch bản"; test chép `pipeline/tests/fixtures/lesson/brief-b1-dialogue.yaml` → `brief.yaml` và `script-b1-dialogue.json` (đổi `id` = slug) → `script.json` vào thư mục bài; tải lại; sửa chữ câu đầu, "Lưu thay đổi" → "Đã lưu. Kiểm tra đã chạy lại."; duyệt (điền lý do nếu có ô) → "Đã duyệt bởi"; sửa lần nữa + lưu → huy hiệu "Nháp"; mở `/edit`, đổi tiêu đề, lưu → "Đã lưu brief."; `finally` xóa thư mục bài (`rm -r`, chỉ thư mục `e2e-us09-*`).
- **Sửa** `tests/e2e/e01-us08-admin.spec.ts`: chỗ kiểm `Good morning everyone.` chuyển sang `/admin/lessons/standup-update-a2/script`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types` (e2e do điều phối viên chạy).
- **AC:** 1–7

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca |
| --- | --- | --- | --- |
| AC1 file giống CLI | pytest + tay | `test_lesson_briefs.py`, `test_lesson_cli.py` | brief từ form `load_brief` đọc được; đầu ra chữ cũ giữ nguyên (test cũ xanh); tay: `npm run lesson -- check <slug>` khớp báo cáo trên trang |
| AC2 cờ / cổng đóng mặc định | unit + e2e | `flag.test.ts`, `actions.test.ts`, e2e (a) | các giá trị sai → đóng; action từ chối khi tắt |
| AC3 không lộ khóa | pytest + unit | `test_lesson_cli.py`, `actions.test.ts` | `SECRET` không có trong stdout `options`; provider thiếu khóa bị từ chối |
| AC4 một lượt/bài, lịch sử | pytest + unit | `test_lesson_runs.py`, `runs.test.ts` | khóa đôi, khóa treo, entry đủ trường, 10 mới nhất |
| AC5 lỗi LLM, không mất dữ liệu | pytest | `test_lesson_cli.py` | `GenerationError` → `script.json` giữ byte, entry `failed` `retryable` |
| AC6 kiểm form | pytest + e2e | `test_lesson_briefs.py`, e2e (b) | từng `fieldErrors`; lỗi hiện cạnh ô |
| AC7 cổng duyệt | pytest + e2e | `test_lesson_edits.py`, e2e (b) | sửa sau duyệt → `draft` → `gate_or_exit` mã 3 |
| Review: gọi thẳng action (không admin, slug/model độc) | unit | `actions.test.ts` | không gọi spawn |
| Review: thiếu biến → cổng đóng | unit | `flag.test.ts` | |
| Review: payload/khóa/đường dẫn xuống client | pytest + review | `test_lesson_cli.py` | lỗi khóa sai không chứa khóa (test cũ) ; DAL không trả `root` |
| Review: tiến trình chết | pytest + unit | `test_lesson_runs.py`, `runs.test.ts` | heartbeat cũ → gián đoạn |
| Review: hai lượt song song, lưu khi đang sinh | unit + pytest | `runs.test.ts`, `test_lesson_cli.py` | `wx` song song; `save` khi khóa |
| Review: uv thiếu / stdout rác | unit | `run.test.ts` | ENOENT, dòng thừa |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs            # trong sandbox
```

Ngoài sandbox (điều phối viên): `npm run e2e -- e01-us09 e01-us08` với cờ tắt, rồi với `NOIDI_ADMIN_PIPELINE=1`; đo `uv --directory pipeline run lesson options --json` (chạy nóng) **≤ 1,5 s**; chạy thật một bài bằng Gemini `gemini-3.5-flash` từ form đến duyệt, ghi thời gian (mục tiêu < 10 phút không tính thời gian đọc) và so `npm run lesson -- check <slug>` với trang.

## 10. Không được làm

- Không thêm thư viện npm/pip; không đổi `brief.schema.json`, `script.schema.json`, `approval.py` (cổng duyệt), prompt.
- Không dùng `shell: true`, không ghép chuỗi lệnh; không đưa env/stderr/đường dẫn tuyệt đối xuống client.
- Không dùng `os.kill`/PID để kiểm tiến trình.
- Không ghi `brief.yaml`/`script.json` bằng TypeScript (chỉ qua CLI); TS chỉ ghi `.pipeline/lock.json` và dòng `runs.jsonl` theo bước 4.
- Không đụng `supabase/`, landing, phía người học.

## 11. Câu hỏi còn mở

(không có)

## Ghi chú cho reviewer

- Ruling: Tạo `ButtonLink` trong nhóm component admin, dùng lại `buttonBase`/`buttonTones` — repo chưa có file `ButtonLink` mà cooking nhắc tới — có thêm một wrapper nội bộ để duy trì.
- Ruling: DAL bổ sung dữ liệu brief từ YAML, chuẩn hóa role tùy chọn thành chuỗi rỗng ở view và giữ wpm/notes cho form sửa — reader hiện có yêu cầu role và bỏ wpm/notes, trong khi schema cho phép role thiếu — có thêm một lớp chiếu dữ liệu chỉ đọc cần duy trì (kể cả role tùy chọn trong script).

- Chưa xác minh được: E2E cần Supabase/Docker; gọi Gemini thật và đo thời gian sinh cần mạng. Không chạy các kiểm tra này trong sandbox.
