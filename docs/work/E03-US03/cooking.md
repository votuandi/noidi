---
id: E03-US03
status: implemented
implementer: codex
updated: 2026-11-08
pr: https://github.com/votuandi/noidi/pull/21
---

# Cooking · E03-US03 · Phụ đề nhiều chế độ và chữ chạy theo từ

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API ngoài spec, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:** phụ đề trong trình phát chung (CC Tắt/Tiếng Anh/Song ngữ, phím C, tô từ theo rAF, tên người nói đầu mỗi lượt lời, bản dịch, công tắc nối âm/trọng âm, tự cuộn, bấm câu để nhảy); `speakers` tùy chọn trong schema gói bài + seed; chế độ **Sửa timestamp** ở trang xem trước admin (±10 ms, Nghe từ/câu, sửa chữ câu/từ, lưu local qua CLI mới, lưu DB thành phiên bản mới); ghim phiên bản cho người đang học dở.

**Không làm:** thanh bước/lượt nghe (E03-US02), tra từ (E03-US01), sửa biên câu, thêm/bớt từ, sửa `vi`/IPA/cờ nối âm, pipeline sinh `speakers`.

## 2. Chuẩn bị

Không có gói npm/pip mới, không biến môi trường mới. Icon dùng `lucide-react` đã có: `Captions`, `CaptionsOff`, `Link2`, `Pencil`, `Play`, `CircleAlert` (đã kiểm có trong `node_modules/lucide-react/dist/lucide-react.d.ts`).

### Sự thật đã kiểm

- Seed (`db/seed/lessons/*/v1/lesson.json`): `words[i].t` trùng từng token tách bằng khoảng trắng của `text` (kèm dấu câu, ví dụ `flow.`); không từ nào chồng nhau hay ra ngoài câu; người nói A/B.
- Bản local `content/lessons/<slug>/audio/transcript.json`: `lines[].words[].t` **không** kèm dấu câu (cắt bởi `align_words` trong `pipeline/src/noidi_pipeline/lesson/audio.py:19`), không có `ipa`/`vi`. Trạng thái duyệt audio: `approval.sha256 == content_hash(transcript)` (`approval.py`).
- Lỗi RPC: errcode `P0001`, message là mã ổn định; mẫu ánh xạ ở `src/app/admin/lessons/system/actions.ts` (`mutate`, `pgError`).
- DB local dùng chung với agent khác: **không** `db:reset`; điều phối viên chạy `db:migrate`, `db:test`, `db:types` sau khi bạn xong.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `packages/lesson-schema/lesson.schema.json`, `src/lesson.generated.ts`, `fixtures/valid/standup-delay-b1.json`, `fixtures/invalid/speakers-trung-id.json` | sửa/tạo | `speakers` tùy chọn | 1 |
| `db/seed/lessons/*/v1/lesson.json`, `db/seed.sql` | sửa | thêm tên người nói | 1 |
| `src/features/player/controls.ts` (+ test) | sửa | kiểu segment mới, `segmentsFromPayload`, phím C | 2 |
| `src/features/player/captions.ts` (+ test) | tạo | logic phụ đề thuần | 2 |
| `src/features/player/transcript-edit.ts` (+ test) | tạo | luật sửa, so khớp từ, áp sửa payload | 3 |
| `src/content/player.ts` | sửa | chữ giao diện | 2–7 |
| `src/features/player/components/player-context.tsx` | tạo | context `usePlayer` | 4 |
| `src/features/player/components/captions.tsx` | tạo | khung phụ đề | 4 |
| `src/features/player/components/lesson-player.tsx` | sửa | CC, chú thích, context, `playRange` | 4 |
| `db/migrations/20261108120000_lesson_content_edit.sql`, `db/tests/09_lesson_content_edit.test.sql` | tạo | RPC + cột ghim phiên bản | 5 |
| `src/features/player/progress.ts`, `data.ts`, `components/learner-player.tsx`, `src/app/api/progress/route.ts` (+ test), `src/app/(app)/lesson/[slug]/learn/page.tsx` | sửa | gửi/đọc phiên bản | 5 |
| `pipeline/src/noidi_pipeline/lesson/transcript_edit.py`, `cli.py`, `pipeline/tests/test_lesson_transcript_edit.py` | tạo/sửa | lệnh `transcript-save` | 6 |
| `src/features/admin/preview.ts`, `data.ts` | sửa | preview trả đủ dữ liệu sửa | 7 |
| `src/app/admin/lessons/[slug]/preview/actions.ts` (+ test) | tạo | server action lưu | 7 |
| `src/features/admin/components/transcript-editor.tsx` | tạo | UI sửa | 8 |
| `src/app/admin/lessons/[slug]/preview/page.tsx`, `audio/page.tsx` | sửa | gắn editor, scope | 8 |
| `tests/e2e/e03-us03-captions.spec.ts` | tạo | e2e | 9 |
| `docs/context/architecture.md`, `docs/context/design-system.md` | sửa | ghi kiến trúc + component | 9 |

