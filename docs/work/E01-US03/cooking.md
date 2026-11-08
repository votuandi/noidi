---
id: E01-US03
status: implemented
implementer: codex
updated: 2026-11-08
pr: https://github.com/votuandi/noidi/pull/22
---

# Cooking · E01-US03 · Chú thích ngôn ngữ và từ vựng (tab Chú thích)

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:** pipeline chú thích (CMUdict → IPA + trọng âm, từ ghép, dạng yếu, nối âm, từ vựng có thời gian, trộn chỗ sửa tay) + một lượt LLM (dịch câu, nghĩa từ vựng, IPA đoán cho từ lạ); lệnh `lesson annotate | annotate-save | annotate-approve`, `annotate_gate_or_exit`; khóa/lịch sử `kind="annotate"`; nhà cung cấp LLM `fake` (chỉ khi `NOIDI_LLM_FAKE=1`); tab `/admin/lessons/[slug]/captions`; bước "Chú thích" trong thanh bước; preview local đọc chú thích; pytest, Vitest, e2e.

**Không làm:** đóng gói `lesson.json`, DB/kho (E01-US04); IPA giọng Anh/Ấn; sửa chú thích bản DB; `g2p_en`/nltk; đổi `lesson.schema.json`; migration.

## 2. Chuẩn bị (điều phối viên làm trước)

| Loại | Tên | Phiên bản / giá trị mẫu | Ghi chú |
| --- | --- | --- | --- |
| pip (uv) | `cmudict` | `1.1.3` (`cmudict>=1.1`) | **Đã cài**: `pipeline/pyproject.toml`, `pipeline/uv.lock` — không sửa |
| env | `NOIDI_LLM_FAKE` | `0` | thêm vào `.env.example` cạnh `NOIDI_TTS_FAKE`, chú thích "chỉ đúng 1 mới bật LLM giả (e2e)" |

### Sự thật đã kiểm

- `cmudict.dict()` trả `dict[str, list[list[str]]]`, khóa chữ thường, 126 052 mục; tải mất ~1 s → bọc `functools.lru_cache(maxsize=1)`. Giấy phép gói: GPL-3.0-or-later (chỉ dùng trong CLI local).
- Tra được: `yesterday` → `Y EH1 S T ER0 D EY2` (biến thể đầu), `i'm`, `we're`, `wanna`, `gonna`, `minh`, `ok`, `um`, `mandatory` → `M AE1 N D AH0 T AO2 R IY0`. **Không có:** `sign-up`, `priya`, `priya's`.
- Token `t` trong `audio/transcript.json` giữ dấu gạch nối và nháy (`sign-up`, `I'm`, `we're`), không có dấu câu ở hai đầu; id câu `s1…` trùng `lineId` của `script.json`.
- Cây làm việc có file nội dung người dùng chưa commit (`content/lessons/clarify-requirement-b1/**`) — không đụng, không xóa.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `pipeline/src/noidi_pipeline/lesson/data/arpabet_ipa.yaml`, `weak_forms.yaml`, `annotate.schema.json` | tạo | Bảng IPA, onset, dạng yếu; schema đầu ra LLM | 1, 3 |
| `pipeline/src/noidi_pipeline/lesson/phonetics.py` | tạo | Tra từ, IPA, trọng âm, dạng yếu, nối âm | 1 |
| `pipeline/src/noidi_pipeline/lesson/annotations.py` | tạo | Dựng/trộn/kiểm/lưu/duyệt chú thích, gate | 2 |
| `pipeline/src/noidi_pipeline/lesson/generator.py`, `providers.py` | sửa | Schema đầu ra tham số hóa; nhà cung cấp `fake` | 3 |
| `pipeline/src/noidi_pipeline/lesson/prompts/annotate.md`, `annotate_workflow.py` | tạo | Prompt + gọi LLM, kiểm kết quả | 3 |
| `src/features/admin/components/run-history.tsx` (+ component/test admin khác chỉ để hợp kiểu `RunEntry`/`RunLock` mới) | sửa | Hiện lượt `annotate`: nhà cung cấp · model · effort, "Ghi đè sửa tay" khi `overwriteManual`, số từ cần sửa (`review`), token — như dòng `script`. Được sửa mà không cần hỏi; ghi Ruling | 5 |
| `pipeline/tests/test_lesson_generator.py` | sửa | Test cũ chấp nhận `fake` (điều phối viên đã sửa; thông báo provider không hợp lệ chỉ liệt kê `fake` khi bật) | 3 |
| `pipeline/src/noidi_pipeline/lesson/runs.py`, `cli.py` | sửa | `kind="annotate"`; 3 lệnh mới | 4 |
| `pipeline/tests/test_lesson_phonetics.py`, `test_lesson_annotations.py`, `test_lesson_annotate_cli.py`, `lesson_fakes.py` | tạo/sửa | pytest | 1–4 |
| `src/features/admin/annotation-state.ts` (+ `.test.ts`) | tạo | Parse, trạng thái, segment cho player | 5 |
| `src/features/admin/pipeline/types.ts`, `runs.ts` (+ test) | sửa | Kiểu + `startAnnotateRun` | 5 |
| `src/features/admin/content-dir.ts`, `data.ts` | sửa | `captions` state, `getCaptionsTab`, preview trộn | 5 |
| `src/app/admin/lessons/actions.ts` (+ test) | sửa | `startAnnotate`, `saveAnnotations`, `approveAnnotations` | 6 |
| `src/content/admin.ts` | sửa | Chữ tab | 7 |
| `src/features/admin/components/lesson-steps.tsx`, `lesson-header.tsx`, `script-badge.tsx`, `script-run-panel.tsx` | sửa | Bước + badge + RunningScript nhận annotate | 7 |
| `src/features/admin/components/captions-run-panel.tsx`, `annotation-editor.tsx`, `captions-approve-panel.tsx` | tạo | UI tab | 7 |
| `src/app/admin/lessons/[slug]/captions/page.tsx` | tạo | Trang tab | 7 |
| `tests/e2e/e01-us03-annotate.spec.ts` | tạo | E2E | 8 |
| `.env.example`, `docs/context/architecture.md` | sửa | Biến mới, mô tả kiến trúc | 8 |

