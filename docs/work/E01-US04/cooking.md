---
id: E01-US04
status: implemented
implementer: codex
updated: 2026-11-12
pr: https://github.com/votuandi/noidi/pull/24
---

# Cooking · E01-US04 · Sinh bài test và đưa bài lên (tab Bài test)

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec, kể cả ví dụ kiểm thử không khớp luật, ngưỡng, chi tiết thuật toán → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API ngoài spec này, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Mọi trường hợp khác: Ruling và làm tiếp tới hết bước 10. Không commit.

## 1. Phạm vi

**Làm:** luật kiểm tra + sinh bài test bằng LLM (`tests.json`), CLI `tests`, `tests-check`, `tests-save`, `tests-report`, `package`, `publish --draft`; migration `published_version` + `lesson_content.media` + hàm `ingest_lesson_draft`; người học đọc phiên bản đã xuất bản và audio theo phiên bản; tab admin **Bài test** và **Đưa lên**; trang bài trên hệ thống xuất bản được phiên bản mới của bài đang xuất bản.

**Không làm:** bài test phía người học / "Làm thử" (E04); thứ tự câu shadowing (chỉ bật/tắt, giữ thứ tự bài); lượt LLM kiểm nghĩa; đổi `lesson.schema.json`; xóa phiên bản/media cũ; kho S3.

## 2. Chuẩn bị

Không gói npm/pip mới, không biến môi trường mới. Dùng sẵn: `NOIDI_ADMIN_PIPELINE`, `NOIDI_LLM_FAKE`, `NOIDI_TTS_FAKE`, `DATABASE_URL`, `STORAGE_DIR`.

### Đã chuẩn bị (điều phối viên, không sửa)

| Đường dẫn | Nội dung |
| --- | --- |
| `db/migrations/20261112120000_lesson_published_version.sql` | Đúng mục 4: cột `published_version`, `lesson_content.media`, `ingest_lesson_draft` (không grant `noidi_app`), `publish_lesson`/`save_lesson_content` mới. Trường payload thiếu khi publish → giữ giá trị cột đang có (`coalesce`) |
| `db/tests/11_lesson_ingest.test.sql` | pgTAP (a)–(h), 28 ca, đạt cùng 11 file cũ (`npm run db:reset && npm run db:test`) |
| `src/lib/db/types.ts` | Đã sinh lại (`published_version`, `media`) |

Bước 1 đã xong. Bước 2: code đã viết, `src/app/api/vocab/route.test.ts` đã cập nhật (điều phối viên) — kiểm lại rồi đánh [x], làm tiếp bước 3. **Được sửa test hiện có** (`*.test.ts`, pytest) khi assertion so nguyên văn SQL/đối số đổi đúng theo spec này; không được nới assertion về hành vi. Sai thì báo Chặn, không sửa các file trên.

### Sự thật đã kiểm

- `system(fn)` (`src/lib/db/pool.ts:99`) chạy `fn` trong **một transaction** owner; `withUser` cũng là transaction.
- `putObject(bucket, path, data, { overwrite })` ở `src/lib/storage/objects.ts:52`; `MAX_OBJECT_BYTES.lessons` = 50 MB; `isValidObjectPath` ở dòng 25. Script Node dùng `putLocalObject(bucket, path, data)` trong `db/scripts/lib.mjs:132` (luôn ghi đè).
- `save_lesson_review(id, version, items, source, license)` ghi `lesson.source/license` → hai cột này do form kiểm duyệt quản lý; publish **không** chép chúng từ payload.
- Nhiều test pgTAP/e2e (`db/tests/01,06,07,09`, `tests/e2e/e03-us03-captions.spec.ts`, `db/scripts/seed-sql.mjs`) chèn `lesson` status `published` và `lesson_content` **không** có cột mới → cột mới phải cho phép null và hiểu null theo hành vi cũ (xem mục 4). Không sửa các test/seed đó.
- `transcript.json`: `{lines: [{id, speaker, text, startMs, endMs, words: [{t, s, e}]}], durationMs, wpm, createdAt, …}` (`pipeline/.../audio.py:45-72`). `annotations.json` segments: `{id, vi, words: [{ipa, weak?, linkNext?, …}]}`, vocab: `{term, ipa, vi, segmentId, startMs, endMs}`; gate `annotate_gate_or_exit(folder)` (`annotations.py:237`, exit 3) trả annotations đã duyệt. `transcript_hash(transcript)` ở `annotations.py:20`.
- `normalize(token)` ở `phonetics.py:20`; từ yếu ở `data/weak_forms.yaml` (khóa = từ).
- Fixture `pipeline/tests/fixtures/lesson/script-b1-dialogue.json` có câu 20–21 từ → không dùng cho chép chính tả; tạo fixture mới (bước 3).
- `validateLesson()` từ `@noidi/lesson-schema` (Ajv); Python: `noidi_pipeline.schema.validate_lesson(data) -> list[LessonError(path, message)]`.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `db/migrations/20261112120000_lesson_published_version.sql` | tạo | cột mới, hàm ingest, sửa publish/save | 1 |
| `db/tests/11_lesson_ingest.test.sql` | tạo | pgTAP | 1 |
| `src/lib/db/types.ts` | sinh lại | `npm run db:types` (điều phối viên) | 1 |
| `src/features/player/data.ts`, `src/features/library/data.ts`, `src/app/api/progress/route.ts`, `src/app/api/vocab/route.ts` | sửa | phiên bản xuất bản + audio theo phiên bản | 2 |
| `src/features/admin/data.ts` (`getPreviewLesson`, `getSystemLesson`) | sửa | media theo phiên bản, `published_version` | 2 |
| `pipeline/src/noidi_pipeline/lesson/tests_rules.py` | tạo | luật | 3 |
| `pipeline/src/noidi_pipeline/lesson/tests_workflow.py` | tạo | sinh, trạng thái, sửa | 4 |
| `pipeline/src/noidi_pipeline/lesson/prompts/tests.md`, `data/tests.schema.json` | tạo | prompt + schema đầu ra LLM | 4 |
| `pipeline/src/noidi_pipeline/lesson/generator.py` (`FakeLLMGenerator`) | sửa | fake cho bài test | 4 |
| `pipeline/src/noidi_pipeline/lesson/runs.py` | sửa | `kind="tests"`, `succeed_tests` | 4 |
| `pipeline/src/noidi_pipeline/lesson/package.py` | tạo | dựng `lesson.json` | 5 |
| `pipeline/src/noidi_pipeline/lesson/cli.py` | sửa | lệnh mới | 4, 5 |
| `db/scripts/lesson-publish.mjs` | tạo | CLI ghi kho + DB | 5 |
| `pipeline/tests/test_lesson_tests_rules.py`, `test_lesson_tests_workflow.py`, `test_lesson_package.py`, `fixtures/lesson/script-b1-tests.json` | tạo | pytest | 3–5 |
| `src/features/admin/pipeline/types.ts`, `runs.ts` | sửa | `TestsLock`, `startTestsRun` | 6 |
| `src/features/admin/tests-state.ts` (+ `.test.ts`) | tạo | kiểu + parser kết quả `tests-check` | 6 |
| `src/features/admin/publish.ts` (+ `.test.ts`) | tạo | `uploadLessonDraft` | 8 |
| `src/app/admin/lessons/actions.ts` | sửa | `startTests`, `saveTests`, `uploadDraft` | 6, 8 |
| `src/app/admin/lessons/[slug]/tests/page.tsx`, `[slug]/publish/page.tsx` | tạo | hai tab | 7, 8 |
| `src/features/admin/components/tests-run-panel.tsx`, `tests-editor.tsx`, `rule-badge.tsx`, `publish-panel.tsx` | tạo | UI | 7, 8 |
| `src/features/admin/components/lesson-steps.tsx`, `lesson-header.tsx`, `status-actions.tsx`, `src/app/admin/lessons/system/[slug]/page.tsx` | sửa | bật tab, xuất bản phiên bản mới | 7, 9 |
| `src/content/admin.ts` | sửa | chuỗi | 7–9 |
| `tests/e2e/e01-us04-tests-publish.spec.ts` | tạo | e2e | 10 |
| `docs/context/architecture.md` | sửa | ghi kiến trúc mới | 10 |