## 4. Dữ liệu

```sql
-- db/migrations/20261108120000_lesson_content_edit.sql
alter table public.lesson_progress add column content_version integer check (content_version >= 1);
comment on column public.lesson_progress.content_version is
  'Phiên bản nội dung người học đang học dở (E03-US03); null = phiên bản hiện hành. Chỉ điền một lần.';

-- Admin sửa chữ/timestamp: mỗi lần lưu là một phiên bản mới; không đổi status, media, duration.
create function public.save_lesson_content(p_lesson_id uuid, p_version integer, p_payload jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_lesson public.lesson%rowtype;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into v_lesson from public.lesson where id = p_lesson_id for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;
  if p_version is distinct from v_lesson.version then raise exception 'stale_version' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_payload) is distinct from 'object' or (p_payload ->> 'id') is distinct from v_lesson.slug
     or jsonb_typeof(p_payload -> 'segments') is distinct from 'array' then
    raise exception 'invalid_payload' using errcode = 'P0001';
  end if;
  insert into public.lesson_content (lesson_id, version, payload) values (p_lesson_id, v_lesson.version + 1, p_payload);
  update public.lesson set version = v_lesson.version + 1 where id = p_lesson_id;
  return v_lesson.version + 1;
end;
$$;
revoke execute on function public.save_lesson_content(uuid, integer, jsonb) from public;
grant execute on function public.save_lesson_content(uuid, integer, jsonb) to noidi_app;
```

Schema gói bài — thêm vào `properties` (không vào `required`) và `definitions`:

```json
"speakers": { "type": "array", "minItems": 1, "maxItems": 6, "items": { "$ref": "#/definitions/Speaker" },
  "description": "Tên người nói theo id của segment; thiếu thì hiện 'Người nói A'" }
"Speaker": { "title": "Speaker", "type": "object", "additionalProperties": false, "required": ["id", "name"],
  "properties": { "id": { "type": "string", "pattern": "^[A-Z]$" }, "name": { "type": "string", "minLength": 1, "maxLength": 40 } } }
```

Kiểu TS (trong `controls.ts`):

```ts
export type PlayerWord = { t: string; s: number; e: number; stress: boolean; weak: boolean; linkNext: boolean };
export type PlayerSegment = { id: string; speaker: string; speakerLabel: string; startMs: number; endMs: number; text: string; vi: string | null; words: PlayerWord[] };
export type PlayerLesson = { slug: string; title: string; audioUrl: string; durationMs: number; annotated: boolean; segments: PlayerSegment[] };
```

## 5. API / hợp đồng

| Gì | Ai gọi | Request | Response / lỗi |
| --- | --- | --- | --- |
| `POST /api/progress` | người học | `{slug, positionMs, version}` — đúng 3 khóa, `version` nguyên an toàn ≥ 1 | 204; 400 nếu sai kiểu hoặc `version` không có trong `lesson_content` của bài; còn lại giữ nguyên |
| action `saveTranscript(input: SaveTranscriptInput)` | admin (trang xem trước) | `{slug, source: "local"|"db", base, segments: TranscriptEdit[]}`; `base` = `createdAt` (local) hoặc phiên bản dạng chuỗi (DB); `segments` chỉ gồm câu đã đổi, 1…200 | `{ok: true, source: "local"} | {ok: true, source: "db", version: number} | {ok: false, error: string}` |
| CLI `noidi lesson transcript-save <slug> --input - --root <dir> --json` | action (local) | stdin `{createdAt, segments: TranscriptEdit[]}` | stdout `{"ok": true}` / `{"ok": false, "error": "..."}` mã 2 |
| RPC `save_lesson_content` | action (DB) | xem mục 4 | trả phiên bản mới; `forbidden` 42501, `not_found`/`stale_version`/`invalid_payload` P0001 |

`TranscriptEdit = { id: string; text: string; words: { t: string; s: number; e: number }[] }` (cùng số từ, cùng thứ tự với bản gốc).