## 4. Dữ liệu

Không có DB. File mới `content/lessons/<slug>/annotations.json` (commit cùng nội dung; ghi bằng `write_json_atomic`):

```ts
type AnnotationWord = { t: string; ipa: string; ipaSource: "cmudict" | "compound" | "llm" | "manual" | "missing"; weak: boolean; linkNext: boolean; manual: ("ipa" | "weak" | "linkNext")[] };
type AnnotationSegment = { id: string; vi: string; viManual: boolean; words: AnnotationWord[] };
type AnnotationVocab = { term: string; ipa: string; vi: string; segmentId: string; startMs: number | null; endMs: number | null };
type Annotations = {
  transcriptSha256: string;               // transcript_hash(), xem Bước 2
  generator: { provider: string; model: string; effort: string; createdAt: string; inputTokens: number; outputTokens: number };
  segments: AnnotationSegment[];          // cùng thứ tự, cùng số từ với transcript.lines
  vocab: AnnotationVocab[]; vocabManual: boolean;
  status: "draft" | "approved"; approval?: { by: string; at: string; sha256: string };
};
```

`ipa` rỗng ⇔ `ipaSource="missing"`. "Cần sửa tay" = từ có `ipaSource ∈ {llm, missing}`. `startMs=null` ⇔ không tìm thấy term trong câu.

## 5. API / hợp đồng

CLI (in một dòng JSON cuối khi `--json`, theo `_emit` của `cli.py`):

| Lệnh | Vào | Ra | Mã thoát |
| --- | --- | --- | --- |
| `lesson annotate <slug> [--root] [--provider] [--model] [--effort] [--overwrite-manual] [--run-id]` | — | chữ: `Câu: N · Cần sửa tay: M`, `Token: vào X · ra Y` | 0 ok · 2 lỗi · 3 audio chưa duyệt (`audio_gate_or_exit`, trước khi lấy khóa) |
| `lesson annotate-save <slug> --input - --json [--root]` | stdin `AnnotationEdits` | `{ok:true,state}` / `{ok:false,error}` | 0 / 2 |
| `lesson annotate-approve <slug> --by <email> --json [--root]` | — | `{ok:true,state:"approved"}` / `{ok:false,error,issues}` | 0 / 1 (còn vấn đề) / 2 |

```ts
type AnnotationEdits = {
  segments: { id: string; vi: string; words: { ipa: string; weak: boolean; linkNext: boolean; confirmed: boolean }[] }[];
  vocab: { term: string; ipa: string; vi: string; segmentId: string }[];
};
```

Server actions (`src/app/admin/lessons/actions.ts`, đều `requireAdmin("/admin/lessons")` rồi `gate(slug)`): `startAnnotate(_prev, form)`, `saveAnnotations(_prev, form)`, `approveAnnotations(_prev, form)` → `ActionState`.

## 6. UI spec

### Tab Chú thích — `src/app/admin/lessons/[slug]/captions/page.tsx`

Khung giống `audio/page.tsx`: `LessonHeader current="captions"` → khối trạng thái/chạy → (nếu có chú thích) `AnnotationEditor` → `CaptionsApprovePanel` → `RunHistory`. Mọi khối cách nhau `gap-8` (do `AdminPage`).