## 4. Dữ liệu

Migration `db/migrations/20261112120000_lesson_published_version.sql` (điều phối viên duyệt kỹ — đụng phân quyền):

```sql
alter table public.lesson add column published_version integer
  check (published_version is null or (published_version >= 1 and published_version <= version));
comment on column public.lesson.published_version is
  'Phiên bản người học thấy (E01-US04). null = bằng version (dòng cũ/chưa từng có bản nháp mới). version = phiên bản mới nhất admin làm việc.';
update public.lesson set published_version = version where status in ('published', 'archived');

alter table public.lesson_content add column media jsonb check (media is null or jsonb_typeof(media -> 'audio') = 'string');
comment on column public.lesson_content.media is 'Đường dẫn media trong kho của phiên bản này; null = dùng lesson.media (dòng cũ).';
update public.lesson_content c set media = l.media from public.lesson l where l.id = c.lesson_id;
```

Quy ước dùng ở mọi nơi: **phiên bản người học** = `coalesce(published_version, version)`; **media của phiên bản** = `coalesce(lesson_content.media, lesson.media)`.

Hàm `public.ingest_lesson_draft(p_payload jsonb, p_media jsonb, p_version integer, p_actor_id uuid, p_actor_email text) returns integer` — `language plpgsql security definer set search_path = ''`; `revoke execute … from public`; **không** grant cho `noidi_app` (chỉ owner qua `system()`/script). Hành vi:

1. `p_payload ->> 'id'` khớp regex slug của bảng, `jsonb_typeof(p_payload -> 'segments') = 'array'`, `jsonb_typeof(p_media -> 'audio') = 'string'` và `p_media ->> 'audio' = (p_payload ->> 'id') || '/v' || p_version || '/' || (p_payload #>> '{media,audio}')`; sai → `raise exception 'invalid_payload' using errcode = 'P0001'`.
2. `select … from public.lesson where slug = … for update`. Không có: `p_version` phải = 1 (khác → `stale_version`), insert `lesson` (title, topic, cefr, accent, duration_ms ← `durationMs`, wpm, media ← `p_media`, source, license, status `draft`, version 1, situation ← `p_payload ->> 'situation'` nullable).
3. Có: `p_version` phải = `version + 1` (khác → `stale_version`). Nếu `status = 'published'`: `published_version := coalesce(published_version, version)`, chỉ cập nhật `version` (giữ metadata/media đang hiển thị). Nếu `draft`/`archived`: cập nhật `version`, metadata (title, topic, cefr, accent, duration_ms, wpm, situation, media), status `draft`; nếu trước là `archived` → insert `lesson_status_event` (`from_status 'archived'`, `to_status 'draft'`, actor = tham số).
4. Insert `lesson_content (lesson_id, version, payload, media)`. Trả `p_version`.

Sửa `public.publish_lesson(p_lesson_id, p_version)` bằng `create or replace` (giữ chữ ký, giữ mọi kiểm tra hiện có ở `baseline.sql:589-620`), thay hai chỗ:
- Chuyển trạng thái hợp lệ (kiểm `stale_version` cũ giữ nguyên, nên `p_version = version`): `status in ('draft','archived')` **hoặc** `status = 'published' and published_version is not null and version > published_version`. Ngoài ra → `invalid_transition`.
- Khi đạt: `update lesson set status = 'published', published_version = p_version, title/topic/cefr/accent/duration_ms/wpm/situation ← payload của p_version, media ← coalesce(content.media, lesson.media)`; event `from_status` = trạng thái cũ (có thể `published`).

Sửa `public.save_lesson_content` (`20261108120000_lesson_content_edit.sql`, `create or replace`, giữ kiểm tra): bản mới chép `media` từ dòng `lesson_content` của phiên bản cũ (`coalesce(c.media, lesson.media)`); nếu `status = 'published' and coalesce(published_version, version) = version` thì đặt `published_version = version + 1` (giữ hành vi cũ: sửa phụ đề bài đang xuất bản có hiệu lực ngay); ngược lại chỉ tăng `version`.

`archive_lesson` giữ nguyên. Sau migration: `npm run db:reset && npm run db:types` (điều phối viên).

## 5. API / hợp đồng

CLI (tất cả nhận `--root`; lệnh `--json` in **một dòng JSON cuối** `{"ok": …}` như `annotate-save`):

| Lệnh | Vào | Ra / mã thoát |
| --- | --- | --- |
| `lesson tests <slug> [--part mcq\|gaps\|dictation\|summary\|shadow] [--provider --model --effort] [--overwrite-manual] [--run-id]` | gate chú thích đã duyệt | ghi `tests.json`; in `Lỗi: n · Cảnh báo: m`; 2 khi lỗi sinh; 3 khi gate |
| `lesson tests-check <slug> --json` | — | `{ok:true, state:"missing"\|"invalid"\|"stale"\|"ok", tests: TestsFile\|null, issues: Issue[]}` |
| `lesson tests-save <slug> --input - --json` | `TestsEdits` qua stdin | `{ok:true, issues}`; lỗi dữ liệu `{ok:false,error}` mã 2 |
| `lesson tests-report [--json]` | quét mọi bài trong root | `{ok:true, lessons:n, firstPass:k, rate:k/n\|null}` |
| `lesson package <slug> [--json] [--no-write]` | — | `{ok:true, lesson: Lesson}` (+ ghi `.pipeline/package/lesson.json` trừ `--no-write`); `{ok:false, error, issues:[{message}]}` mã 1 |
| `lesson publish <slug> --draft` | — | package rồi chạy `node --env-file-if-exists=.env.local db/scripts/lesson-publish.mjs <lesson.json> <audio.m4a>` ở gốc repo; in kết quả, thoát cùng mã. Thiếu `--draft` → `Chỉ hỗ trợ --draft; xuất bản trong trang quản trị.` mã 2 |

