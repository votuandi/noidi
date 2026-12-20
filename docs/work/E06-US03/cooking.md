---
id: E06-US03
status: implemented
implementer: antigravity-subagent
updated: 2026-12-20
pr: https://github.com/votuandi/noidi/pull/40
---

# Cooking · E06-US03 · Mẹo sửa lỗi bằng tiếng Việt

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:**
- Thêm kiểu `MatchedErrorRuleView` (kèm cặp từ, 3 câu luyện đã chuẩn hóa `audioUrl`, danh sách từ khớp `evidence`) vào `AssessmentResult` và tùy chọn `purpose` (`"sentence" | "drill"`), `level` (`"default" | "A2" | "B1" | "B2"`) vào `AssessOptions` + `createBrowserScoringClient`.
- Tạo server helper `src/lib/scoring/error-rules-server.ts` đọc tường minh `vn_error_rule where status = 'approved'`, ánh xạ qua `matchErrorRules`, chuyển `audioPath` hợp lệ sang `/media/lessons/...`, và ghi log ẩn danh vào `vn_error_rule_match_log` qua `system()`.
- Tích hợp vào `POST /api/speech-assess`: khi `purpose === "sentence"` (mặc định) trả `result.matchedErrorRules` (tối đa 2) và ghi `vn_error_rule_match_log`; khi `purpose === "drill"` trả `matchedErrorRules: []` và không ghi log (vẫn giữ nguyên xác thực, khóa in-flight, hạn mức giây/ngày).
- Tạo script `db/scripts/seed-error-rules-audio.mjs` + npm script `db:seed:error-rules:audio` sinh audio `.mp3` cho cặp từ tối thiểu & 3 câu luyện còn thiếu (Azure TTS hoặc `NOIDI_TTS_FAKE=1`), và mở rộng `error-rules-seed.test.ts` kiểm độ phủ đủ các nhóm âm vị AC1.
- Tạo UI `src/features/scoring/components/error-rule-tips.tsx` gắn vào `PronunciationFeedback`: thẻ đóng `Lỗi: <tên lỗi> trong <từ>`, mở ra đọc giải thích ngắn, mẹo đặt lưỡi/môi, nghe cặp từ tối thiểu, luyện 3 câu ngắn có ghi âm WAV + chấm điểm ngay trong thẻ, nút quay lại câu ban đầu thử lại.
- Nối `levelKey` và `onRetrySentence` trong `RepeatSession` và `/dev/scoring`.
- Thêm kiểm thử unit + E2E Playwright (`tests/e2e/e06-us03-error-tips.spec.ts`).

**Không làm:**
- Không sửa trang `/admin/error-rules` (đã xong ở E06-US05, đã có sẵn cột `matches_7d`).
- Không tạo migration DB mới, không thêm thư viện npm mới, không thêm biến môi trường mới.
- Không gọi LLM sinh giải thích khi không khớp luật nào.

## 2. Chuẩn bị (điều phối viên làm trước)