```
375 px
┌─────────────────────────────┐
│ [Brief][Kịch bản][Audio✓][Chú thích]…│ (cuộn ngang)
│ ┌ Chạy ──────────────────┐ │
│ │ Nhà cung cấp ▾ Model Effort▾│ (1 cột; sm: 3 cột)
│ │ ☐ Ghi đè cả 3 chỗ đã sửa tay │
│ │ (Tạo chú thích)           │
│ └────────────────────────┘ │
│ Cần sửa tay (2)              │
│  Priya · s2  [ˈpriːjə ] ☐Đã kiểm│
│ Câu                          │
│  A  Hi Minh. Do you‿have…    │ text-lg, lang=en
│     /haɪ mɪn duː jə …/       │ text-sm ink-soft
│     [Bản dịch tiếng Việt___] │ textarea
│     ▸ Sửa từ                 │ <details>
│ Từ vựng (8/10)               │
│  [term][IPA][nghĩa][s4▾] ▶ ✕ │ (xếp dọc ở 375)
│  (+ Thêm từ)                 │
│ [Lưu]                        │
│ (Xem song ngữ) → player      │
│ Duyệt …                      │
└─────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Lưới | Khối trong `LessonSection` (đã có, tiêu đề `font-display text-2xl font-bold`). Bảng câu: danh sách `<ol>` `flex flex-col gap-4`, mỗi câu thẻ `rounded-2xl border border-ink/10 bg-white p-4 sm:p-5`. Từ vựng: mỗi dòng `grid gap-3 rounded-2xl bg-mist p-4 md:grid-cols-[1fr_1fr_1.5fr_6rem_auto]`. Lưới Sửa từ: `grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3`, mỗi ô `rounded-xl bg-mist p-3` |
| Ô nhập | Lớp như `script-run-panel.tsx` hằng `input`: `mt-1.5 min-h-11 w-full rounded-xl border border-ink/20 bg-white px-4 text-base text-ink`; textarea thêm `py-3`, `rows={2}`. IPA: thêm `font-mono` |
| Màu | Chữ `text-ink`, phụ `text-ink-soft`; câu thiếu bản dịch: viền `border-bad` + dòng `text-sm text-bad` có icon `CircleAlert`; IPA đoán: nhãn `rounded-full bg-sun/60 px-2 text-xs font-semibold` chữ "LLM đoán"; thiếu: nhãn `bg-bad text-white` chữ "Thiếu IPA" |
| Kiểu chữ | Câu tiếng Anh `text-lg leading-relaxed` + `lang="en"`; dấu từ dùng như `Captions`: trọng âm `font-bold`, dạng yếu `text-ink-soft`, nối âm `‿` `text-azure` (aria-hidden); IPA `font-mono text-sm text-ink-soft` bọc `/…/`, các từ cách bởi dấu cách |
| Component dùng lại | `Button` (`@/components/ui/button`), `StateNotice`, `LessonSection`, `RunPoller`, `RunHistory`, `RunningScript`, `LessonPlayer` + `Captions`, `ButtonLink` |
| Nút | Lưu: `Button tone="blue" type="submit"`; Tạo/Tạo lại: `tone="blue"`; Duyệt: `tone="orange"`; Thêm từ, Xem song ngữ: `tone="mist"`; Nghe (▶ icon `Play`) và Xóa (✕ icon `Trash2`): nút tròn `size-11 rounded-full bg-white text-ink hover:bg-azure/10` có `aria-label` |
| Trạng thái | Khóa (audio chưa duyệt) → `StateNotice` + `ButtonLink tone="mist"` "Mở tab Audio". Cờ tắt → `StateNotice` `adminCopy.pipeline.localHint`, editor chỉ đọc (input `disabled`, ẩn Lưu/Thêm/Xóa), approval chỉ đọc. Đang chạy annotate → `RunningScript` (nhãn nhà cung cấp) + poller, ẩn editor. Lượt khác chạy → `StateNotice` "otherRun" + `RunPoller`. Lỗi đọc file → `StateNotice tone="error"` "invalid". Chưa có → `StateNotice` "missing". Cũ → `StateNotice` "stale" trên editor, ẩn Duyệt. Đang lưu: nút "Đang lưu…" disabled. Lưu xong: `role="status"` "Đã lưu." Lỗi lưu: `StateNotice tone="error"` với `state.error`. Lượt trước lỗi → khối Thử lại như `RetryRun` |
| Ghi đè | Ô chọn "Ghi đè cả {n} chỗ đã sửa tay" chỉ hiện khi đã có chú thích và n > 0 (n = số `viManual` + số từ có `manual` không rỗng + (vocabManual ? 1 : 0)). Bấm Tạo lại luôn mở `<dialog>` như `ScriptRunPanel`; nội dung theo ô chọn |
| Xem song ngữ | Nút mở player bên dưới (state `open`), cuộn tới (`scrollIntoView({block:"start", behavior: reduced ? "auto" : "smooth"})`). Player: `LessonPlayer captionScope="captions"` với `annotated: true`, children = `<ForceBilingual /><Captions />` (`ForceBilingual` gọi `usePlayer().setCaptionMode("bi")` một lần khi mount, trả `null`). Dữ liệu = bản đã lưu; dưới nút ghi `text-sm text-ink-soft` "Song ngữ dùng bản đã lưu." |
| Nghe từ vựng | `AnnotationEditor` giữ một `<audio preload="none">` (src audio của tab); ▶ đặt `currentTime=startMs/1000`, `play()`, dừng khi `currentTime*1000 >= endMs` (kiểm bằng `requestAnimationFrame`, hủy khi unmount/bấm lại). Disabled khi `startMs === null` |
| Responsive | 375: mọi lưới 1 cột, dòng vocab xếp dọc, nút Nghe/Xóa nằm cùng hàng cuối; 768: run panel 3 cột, Sửa từ 2 cột, vocab 5 cột; 1280: Sửa từ 3 cột, nội dung tối đa `max-w-4xl` |
| Chuyển động | Chỉ `<details>` mặc định và spinner có sẵn (`motion-reduce:animate-none`); không thêm animation |
| A11y | Mỗi input có `<label>` (sr-only khi lặp: "Bản dịch câu s3", "IPA của từ Priya (s2)", "Dạng yếu: to", "Nối âm: take"); checkbox `size-5 accent-azure` trong label `min-h-11`; vùng chạm ≥ 44 px; nhãn LLM đoán/Thiếu có chữ (không chỉ màu); `aria-describedby` cho câu lỗi |

Chữ (thêm vào `adminCopy.captionsTab`, `adminCopy.captionsBadges`, `adminCopy.steps` đã có `captions`):

- `locked`: "Duyệt audio trước khi tạo chú thích." · `openAudio`: "Mở tab Audio"
- `missing`: "Chưa có chú thích. Chọn nhà cung cấp rồi bấm Tạo chú thích."
- `generate`: "Tạo chú thích" · `regenerate`: "Tạo lại chú thích" · `running`: "Đang tạo chú thích…"
- `overwrite(n)`: `Ghi đè cả ${n} chỗ đã sửa tay`
- `confirmTitle`: "Tạo lại chú thích?" · `confirmKeep`: "Chỗ đã sửa tay được giữ nguyên; phần còn lại được tạo lại và cần duyệt lại." · `confirmOverwrite`: "Mọi chỗ đã sửa tay sẽ bị ghi đè và cần duyệt lại." · `confirm`: "Tạo lại" · `cancel`: "Hủy"
- `otherRun`: "Bài đang chạy một lượt khác; chờ xong rồi tạo chú thích."
- `invalid`: "Không đọc được annotations.json. Tạo lại chú thích." · `stale`: "Audio đã đổi sau khi tạo chú thích. Tạo lại chú thích (chỗ sửa tay còn khớp được giữ) trước khi duyệt."
- `dialect`: "IPA theo giọng Mỹ (CMUdict)."
- `review`: "Cần sửa tay" · `reviewEmpty`: "Không còn từ cần sửa." · `guess`: "LLM đoán" · `noIpa`: "Thiếu IPA" · `confirmed`: "Đã kiểm" · `inSentence(id)`: `Câu ${id}`
- `sentences`: "Câu" · `translation(id)`: `Bản dịch câu ${id}` · `missingVi`: "Thiếu bản dịch." · `editWords`: "Sửa từ" · `ipaOf(t, id)`: `IPA của từ ${t} (${id})` · `weak`: "Dạng yếu" · `link`: "Nối âm"
- `vocab`: "Từ vựng" · `vocabCount(n)`: `${n}/10 mục (cần 6–10)` · `term`: "Từ/cụm" · `vocabIpa`: "IPA" · `meaning`: "Nghĩa theo ngữ cảnh" · `sentence`: "Câu" · `addVocab`: "Thêm từ" · `play(term)`: `Nghe “${term}”` · `remove(term)`: `Xóa “${term}”` · `notFound(term, id)`: `Không tìm thấy “${term}” trong câu ${id}.`
- `save`: "Lưu" · `saving`: "Đang lưu…" · `saved`: "Đã lưu."
- `bilingual`: "Xem song ngữ" · `bilingualNote`: "Song ngữ dùng bản đã lưu."
- `checklist`: "Kiểm tra trước khi duyệt" · `checks`: ["Đã nghe hết bài ở chế độ Song ngữ", "Bản dịch đúng nghĩa trong ngữ cảnh công việc", "Từ vựng đúng câu và đúng đoạn audio"] · `approve`: "Duyệt chú thích" · `approving`: "Đang duyệt…" · `approvedBy(by, at)`: `Chú thích đã duyệt bởi ${by} lúc ${at}.` · `modified`: "Chú thích đã sửa sau khi duyệt; duyệt lại." · `cliHint(slug)`: `lesson annotate-approve ${slug} --by <tên>`
- `captionsBadges`: `{ missing: "Chưa có chú thích", draft: "Chú thích · nháp", approved: "Chú thích đã duyệt", modified: "Chú thích sửa sau duyệt", stale: "Chú thích cũ so với audio", invalid: "Lỗi đọc chú thích" }`

## 7. Các bước thực hiện

### Bước 1 — Ngữ âm thuần (`phonetics.py`)

- [x] Xong
- **File:** `data/arpabet_ipa.yaml`, `data/weak_forms.yaml`, `phonetics.py`, `tests/test_lesson_phonetics.py` (tạo).
- **Tạo ra:** `normalize(token: str) -> str` (chữ thường, `’`→`'`, bỏ ký tự không phải chữ/số ở hai đầu); `arpabet_to_ipa(phones: list[str]) -> str`; `lookup(token: str) -> tuple[str, Literal["cmudict","compound","missing"]]` (IPA dạng mạnh, có dấu trọng âm, `""` khi missing); `word_spans(text: str, words: list[str]) -> list[tuple[int,int]]`; `annotate_words(text: str, tokens: list[str]) -> list[dict]` trả `{t, ipa, ipaSource, weak, linkNext, manual: []}`; `starts_with_vowel(ipa) -> bool`, `ends_with_consonant(ipa) -> bool`; `links(text, spans, i, ipa_i, ipa_next) -> bool`.
- **Làm gì:**
  - `arpabet_ipa.yaml`: `vowels` — AA ɑ, AE æ, AH1/AH2 ʌ, AH0 ə, AO ɔ, AW aʊ, AY aɪ, EH e, ER1/ER2 ɜr, ER0 ər, EY eɪ, IH ɪ, IY i, OW oʊ, OY ɔɪ, UH ʊ, UW u; `consonants` — B b, CH tʃ, D d, DH ð, F f, G ɡ, HH h, JH dʒ, K k, L l, M m, N n, NG ŋ, P p, R r, S s, SH ʃ, T t, TH θ, V v, W w, Y j, Z z, ZH ʒ; `onsets` — mọi phụ âm đơn trừ NG, cộng: P L, B L, K L, G L, F L, S L, P R, B R, T R, D R, K R, G R, F R, TH R, SH R, T W, D W, K W, G W, S W, S P, S T, S K, S M, S N, S P L, S P R, S T R, S K R, S K W.
  - Trọng âm: dùng biến thể đầu của CMUdict. Âm tiết có nguyên âm số 1 → `ˈ`, số 2 → `ˌ`, đặt trước onset dài nhất hợp lệ của cụm phụ âm đứng trước nguyên âm đó (cụm đầu từ: đặt ở đầu từ). Từ không có nguyên âm số 1/2 → không dấu. Ví dụ phải đúng: `yesterday` → `ˈjestərˌdeɪ`, `mandatory` → `ˈmændəˌtɔri`, `take` → `ˈteɪk`, `a` → `ə`.
  - Từ ghép: token chứa `-` và không có trong từ điển → tra từng phần; đủ cả → nối liền, giữ `ˈ` của phần đầu, các `ˈ` sau đổi thành `ˌ`, nguồn `compound` (`sign-up` → `ˈsaɪnˌʌp`). Đuôi `'s` không có trong từ điển → tra gốc, thêm `ɪz` sau s/z/ʃ/ʒ/tʃ/dʒ, `s` sau p/t/k/f/θ, còn lại `z`; nguồn `compound`. Còn lại → `("", "missing")`.
  - `weak_forms.yaml`: `{word: {weak: IPA, beforeVowel?: IPA}}` cho: a ə, an ən, the ðə (beforeVowel ði), and ən, but bət, or ər, as əz, at ət, for fər, from frəm, of əv, to tə (beforeVowel tu), than ðən, some səm, can kən, could kəd, would wəd, should ʃəd, must məst, do də, does dəz, was wəz, were wər, are ər, am əm, been bɪn, them ðəm, her hər, your jər, us əs. **Không** có have/has/had.
  - `annotate_words`: với mỗi token: `lookup`; nếu `normalize(t)` có trong bảng yếu **và** không phải từ cuối câu **và** sau từ đó trong `text` (đến từ kế) không có ký tự dấu câu `[,.;:!?…—–"()]` → `weak=True`, `ipa` = `beforeVowel` khi từ kế bắt đầu bằng nguyên âm (theo `starts_with_vowel` của IPA từ kế) nếu có, ngược lại `weak`; nguồn giữ `cmudict`. `linkNext` = có từ kế, giữa hai span chỉ có khoảng trắng, `ends_with_consonant(ipa_i)` và `starts_with_vowel(ipa_next)`. Nguyên âm IPA (sau khi bỏ `ˈˌ`): ký tự đầu thuộc `aeiouæɑɒɔəɛɜɝɚɪʊʌ`; phụ âm cuối: ký tự cuối (bỏ `ː`) không thuộc tập đó. IPA rỗng → không nối, không yếu.
  - `word_spans`: tìm tuần tự không phân biệt hoa thường (như `audio.align_words`), không tìm thấy → `ValueError`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs pipeline` → pytest xanh, gồm: các ví dụ trọng âm trên; `sign-up`/`Priya's` → compound/missing đúng; "talk about" nối, "talk, about" không; "to" giữa câu yếu `tə`, "to an" → `tu`; "for?" cuối câu không yếu; "I'm" tra được; token số `9` → missing.