Thông báo lỗi tiếng Việt (đặt trong `src/content/player.ts` mục `edit.errors`, Python dùng chuỗi giống hệt):
- `order`: "Từ “{t}”: đầu phải trước cuối." · `overlap`: "Từ “{t}” chồng lên từ trước." · `bounds`: "Từ “{t}” nằm ngoài thời gian của câu."
- `align`: "Câu {n}: chữ của câu phải chứa đủ các từ theo thứ tự, không thêm từ mới." · `text`: "Câu {n}: chữ của câu dài 1–400 ký tự; mỗi từ dài 1–60 ký tự."
- `shape`: "Dữ liệu sửa không hợp lệ." · `stale`: "Bài vừa có phiên bản mới. Tải lại trang rồi sửa lại." · `localOff`: "Chỉ lưu được bản đang sản xuất ở máy local (bật NOIDI_ADMIN_PIPELINE=1)." · `running`: "Đang có lượt chạy pipeline; đợi xong rồi lưu."

## 6. UI spec

Mọi lớp là token/Tailwind trong `docs/context/design-system.md`; nút ≥ 44 px (`min-h-11`).

**Trong `LessonPlayer`** (thứ tự từ trên xuống, trong `section` `bg-mist` hiện có): thanh phụ đề → khung phụ đề (hoặc `children`) → hàng thông tin/thanh tua/nút phát hiện có → hàng lặp/tốc độ → gợi ý phím.

```
[CC Phụ đề: Tiếng Anh] [⛓ Nối âm · trọng âm]          ← flex flex-wrap gap-2
┌ khung: max-h-64 sm:max-h-80 overflow-y-auto rounded-2xl bg-white/60 p-2 ┐
│ Linh                                (text-sm font-semibold text-ink-soft, px-3 pt-2) │
│ ▌Yesterday I [finished] the login flow.   ← câu hiện tại: bg-white shadow rounded-2xl│
│   Hôm qua tôi đã hoàn thành…   (Song ngữ: text-sm text-ink-soft, lang="vi")          │
│ Daniel                                                                                │
│  The tests‿are taking two extra days.                                                 │
└──────────────────────────────────────────────────────────────────────────────────────┘
```

- Nút CC: pill `inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-ink`; icon `Captions` (chế độ khác Tắt) hoặc `CaptionsOff`; chữ `Phụ đề: Tắt|Tiếng Anh|Song ngữ`. Bấm/phím C xoay `off → en → bi → off`.
- Công tắc chú thích: chỉ hiện khi chế độ ≠ Tắt; `lesson.annotated` → pill `aria-pressed`, bật thì `bg-ink text-white`, icon `Link2`, chữ `Nối âm · trọng âm`; không annotated → `<span className="text-sm text-ink-soft">Bài chưa có chú thích</span>`. Bật → dưới thanh có chú giải `text-sm text-ink-soft`: "‿ nối âm · chữ đậm: trọng âm · chữ nhạt: đọc yếu".
- Chế độ Tắt: thay khung bằng `<p className="text-sm text-ink-soft">Phụ đề đang tắt · bấm Phụ đề hoặc phím C để bật</p>`.
- Mỗi câu (người học): `<button type="button">` `w-full rounded-2xl px-3 py-2 text-left text-ink`; phần tiếng Anh `<span lang="en" className="block text-lg leading-relaxed sm:text-xl">`; câu hiện tại `bg-white shadow` + `aria-current="true"`, câu khác `hover:bg-white/70`. Bấm → `seek(startMs)` rồi phát. `onKeyDown` chặn Space như các nút hiện có (`blockSpace`).
- Từ: `<span data-s data-e>`; từ đang nói thêm `data-active="true"` + `rounded-md bg-sun/60`. Chữ giữa các từ (dấu câu, khoảng trắng) giữ nguyên theo `alignWords`; `alignWords` trả `null` → render các từ nối bằng khoảng trắng. Chú thích bật: `stress` → `font-bold`, `weak` → `text-ink-soft`, `linkNext` → thêm `<span aria-hidden className="text-azure">‿</span>` ngay sau từ.
- Tự cuộn: khi chỉ số câu đổi và chế độ ≠ Tắt, nếu hàng không nằm trọn trong khung thì `box.scrollTo({ top: row.offsetTop - box.clientHeight / 3, behavior: reduced ? "auto" : "smooth" })` (`useReducedMotion` từ `motion/react`; khung `relative`). Không cuộn trang.
- Gợi ý phím (≥ lg): thêm "· C phụ đề".

**Editor admin** (trang xem trước, `TranscriptEditor` làm `children` của `LessonPlayer`):