Kiểu (TS ở `src/features/admin/tests-state.ts`, Python dùng cùng khóa):

```ts
export type TestsPart = "mcq" | "gaps" | "dictation" | "summary" | "shadow";
export type Issue = { code: string; severity: "error" | "warning"; part: TestsPart; itemId: string | null; message: string };
export type TestsFile = {
  transcriptSha256: string;
  generator: { provider: string; model: string; effort: string; createdAt: string; inputTokens: number; outputTokens: number };
  mcq: { id: string; kind: "main-idea" | "detail" | "inference"; question: string; options: string[]; answer: number; segmentId: string; evidence: string }[];
  gaps: { id: string; segmentId: string; wordStart: number; wordCount: number; answers: string[]; kind: "final-s" | "final-ed" | "weak-form" | "linking" | "number" | "proper-noun" }[];
  dictation: { id: string; segmentId: string }[];
  summary: { prompt: string; lang: "vi" | "en"; keyPoints: { text: string; weight: number; segmentIds: string[] }[]; sample: string };
  shadow: string[];                       // id câu, theo thứ tự bài
  manual: Record<TestsPart, boolean>;
  firstPass: boolean | null;              // chỉ đặt ở lần sinh đầu tiên của bài
};
export type TestsEdits = Pick<TestsFile, "mcq" | "gaps" | "dictation" | "summary" | "shadow">;
```

Server actions (`src/app/admin/lessons/actions.ts`, mẫu `startAnnotate`): `startTests(prev, form)` (slug, provider, model, effort, part "" | TestsPart, overwrite), `saveTests(prev, form)` (slug, `payload` = JSON `TestsEdits`), `uploadDraft(prev, form)` (slug) → `ActionState & { version?: number }`. Tất cả: `requireAdmin` đầu hàm, `gate(slug)` (cờ pipeline + slug), trả lỗi tiếng Việt, `refresh()` khi thành công.

## 6. UI spec

Chung: trang con của `LessonHeader` (mẫu `captions/page.tsx`), nền trắng, khối cách `gap-8`, thẻ `rounded-2xl border border-ink/10 p-5`, tiêu đề khối `font-display text-2xl font-bold text-ink`, chú thích `text-sm text-ink-soft`, ô nhập dùng lớp `input` của `captions-run-panel.tsx`, nút `Button` (`src/components/ui/button.tsx`). Không chuyển động mới (chỉ hiệu ứng có sẵn của `Button`). Màu chỉ `good`/`bad`/`ink`/`ink-soft`/`mist`/`azure`/`sun`; trạng thái luôn có icon + chữ.

### `RuleBadge` — `src/features/admin/components/rule-badge.tsx` (server-safe, không `"use client"`)

Props `{ issues: Issue[] }`. Không có issue → `CircleCheck` `text-good` + "Đạt"; có error → `CircleAlert` `text-bad` + "`n` lỗi"; chỉ warning → `TriangleAlert` `text-ink-soft` + "`n` cảnh báo". Lớp: `inline-flex min-h-7 items-center gap-1 rounded-full bg-mist px-2.5 text-xs font-semibold text-ink`, icon `size-4`. Dưới mỗi mục, danh sách `<ul class="mt-2 flex flex-col gap-1 text-sm">` mỗi issue một dòng: error `text-bad`, warning `text-ink-soft`, có icon như trên.

### Tab Bài test — `/admin/lessons/[slug]/tests`

```
┌ LessonSteps … [Bài test]* [Đưa lên] ┐
│ (notice: chạy/khóa/tắt pipeline)    │
│ TestsRunPanel: NCC | Model | Effort │
│ [Sinh bài test]                     │
│ Tổng: ⓧ 2 lỗi · △ 1 cảnh báo        │
│ ┌ Trắc nghiệm (3–5 câu) ⓧ [Sinh lại]┐│
│ │ q1 · Ý chính  ✓Đạt         [Xóa]  ││
│ │ Câu hỏi [.............]          ││
│ │ ( ) A [....] (•) B [....] …      ││
│ │ Câu bằng chứng [s3 ▾] Trích […]   ││
│ └───────────────────────────────────┘│
│ Điền từ · Chép chính tả · Đề tóm tắt │
│ Câu shadowing (6 / 5–8)             │
│ [Lưu thay đổi]                       │
└─────────────────────────────────────┘
```