- **AC:** 1, 2, 5

### Bước 2 — Dữ liệu chú thích (`annotations.py`)

- [x] Xong
- **File:** `annotations.py`, `tests/test_lesson_annotations.py` (tạo).
- **Dùng:** `annotate_words`, `lookup`, `normalize` (Bước 1); `approval.content_hash/approval_state/approve`; `audio.read_transcript/audio_state/AudioError`; `workflow.write_json_atomic`.
- **Tạo ra:**
  - `class AnnotationError(Exception)`
  - `transcript_hash(transcript: dict) -> str` = sha256 của `json.dumps([{"id","text","words":[{"t","s","e"}]} …], ensure_ascii=False, sort_keys=True, separators=(",",":"))` (chỉ các khóa đó, theo thứ tự `lines`).
  - `base_annotations(transcript: dict, script: dict) -> tuple[dict, list[str]]` → bản nháp chưa có `vi`/nghĩa (segments với `vi:""`, vocab từ `script["vocab"]` với `segmentId=lineId`, `vi:""`) + danh sách từ `missing` duy nhất (theo `normalize`, giữ thứ tự gặp).
  - `locate_vocab(term: str, segment_words: list[dict]) -> tuple[int, int] | None`: tách term theo khoảng trắng và `-`; tách mỗi `t` theo `-` thành từ con (giữ chỉ số từ gốc); so khớp dãy liên tiếp theo `normalize`; trả (chỉ số từ đầu, chỉ số từ cuối).
  - `vocab_fields(item, transcript_line) -> dict`: `startMs/endMs` từ `s` từ đầu/`e` từ cuối (None khi không thấy); `ipa` mặc định = nối bằng dấu cách IPA **dạng mạnh** (`lookup`) của từng từ con, từ con missing → dùng `ipa` của từ trong câu.
  - `merge(new: dict, old: dict | None, overwrite_manual: bool) -> dict`: không `old` hoặc `overwrite_manual` → `new`. Ngược lại: `viManual` của câu cùng id → giữ `vi`; từ cùng id câu + cùng chỉ số + cùng `t` (phân biệt hoa thường) có `manual` → giữ các trường trong `manual` (và `ipaSource="manual"` nếu có `ipa`); `old.vocabManual` → giữ nguyên danh sách vocab cũ (tính lại `startMs/endMs`) và `vocabManual=True`.
  - `annotation_state(folder, transcript) -> Literal["missing","invalid","stale","draft","approved","modified"]` (invalid khi JSON hỏng, thiếu khóa, số câu/số từ lệch transcript).
  - `annotation_issues(ann: dict) -> list[dict]` `{code, message, segmentId?, wordIndex?}` với code `ipa-missing`, `ipa-guess`, `vi-missing`, `vocab-count`, `vocab-not-found`, `vocab-empty` (term/vi/ipa rỗng).
  - `apply_annotation_edits(ann: dict, transcript: dict, edits: dict) -> dict` — kiểm: đúng số câu/id theo thứ tự, đúng số từ mỗi câu; `vi` ≤ 500, `ipa` ≤ 80, `term` ≤ 60, vocab `vi` ≤ 120, vocab ≤ 10 mục, `segmentId` có trong transcript; mọi chuỗi `strip()`, cấm ký tự điều khiển (`\x00-\x1f\x7f`) → `AnnotationError("…")` tiếng Việt. Đổi `vi` → `viManual=True`; đổi `ipa` → `manual` thêm `"ipa"`, `ipaSource` = `"manual"` (hoặc `"missing"` khi rỗng); `confirmed=True` với từ `llm` → `ipaSource="manual"`, thêm `"ipa"`; đổi `weak`/`linkNext` → thêm vào `manual`. Vocab khác bản cũ (so `term, ipa, vi, segmentId`) → `vocabManual=True`, tính lại thời gian bằng `vocab_fields` (giữ `ipa` người nhập). Kết quả về nháp (bỏ `status/approval`, `status="draft"`).
  - `approve_annotations(folder, transcript, by, now) -> dict`: state phải `draft`/`modified` (approved → trả nguyên), issues rỗng, `by` không rỗng; dùng `approval.approve(..., None, now)`.
  - `require_approved_annotations(folder) -> dict` (raise `AnnotationError`) và `annotate_gate_or_exit(folder) -> dict` (gọi `audio_gate_or_exit` trước; lỗi → in stderr, `typer.Exit(3)`).