```
[✎ Sửa timestamp]  (pill aria-pressed; bật: bg-ink text-white)
<Captions onWord selected/>            ← từ là <button> pill nhỏ min-h-11 px-1; từ đang chọn ring-2 ring-azure; từ có lỗi text-bad + gạch chân
┌ bảng từ: rounded-2xl bg-white p-4 flex flex-col gap-3 ┐
│ Câu 3 · Daniel                         text-sm font-semibold │
│ Chữ của câu  [textarea rows=2, lang=en]                      │
│ Chữ của từ   [input]                                         │
│ Đầu  1 395 ms  [−10] [+10]     Cuối 1 805 ms [−10] [+10]     │  (tabular-nums; flex-wrap)
│ [▶ Nghe từ] [▶ Nghe câu]                                     │
│ ⚠ lỗi của câu này (text-sm text-bad, icon CircleAlert)       │
└──────────────────────────────────────────────────────────────┘
2 thay đổi chưa lưu · [Hủy thay đổi] [Lưu]       ← flex flex-wrap items-center gap-3
```

- Nhãn chính xác: nút bật `Sửa timestamp`; aria-label bốn nút: `Đầu từ lùi 10 ms`, `Đầu từ tiến 10 ms`, `Cuối từ lùi 10 ms`, `Cuối từ tiến 10 ms` (chữ hiển thị `−10`, `+10`); `Nghe từ`, `Nghe câu`; nhãn ô `Chữ của câu`, `Chữ của từ`; `Hủy thay đổi`, `Lưu`; đếm `{n} thay đổi chưa lưu` (0 → "Chưa có thay đổi").
- Chưa chọn từ: "Chọn một từ trong phụ đề để sửa." (`text-sm text-ink-soft`).
- `Lưu` (`Button` tone `blue`) disabled khi 0 thay đổi, có lỗi, đang lưu (chữ `Đang lưu…`) hoặc `!canSave` (hiện lý do `text-sm text-ink-soft` cạnh nút). `Hủy thay đổi` (`Button` tone `outlineInk`) khôi phục bản gốc.
- Kết quả: `role="status"` `text-sm text-good` kèm icon `CircleCheck`: DB "Đã lưu phiên bản {n}." · local "Đã lưu vào gói bài. Audio cần duyệt lại ở tab Audio." Lỗi: `StateNotice tone="error"`.
- Bật sửa khi chế độ phụ đề đang Tắt → chuyển sang Tiếng Anh.
- Banner xem trước (DB): `Bản trong DB · {trạng thái} · phiên bản {n}`.
- Responsive: 375 px bảng từ xếp dọc, nút bọc dòng; 768/1280 giữ `max-w-3xl` hiện có.

## 7. Các bước thực hiện

### Bước 1 — Schema `speakers`, seed

- [x] Thêm `speakers`/`Speaker` (mục 4). Sinh lại kiểu: `node packages/lesson-schema/scripts/generate.mjs`.
- [x] Seed + fixture hợp lệ: `standup-delay-b1` → `[{"id":"A","name":"Linh"},{"id":"B","name":"Daniel"}]`; `repeat-on-call-b1` → `[{"id":"A","name":"Minh"},{"id":"B","name":"Sarah"}]` (đặt ngay sau `focus`). `fixtures/valid/standup-delay-b1.json` giữ trùng seed. Fixture sai `speakers-trung-id.json`: một speaker có `name: ""`.
- [x] `node db/scripts/seed-sql.mjs` sinh lại `db/seed.sql`.
- **Kiểm tra:** `node scripts/agents/verify.mjs schema seed` đạt.

### Bước 2 — Logic phụ đề thuần

**Tạo ra** trong `src/features/player/captions.ts`:

```ts
export type CaptionMode = "off" | "en" | "bi";
export const CAPTION_MODES: readonly CaptionMode[];            // ["off","en","bi"]
export function nextCaptionMode(mode: CaptionMode): CaptionMode;
export function parseCaptionMode(raw: string | null, fallback: CaptionMode): CaptionMode;
export const captionStorageKey = (scope: string) => `noidi.player.captions.${scope}`;
export const MARKS_STORAGE_KEY = "noidi.player.marks";         // "1" = bật
export function wordIndexAt(words: { s: number; e: number }[], ms: number): number; // s <= ms < e, không có → -1
export function startsTurn(segments: { speaker: string }[], index: number): boolean;  // i = 0 hoặc khác người nói câu trước
```

Sửa `controls.ts`: kiểu mục 4; `segmentsFromPayload(payload): { segments: PlayerSegment[]; annotated: boolean } | null` — đọc thêm `text` (chuỗi không rỗng), `vi` (chuỗi hoặc thiếu → `null`), `words` (mảng ≥ 1; mỗi từ `t` chuỗi không rỗng, `s`/`e` nguyên ≥ 0, `ipa` chuỗi tùy chọn, `weak`/`linkNext` boolean tùy chọn; sai → `null` cả bài); `stress = ipa?.includes("ˈ") ?? false`; `speakerLabel` = `payload.speakers` tìm theo id (bỏ qua nếu `speakers` sai kiểu) hoặc `Người nói ${speaker}`; `annotated` = có ít nhất một từ có `ipa`. `KeyAction` thêm `"captions"` cho `c`/`C`. Cập nhật mọi chỗ gọi `segmentsFromPayload` (`data.ts` của player và admin).