- Thứ tự notice (giống Chú thích): đang chạy `kind==="tests"` → `RunningScript` + `RunPoller`; lượt khác đang chạy → "Đang có lượt chạy khác của bài này. Trang sẽ tự cập nhật." + `RunPoller`; `!enabled` → `adminCopy.pipeline.localHint`; chú thích chưa duyệt → "Duyệt chú thích trước khi sinh bài test." + `ButtonLink tone="mist"` "Mở tab Chú thích"; lỗi options → notice lỗi.
- `TestsRunPanel` (client, sao `CaptionsRunPanel`): nút "Sinh bài test" (chưa có) / "Sinh lại toàn bộ"; pending "Đang sinh…"; khi đã có, checkbox "Ghi đè cả phần đã sửa tay (`n` phần)" chỉ hiện khi có phần `manual`; dialog xác nhận tiêu đề "Sinh lại bài test?", nội dung giữ: "Phần đã sửa tay được giữ nguyên.", ghi đè: "Mọi phần sẽ được thay bằng bản mới.", nút "Hủy" / "Sinh lại". Retry như `RetryRun`.
- state `stale` → notice "Audio hoặc phụ đề đã đổi sau khi sinh bài test. Sinh lại bài test."; `invalid` → notice lỗi "Không đọc được tests.json. Sinh lại bài test."; `missing` → "Chưa có bài test.".
- Dòng tổng (`role="status"`): "Đạt mọi luật — sẵn sàng đưa lên." + `ButtonLink tone="mist"` "Mở tab Đưa lên" khi 0 lỗi; ngược lại "`n` lỗi · `m` cảnh báo. Sửa hết lỗi để đóng gói."
- `TestsEditor` (client, `<form>` gọi `saveTests`, giữ state cục bộ `TestsEdits`, gửi `payload` hidden = JSON): mỗi phần là `<section aria-labelledby>`, đầu phần: h2 + `RuleBadge` (issue của phần có `itemId===null`) + nút `tone="outlineInk"` "Sinh lại phần này" (form riêng gọi `startTests` với `part`; ẩn khi `!editable`).
  - **Trắc nghiệm (3–5 câu)**: thẻ mỗi câu; tiêu đề "`q1` · Ý chính|Chi tiết|Suy luận" + `RuleBadge`; select "Loại câu hỏi"; textarea "Câu hỏi" (`maxLength 300`); 4 dòng: radio `name="answer-q1"` aria-label "Đáp án đúng: phương án A…D" + input "Phương án A…D" (`maxLength 200`); select "Câu bằng chứng" (option `s3 — <60 ký tự đầu câu>`); input "Trích dẫn bằng chứng" (`maxLength 300`); nút "Xóa câu" (`tone="outlineInk"`).
  - **Điền từ (6–10 chỗ trống)**: thẻ mỗi chỗ: câu chứa chỗ trống `lang="en"`, từ trong khoảng `bg-sun/60 rounded-md px-1` (chỉ đọc); select "Loại chỗ trống" (Âm cuối -s · Âm cuối -ed · Từ đọc yếu · Nối âm · Số · Tên riêng); input "Đáp án chấp nhận (cách nhau bằng dấu phẩy)" (tách, trim, bỏ rỗng, tối đa 10, mỗi đáp án ≤ 60 ký tự); "Xóa chỗ trống".
  - **Chép chính tả (3–5 câu)**: mỗi mục: select "Câu chép chính tả" + số từ "`n` từ"; "Xóa câu".
  - **Đề tóm tắt**: textarea "Đề bài (tiếng Việt)" (`maxLength 500`); dòng chỉ đọc "Người học viết bằng: Tiếng Anh" / "Tiếng Việt"; 3–5 dòng ý chính: input "Ý chính `i`" (`maxLength 200`), select "Trọng số" 1–3, input "Câu liên quan (ví dụ s2, s5)"; textarea "Bài mẫu" `lang` theo `lang`, đếm "`n` từ (cần 40–60)".
  - **Câu shadowing trọng tâm (5–8 câu)**: danh sách mọi câu, mỗi câu checkbox `size-5 accent-azure` trong `label min-h-11`, chữ "`s3` <text>" `lang="en"`; đếm "Đã chọn `n` câu (cần 5–8)".
  - Thanh cuối: `Button tone="blue" type="submit"` "Lưu thay đổi" / "Đang lưu…"; thành công "Đã lưu." (`role="status"`); lỗi `StateNotice tone="error"`. `editable=false` (pipeline tắt/đang chạy/stale) → mọi ô `disabled`, không có nút lưu/xóa/sinh lại.
- Responsive: 375 px một cột, nút rộng tự nhiên, 4 phương án xếp dọc; ≥ 768 px phương án lưới `sm:grid-cols-2`, ý chính `sm:grid-cols-[1fr_auto_12rem]`; 1280 px nội dung trong `AdminPage` sẵn có. Vùng chạm ≥ 44 px (`min-h-11`).
- A11y: mọi input có `<label>`; nhóm radio trong `fieldset` + `legend` "Phương án"; thứ tự tab theo DOM.

### Tab Đưa lên — `/admin/lessons/[slug]/publish`

```
│ Kiểm tra trước khi đưa lên          │
│ ✓ Chú thích đã duyệt                │
│ ⓧ Bài test đạt mọi luật  (Mở tab)   │
│ ✓ Gói bài đạt JSON Schema           │
│ Trên hệ thống: v2 · Đã xuất bản     │
│ [Đưa lên bản nháp]                  │
│ ✓ Đã đưa lên phiên bản v3. [Mở trên hệ thống] │
```

- Ba dòng kiểm (`<ul>`, mỗi dòng `flex min-h-11 items-center gap-2`, icon `CircleCheck text-good` / `CircleAlert text-bad`): "Chú thích đã duyệt", "Bài test đạt mọi luật" (lỗi kèm `ButtonLink tone="mist"` "Mở tab Bài test"), "Gói bài đạt JSON Schema"; dưới dòng lỗi gói: tối đa 10 `issues[].message` `text-sm text-bad`.
- Dòng hệ thống: chưa có → "Trên hệ thống: chưa có bài này."; có → "Trên hệ thống: v`version` · <nhãn trạng thái `adminCopy.statuses`>"; published và `version > publishedVersion` → thêm "Người học đang dùng v`p`. Phiên bản mới chờ kiểm duyệt."; published → ghi chú "Bài đang xuất bản: người học vẫn dùng phiên bản hiện tại cho tới khi bạn xuất bản phiên bản mới."
- Nút `Button tone="blue"` "Đưa lên bản nháp" / "Đang đưa lên…"; `disabled` khi còn dòng kiểm lỗi hoặc `!enabled` (khi `!enabled` hiện `localHint`). Thành công: `StateNotice` "Đã đưa lên phiên bản v`n`. Kiểm duyệt và xuất bản ở trang bài trên hệ thống." + `ButtonLink tone="mist"` "Mở trên hệ thống" → `/admin/lessons/system/<slug>`. Lỗi: `StateNotice tone="error"` với thông điệp từ bảng lỗi bước 8.

### `LessonSteps`

"Bài test" và "Đưa lên" thành `Link` như các bước khác (`/tests`, `/publish`), bỏ nhãn "Sắp có"; `current` thêm `"tests" | "publish"`. Không thêm dấu ✓ cho hai bước này.

## 7. Các bước thực hiện

### Bước 1 — Migration + pgTAP

- [x] Xong (điều phối viên, xem Đã chuẩn bị)
- **File:** migration mục 4; `db/tests/11_lesson_ingest.test.sql` (mẫu `09_lesson_content_edit.test.sql`).
- **pgTAP tối thiểu:** (a) `noidi_app` không execute được `ingest_lesson_draft` (`throws_ok … '42501'`); (b) ingest bài mới → `status draft`, `version 1`, `published_version null`, `lesson_content.media` đúng; (c) ingest sai `p_version` → `stale_version`; media không khớp `<slug>/v<N>/` → `invalid_payload`; (d) bài published v1 (published_version 1) ingest v2 → `status published`, `version 2`, `published_version 1`, `lesson.title`/`media` giữ của v1; (e) admin `publish_lesson(id, 2)` sau khi `save_lesson_review` đủ ô → `published_version 2`, `media` = media v2, title từ payload v2, event `published → published`; (f) bài published không có bản chờ → `publish_lesson` `invalid_transition`; (g) `save_lesson_content` trên bài published không có bản chờ → `published_version = version` mới; trên bài có bản chờ → `published_version` giữ nguyên; bản mới có `media` của bản cũ; (h) ingest bài archived → `draft` + một event `archived → draft`.
- **Kiểm tra xong bước:** chưa xác minh được trong sandbox (cần Docker) — ghi vào báo cáo; điều phối viên chạy `npm run db:reset && npm run db:types && npm run db:test`.
- **AC:** đưa lại tạo phiên bản mới, không ghi đè.

### Bước 2 — Người học đọc phiên bản xuất bản; media theo phiên bản