- **Kiểm tra xong bước:** pytest: hash ổn định khi đổi `status` transcript; trộn giữ `vi` tay, bỏ chỗ sửa khi `t` đổi, `overwrite_manual` ghi đè; vocab cụm nhiều từ (`sign-up form` khớp 2 từ), term không thấy → `startMs None` + issue; edits xấu (sai số câu, IPA 81 ký tự, `\x07`, 11 vocab, `segmentId` lạ) → `AnnotationError`; approve chặn khi còn issue.
- **AC:** 4, 5, 6

### Bước 3 — LLM: schema tham số, prompt, `fake`

- [x] Xong
- **File:** `generator.py`, `providers.py`, `annotate_workflow.py`, `prompts/annotate.md`, `data/annotate.schema.json` (tạo/sửa), `tests/lesson_fakes.py` (sửa), test trong `test_lesson_annotations.py`.
- **Tạo ra:** `ScriptGenerator.complete(self, system: str, user: str, schema: dict | None = None) -> tuple[dict, dict]` (Protocol + 3 adapter + `FakeGenerator` test). `schema=None` → hành vi cũ y nguyên. Có schema: Anthropic/Gemini dùng `anthropic.transform_schema(schema)`, OpenAI `name="lesson_annotation"`; `_parse_output(text, keys)` kiểm `set(data) == set(keys)` với `keys = schema["required"]`, thông báo "Model phải trả đúng các trường " + ", ".join(keys) + ".". `generate_annotations(transcript: dict, script: dict, generator, *, previous: dict | None, overwrite_manual: bool, meta: dict, now) -> tuple[dict, dict]` (ann, usage).
- **Làm gì:**
  - `annotate.schema.json` (draft-07, `additionalProperties:false`, mọi khóa required): `translations: [{id: SegmentId, vi: string 1–500}]`, `vocab: [{term: string, vi: string 1–120}]`, `ipa: [{word: string, ipa: string 1–80}]`.
  - User message = `json.dumps({"cefr", "segments":[{"id","speaker","text"}], "vocab":[{"term","segmentId","sentence"}], "unknownWords":[…]}, ensure_ascii=False)`; khi `previous.vocabManual` và không ghi đè → `vocab: []`.
  - `prompts/annotate.md` (tiếng Anh, ngắn): dịch từng câu sang tiếng Việt tự nhiên trong ngữ cảnh công sở IT, giữ tên riêng và thuật ngữ quen dùng (deadline, sprint…), không thêm ý; nghĩa từ vựng ≤ 120 ký tự đúng nghĩa trong câu chứa nó; IPA giọng Mỹ cho từng `unknownWords` (có `ˈ`); trả đúng schema, mỗi id/term đúng một lần.
  - Kiểm đầu ra: id `translations` phải trùng đúng tập id câu (thiếu/thừa/trùng → `GenerationError("LLM trả thiếu hoặc thừa bản dịch câu.")`); term vocab trùng đúng tập term gửi đi (so `normalize`); `ipa.word` ngoài `unknownWords` bỏ qua; từ unknown không có IPA → giữ `missing`. IPA LLM áp cho mọi từ có `normalize` trùng, nguồn `llm`, rồi tính lại `weak/linkNext` cho câu (gọi lại logic Bước 1 với IPA mới). Sau đó `merge(…, previous, overwrite_manual)`, gắn `transcriptSha256`, `generator={provider, model, effort, createdAt, inputTokens, outputTokens}`, `status="draft"`.
  - `providers.py`: `fake_enabled() -> bool` = `os.environ.get("NOIDI_LLM_FAKE") == "1"`. `PROVIDER_INFO` thêm `"fake": ProviderInfo("Giả lập (test)", "", "fake")`; `resolve_provider`: `fake` khi chưa bật → `GenerationError("Nhà cung cấp giả chỉ bật khi NOIDI_LLM_FAKE=1.")`, bỏ kiểm khóa cho `fake`; `options_payload` chỉ liệt kê `fake` khi bật (`hasKey: true`). `generator.py`: `FakeLLMGenerator.complete` — `schema` None → `GenerationError("Nhà cung cấp giả chỉ dùng cho chú thích.")`; có schema → đọc JSON user, trả `translations=[{id, vi: f"Bản dịch {id}"}]`, `vocab=[{term, vi: f"Nghĩa của {term}"}]`, `ipa=[{word, ipa: "ˈtest"}]`, usage `{0,0}`; thêm vào `PROVIDERS` (giữ thứ tự zip đúng).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs pipeline` → test cũ của generator/kịch bản vẫn xanh; test mới: thiếu id câu → `GenerationError`; `fake` khi thiếu biến → lỗi và không có trong `options_payload`; với biến → có, `hasKey` true.
- **AC:** 1, 3, 4

### Bước 4 — CLI và khóa

- [x] Xong
- **File:** `runs.py`, `cli.py` (sửa), `tests/test_lesson_annotate_cli.py` (tạo; mẫu `test_lesson_audio_cli.py`).
- **Làm gì:**
  - `runs.py`: `pipeline_run(kind: Literal["script","audio","annotate"], …)`; `entry_from_lock` nhánh `annotate` → `{runId, kind:"annotate", source, provider, model, effort, overwriteManual, startedAt, finishedAt, result, review: None, inputTokens: None, outputTokens: None, message, retryable}`; `RunRecorder.succeed_annotate(review: int, usage: dict)`.
  - `annotate`: `audio_gate_or_exit` → resolve provider (lỗi ghi `run.fail`, như `script`) → `pipeline_run(kind="annotate", fields=dict(provider, model, effort, overwriteManual))` → đọc annotations cũ (hỏng → coi như không có) → `generate_annotations` → `write_json_atomic(folder/"annotations.json")` → `succeed_annotate(len(issues ipa-guess+ipa-missing), usage)`. `GenerationError` → `run.fail(msg, True)`; `OSError` → "Không ghi được chú thích; kiểm tra quyền ghi." (`False`). Không ghi file khi lỗi.
  - `annotate-save`: `_json_folder`, `_unlocked(folder, True)`, cần transcript + annotations hợp lệ, state ≠ stale (stale → "Audio đã đổi; tạo lại chú thích trước khi sửa."), `apply_annotation_edits`, ghi; emit `{ok, state:"draft"}`.
  - `annotate-approve`: `_unlocked`, audio phải `approved` (dùng `audio_state` + `require_approved_script`, lỗi → `{ok:false,error}` mã 2), issues → `{ok:false, error:f"Còn {n} vấn đề; sửa trước khi duyệt.", issues}` mã 1.
- **Kiểm tra xong bước:** pytest dùng `FakeGenerator` + transcript fixture dựng tay: annotate khi audio chưa duyệt → mã 3, không có lock; chạy được → file có đủ câu, `runs.jsonl` dòng `kind:"annotate"`; đang có khóa → save/approve báo khóa; save rồi annotate lại (không ghi đè) giữ `vi` tay, có `--overwrite-manual` thì mất; approve thành công → `annotate_gate_or_exit` trả dữ liệu.
- **AC:** 6, 7

### Bước 5 — Web: kiểu, trạng thái, DAL

- [x] Xong
- **File:** `src/features/admin/annotation-state.ts` (+ `.test.ts`), `pipeline/types.ts`, `pipeline/runs.ts` (+ `runs.test.ts`), `content-dir.ts`, `data.ts`.
- **Tạo ra:**
  - `annotation-state.ts`: kiểu `AnnotationView` (Mục 4, `approval` không có `sha256`), `AnnotationState`; `parseAnnotations(value: unknown): AnnotationView | null` (kiểm chặt như `parseAudioTranscript`); `transcriptHash(lines: AudioView["lines"]): string` (dùng `canonicalJson` của `script-state.ts`, cùng cấu trúc Bước 2 — test với một hash Python cố định chép từ pytest); `annotationState(raw, view, lines | null): AnnotationState` (approved/modified dùng `scriptContentHash(raw)`); `annotatedSegments(lines, speakers, view): PlayerSegment[]` (như `localSegments` nhưng `vi`, `stress: ipa.includes("ˈ")`, `weak`, `linkNext` từ view); `reviewWords(view)`; `manualCount(view): number`.
  - `types.ts`: `AnnotateLock = { runId; kind: "annotate"; source; provider; model; effort; overwriteManual: boolean; startedAt; heartbeatAt }`, `AnnotateRunEntry` (Bước 4), thêm vào `RunLock`/`RunEntry`.
  - `runs.ts`: `entry()` và `isEntry()` nhận `annotate` (kiểm `typeof model === "string"`); `startAnnotateRun(root, slug, p: { provider; model; effort; overwriteManual })` → args `["annotate", slug, "--root", root, "--provider", p.provider, "--model", p.model, "--effort", p.effort, ...(p.overwriteManual ? ["--overwrite-manual"] : [])]`.
  - `content-dir.ts`: `ProductionLessonSummary.captions: AnnotationState` đọc `annotations.json` trong `detail()` (thêm vào `Promise.all`).
  - `data.ts`: `getCaptionsTab(slug)` theo mẫu `getAudioTab` (requireAdmin path `/admin/lessons/${slug}/captions`; `Promise.all`: lesson, `readRunState(root, slug, "annotate")`, transcript, annotations, `enabled ? getPipelineOptions() : null`) trả `{ lesson, active, history: AnnotateRunEntry[], audio, audioState, annotations, annotationState, options, enabled }`. `getPreviewLesson` nhánh local: đọc thêm annotations; trạng thái ∈ draft/approved/modified → `annotatedSegments` + `annotated: true`.
- **Skill:** `react-best-practices`: `async-parallel` (gộp đọc file vào một `Promise.all`), `server-serialization` (chỉ truyền view đã parse, không truyền raw).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types test` → xanh; test: parse từ chối thiếu khóa/số sai; stale khi lines đổi; preview trộn `vi` + `annotated:true`, không trộn khi stale; `readRunState(..., "annotate")` lọc đúng.
- **AC:** 7, Kỳ vọng song ngữ