- [x] Test `captions.test.ts`: vòng `off→en→bi→off`; `parseCaptionMode("x","en") === "en"`; `wordIndexAt` tại `s`, tại `e` (→ từ sau hoặc -1), khoảng trống giữa hai từ → -1; `startsTurn` A,A,B → true,false,true.
- [x] Test `controls.test.ts` thêm: payload có `speakers` → `speakerLabel: "Linh"`; thiếu → `"Người nói A"`; thiếu `vi` → `null`; từ `s` âm → `null`; `annotated` true khi có `ipa`; `keyAction` `c` → `"captions"`, `c` trong `TEXTAREA` → `null`.
- **Kiểm tra:** `node scripts/agents/verify.mjs test types`.

### Bước 3 — Luật sửa (`src/features/player/transcript-edit.ts`)

```ts
export const STEP_MS = 10;
export type TranscriptEdit = { id: string; text: string; words: { t: string; s: number; e: number }[] };
export type SaveTranscriptInput = { slug: string; source: "local" | "db"; base: string; segments: TranscriptEdit[] };
export type EditIssue = { segmentId: string; wordIndex: number | null; code: "order" | "overlap" | "bounds" | "align" | "text" };
export function alignWords(text: string, words: { t: string }[]): { start: number; end: number }[] | null;
export function editIssues(edit: TranscriptEdit, bounds: { startMs: number; endMs: number }): EditIssue[];
export function issueMessage(issue: EditIssue, ctx: { word: string; sentence: number }): string;
export function parseSaveTranscriptInput(value: unknown): SaveTranscriptInput | null;
export function applyTranscriptEdits(payload: unknown, edits: TranscriptEdit[]): { ok: true; payload: Record<string, unknown> } | { ok: false; error: string };
```

- `alignWords`: như `align_words` Python — chuẩn hóa `’`→`'`, so khớp không phân biệt hoa thường; needle = `t` bỏ ký tự không phải chữ/số ở hai đầu (`/[\p{L}\p{N}]/u`); needle rỗng → khoảng rỗng tại con trỏ; tìm từ con trỏ; không thấy hoặc đoạn bị bỏ qua chứa chữ/số → `null`; sau từ cuối còn chữ/số → `null`.
- `editIssues`: `text` 1–400 sau trim, mỗi `t` 1–60 (`text`); `alignWords` null (`align`, `wordIndex: null`); mỗi từ: không nguyên/âm hoặc `s >= e` (`order`), `i>0 && words[i-1].e > s` (`overlap`), `s < startMs || e > endMs` (`bounds`).
- `parseSaveTranscriptInput`: slug hợp lệ, `source` đúng, `base` chuỗi ≤ 64, `segments` 1…200, id `^s[1-9][0-9]*$` không trùng, số nguyên an toàn; sai → `null`.
- `applyTranscriptEdits`: payload phải có `segments` mảng; mỗi edit tìm theo `id` (không có → lỗi `shape`), số từ phải bằng bản gốc (lỗi `shape`), có issue → lỗi đầu tiên; trả bản sao (`structuredClone`) chỉ đổi `text`, `words[i].t/s/e` (giữ `ipa`, `weak`, `linkNext`).
- [x] Test `transcript-edit.test.ts`: `alignWords("Yesterday I finished.", [Yesterday, I, finished])` 3 khoảng; DB-style `t` có dấu câu (`flow.`) khớp; `don’t` vs `don't` khớp; thêm từ "really" vào chữ → `null`; xóa một từ khỏi chữ → `null`; mỗi mã issue một ca; `applyTranscriptEdits` không đổi payload gốc, giữ `ipa`, id lạ → lỗi, đổi số từ → lỗi.
- **Kiểm tra:** `node scripts/agents/verify.mjs test`.

### Bước 4 — Player: context, CC, phụ đề

**Skill:** `composition-patterns` — `architecture-compound-components`, `state-context-interface`, `patterns-children-over-render-props`; `react-best-practices` — `rerender-memo`, `rerender-derived-state`, `client-localstorage-schema`.