- [x] Xong
- `src/features/player/data.ts:13-25`: chọn `coalesce(published_version, version) as version`; phiên bản ghim dùng khi `content_version <= version xuất bản` (lớn hơn → bỏ ghim, dùng bản xuất bản); truy vấn nội dung lấy thêm `coalesce(c.media, l.media)` (join `lesson l`); `audioUrl` từ media đó thay cho `lesson.media`.
- `src/app/api/progress/route.ts:28-33`, `src/app/api/vocab/route.ts:26-28`: lấy thêm `coalesce(published_version, version) as published`; `body.version > published` → xử lý như phiên bản không tồn tại (cùng mã lỗi hiện có của nhánh `content` null).
- `src/features/library/data.ts`: không đổi truy vấn (metadata cột `lesson` đã là của bản xuất bản); thêm comment một dòng nêu lý do.
- `src/features/admin/data.ts`: `getPreviewLesson` nhánh DB dùng `coalesce(content.media, lesson.media)` của `lesson.version`; `getSystemLesson` trả thêm `publishedVersion: number | null` (null khi `published_version` null và status `draft`; còn lại `coalesce`).
- **Skill:** `react-best-practices`: `server-parallel-fetching` (giữ `Promise.all` hiện có).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types test` → đạt (test `*.db.test.ts` hiện có chạy ở bước 9 của điều phối viên).
- **AC:** không ghi đè phiên bản người học đang dùng (anti-goal).

### Bước 3 — Luật kiểm tra (`tests_rules.py`)

- [x] Xong
- **Tạo ra:** `check_tests(tests: dict, transcript: dict, annotations: dict, cefr: str, focus: list[str]) -> list[dict]` trả `Issue` (mục 5), thông điệp tiếng Việt, thứ tự theo phần rồi theo mục. Chuẩn hóa chữ: `normalize` từng token, nối bằng dấu cách. "Số từ" của câu = `len(line["words"])`.
- **Lỗi (`error`):**
  - `mcq-count` 3–5; `mcq-kinds`: đúng 1 `main-idea`, 2–3 `detail`, `inference` đúng 1 khi `cefr != "A2"` và 0 khi A2; `mcq-segment` id không có; `mcq-evidence`: `evidence` chuẩn hóa ≥ 3 từ và là chuỗi con của câu `segmentId` chuẩn hóa; `mcq-options`: hai phương án trùng sau chuẩn hóa hoặc Jaccard tập token ≥ 0.8, với token = `normalize` rồi bỏ một `s` cuối khi token dài > 3 ("pages" → "page"); `mcq-empty` câu hỏi/phương án rỗng.
  - `gap-count` 6–10; `gap-segment`; `gap-range` `wordStart + wordCount > len(words)`; `gap-answer`: `answers` rỗng, có đáp án rỗng, hoặc `normalize(answers[0])` ≠ các từ transcript của khoảng; `gap-overlap` hai khoảng chồng nhau trong một câu; `gap-kind`: `final-s` từ cuối khoảng kết thúc bằng `s` và dài > 2; `final-ed` kết thúc `ed` hoặc `d`; `weak-form` có từ trong `weak_forms.yaml` hoặc chú thích `weak: true`; `linking` có từ (trừ từ cuối khoảng) chú thích `linkNext: true`; `number` có từ toàn chữ số hoặc thuộc tập số đếm/thứ tự tiếng Anh 0–20, chục, `hundred`, `thousand`, `first`–`tenth`; `proper-noun` có từ viết hoa chữ đầu mà không phải từ đầu câu, hoặc trùng tên người nói.
  - `dictation-count` 3–5; `dictation-segment`; `dictation-duplicate`; `dictation-length` < 8 hoặc > 20 từ.
  - `summary-keypoints` 3–5; `summary-weight` ngoài 1–3; `summary-segments` ý chính không có id câu hợp lệ; `summary-coverage`: chia danh sách câu thành 3 đoạn bằng nhau theo chỉ số (`i * 3 // n`), hợp các `segmentIds` phải chạm cả 3 đoạn; `summary-sample` bài mẫu ngoài 40–60 từ (đếm bằng `split()`); `summary-lang` khác `"vi"` cho A2 / `"en"` cho B1, B2; `summary-empty` đề hoặc ý chính rỗng.
  - `shadow-count` 5–8; `shadow-segment` id không có hoặc trùng.