Không có gói npm mới, không có biến môi trường mới, không cần migration DB. Tái sử dụng `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`, `NOIDI_SPEECH_FAKE`, `NOIDI_TTS_FAKE` đã có.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `src/lib/scoring/types.ts` | sửa | Thêm `MatchedErrorRuleView`, `MatchedMinimalPairView`, `MatchedDrillView`, `AssessPurpose`; mở rộng `AssessmentResult` và `AssessOptions` | 1 |
| `src/lib/scoring/error-rules-server.ts` | tạo | Đọc luật `approved` tường minh, ánh xạ bằng `matchErrorRules`, chuẩn hóa `audioUrl`, ghi log `vn_error_rule_match_log` ẩn danh | 1 |
| `src/lib/scoring/error-rules-server.test.ts` | tạo | Unit test cho lọc `approved`, lọc `audioPath` độc hại, gộp trùng `rule_id`, fallback lỗi DB | 1 |
| `src/app/api/speech-assess/route.ts` | sửa | Nhận `purpose` & `level`, gắn `matchedErrorRules` + ghi log khi `purpose === "sentence"` | 2 |
| `src/app/api/speech-assess/route.test.ts` | sửa | Test `matchedErrorRules`, `purpose=drill` không ghi log nhưng vẫn kiểm quota, không khớp trả `[]` | 2 |
| `src/lib/scoring/client.ts` | sửa | Gửi `purpose` và `level` trong `FormData` tới `/api/speech-assess` | 2 |
| `src/lib/scoring/client.test.ts` | sửa | Test truyền `purpose: "drill"` và `level: "A2"` trong `FormData` | 2 |
| `src/lib/scoring/error-rules-seed.test.ts` | sửa | Kiểm độ phủ 100% nhóm âm vị AC1 trên 22 luật seed | 3 |
| `db/scripts/seed-error-rules-audio.mjs` | tạo | Script sinh audio `.mp3` cho slot còn trống của `vn_error_rule` (Azure TTS / `NOIDI_TTS_FAKE=1`) | 3 |
| `package.json` | sửa | Thêm script `"db:seed:error-rules:audio"` | 3 |
| `src/content/shadowing.ts` | sửa | Thêm chuỗi tiếng Việt `repeat.errorTips` cho thẻ mẹo sửa lỗi & luyện 3 câu | 4 |
| `src/features/scoring/components/error-rule-tips.tsx` | tạo | Component thẻ mẹo sửa lỗi, nghe cặp từ tối thiểu, luyện 3 câu ngắn có chấm điểm | 4 |
| `src/features/scoring/components/error-rule-tips.test.tsx` | tạo | Unit test UI thẻ mẹo, mở/đóng, phát 1 audio, ghi âm & chấm drill, retry | 4 |
| `src/features/scoring/components/pronunciation-feedback.tsx` | sửa | Render `<ErrorRuleTips />` khi `result.matchedErrorRules?.length`, thêm prop `onRetrySentence` | 5 |
| `src/features/scoring/components/pronunciation-feedback.test.tsx` | sửa | Test có `matchedErrorRules` hiện thẻ; rỗng chỉ hiện thông tin âm vị | 5 |
| `src/features/shadowing/components/repeat-session.tsx` | sửa | Truyền `level: levelKey` khi chấm và `onRetrySentence` vào `PronunciationFeedback` | 5 |
| `src/app/dev/scoring/scoring-dev-client.tsx` | sửa | Truyền `level: levelKey` khi chấm và `onRetrySentence` vào `PronunciationFeedback` | 5 |
| `tests/e2e/e06-us03-error-tips.spec.ts` | tạo | E2E Playwright kiểm tra "works" bỏ `/s/`, luyện 3 câu, admin sửa giải thích + `matches_7d` | 6 |

## 4. Dữ liệu

Không đổi schema DB. Kiểu TypeScript mới trong `src/lib/scoring/types.ts`:

```ts
export type AssessPurpose = "sentence" | "drill";

export interface MatchedMinimalPairView {
  wordA: string;
  ipaA?: string;
  wordB: string;
  ipaB?: string;
  audioUrlA: string | null;
  audioUrlB: string | null;
}

export interface MatchedDrillView {
  id: string;
  text: string;
  targetWord?: string;
  audioUrl: string | null;
}

export interface MatchedRuleEvidenceView {
  wordIndex: number;
  word: string;
  phoneme: string | null;
  score: number | null;
  position: "initial" | "medial" | "final" | "any";
}

export interface MatchedErrorRuleView {
  ruleId: string;
  slug: string;
  titleVi: string;
  explainVi: string;
  tipVi: string;
  minimalPairs: MatchedMinimalPairView[];
  drills: MatchedDrillView[];
  evidence: MatchedRuleEvidenceView[];
  lowestScore: number;
}
```

## 5. API / hợp đồng