- `player-context.tsx` (`"use client"`): `type PlayerApi = { segments: PlayerSegment[]; annotated: boolean; currentMs: number; index: number; captionMode: CaptionMode; setCaptionMode(m: CaptionMode): void; marks: boolean; setMarks(v: boolean): void; seek(ms: number): void; playSegment(i: number): void; playRange(startMs: number, endMs: number): void }`; `PlayerContext`, `usePlayer()` ném lỗi khi ngoài provider.
- `LessonPlayer` props thêm `captionScope?: string` (mặc định `"listen"`), `defaultCaptionMode?: CaptionMode` (mặc định `"en"`), `children?: ReactNode`; `lesson` thêm `annotated`, segments kiểu mới. Đọc chế độ/chú thích từ `localStorage` trong effect (như tốc độ, try/catch), ghi khi đổi. `playRange`: `seek(startMs)`, đặt `stopAt` ref = `endMs`, phát; `tick` dừng (`pause`) khi `ms >= stopAt` rồi xóa ref; `seek`/`toggle`/`jump` do người dùng xóa `stopAt`. `playSegment(i)` = `seek(startMs)` + `play()`. Phím `captions` → `nextCaptionMode`. Render `children ?? <Captions />` trong provider ở vị trí mục 6.
- `captions.tsx` (`"use client"`): `export function Captions({ onWord, selected, issues }: { onWord?: (segment: number, word: number) => void; selected?: { segment: number; word: number } | null; issues?: EditIssue[] })`; tách `CaptionLine = memo(...)` nhận `activeWord` (-1 với câu không hiện hành), `active`, `mode`, `marks`, `showSpeaker`, `editing` — câu không hiện hành không render lại mỗi khung hình. `onWord` có → câu là `div`, từ là `button` (Space bị chặn như `blockSpace`), không tua khi bấm câu.
- [x] Copy mới trong `src/content/player.ts` (`captions`, `marks`, `legend`, `captionsOff`, `noMarks`, `shortcuts`, mục `edit` ở bước 8).
- **Kiểm tra:** `node scripts/agents/verify.mjs lint types test`.

### Bước 5 — Ghim phiên bản cho người học

- [ ] Tạo migration mục 4; tạo `db/tests/09_lesson_content_edit.test.sql` theo mẫu `db/tests/07_lesson_review_publish.test.sql`: cột `content_version` tồn tại; người thường gọi RPC → `throws_ok … '42501'`; admin `stale_version`; admin `invalid_payload` (id khác slug); admin đúng → trả `2`, `lesson.version = 2`, có cả nội dung v1 và v2; `begin … rollback`.
- [x] `progress.ts`: `parseProgressBody` → `{ slug, positionMs, version } | null` (đúng 3 khóa).
- [x] Route: sau khi tìm bài, `select 1 from public.lesson_content where lesson_id = $1 and version = $2` không có → 400; upsert `insert … (user_id, lesson_id, step, position_ms, content_version) values (…, 'listen', $3, $4) on conflict (user_id, lesson_id) do update set position_ms = excluded.position_ms, content_version = coalesce(public.lesson_progress.content_version, excluded.content_version)`.
- [x] `getLearnLesson` → `{ kind: "ok"; lesson: PlayerLesson; positionMs: number; version: number }`: đọc `lesson` (thêm `id`, `version`) + tiến độ (`position_ms`, `content_version`, `completed_at`); phiên bản = `content_version` nếu có tiến độ, `completed_at` null và `content_version` khác null, ngược lại `lesson.version`; đọc payload theo `(lesson_id, phiên bản)`.
- [x] `LearnerPlayer` nhận `version: number`, gửi trong body; trang learn truyền `version`.
- [x] Test: `progress.test.ts` (thiếu/thừa khóa, `version` 0/"1"/1.5 → null); `route.test.ts` thêm: version không tồn tại → 400 và không upsert; SQL upsert chứa `coalesce(`.
- **Kiểm tra:** `node scripts/agents/verify.mjs lint types test`. (DB: điều phối viên chạy.)

### Bước 6 — CLI `transcript-save`