### Bước 6 — Server actions

- [x] Xong
- **File:** `src/app/admin/lessons/actions.ts` (+ `actions.test.ts`).
- **Làm gì:** `startAnnotate` như `startScript` (kiểm MODEL_PATTERN, EFFORTS, provider có `hasKey` trong `getPipelineOptions`), thêm: `readLesson(...)` phải `data.audio === "approved"` → ngược lại `errorState(adminCopy.captionsTab.locked)`; `overwriteManual = text(form,"overwrite") === "1"`. `saveAnnotations` dựng `AnnotationEdits` từ form: `segmentIds` (getAll), `vi:${id}`, `wordCount:${id}`, với i < wordCount: `ipa:${id}:${i}`, `weak:${id}:${i}`/`link:${id}:${i}`/`confirm:${id}:${i}` (= "1" ⇔ true); vocab mảng song song `vocabTerm`, `vocabIpa`, `vocabVi`, `vocabSegment`; `wordCount` không phải số nguyên 1–200 → lỗi "Dữ liệu chú thích không hợp lệ."; gọi `runPipeline(["annotate-save", slug, "--input", "-", "--json", "--root", contentRoot()], edits)`; ok → `refresh()`, `{status:"saved"}`. `approveAnnotations`: đủ 3 checkbox `check0..2` = "1" (thiếu → "Đánh dấu đủ 3 mục kiểm tra trước khi duyệt."), `runPipeline(["annotate-approve", slug, "--json", "--by", user.email, "--root", contentRoot()])`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → test mới: cờ tắt → "Chỉ chạy được ở máy local." và không gọi pipeline; không admin → `requireAdmin` chặn (mock như test hiện có); audio chưa duyệt → `locked`; save dựng đúng JSON (checkbox vắng = false); approve thiếu checkbox → lỗi.
- **AC:** 6, 7