| Route | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/speech-assess` | `POST` | Người học đã đăng nhập + speech token | `multipart/form-data`: các trường cũ + tùy chọn `purpose` (`"sentence"` mặc định \| `"drill"`), `level` (`"default" \| "A2" \| "B1" \| "B2"`) | `200 { result: AssessmentResult & { matchedErrorRules: MatchedErrorRuleView[] }, quota, ... }` | `400` nếu `purpose` hoặc `level` sai giá trị hợp lệ; giữ nguyên `401/403/413/429/502/503/504` |

## 6. UI spec

### Thành phần `ErrorRuleTips` (nằm trong `PronunciationFeedback` tại `/lesson/[slug]/learn` và `/dev/scoring`)

Wireframe (375 px — trạng thái đóng và mở):

```
┌────────────────────────────────────────┐
│ Mẹo sửa lỗi tiếng Việt                 │
│ ┌────────────────────────────────────┐ │
│ │ [!] Lỗi: thiếu âm cuối /s/ trong   │ │
│ │     works                      [v] │ │
│ └────────────────────────────────────┘ │
│ ┌────────────────────────────────────┐ │ ← khi mở thẻ
│ │ Giải thích ngắn (≤ 2 câu)          │ │
│ │ ┌────────────────────────────────┐ │ │
│ │ │ Cách đặt lưỡi và môi           │ │ │
│ │ │ ...                            │ │ │
│ │ └────────────────────────────────┘ │ │
│ │ Nghe cặp từ tối thiểu              │ │
│ │ [work /wɜːrk/ 🔊] ↔ [works 🔊] [▶] │ │
│ │ Luyện 3 câu ngắn (0/3)             │ │
│ │ 1. He works on the budget...       │ │
│ │    [🔊 Nghe mẫu] [🎙 Ghi âm]        │ │
│ │    (Điểm 86 · chip từ tô màu)      │ │
│ │ 2. ...  3. ...                     │ │
│ │ [↺ Quay lại câu ban đầu và thử lại]│ │
│ └────────────────────────────────────┘ │
└────────────────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Lưới / container | Khối dọc `flex flex-col gap-3 border-t border-ink/10 pt-3` bên trong `PronunciationFeedback` |
| Khoảng cách | Giữa các thẻ lỗi `gap-2.5` (10 px); bên trong panel mở `p-4` (16 px) đến `sm:p-5` (20 px), các mục con `gap-4` (16 px) |
| Màu | Thẻ đóng: `border-warn/30 bg-warn/5 text-ink hover:bg-warn/10`; badge icon: `bg-warn/15 text-warn`; khung khẩu hình: `bg-mist/70 border-azure/15 text-ink`; cặp từ & câu drill: `bg-white border-ink/10`; trạng thái chấm drill dùng đúng `bg-good/10 text-good`, `bg-warn/10 text-warn`, `bg-bad/10 text-bad` |
| Kiểu chữ | Tiêu đề khối: `text-sm font-bold text-ink`; tiêu đề thẻ đóng: `text-sm font-semibold text-ink` với từ khớp in nghiêng `<em lang="en" className="italic font-bold">`; nhãn mục con: `text-xs font-bold uppercase tracking-wide text-ink-soft`; câu tiếng Anh: `text-base font-medium text-ink` với `lang="en"`, `targetWord` tô `font-bold underline decoration-azure/50` |
| Bo góc, bóng | Thẻ đóng/mở: `rounded-2xl border`; nút nhỏ: `rounded-full min-h-11 px-3.5 text-sm font-semibold`; nút hành động chính quay lại thử lại: `Button` tone `blue` (`min-h-13 rounded-full`) |
| Component dùng lại | `Button` (`src/components/ui/button.tsx`), `classifyWordByThreshold` (`src/features/scoring/feedback.ts`), `createWavRecorder` (`src/features/scoring/recorder.ts`), `createBrowserScoringClient` (`src/lib/scoring/client.ts`) |
| Trạng thái | **Đóng**: nút thẻ `aria-expanded="false"`, `active:scale-[0.99]`. **Mở**: `aria-expanded="true"`, có nút đóng `X` (44×44 px) và hỗ trợ `Escape`. **Nghe audio**: nút chuyển sang icon `Square` + chữ "Dừng" khi đang phát, chỉ 1 audio phát tại một thời điểm; thiếu `audioUrl` → nhãn `text-xs text-ink-soft` "Chưa có audio mẫu". **Ghi âm drill**: nút chuyển tone `orange` + chấm đỏ `bg-bad` + "Dừng & chấm" (tự dừng sau 6 giây). **Đang chấm drill**: `Loader2 animate-spin motion-reduce:animate-none` + "Đang chấm câu luyện…". **Kết quả drill**: điểm tổng `tabular-nums`, badge Đạt (≥ `threshold.good`) / Thử thêm, danh sách chip từ tô màu theo `threshold` + nút "Thử lại". **Lỗi drill**: hộp `bg-bad/10 text-bad text-xs font-medium` kèm nút thử lại. **Rỗng (`matchedErrorRules.length === 0`)**: không render gì |
| Responsive | 375 px: cặp từ xếp dọc 1 cột, nút nghe/ghi âm `flex-wrap`, nút "Quay lại câu ban đầu và thử lại" rộng 100% (`w-full sm:w-auto`). 768 / 1280 px: cặp từ 2 bên ngang hàng (`sm:flex-row sm:items-center sm:justify-between`) |
| Chuyển động | `motion/react` `AnimatePresence` + `motion.div` cho mở/đóng panel: `transition={{ type: "spring", bounce: 0, duration: 0.25 }}` (Apple critically damped spring); khi `useReducedMotion()` → `{ duration: 0.12 }` không dịch chuyển `y` |
| A11y | Mọi nút chạm ≥ 44×44 px (`min-h-11`, nút icon `size-11`), `aria-expanded` trên thẻ, `aria-label` tiếng Việt cho nút nghe từng từ/cặp, `lang="en"` cho từ & câu luyện tiếng Anh, trạng thái điểm luôn có icon + chữ (không chỉ màu) |
| Chữ trên giao diện | Khai báo tập trung trong `shadowingCopy.repeat.errorTips`: `"Mẹo sửa lỗi cho câu này"`, `cardTitle(titleVi, word)` → `` `Lỗi: ${lowerFirst(titleVi)} trong ` `` + `<em lang="en">{word}</em>` (khi `word` rỗng thì chỉ `Lỗi: ${lowerFirst(titleVi)}`), `"Giải thích"`, `"Cách đặt lưỡi và môi"`, `"Nghe cặp từ tối thiểu"`, `"Nghe cả cặp"`, `"Dừng"`, `"Chưa có audio mẫu"`, `"Luyện 3 câu ngắn"`, `"Nghe mẫu"`, `"Ghi âm"`, `"Dừng & chấm"`, `"Đang chấm câu luyện…"`, `"Thử lại"`, `"Đạt"`, `"Chưa đạt — thử lại nhé"`, `"Quay lại câu ban đầu và thử lại"`, `"Đóng mẹo sửa lỗi"`, `"Không thể mở micro. Vui lòng kiểm tra quyền micro rồi thử lại."`, `"Không thể chấm câu luyện lúc này. Vui lòng thử lại."` |