- [x] `pipeline/src/noidi_pipeline/lesson/transcript_edit.py`: `apply_transcript_edits(transcript: dict, data: object) -> dict`, ném `ValueError(<thông báo mục 5>)`: `data.createdAt` khác `transcript.createdAt` → "Audio đã được tạo lại. Tải lại trang rồi sửa lại."; luật như bước 3 (cùng thuật toán so khớp, dùng `WORD` của `audio.py`); trả bản sao đã đổi `lines[].text`, `words[].t/s/e`, cập nhật `characters = sum(len(text))`; nội dung đổi (`content_hash`) → `status = "draft"`, bỏ `approval`.
- [x] `cli.py`: `@app.command(name="transcript-save")` `(slug, input_path="-", root, json_mode)`; theo mẫu `save`: `_json_folder`, `_unlocked(folder, True)`, `read_transcript` (thiếu → lỗi "Bài chưa có audio."), `write_json_atomic(folder / "audio/transcript.json", ...)`; emit `{"ok": true}`.
- [x] `pipeline/tests/test_lesson_transcript_edit.py`: lưu đúng (file đổi, `status` draft, không còn `approval`); `createdAt` lệch; `s >= e`; chồng từ; ra ngoài câu; thêm từ vào chữ; id lạ; đổi số từ; bài đang khóa → JSON lỗi mã 2. Dựng transcript bằng fixtures có sẵn trong `pipeline/tests/` (xem `test_lesson_audio_cli.py`).
- **Kiểm tra:** `node scripts/agents/verify.mjs pipeline`.

### Bước 7 — Preview data + server action

- [x] `localSegments(lines, speakers)` trả `PlayerSegment[]` đầy đủ (`vi: null`, từ không chú thích); preview local `annotated: false`.
- [x] `PreviewResult` ok thêm `base: string` (local: `audio.createdAt`; DB: `String(lesson.version)`), `version: number | null` (DB), `edit: { canSave: boolean; reason: string | null }` — local: `pipelineEnabled()` và không có lượt chạy đang khóa (`getAudioTab(...).active` null), lý do lấy `edit.errors.localOff`/`running`; DB: `{ canSave: true, reason: null }`.
- [x] `src/app/admin/lessons/[slug]/preview/actions.ts` (`"use server"`): `saveTranscript(input: unknown): Promise<SaveTranscriptResult>` — `requireAdmin` đầu hàm; `parseSaveTranscriptInput`; local: chặn khi `!pipelineEnabled()`; `runPipeline(["transcript-save", slug, "--input", "-", "--root", contentRoot(), "--json"], { createdAt: base, segments })`; DB: `base` → số nguyên ≥ 1, trong `withUser(user, …)` đọc `lesson` theo slug + payload phiên bản `base` (không có → `stale`), `applyTranscriptEdits`, `validateLesson` (`@noidi/lesson-schema`) sai → `shape`, `select public.save_lesson_content($1, $2, $3::jsonb) as version`; mã `stale_version` → `stale`; thành công `refresh()` (`next/cache`).
- [x] `actions.test.ts` (mẫu mock: `src/app/admin/lessons/actions.test.ts`): `requireAdmin` ném → không gọi pipeline/DB; local cờ tắt → `localOff`, không gọi `runPipeline`; local đúng → đúng mảng args và stdin; input sai → `shape`; DB `stale_version` → `stale`; DB đúng → `{ok:true, version:2}` và gọi `refresh`.
- **Kiểm tra:** `node scripts/agents/verify.mjs lint types test`.

### Bước 8 — Editor UI

**Skill:** `composition-patterns` `patterns-explicit-variants`; `react-best-practices` `rerender-functional-setstate`, `rendering-conditional-render`.

- [x] `transcript-editor.tsx` (`"use client"`): props `{ slug: string; lesson: PlayerLesson; source: "local" | "db"; base: string; canSave: boolean; reason: string | null }`; state `original`, `draft` (`PlayerSegment[]`), `editing`, `selected`; render `<LessonPlayer lesson={{ ...lesson, segments: draft }} captionScope="preview">` + con theo mục 6. Lỗi tính bằng `editIssues` cho câu đã đổi. Lưu: `useTransition` gọi `saveTranscript`; ok → `original = draft`, thông báo. Bảng từ dùng `usePlayer().playRange`.
- [x] Trang xem trước: thay `<LessonPlayer>` bằng `<TranscriptEditor … />`; banner DB thêm phiên bản (`copy.db(status, version)`). Tab Audio: `LessonPlayer` truyền `annotated: false` + segments mới, `captionScope="preview"`.
- **Kiểm tra:** `node scripts/agents/verify.mjs lint types test` (build: điều phối viên).

### Bước 9 — E2E + tài liệu