### Bước 7 — UI tab

- [ ] Xong
- **File:** `content/admin.ts`, `lesson-steps.tsx`, `lesson-header.tsx`, `script-badge.tsx`, `script-run-panel.tsx` (sửa); `captions-run-panel.tsx`, `annotation-editor.tsx`, `captions-approve-panel.tsx`, `src/app/admin/lessons/[slug]/captions/page.tsx` (tạo).
- **Làm gì:**
  - `LessonSteps`: prop `captionsState: AnnotationState`; `current` thêm `"captions"`; mảng link `["brief","script","audio","captions"]`, dấu ✓ khi `captionsState === "approved"`; chỉ `test`, `publish` còn "Sắp có". `LessonHeader`: `current` thêm `"captions"`, truyền `result.data.captions`, hiện `CaptionsBadge` khi `current === "captions"`.
  - `script-badge.tsx`: `CaptionsBadge({ state })` theo mẫu `AudioBadge`, chữ `captionsBadges`.
  - `RunningScript`: nhận `run: ScriptLock | AnnotateLock`, hiện `run.model` cho cả hai.
  - `CaptionsRunPanel({ slug, options, hasAnnotations, manualCount, latest })` + retry: dựng theo `ScriptRunPanel` (Mục 6 "Ghi đè"); input ẩn `overwrite`.
  - `AnnotationEditor({ slug, view, audioUrl, editable, player })` (`"use client"`): một `<form>` `useActionState(saveAnnotations)`; khối Cần sửa tay → Câu → Từ vựng → Lưu; input ẩn `segmentIds`, `wordCount:${id}`; mọi input từ luôn render (lưới Sửa từ trong `<details>` nên vẫn gửi đi); ô IPA của từ trong Cần sửa tay và trong lưới là **cùng một field** → chỉ render ở Cần sửa tay cho từ cần sửa, lưới hiển thị chữ "Sửa ở mục Cần sửa tay" cho từ đó. Vocab là state mảng `{key, term, ipa, vi, segmentId}` (key `crypto.randomUUID()`), Thêm tắt khi đủ 10. Xem song ngữ theo Mục 6 với `player: PlayerLesson` dựng ở server bằng `annotatedSegments`.
  - `CaptionsApprovePanel` theo `AudioApprovePanel` (không có ô lý do; badge `CaptionsBadge`; stale → `StateNotice` stale; trả lỗi `issues` → liệt kê `message` trong `StateNotice tone="error"`).
  - `page.tsx` theo `audio/page.tsx` và Mục 6; `export const metadata = { title: adminCopy.lessonMetadataTitle }`; bọc `Suspense`.