## 7. Các bước thực hiện

### Bước 1 — Kiểu `MatchedErrorRuleView` và server helper ánh xạ luật

- [x] Xong
- **File:** `src/lib/scoring/types.ts` (sửa), `src/lib/scoring/error-rules-server.ts` (tạo), `src/lib/scoring/error-rules-server.test.ts` (tạo)
- **Dùng:** `matchErrorRules`, `normalizeMatchCondition`, `isValidErrorRuleAudioPath`, `VnErrorRuleRecord`, `MatchedErrorRule` từ `src/lib/scoring/error-rules.ts`; `lessonMediaUrl` từ `src/lib/storage/objects.ts`; `withUser`, `system` từ `src/lib/db`; `LevelThreshold` từ `src/lib/scoring/thresholds.ts`
- **Tạo ra:**
  - `AssessmentResult.matchedErrorRules?: MatchedErrorRuleView[]`, `AssessOptions.purpose?: AssessPurpose`, `AssessOptions.level?: ThresholdLevelKey`
  - `toMatchedErrorRuleView(matched: MatchedErrorRule): MatchedErrorRuleView` (hàm thuần chuyển `audioPath` hợp lệ qua `isValidErrorRuleAudioPath` → `lessonMediaUrl(path)`, không hợp lệ → `null`)
  - `loadApprovedErrorRules(user: SessionUser): Promise<VnErrorRuleRecord[]>` (chạy qua `withUser(user, ...)` với SQL bắt buộc `where status = 'approved' order by priority asc, created_at desc`)
  - `matchApprovedErrorRulesForAssessment(user: SessionUser, assessment: Pick<AssessmentResult, "words">, options?: { threshold?: LevelThreshold; limit?: number }): Promise<MatchedErrorRuleView[]>`
  - `recordErrorRuleMatches(ruleIds: readonly string[]): Promise<void>` (lọc unique `ruleIds`, nếu rỗng thì return ngay; gọi `system()` insert batch vào `public.vn_error_rule_match_log (rule_id)` bằng `unnest($1::uuid[])`, tuyệt đối không ghi `user_id`)