- [ ] `tests/e2e/e03-us03-captions.spec.ts` (viewport 375×800; mẫu đăng nhập/DB: `e03-us04-player.spec.ts`, `helpers/`). `beforeAll` chèn bài tạm `e2e-captions-<Date.now()>` (published, `source/license` như seed, `media.audio = "standup-delay-b1/v1/audio.m4a"`, payload = seed `standup-delay-b1` đổi `id`); `afterAll` xóa `lesson_progress` của bài rồi xóa bài. Ca:
  1. Người học: mặc định `Phụ đề: Tiếng Anh`, thấy `Linh` và `Daniel`; bấm CC → `Song ngữ` thấy "Hôm qua tôi đã hoàn thành luồng đăng nhập."; phím `c` → Tắt (thấy dòng "Phụ đề đang tắt"); bấm CC tới Song ngữ, tải lại → vẫn Song ngữ; bật `Nối âm · trọng âm` → thấy `‿`; bấm câu 3 → `Câu 3/6` và đang phát.
  2. Đồng bộ: ở 0.5× rồi 1.25×, phát 3 s, lấy mẫu trong `requestAnimationFrame` (`audio.currentTime*1000` và `data-s/data-e` của `[data-active="true"]`): ≥ 20 mẫu có từ sáng, 0 mẫu lệch quá 100 ms.
  3. Tự cuộn: nhấn `ArrowRight` tới câu cuối → hàng `aria-current` nằm trọn trong khung.
  4. Admin (cấp quyền bằng `admin_user`): người học B có tiến độ `content_version = 1`; admin mở `/admin/lessons/<slug>/preview` thấy `phiên bản 1`; bật `Sửa timestamp`, chọn từ `Yesterday`, `Cuối từ tiến 10 ms` → `730 ms`; gõ `c` vào `Chữ của câu` không đổi chế độ phụ đề (xóa lại ký tự); `Lưu` → `Đã lưu phiên bản 2.` và banner `phiên bản 2`; DB: v2 `words[0].e = 730`, v1 vẫn `720`. Chọn `I`, `Đầu từ lùi 10 ms` hai lần → thấy "chồng lên từ trước", `Lưu` disabled. Người học B mở trang học → span `Yesterday` có `data-e="720"`; người học mới → `730`.
- [x] `architecture.md`: dòng trình phát (phụ đề, context, `captionScope`), editor + `transcript-save`, RPC `save_lesson_content`, `content_version`; ghi rủi ro "tạo lại audio trong DB phải xử lý media theo phiên bản". `design-system.md`: thêm `Captions`, `TranscriptEditor` vào bảng component.
- **Kiểm tra:** `node scripts/agents/verify.mjs lint types`. (E2E: điều phối viên chạy.)

## 8. Kiểm thử ↔ AC, trọng tâm review

| AC / trọng tâm | Kiểm thử |
| --- | --- |
| Lệch ≤ 100 ms mọi tốc độ | e2e ca 2; unit `wordIndexAt`; Safari kiểm tay |
| Tên người nói | unit `startsTurn`, `segmentsFromPayload`; e2e ca 1 |
| Song ngữ chữ nhỏ dưới câu | e2e ca 1 |
| Nối âm, trọng âm | e2e ca 1; unit `annotated`/`stress` |
| Nhớ chế độ theo lượt | unit `parseCaptionMode`; e2e tải lại |
| Sửa câu + timestamp 10 ms, phiên bản mới, chặn sai thứ tự | unit bước 3; pytest bước 6; pgTAP bước 5; e2e ca 4 |
| Người thường gọi action/RPC | `actions.test.ts`; pgTAP 42501 |
| `version` giả ở `/api/progress` | `route.test.ts`, `progress.test.ts` |
| Hai admin / tab cũ | pgTAP `stale_version`; `actions.test.ts`; pytest `createdAt` |
| Re-render 60 fps | `CaptionLine` memo (review code) + e2e ca 2 |
| Payload lạ, local không IPA | unit `segmentsFromPayload`, `alignWords` |
| Phím C/Space khi gõ trong ô | unit `keyAction`; e2e ca 4 |
| Thiếu cờ pipeline | `actions.test.ts` |

## 9. Lệnh xác minh cuối

`node scripts/agents/verify.mjs lint types test schema seed skills pipeline` phải đạt; `build` trong sandbox có thể treo — bỏ qua, điều phối viên chạy. Điều phối viên chạy thêm `npm run db:migrate`, `npm run db:test`, `npm run db:types`, e2e.

## 10. Không được làm

- Không thêm thư viện; không `db:reset`; không sửa migration baseline; không đụng `content/lessons/clarify-requirement-b1/`.
- Không để web ghi thẳng file JSON nội dung; không `update lesson_content` tại chỗ.
- Không đổi hành vi lặp câu/A–B/tốc độ/phím tắt hiện có của E03-US04.

## 11. Câu hỏi còn mở

(không có)

## Chặn (đã xử lý)

Điều phối viên đã sửa `src/features/admin/preview.test.ts`. Quy tắc chung: **được sửa test hiện có của file nằm trong bản đồ thay đổi** (ví dụ `*.test.ts` cạnh file nguồn, e2e cũ dùng các API đổi) khi kỳ vọng cũ lệch vì thay đổi theo spec — ghi Ruling, không dừng.