- **Cảnh báo (`warning`):** `gap-kind-mix` < 3 loại khác nhau; `dictation-length-long` 16–20 từ; `dictation-focus` / `shadow-focus` câu không chứa điểm trọng tâm kiểm được (`final-s` → từ kết thúc `s`; `final-ed` → `ed`; `linking-cv` → có `linkNext`; `weak-forms` → có `weak`; điểm khác không kiểm, coi như đạt).
- **Fixture:** `pipeline/tests/fixtures/lesson/script-b1-tests.json` — chép `script-b1-dialogue.json`, `id` `tests-b1-dialogue`, 8 câu mỗi câu 9–14 từ, có từ đuôi -s, -ed, một số ("three"), một tên riêng giữa câu ("Priya") và cụm phụ âm + nguyên âm; vẫn đạt `check` của kịch bản (chạy `lesson check` trong test).
- **Test** `pipeline/tests/test_lesson_tests_rules.py`: một bộ `tests` hợp lệ dựng tay trên transcript giả → `[]`; mỗi mã lỗi ở trên có một ca sai (tham số hóa) → đúng `code` + `severity`; A2 không có inference đạt, B1 thiếu inference lỗi; Jaccard 0.8 bắt "the new page" / "the new pages".
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs pipeline` → đạt.
- **AC:** luật mục 5; chỗ trống ưu tiên loại khó nghe; nhiễu không trùng nghĩa; bằng chứng.

### Bước 4 — Sinh bài test + CLI `tests`, `tests-check`, `tests-save`, `tests-report`

- [x] Xong
- **Dùng:** `check_tests` (bước 3); `pipeline_run`, `make_generator`, `annotate_gate_or_exit`, `transcript_hash`, `write_json_atomic`, `_emit`, `_json_folder`, `_unlocked` (mẫu `annotate`/`annotate-save` ở `cli.py:461-555`).
- **`data/tests.schema.json`** (đầu ra LLM, draft-07, `additionalProperties: false` mọi cấp): `mcq[]{kind, question, options[4], answer 0–3, segmentId, evidence}`, `gaps[]{segmentId, phrase, answers[1..10], kind}`, `dictation[]{segmentId}`, `summary{prompt, keyPoints[3..5]{text, weight 1–3, segmentIds[1..]}, sample}`, `shadow[segmentId]` (5–8). Sinh một phần: schema con `{type: object, required: [part], properties: {part: full.properties[part]}, additionalProperties: false}`.
- **`prompts/tests.md`** (tiếng Anh, như `annotate.md`): mục tiêu đo nghe, bảng luật mục 5 Kế hoạch nội dung (đã chép ở bước 3), yêu cầu `evidence` trích nguyên văn ≥ 3 từ từ câu `segmentId`, nhiễu dùng từ âm gần hoặc có trong bài nhưng sai nghĩa, `phrase` = 1–4 từ liên tiếp nguyên văn, chỗ trống trải nhiều câu, ý chính dựa `keyPoints` của kịch bản và có `segmentIds`, đề tóm tắt bằng tiếng Việt, bài mẫu 40–60 từ bằng ngôn ngữ `lang`, shadow chọn câu chứa `focus`.
- **`tests_workflow.py`:**
  - `PARTS = ("mcq", "gaps", "dictation", "summary", "shadow")`.
  - `generate_tests(transcript, annotations, script, focus, generator, *, part: str | None, previous: dict | None, overwrite_manual: bool, meta: dict, now) -> tuple[dict, dict]`: payload `{task: "tests", cefr: script["cefr"], focus, parts: [...], keyPoints: script["keyPoints"], speakers: [name…], segments: [{id, speaker, text, words: [{t, weak, linkNext}]}]}`; gọi `generator.complete(prompt, json, schema)`; kiểm schema (sai → `GenerationError("LLM trả bài test không đúng schema.")`). Code đặt: id `q1…`, `g1…`, `d1…` theo thứ tự; `lang` = `"vi"` nếu A2 ngược lại `"en"`; `phrase` → `wordStart/wordCount` bằng khớp chuỗi token chuẩn hóa đầu tiên trong `words` của câu, không khớp → bỏ chỗ trống đó; `answers` bảo đảm phần tử đầu là chữ transcript của khoảng (chèn lên đầu nếu thiếu, bỏ trùng). Gộp: phần không yêu cầu lấy từ `previous`; khi sinh toàn bộ, phần có `previous.manual[p]` được giữ trừ khi `overwrite_manual`; `manual[p]=False` cho phần vừa sinh. `transcriptSha256 = transcript_hash(transcript)`, `generator` như `annotate_workflow.py` cuối file, `firstPass` = `previous.firstPass` nếu có `previous`, ngược lại `len([i for i in check_tests(...) if i["severity"]=="error"]) == 0` khi `part is None`.
  - `tests_state(folder, transcript) -> "missing" | "invalid" | "stale" | "ok"` (invalid = JSON hỏng hoặc thiếu khóa mục 5; stale = hash khác).
  - `apply_tests_edits(tests, transcript, edits) -> dict`: kiểm kiểu + giới hạn độ dài (bảng UI mục 6), id khớp pattern schema, `segmentId` tồn tại (sai → `ValueError` thông điệp tiếng Việt); `summary.lang` giữ của file; phần nào khác bản cũ → `manual[p]=True`; giữ `generator`, `transcriptSha256`, `firstPass`.
  - `fake_tests_output(payload) -> dict`: tất định, đạt mọi luật lỗi trên fixture `script-b1-tests.json` sau `audio --provider fake` + `annotate --provider fake`; chỉ trả các phần trong `payload["parts"]`.
- **`generator.py` `FakeLLMGenerator.complete`:** `json.loads(user).get("task") == "tests"` → trả `fake_tests_output(data)`; còn lại giữ nguyên.
- **`runs.py`:** `Literal[..., "tests"]` ở `pipeline_run`; `RunRecorder.succeed_tests(errors: int, warnings: int, first_pass: bool | None, usage: dict)` ghi `errors, warnings, firstPass, inputTokens, outputTokens`.
- **CLI `cli.py`:** `tests` (fields lock: `provider, model, effort, part, overwriteManual`; ghi `tests.json`; `firstPass` truyền vào run chỉ khi đây là lần đầu); `tests-check` (`_json_folder`, không khóa); `tests-save` (`_unlocked`, state phải `ok`, sai → `{ok:false}`); `tests-report` (đọc `<root>/*/.pipeline/runs.jsonl`, mỗi bài lấy entry `kind=="tests"` đầu tiên có `firstPass` khác null).
- **Test** `pipeline/tests/test_lesson_tests_workflow.py` (dùng `lesson_fakes.py`, provider fake): sinh đủ 4 phần + shadow, 0 lỗi, `firstPass` true, `runs.jsonl` có entry tests; `--part gaps` chỉ đổi `gaps`; sửa tay `mcq` rồi sinh lại toàn bộ → `mcq` giữ, `--overwrite-manual` → thay; transcript đổi → `tests-check` state `stale`; `tests-save` đổi đáp án → `manual.gaps` true + issues trả về; slug lạ → mã 2; chú thích chưa duyệt → `tests` mã 3; `tests-report` 2 bài (1 đạt, 1 lỗi) → `rate 0.5`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs pipeline` → đạt.
- **AC:** sinh đủ 4 loại; danh sách đáp án chấp nhận; gợi ý 5–8 câu shadowing; CLI `lesson tests`.

### Bước 5 — `package` + `publish --draft`

- [x] Xong
- **`package.py`:** `class PackageError(Exception)` có `issues: list[str]`; `build_lesson(folder: Path, brief, script, transcript, annotations, tests, issues) -> dict`. Lỗi luật (`severity=="error"`) → `PackageError("Bài test còn n lỗi; sửa trước khi đóng gói.")`; state ≠ `ok` → `PackageError("Chưa có bài test hợp lệ cho audio hiện tại.")`. Trường: `id` slug; `title` brief; **không** đặt `situation`; `topic`, `focus` brief; `cefr` script; `accent` = giọng người nói có nhiều từ nhất trong transcript (hòa → người xuất hiện trước); `durationMs`, `wpm` transcript; `source "original-tts"`, `license "owned"`; `media {audio: "audio.m4a", video: null}`; `speakers [{id, name}]` từ script; `segments` từ transcript + chú thích (`vi`, `words[{t,s,e,ipa, weak nếu true, linkNext nếu true}]`, `shadow` = id có trong `tests.shadow`); `vocab` từ chú thích (6 khóa schema); `tests`: mcq bỏ `evidence`, thêm `startMs/endMs` của câu; gaps/dictation giữ khóa schema; summary bỏ `segmentIds` của keyPoints. Sau cùng `validate_lesson` — có lỗi → `PackageError("Gói bài không đạt JSON Schema.", [f"{path}: {message}"…])`.
- **CLI `package`:** `annotate_gate_or_exit` → đọc dữ liệu → `build_lesson` → ghi `.pipeline/package/lesson.json` (trừ `--no-write`) → `--json` in `{ok:true, lesson}`; lỗi `{ok:false, error, issues:[{message}]}` mã 1. Không `--json` in tóm tắt.
- **CLI `publish`:** như mục 5; tìm `node` bằng `shutil.which("node")`, không có → `Không chạy được node: kiểm tra Node.js đã cài và có trong PATH.` mã 2.
- **`db/scripts/lesson-publish.mjs`** (mẫu `seed-storage.mjs` + `lib.mjs`): đối số `<lesson.json> <audio.m4a>`; Ajv kiểm schema; mở `pg.Client(databaseUrl())`, `begin`; `select version from public.lesson where slug = $1 for update` → `next`; `putLocalObject("lessons", "<slug>/v<next>/audio.m4a", bytes)`; `select public.ingest_lesson_draft($1::jsonb, $2::jsonb, $3, null, null)`; `commit`; in `ĐẠT  <slug> → phiên bản v<next> (nháp)`. Lỗi → `rollback`, in lỗi, thoát 1. Kiểm `audio.m4a` tồn tại, ≤ 50 MB.
- **Test** `pipeline/tests/test_lesson_package.py`: bài đủ bước (fake) → `package --json --no-write` `ok`, `lesson` đạt `validate_lesson`, đúng `shadow` số câu, mcq có `startMs`; còn lỗi luật → mã 1 + `issues`; `publish` thiếu `--draft` → mã 2; `publish --draft` gọi đúng lệnh node (monkeypatch `subprocess.run`, kiểm đối số và `cwd`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs pipeline lint` → đạt. Chạy thật script node: chưa xác minh được (cần DB) — điều phối viên.
- **AC:** gói đạt schema; còn lỗi không đóng gói; CLI `lesson publish --draft`.

### Bước 6 — Lớp pipeline phía web

- [x] Xong
- `types.ts`: `TestsLock = { runId; kind: "tests"; source; provider; model; effort; part: TestsPart | null; overwriteManual: boolean; startedAt; heartbeatAt }`, `TestsRunEntry` (như `AnnotateRunEntry`, thay `review` bằng `errors, warnings: number | null; firstPass: boolean | null`); thêm vào `RunLock`/`RunEntry`. Parser của `runs.ts` (`readRunState`) chấp nhận `kind:"tests"`.
- `runs.ts`: `startTestsRun(root, slug, p: { provider; model; effort; part: TestsPart | null; overwriteManual: boolean })` → args `["tests", slug, "--root", root, "--provider", …, "--model", …, "--effort", …, …(part ? ["--part", part] : []), …(overwriteManual ? ["--overwrite-manual"] : [])]`.
- `src/features/admin/tests-state.ts`: kiểu mục 5 + `parseTestsCheck(value: unknown): { state; tests: TestsFile | null; issues: Issue[] } | null` (thu hẹp từ `unknown`, không `any`), `issuesFor(issues, part, itemId)`, `TESTS_PARTS`.
- `actions.ts`: `startTests` (mẫu `startAnnotate`; `part` ∈ `""` hoặc `TESTS_PARTS`; khóa khi `readLesson(...).data.captions !== "approved"` → `adminCopy.testsTab.locked`), `saveTests` (`JSON.parse` `payload` ≤ 100 KB, sai → "Dữ liệu bài test không hợp lệ."; `runPipeline(["tests-save", slug, "--input", "-", "--json", "--root", root], edits)`).
- **Test** `src/features/admin/tests-state.test.ts` (parser đúng/sai), `src/app/admin/lessons/actions.test.ts` (thêm: cờ pipeline tắt → `startTests`/`saveTests` lỗi, không gọi CLI; `part` lạ bị từ chối; payload hỏng bị từ chối); `runs.test.ts` (args của `startTestsRun`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → đạt.

### Bước 7 — Tab Bài test

- [x] Xong
- `src/features/admin/data.ts`: `getTestsTab(slug)` (mẫu `getCaptionsTab`): `requireAdmin`; `Promise.all` [`getProductionLesson`, `readRunState(root, slug, "tests")`, transcript, options khi enabled]; khi enabled và không có run đang chạy → `runPipeline(["tests-check", slug, "--json", "--root", root])` qua `parseTestsCheck`; trả `{ lesson, active, history (kind tests), audio, captionsState, check, options, enabled }`.
- Trang `src/app/admin/lessons/[slug]/tests/page.tsx` theo mẫu `captions/page.tsx` (Suspense + `metadata`), `LessonHeader current="tests"`. Components `tests-run-panel.tsx`, `tests-editor.tsx` (client), `rule-badge.tsx` theo mục 6. `editable = enabled && !active && captionsState==="approved" && check.state==="ok"`.
- `lesson-header.tsx` / `lesson-steps.tsx`: union `current` thêm `"tests" | "publish"`, hai bước thành link.
- `src/content/admin.ts`: thêm `testsTab` (mọi chuỗi mục 6 của tab này) và bỏ dùng `steps.soon`.
- **Skill:** `react-best-practices`: `rerender-functional-setstate` (cập nhật `TestsEdits` theo hàm), `rerender-memo` không cần; `composition-patterns`: `architecture-avoid-boolean-props` (một prop `editable`, không thêm cờ rời từng phần), `state-lift-state` (state nằm trong `TestsEditor`, các phần con nhận `value` + `onChange`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → đạt.
- **AC:** tab Bài test: 4 phần + kết quả luật, sửa, sinh lại một phần, bật/tắt shadowing.

### Bước 8 — Tab Đưa lên + `uploadLessonDraft`

- [x] Xong
- `src/features/admin/publish.ts` (`import "server-only"`): `uploadLessonDraft(slug: string, lesson: unknown, audio: Uint8Array, actor: { id: string; email: string }): Promise<{ ok: true; version: number } | { ok: false; error: string }>`: `validateLesson(lesson)` sai hoặc `lesson.id !== slug` → "Gói bài không đạt JSON Schema."; audio rỗng hoặc > `MAX_OBJECT_BYTES.lessons` → "File audio không hợp lệ."; trong `system(db => …)`: `select version from public.lesson where slug = $1 for update` → `next`; path `${slug}/v${next}/audio.m4a` (kiểm `isValidObjectPath`); `putObject("lessons", path, audio, { overwrite: true })` (an toàn: `next` chưa có trong `lesson_content` và đang giữ khóa dòng); `select public.ingest_lesson_draft($1::jsonb, $2::jsonb, $3, $4, $5)`. Lỗi Postgres `stale_version` → "Bài vừa được đưa lên ở nơi khác. Tải lại trang rồi thử lại."; `invalid_payload` → "Gói bài không hợp lệ."; khác → "Không đưa lên được. Thử lại sau.". Bài chưa có dòng: khóa bằng `select pg_advisory_xact_lock(hashtext($1))` trước truy vấn trên để hai lần đưa lên đồng thời không cùng tạo v1.
- `actions.ts` `uploadDraft`: `requireAdmin` → `gate(slug)` → `runPipeline(["package", slug, "--json", "--root", root])` (lỗi → trả `error` + `issues`) → đọc `<root>/<slug>/audio/audio.m4a` (dùng đường dẫn từ `contentRoot()` + `isValidSlug`, `lstat` phải là file) → `uploadLessonDraft` → `{ status: "saved", version }`; `revalidatePath("/admin/lessons")`.
- `getPublishTab(slug)`: `requireAdmin`; local `captions` state; khi enabled → `runPipeline(["package", slug, "--json", "--no-write", "--root", root])`; DB `withUser(admin)`: `select version, published_version, status from public.lesson where slug = $1`. Trang `publish/page.tsx` + `publish-panel.tsx` (client, `useActionState(uploadDraft)`) theo mục 6.
- **Test** `src/features/admin/publish.test.ts` (mock `@/lib/db` và `@/lib/storage/objects` như `src/app/admin/lessons/system/actions.test.ts`): lesson sai schema → không gọi `putObject`; path đúng `slug/v{n}/audio.m4a`; `stale_version` → thông điệp đúng. `actions.test.ts`: cờ tắt → `uploadDraft` lỗi, không gọi CLI; người không phải admin → `requireAdmin` chặn (mock như test hiện có). `src/features/admin/publish.db.test.ts` (chạy khi `NOIDI_DB_TESTS=1`): đưa lên 2 lần → v1, v2; lần 2 khi v1 published → người học (`getLearnLesson` hoặc truy vấn player) vẫn nhận v1 + audio `slug/v1/…`; file mồ côi `slug/v2/audio.m4a` có sẵn trước lần đưa lên → vẫn thành công.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → đạt.
- **AC:** đưa lên: gói đạt schema, phiên bản mới, không ghi đè.

### Bước 9 — Trang bài trên hệ thống

- [x] Xong
- `system/[slug]/page.tsx`: truyền `publishedVersion` từ `getSystemLesson`; khi published và `version > publishedVersion` hiện dòng "Người học đang dùng v`p`. Phiên bản v`n` chờ kiểm duyệt." dưới tiêu đề kiểm duyệt.
- `status-actions.tsx`: props thêm `publishedVersion: number | null`; `status === "published" && publishedVersion !== null && version > publishedVersion` → hiện **cả** form "Xuất bản" (phiên bản mới, giữ blockers) và nút "Gỡ bài"; còn lại giữ nguyên.
- **Test:** cập nhật `system/actions.test.ts` nếu chữ ký đổi; e2e bước 10 phủ luồng.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → đạt.

### Bước 10 — E2E + tài liệu

- [x] Xong
- `tests/e2e/e01-us04-tests-publish.spec.ts` (mẫu `e01-us03-annotate.spec.ts` + `e01-us05-review-publish.spec.ts`; skip khi thiếu `NOIDI_ADMIN_PIPELINE`/`NOIDI_TTS_FAKE`/`NOIDI_LLM_FAKE` = `1`): tạo bài từ `script-b1-tests.json` (slug duy nhất), CLI approve → audio fake → audio-approve → annotate fake → annotate-approve; UI tab Bài test chọn "fake", "Sinh bài test" → thấy 5 heading phần và "Đạt mọi luật"; sửa đáp án chấp nhận chỗ trống đầu → "Lưu thay đổi" → "Đã lưu."; bỏ chọn shadowing tới 4 câu → lưu → thấy lỗi số câu; chọn lại → lưu; tab Đưa lên → "Đưa lên bản nháp" → "Đã đưa lên phiên bản v1"; trang hệ thống: đánh dấu checklist + Xuất bản; đăng nhập người học → `/library` thấy bài → `/lesson/<slug>/learn` thấy phụ đề câu s1; quay lại admin đưa lên lần 2 → người học vẫn thấy v1 (kiểm qua DB helper: `published_version = 1`, `version = 2`). Dọn thư mục bài và dòng DB ở `finally`.
- `docs/context/architecture.md`: dòng "Bài test/Đưa lên còn nhãn Sắp có" → mô tả tab mới, `tests.json`, CLI mới, `published_version`/`lesson_content.media`, `ingest_lesson_draft`; bảng thư mục thêm `content/lessons/<slug>/tests.json`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types` → đạt; e2e: điều phối viên chạy.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| Đủ 4 loại theo bảng | pytest, e2e | `test_lesson_tests_workflow.py`, e2e | sinh đủ phần, đếm đúng |
| Chỗ trống loại khó nghe + đáp án chấp nhận | pytest | `test_lesson_tests_rules.py` | `gap-kind`, `gap-answer` từng loại |
| MCQ bằng chứng, nhiễu không trùng | pytest | `test_lesson_tests_rules.py` | `mcq-evidence`, `mcq-options` |
| Còn lỗi không đóng gói | pytest, e2e | `test_lesson_package.py`, e2e | mã 1; nút khóa |
| 5–8 câu shadowing | pytest, e2e | rules + e2e | `shadow-count`, bật/tắt |
| Schema, phiên bản mới, CLI | pgTAP, db test, pytest | `11_lesson_ingest.test.sql`, `publish.db.test.ts`, `test_lesson_package.py` | v1→v2, publish CLI |
| Người học mới/đang học dở sau khi đưa lại bài published | pgTAP, db test, e2e | (d)(e) bước 1, `publish.db.test.ts` | v1 payload + audio v1 |
| Client không phải admin / `noidi_app` gọi ingest | pgTAP, vitest | (a) bước 1, `actions.test.ts` | 42501; `requireAdmin` |
| Thiếu `NOIDI_ADMIN_PIPELINE` → cổng đóng | vitest | `actions.test.ts` | ba action trả lỗi, không gọi CLI |
| Slug lạ / đường dẫn | vitest, pytest | `actions.test.ts`, workflow | từ chối |
| Audio đổi sau khi sinh | pytest | workflow | state `stale`, package từ chối |
| File mồ côi từ lần lỗi trước | db test | `publish.db.test.ts` | vẫn thành công |
| `progress`/`vocab` gửi phiên bản chưa xuất bản | db test | `publish.db.test.ts` (hoặc `route.test.ts` hiện có) | bị từ chối như phiên bản không tồn tại |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs            # trong sandbox
```

Ngoài sandbox (điều phối viên): `npm run db:start`, `npm run db:reset`, `npm run db:types`, `npm run db:check`, `NOIDI_DB_TESTS=1 npm test`, e2e `e01-us04` + `e01-us05` + `e03-us03` + `e03-us04` trên prod build (`npm run build` rồi `next start -p 8051`, `APP_URL` trỏ 8051), `npm run build`.

## 10. Không được làm

- Không sửa `lesson.schema.json`, migration đã merge, test pgTAP/e2e hiện có (trừ bổ sung ca mới vào `actions.test.ts`, `runs.test.ts`).
- Không grant `ingest_lesson_draft` cho `noidi_app`; không ghi DB bài học bằng `withUser`.
- Không thêm thư viện npm/pip; không thêm lượt LLM kiểm nghĩa; không lưu `lesson.json` vào git.
- Không đụng `content/lessons/clarify-requirement-b1/` (thay đổi riêng của người dùng).

## 11. Câu hỏi còn mở

(không có)