- **Làm gì:**
  - Đặt `import "server-only";` đầu `error-rules-server.ts`.
  - `toMatchedErrorRuleView` chuẩn hóa `minimalPairs` và `drills`, dùng `isValidErrorRuleAudioPath` để chặn mọi đường dẫn độc hại (`../`, `http://...`) thành `null`.
  - Viết unit test trong `error-rules-server.test.ts` (mock `withUser` và `system`): kiểm tra câu SQL có `status = 'approved'`, kiểm tra `toMatchedErrorRuleView` chuyển path hợp lệ sang `/media/lessons/...` và loại bỏ path độc hại, kiểm tra `recordErrorRuleMatches` loại bỏ `ruleId` trùng lặp và bỏ qua mảng rỗng.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/lib/scoring/error-rules-server.test.ts` → mọi test đều xanh.
- **AC:** AC3, AC4, AC5

### Bước 2 — Tích hợp ánh xạ luật vào `POST /api/speech-assess` và browser client

- [x] Xong
- **File:** `src/app/api/speech-assess/route.ts` (sửa), `src/app/api/speech-assess/route.test.ts` (sửa), `src/lib/scoring/client.ts` (sửa), `src/lib/scoring/client.test.ts` (sửa)
- **Dùng:** `matchApprovedErrorRulesForAssessment`, `recordErrorRuleMatches` (Bước 1); `getActiveSpeechColorThresholds`, `resolveThresholdForLevel`, `THRESHOLD_LEVEL_KEYS` từ `src/lib/scoring/thresholds.ts`
- **Tạo ra:** `POST /api/speech-assess` trả `result.matchedErrorRules`
- **Làm gì:**
  - Trong `src/app/api/speech-assess/route.ts`:
    - Parse thêm `purpose` từ `formData.get("purpose")`: trống/`null` → `"sentence"`; chỉ chấp nhận `"sentence"` hoặc `"drill"`, sai trả `400 { code: "invalid", message: "Mục đích chấm phát âm không hợp lệ." }`.
    - Parse thêm `level` từ `formData.get("level")`: trống/`null` → `"default"`; chỉ chấp nhận `"default" | "A2" | "B1" | "B2"`, sai trả `400 { code: "invalid", message: "Trình độ ngưỡng chấm không hợp lệ." }`.
    - Sau khi `adapter.assess(...)` thành công và đã `recordSpeechUsage`:
      - Nếu `purpose === "drill"`: `matchedErrorRules = []` (không gọi DB đọc luật, không ghi `vn_error_rule_match_log`).
      - Nếu `purpose === "sentence"`: trong `try/catch` (lỗi phụ trả `[]`, không làm hỏng response 200), lấy `thresholds = await getActiveSpeechColorThresholds()`, giải `threshold` theo `level`, gọi `matchedErrorRules = await matchApprovedErrorRulesForAssessment(user, result, { threshold, limit: 2 })`, rồi nếu `matchedErrorRules.length > 0` gọi `await recordErrorRuleMatches(matchedErrorRules.map((m) => m.ruleId)).catch(() => undefined)`.
    - Gắn `matchedErrorRules` vào `result` trả về ở cả nhánh `persist === "1"` và nhánh không `persist`.
  - Trong `src/lib/scoring/client.ts`: hàm `sendAssess` nhận thêm `purpose` và `level` từ `options` và append vào `FormData` khi có.
  - Cập nhật `src/app/api/speech-assess/route.test.ts` (mock `error-rules-server` và `thresholds`) và `src/lib/scoring/client.test.ts`:
    - `purpose=sentence` (mặc định) trả `matchedErrorRules` và gọi `recordErrorRuleMatches`.
    - `purpose=drill` vẫn kiểm quota/in-flight, trả `matchedErrorRules: []` và không gọi `recordErrorRuleMatches`.
    - Không khớp luật nào → trả `matchedErrorRules: []` và không gọi `recordErrorRuleMatches`.
    - `purpose` hoặc `level` không hợp lệ → `400`.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/app/api/speech-assess/route.test.ts src/lib/scoring/client.test.ts` → mọi test đều xanh.
- **AC:** AC3, AC4, AC5

### Bước 3 — Kiểm độ phủ 22 luật seed & script sinh audio cho bộ luật