- **Skill:** `react-best-practices`: `server-serialization`, `rerender-functional-setstate` (cập nhật mảng vocab); `composition-patterns`: `architecture-avoid-boolean-props` (tách `CaptionsApprovalReadOnly` thay vì cờ `readOnly` cho panel duyệt).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test build` → xanh.
- **AC:** 1–7 (UI), Kỳ vọng

### Bước 8 — E2E và tài liệu

- [x] Xong
- **File:** `tests/e2e/e01-us03-annotate.spec.ts`, `.env.example`, `docs/context/architecture.md`.
- **Làm gì:** spec theo mẫu `e01-us02-audio.spec.ts`; `test.skip` khi thiếu một trong `NOIDI_ADMIN_PIPELINE=1`, `NOIDI_TTS_FAKE=1`, `NOIDI_LLM_FAKE=1`. Chuẩn bị bằng CLI: brief + script fixture B1, `approve`, `audio <slug> --provider fake`, `audio-approve --by e2e --accept-warnings e2e`. Kịch bản: mở `/captions` → chọn "Giả lập (test)" → Tạo chú thích → chờ "Câu" có `Bản dịch s1` → thấy IPA dòng s1 và nhãn "LLM đoán" ở Cần sửa tay → sửa bản dịch s1 thành "Chào Minh, bạn rảnh một phút không?", đánh "Đã kiểm" mọi từ cần sửa → Lưu → "Đã lưu." → Tạo lại chú thích → Tạo lại (không ghi đè) → chờ xong → bản dịch s1 vẫn là câu đã sửa → Xem song ngữ → thấy câu đó trong `[lang="vi"]` của player → đánh 3 mục → Duyệt chú thích → thấy "Chú thích đã duyệt". Dọn thư mục bài trong `finally`. Thêm `NOIDI_LLM_FAKE` vào `.env.example`. `architecture.md`: dòng Admin pipeline thêm tab Chú thích (`annotate`, `annotate-save`, `annotate-approve`, `annotations.json`, `kind: annotate`, `annotate_gate_or_exit`), mục Bí mật thêm `NOIDI_LLM_FAKE`, bảng thư mục thêm `annotations.json`, bỏ "Chú thích" khỏi danh sách "Sắp có".
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types` xanh (e2e do điều phối viên chạy, mục 9).
- **AC:** tất cả (luồng người dùng)

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| 1 IPA + trọng âm, g2p | unit | `test_lesson_phonetics.py`, `test_lesson_annotations.py` | ví dụ trọng âm; compound; unknown → LLM `llm`; mọi từ có IPA hoặc nằm trong issues |
| 2 Nối âm, dạng yếu | unit | `test_lesson_phonetics.py` | nối/không nối qua dấu câu; yếu giữa câu, mạnh cuối câu; `beforeVowel` |
| 3 Bản dịch mỗi câu | unit + e2e | `test_lesson_annotations.py`, spec | LLM thiếu id → lỗi, không ghi; e2e thấy bản dịch |
| 4 Từ vựng đủ trường | unit + e2e | `test_lesson_annotations.py`, spec | cụm nhiều từ, không thấy → issue; e2e có mục vocab |
| 5 Liệt kê từ cần sửa tay | unit + e2e | như trên | issues `ipa-guess`; e2e "LLM đoán" + "Đã kiểm" |
| 6 Không ghi đè sửa tay | unit + e2e | `test_lesson_annotate_cli.py`, spec | hai nhánh `--overwrite-manual`; e2e bản dịch còn sau Tạo lại |
| 7 CLI + chạy nền + cổng | unit | `test_lesson_annotate_cli.py`, `actions.test.ts`, `runs.test.ts` | mã 3, khóa, `kind`, action locked |
| Kỳ vọng song ngữ | unit + e2e | `annotation-state.test.ts`, spec | `annotatedSegments`; `[lang=vi]` |
| RV1 transcript đổi sau chú thích | unit | `test_lesson_annotations.py`, `annotation-state.test.ts` | stale; trộn bỏ chỗ sửa khi `t` đổi; preview không trộn |
| RV2 LLM trả sai/hỏng | unit | `test_lesson_annotations.py` | thiếu/thừa id, term lạ → `GenerationError`, file cũ giữ nguyên |
| RV3 thiếu biến môi trường → cổng đóng | unit | `actions.test.ts`, test providers | cờ admin tắt; `NOIDI_LLM_FAKE` vắng → `fake` bị từ chối/ẩn |
| RV4 client gửi dữ liệu tùy ý | unit | `test_lesson_annotations.py`, `actions.test.ts` | độ dài, ký tự điều khiển, id lạ, 11 vocab; không admin |
| RV5 hai lượt cùng lúc | unit | `test_lesson_annotate_cli.py` | save/approve khi có khóa → báo khóa |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs            # trong sandbox: lint types test schema pipeline build
```

Ngoài sandbox (điều phối viên): `npm run check`; e2e `NOIDI_ADMIN_PIPELINE=1 NOIDI_TTS_FAKE=1 NOIDI_LLM_FAKE=1 npx playwright test tests/e2e/e01-us03-annotate.spec.ts` (cần `npm run db:start`, app chạy với các biến đó).

## 10. Không được làm

- Không sửa `packages/lesson-schema/**`, `db/**`, `pipeline/pyproject.toml`, `pipeline/uv.lock`.
- Không thêm thư viện npm/pip nào khác.
- Không đụng `content/lessons/**` (có nội dung chưa commit của người dùng); test dùng thư mục tạm/fixture.
- Không đổi hành vi lệnh `script`/`audio`/`check` hiện có (chỉ thêm tham số `schema` mặc định `None`).
- Web không tự ghi `annotations.json`; mọi ghi qua CLI.

## 11. Câu hỏi còn mở

(không có)