- [x] Xong
- **File:** `src/lib/scoring/error-rules-seed.test.ts` (sửa), `db/scripts/seed-error-rules-audio.mjs` (tạo), `package.json` (sửa)
- **Dùng:** `db/seed/vn-error-rules.json`, `db/scripts/lib.mjs`, `src/lib/tts/error-rule-tts.ts` (hoặc logic Azure/Fake MP3 cùng định dạng `error-rules/<slug>/<slot>-<hash10>.mp3`)
- **Làm gì:**
  - Trong `src/lib/scoring/error-rules-seed.test.ts`: thêm ca test xác minh bộ luật seed phủ đủ mọi nhóm âm vị của AC1: âm cuối `/s/`, `/z/`, `/t/`, `/d/`, `/k/`, `/v/`, `/l/`, cụm phụ âm (`cluster_reduction`), `/θ/`, `/ð/`, `/ʃ/`, `/ʒ/`, `/dʒ/`, `/ɹ/` đầu từ, nguyên âm dài–ngắn (`i`/`ɪ`, `u`/`ʊ`, `æ`/`ɛ`), trọng âm từ (`word_stress`), và mỗi luật có đúng 3 câu luyện + ít nhất 1 cặp từ tối thiểu + giải thích ≤ 2 câu.
  - Tạo `db/scripts/seed-error-rules-audio.mjs` (chạy thuần Node `.mjs`, tái sử dụng `connect, main` từ `db/scripts/lib.mjs` và `putObject` từ `src/lib/storage/s3.mjs` hoặc fs local giống `db/scripts/seed-storage.mjs`):
    - Kiểm tra `AZURE_SPEECH_KEY` + `AZURE_SPEECH_REGION` (Azure TTS) hoặc `NOIDI_TTS_FAKE=1` (tạo MP3 tĩnh hợp lệ giống `buildFakeMp3Bytes`). Thiếu cả hai → thoát mã lỗi 1 kèm thông báo tiếng Việt rõ ràng (fail-closed).
    - Đọc tất cả dòng `public.vn_error_rule`; với từng `minimal_pairs` (`audioPathA`/`audioPathB` null) và `drills` (`audioPath` null) — hoặc ghi đè khi truyền `--force` — tạo file `.mp3` vào kho `lessons/error-rules/<slug>/<slot>-<hash10>.mp3` và cập nhật lại DB.
    - Export hàm `seedErrorRulesAudio()` để có thể gọi từ CLI `npm run db:seed:error-rules:audio`.
  - Thêm `"db:seed:error-rules:audio": "node --env-file-if-exists=.env.local db/scripts/seed-error-rules-audio.mjs"` vào `package.json`.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/lib/scoring/error-rules-seed.test.ts` → xanh.
- **AC:** AC1, AC2

### Bước 4 — Component `ErrorRuleTips` (thẻ mẹo + cặp từ tối thiểu + luyện 3 câu ngắn)

- [x] Xong
- **File:** `src/content/shadowing.ts` (sửa), `src/features/scoring/components/error-rule-tips.tsx` (tạo), `src/features/scoring/components/error-rule-tips.test.tsx` (tạo)
- **Skill:** `react-best-practices` (`rerender-derived-state-no-effect`, `rerender-functional-setstate`), `composition-patterns` (tách sub-component nội bộ gọn cho phần `MinimalPairList` và `DrillList`)
- **Dùng:** `MatchedErrorRuleView`, `AssessmentResult` (`src/lib/scoring/types.ts`), `LevelThreshold`, `ThresholdLevelKey` (`src/lib/scoring/thresholds.ts`), `classifyWordByThreshold` (`src/features/scoring/feedback.ts`), `createWavRecorder` (`src/features/scoring/recorder.ts`), `createBrowserScoringClient` (`src/lib/scoring/client.ts`), `Button` (`src/components/ui/button.tsx`)
- **Tạo ra:**
  ```ts
  export interface ErrorRuleTipsProps {
    rules: readonly MatchedErrorRuleView[];
    threshold: LevelThreshold;
    levelKey: ThresholdLevelKey;
    onRetrySentence?: () => void;
    recorderFactory?: () => WavRecorder;
    assessDrill?: (
      audio: Uint8Array,
      referenceText: string,
      level: ThresholdLevelKey,
    ) => Promise<AssessmentResult>;
  }
  export function ErrorRuleTips(props: ErrorRuleTipsProps): ReactNode;
  ```
- **Làm gì:**
  - Thêm mục `errorTips` vào `shadowingCopy.repeat` trong `src/content/shadowing.ts` đúng các chuỗi ở mục 6.
  - Khi `rules.length === 0`: return `null`.
  - Hàm thuần `formatErrorRuleHeading(titleVi: string, word: string | null)`: hạ chữ cái đầu `titleVi` (chỉ nếu ký tự thứ 2 không phải chữ hoa), trả `{ prefix: "Lỗi: thiếu âm cuối /s/", word: "works" }` để render `Lỗi: thiếu âm cuối /s/ trong <em lang="en">works</em>`.
  - Quản lý 1 `HTMLAudioElement` dùng chung trong component để phát từng từ trong cặp tối thiểu, phát nối tiếp cặp A → B, hoặc phát câu luyện mẫu; khi phát audio mới, bấm ghi âm drill, đóng thẻ hoặc unmount thì dừng audio cũ và hủy recorder (`recorder.cancel()`).
  - Trong mỗi câu luyện (1..3):
    - Nút **Ghi âm** mở `recorderFactory()` (mặc định `createWavRecorder()`), tự dừng sau 6000 ms hoặc khi bấm **Dừng & chấm**.
    - Gọi `assessDrill` (mặc định `scoringClient.assess(wavBytes, drill.text, "en-US", { purpose: "drill", level: levelKey })`).
    - Hiển thị điểm tổng + trạng thái Đạt (`overall >= threshold.good`) / Chưa đạt + các chip từ tô màu theo `threshold` + nút **Thử lại**; cập nhật bộ đếm `Đã luyện X/3 câu`.
    - Bắt lỗi micro / lỗi chấm (kể cả `quota_exceeded`) hiển thị gọn trong câu luyện đó, không làm mất thẻ hay kết quả câu gốc.
  - Nút **Quay lại câu ban đầu và thử lại**: dừng audio/recorder, đóng thẻ và gọi `onRetrySentence?.()`.
  - Viết unit test trong `error-rule-tips.test.tsx`:
    - Không render gì khi `rules` rỗng.
    - Hiện đúng tiêu đề `Lỗi: thiếu âm cuối /s/ trong works`; bấm mở thấy giải thích, mẹo khẩu hình, cặp từ tối thiểu, 3 câu luyện.
    - Phát audio chỉ chạy 1 mục tại một thời điểm; slot thiếu audio hiện `"Chưa có audio mẫu"`.
    - Ghi âm + dừng câu luyện gọi `assessDrill` với đúng `drill.text` và `levelKey`, hiển thị điểm và cập nhật `Đã luyện 1/3 câu`.
    - Lỗi chấm hiển thị thông báo tiếng Việt thân thiện, không làm sập thẻ.
    - Bấm "Quay lại câu ban đầu và thử lại" gọi `onRetrySentence` và đóng thẻ.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/features/scoring/components/error-rule-tips.test.tsx` → mọi test đều xanh.
- **AC:** AC2, AC3, AC4

### Bước 5 — Gắn `ErrorRuleTips` vào `PronunciationFeedback`, `RepeatSession` và `/dev/scoring`

- [x] Xong
- **File:** `src/features/scoring/components/pronunciation-feedback.tsx` (sửa), `src/features/scoring/components/pronunciation-feedback.test.tsx` (sửa), `src/features/shadowing/components/repeat-session.tsx` (sửa), `src/app/dev/scoring/scoring-dev-client.tsx` (sửa)
- **Dùng:** `ErrorRuleTips` (Bước 4)
- **Làm gì:**
  - Trong `PronunciationFeedbackProps`: thêm `onRetrySentence?: () => void`.
  - Render `<ErrorRuleTips rules={result.matchedErrorRules ?? []} threshold={threshold} levelKey={levelKey} onRetrySentence={onRetrySentence} />` ngay sau khối lỗi ưu tiên (khi `result.matchedErrorRules` có phần tử; khi rỗng `ErrorRuleTips` trả `null`).
  - Trong `RepeatSession`:
    - Chỗ gọi `getScoringAdapter().assess(...)` (dòng ~262): truyền thêm `level: levelKey`.
    - Chỗ render `<PronunciationFeedback ... />` (dòng ~981): truyền `onRetrySentence={reachedLimit ? undefined : controller.handleRetry}`.
  - Trong `ScoringDevClient` (`src/app/dev/scoring/scoring-dev-client.tsx`):
    - Chỗ gọi `adapter.assess(...)` (dòng ~283): truyền `{ level: levelKey }`.
    - Chỗ render `<PronunciationFeedback ... />` (dòng ~610): truyền `onRetrySentence` để focus/kích hoạt lại vùng ghi âm câu gốc.
  - Cập nhật `pronunciation-feedback.test.tsx`: thêm test kiểm tra có `matchedErrorRules` hiện thẻ `Lỗi: ... trong works`, không có `matchedErrorRules` chỉ hiện thông tin từ/âm vị.
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/features/scoring/components/pronunciation-feedback.test.tsx` → mọi test đều xanh.
- **AC:** AC3, AC4

### Bước 6 — Kiểm thử E2E Playwright cho user journey người học & admin

- [x] Xong
- **File:** `tests/e2e/e06-us03-error-tips.spec.ts` (tạo)
- **Làm gì:**
  - Theo mẫu các file `tests/e2e/e06-*.spec.ts` hiện có (dùng `NOIDI_SPEECH_FAKE=1` và `NOIDI_TTS_FAKE=1` khi chạy local):
    1. Đăng nhập tài khoản admin/người học trên local dev server (hoặc dùng helper auth sẵn trong `tests/e2e/`).
    2. Mở `/dev/scoring`, nhập câu `"He works on Tuesday"`, ghi/tạo WAV mẫu hoặc kích hoạt chấm qua fake recorder → xác nhận thấy thẻ `Lỗi: thiếu âm cuối /s/ trong works`.
    3. Bấm mở thẻ → kiểm tra có giải thích, mẹo đặt lưỡi/môi, cặp từ tối thiểu (`work` – `works`), 3 câu luyện; chấm 1–3 câu luyện ngay trong thẻ có điểm trả về.
    4. Mở `/admin/error-rules`, kiểm tra luật `Thiếu âm cuối /s/` có `matches_7d >= 1`, sửa nội dung giải thích của luật → lưu.
    5. Quay lại chấm lại câu `"He works on Tuesday"` → xác nhận thẻ lỗi hiển thị đúng nội dung giải thích mới vừa sửa ở admin (sau đó khôi phục nội dung cũ trong `afterAll` để giữ DB sạch).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` → 0 lỗi kiểu. (Điều phối viên chạy E2E thật ngoài sandbox ở Pha 3c.)
- **AC:** AC1–AC5

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC1: ≥ 20 luật đã duyệt phủ đủ nhóm âm vị | unit | `src/lib/scoring/error-rules-seed.test.ts` | Đủ ≥ 20 luật, đủ nhóm `/s,z,t,d,k,v,l/`, cụm phụ âm, `/θ,ð/`, `/ʃ/`, `/ʒ,dʒ/`, `/ɹ/`, nguyên âm dài–ngắn, trọng âm |
| AC2: Đủ trường + 3 câu luyện có audio | unit | `src/lib/scoring/error-rules-seed.test.ts`, `error-rule-tips.test.tsx` | Validate đủ trường; phát audio 1 luồng; fallback khi thiếu audio; luyện & chấm 3 câu |
| AC3: Ánh xạ theo âm vị & vị trí | unit + e2e | `src/app/api/speech-assess/route.test.ts`, `tests/e2e/e06-us03-error-tips.spec.ts` | `"He works on Tuesday"` khớp `missing-final-s` |
| AC4: Không khớp không bịa giải thích | unit | `route.test.ts`, `pronunciation-feedback.test.tsx` | Không khớp trả `matchedErrorRules: []`, UI không hiện thẻ mẹo |
| AC5 + Review #1: Chỉ đọc `approved` kể cả admin | unit | `src/lib/scoring/error-rules-server.test.ts` | SQL bắt buộc `status = 'approved'` |
| Review #2: `purpose=drill` không lách quota, không ghi log | unit | `src/app/api/speech-assess/route.test.ts` | `purpose=drill` vẫn trả `429` khi hết quota, trả `matchedErrorRules: []`, không gọi `recordErrorRuleMatches` |
| Review #3: Chặn `audioPath` độc hại | unit | `src/lib/scoring/error-rules-server.test.ts` | `../secret.mp3`, `https://evil.com/a.mp3` bị lọc thành `null` |
| Review #4: Gộp trùng `rule_id` trong 1 câu | unit | `src/lib/scoring/error-rules-server.test.ts` | 2 từ cùng khớp 1 luật chỉ ghi 1 dòng `rule_id` duy nhất |
| Review #5: Dừng audio/recorder khi chuyển thao tác | unit | `src/features/scoring/components/error-rule-tips.test.tsx` | Chuyển audio hoặc đóng thẻ dừng audio cũ & gọi `cancel()` |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs
```

Ngoài sandbox (điều phối viên):
- `npm run db:seed:error-rules` và `NOIDI_TTS_FAKE=1 npm run db:seed:error-rules:audio`
- `npx playwright test tests/e2e/e06-us03-error-tips.spec.ts` (khi có dev server + DB local)

## 10. Không được làm

- Không tạo migration DB mới, không sửa `db/migrations/*`.
- Không thêm thư viện npm mới vào `package.json`.
- Không sửa trang quản trị `/admin/error-rules`.
- Không để client gửi thẳng `rule_id` để tăng `vn_error_rule_match_log`.
- Không viết màu hex hay px rời trong component; chỉ dùng token trong `src/app/globals.css`.

## 11. Câu hỏi còn mở

(không có)
