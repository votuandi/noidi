---
id: E05-US04
status: implemented
implementer: subagent
updated: 2026-12-20
pr: https://github.com/votuandi/noidi/pull/43
---

# Cooking · E05-US04 · Shadow không chữ và shadow cả đoạn

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:**
- Migration `db/migrations/20261220110000_shadow_blind_gate.sql` thêm `shadow_blind_require_pass boolean not null default true` vào `public.profile` + test pgTAP `db/tests/20_shadow_blind_gate.test.sql` + cập nhật `src/lib/db/types.ts`.
- Trang `/settings`: mục **Cài đặt luyện nói** cho phép bật/tắt `shadow_blind_require_pass` qua server action (`src/app/(app)/settings/actions.ts`).
- Logic thuần trong `src/features/shadowing/passages.ts`: `canAccessShadowBlind()`, `summarizeShadowFullComparison()`, `PEEK_DURATION_MS = 3_000`.
- Mở rộng `src/lib/scoring/types.ts`, `wav.ts`, `azure.ts`, `fake.ts`, `client.ts` và `src/app/api/speech-assess/route.ts` cho `mode = "shadow_blind"` (kiểm khóa ở server, validate & lưu `peekCount`) và `mode = "shadow_passage"` (180 s / 6 MB / 4.000 ký tự / timeout 30 s, lưu 1 bản ghi, trả `shadowFullComparison`).
- Mở rộng `getLearnLesson()` (`src/features/player/data.ts`), `LessonFlow` (`src/features/listening/components/lesson-flow.tsx`), `src/app/(app)/lesson/[slug]/learn/page.tsx` truyền `hasPassedShadowText`, `shadowBlindRequirePass`, `shadowFullHistory`.
- Mở rộng `ShadowTextSession` (`variant?: "text" | "blind"`, nút **Nhìn trộm (3s)**, `peekCount`, callback `onPassedShadowText`), tạo `ShadowFullSession` (`src/features/shadowing/components/shadow-full-session.tsx`), và tích hợp cả hai vào `ShadowingStep`.

**Không làm:**
- Không thêm giao diện admin mới.
- Không lưu file audio của `shadow_blind` hay `shadow_passage` vào kho recordings.
- Không thêm thư viện npm mới.

## 2. Chuẩn bị

Không cần gói npm mới, không cần biến môi trường mới. Postgres local (`noidi-db-1`) đang chạy sẵn để chạy `npm run db:reset`, `npm run db:types`, `npm run db:test`.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `db/migrations/20261220110000_shadow_blind_gate.sql` | tạo | Thêm cột `profile.shadow_blind_require_pass` mặc định `true` | 1 |
| `db/tests/20_shadow_blind_gate.test.sql` | tạo | Test pgTAP mặc định `true` và RLS chủ nhân | 1 |
| `src/lib/db/types.ts` | sửa | Cập nhật kiểu sinh từ DB (`npm run db:types`) | 1 |
| `src/app/(app)/settings/actions.ts` | tạo | Server action `updateShadowBlindGateAction` | 2 |
| `src/app/(app)/settings/shadow-settings-card.tsx` | tạo | Client component công tắc bật/tắt khóa Shadow không chữ | 2 |
| `src/app/(app)/settings/page.tsx` | sửa | Đọc `shadow_blind_require_pass` và hiển thị `ShadowSettingsCard` | 2 |
| `src/content/shadowing.ts` | sửa | Thêm copy cho `shadowBlind`, `shadowFull`, và mục cài đặt | 2 |
| `src/features/shadowing/passages.ts` | sửa | Thêm `canAccessShadowBlind`, `summarizeShadowFullComparison`, `PEEK_DURATION_MS` | 3 |
| `src/features/shadowing/passages.test.ts` | sửa | Unit test cho các hàm mới | 3 |
| `src/lib/scoring/types.ts` | sửa | Mở rộng `AssessMode`, `AssessPersistContext`, `ShadowFullComparison`, `AssessmentResult` | 4 |
| `src/lib/scoring/wav.ts` | sửa | Xuất `getModeAudioLimits(mode)` (repeat 30s/2MB, shadow_text/blind 45s/2MB, shadow_passage 180s/6MB) | 4 |
| `src/lib/scoring/azure.ts` | sửa | Truyền `getModeAudioLimits(options?.mode)` vào `parseWavInfo` | 4 |
| `src/lib/scoring/fake.ts` | sửa | Truyền `getModeAudioLimits(options?.mode)` vào `parseWavInfo` | 4 |
| `src/lib/scoring/client.ts` | sửa | Gửi `peekCount`, timeout 30s cho `shadow_passage`, ánh xạ `403 locked` và `shadowFullComparison` | 4 |
| `src/app/api/speech-assess/route.ts` | sửa | Hỗ trợ `shadow_blind` (cổng mở khóa + `peekCount`) và `shadow_passage` (1 bản ghi + `shadowFullComparison`) | 4 |
| `src/app/api/speech-assess/route.test.ts` | sửa | Unit test cho `shadow_blind` (403 locked, 400 peekCount, 200 ok) và `shadow_passage` (180s, 1 bản ghi, first/best) | 4 |
| `src/features/player/data.ts` | sửa | Tải `hasPassedShadowText`, `shadowBlindRequirePass`, `shadowFullHistory` | 5 |
| `src/features/listening/components/lesson-flow.tsx` | sửa | Truyền props mới xuống `ShadowingStep` | 5 |
| `src/app/(app)/lesson/[slug]/learn/page.tsx` | sửa | Truyền props mới từ `getLearnLesson` vào `LessonFlow` | 5 |
| `src/features/shadowing/components/shadow-text-session.tsx` | sửa | Thêm `variant?: "text" | "blind"`, nút Nhìn trộm 3 giây + `peekCount`, `onPassedShadowText` | 6 |
| `src/features/shadowing/components/shadow-full-session.tsx` | tạo | Phiên Shadow cả đoạn (1×) + so sánh Lần đầu tiên & Lần tốt nhất + kết quả từng câu | 6 |
| `src/features/shadowing/components/shadowing-step.tsx` | sửa | Mở khóa/render `shadowBlind` và `shadowFull`, liên kết `/settings` khi bị khóa | 6 |
| `src/features/shadowing/components/shadow-text-session.test.tsx` | sửa | Unit test `variant="blind"` (ẩn chữ, nhìn trộm 3s, đếm `peekCount`, hủy timer) | 7 |
| `src/features/shadowing/components/shadow-full-session.test.tsx` | tạo | Unit test `ShadowFullSession` (1×, 1 bản ghi, so sánh lần đầu & tốt nhất, kỷ lục mới) | 7 |
| `src/features/shadowing/components/shadowing-step.test.tsx` | tạo | Unit test cổng mở khóa `shadowBlind` theo `hasPassedShadowText` / `shadowBlindRequirePass` / loa | 7 |

## 4. Dữ liệu

```sql
-- db/migrations/20261220110000_shadow_blind_gate.sql
alter table public.profile
  add column shadow_blind_require_pass boolean not null default true;

comment on column public.profile.shadow_blind_require_pass is
  'Khi true (mặc định), chế độ Shadow không chữ chỉ mở sau khi đạt ít nhất 1 lần Shadow có chữ (>= 75) trong bài.';
```

Kiểu `ShadowFullHistory` và `ShadowFullComparison`:

```ts
export interface ShadowFullHistory {
  firstScore: number;
  bestScore: number;
  latestScore: number;
  attemptCount: number;
}

export interface ShadowFullComparison {
  firstScore: number;
  bestScore: number;
  previousBestScore: number | null;
  attemptCount: number;
  deltaFromFirst: number;
  deltaFromBest: number;
  isNewBest: boolean;
}
```

## 5. API / hợp đồng

| Route | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/speech-assess` | POST | Người học / Admin preview (có Bearer speech token) | `mode`: `"repeat" \| "shadow_text" \| "shadow_blind" \| "shadow_passage"`; với `shadow_blind`: thêm `peekCount` (số nguyên `0..100`), `passageSegmentIds`, `passageIndex`, `speed`; với `shadow_passage`: `passageSegmentIds` (1..120 câu thuộc bài), `speed: "1"` | `{ result, quota, attemptId?, shadowFullComparison? }` | `400` (peekCount/segmentIds/WAV sai), `403` (`code: "locked"` khi chưa đạt `shadow_text` ≥ 75 và `shadow_blind_require_pass = true`), `413` (> 2 MB hoặc > 6 MB với `shadow_passage`), `429`, `504` |
| `updateShadowBlindGateAction` | Server Action | Người học đăng nhập (`/settings`) | `requirePass: boolean` | `{ ok: true; requirePass: boolean } \| { ok: false; message: string }` | `requireUser("/settings")` |

## 6. UI spec

### 6.1 Thẻ chế độ trong `ShadowingStep` (trong `/lesson/[slug]/learn` và preview)
- Thẻ `shadowBlind`:
  - Khi `availability.shadowBlind.locked` (đang dùng loa): badge `bg-bad/10 text-ink` + icon `Lock` (`text-bad`) + `"Khóa: cần tai nghe"`.
  - Khi không dùng loa nhưng `mode === "learner" && shadowBlindRequirePass && !hasPassedShadowText`:
    - Badge `bg-warn/15 text-ink` + icon `Lock` (`text-warn`) + `"Cần đạt Shadow có chữ (≥ 75)"`.
    - Link nhỏ cùng thẻ: `"Tắt khóa trong Cài đặt"` → `/settings` (`text-xs font-semibold text-azure underline-offset-2 hover:underline min-h-11 inline-flex items-center`).
  - Khi mở khóa: nút `Button` `tone="blue"` nhãn `"Bắt đầu luyện"`.
- Thẻ `shadowFull`:
  - Khi `availability.shadowFull.locked` (đang dùng loa): badge `"Khóa: cần tai nghe"`.
  - Khi không dùng loa: nút `Button` `tone="blue"` nhãn `"Bắt đầu luyện"`. Nếu `shadowFullHistory` khác `null`, hiện 1 dòng phụ `text-xs text-ink-soft`: `"Lần đầu: X · Tốt nhất: Y (N lần)"`.

### 6.2 `ShadowTextSession` biến thể `variant="blind"`
- Màu, padding, bo góc giữ đồng nhất `ShadowTextSession` (`rounded-2xl border border-ink/10 bg-white p-4 sm:p-5`, vùng chạm ≥ 44 px, `min-h-13` cho nút chính).
- Trong pha `ready` / `countdown` / `shadowing`:
  - Không hiển thị transcript mặc định; thay bằng khung tập trung nghe (`bg-mist/50 rounded-2xl p-5 text-center`) có biểu tượng `EyeOff`, mô tả `"Transcript đang ẩn — nghe và nói đuổi theo bằng tai."`, thanh tiến độ đoạn và badge `"Đã nhìn trộm: N lần"`.
  - Trong pha `shadowing`: hiện nút **Nhìn trộm (3s)** (`Button` `tone="outlineInk"`, icon `Eye`). Khi bấm:
    - Tăng `peekCount` lên 1, mở transcript đang sáng theo từ trong đúng `3000 ms`.
    - Nút chuyển sang trạng thái disabled với nhãn `"Đang hiện chữ (Xs)"` (3 → 2 → 1) và `aria-live="polite"`.
    - Hết 3 giây tự ẩn transcript, bật lại nút **Nhìn trộm (3s)**.
- Trong pha `result`: hiện điểm tổng, 4 chỉ số, badge `"Số lần nhìn trộm: N"`, gợi ý tăng tốc độ (nếu ≥ 75), và bảng **Kết quả theo từng câu** (có đầy đủ chữ để xem lỗi).
- Trong pha `summary`: hiển thị thêm chỉ số `"Tổng lần nhìn trộm"`.

### 6.3 `ShadowFullSession` — Shadow cả đoạn (1×)
- Header: nút `"Quay lại chế độ"`, tiêu đề `"Shadow cả đoạn"`, badge cố định `"Tốc độ 1× · Cả bài"` (`bg-azure/10 text-azure`) + tổng thời lượng và tổng số câu.
- Xác nhận đeo tai nghe (giống `ShadowTextSession`), khóa cứng khi `speakerLocked === true`.
- Pha `countdown` (3 → 2 → 1) → `shadowing`: phát liền toàn bài ở tốc độ `1×`, ghi âm WAV liên tục, hiển thị thanh tiến độ toàn bài + `"Câu X / Y"`, nút `"Dừng & chấm"` và `"Hủy"`.
- Pha `result`:
  - Thẻ điểm tổng (`font-display text-4xl font-extrabold text-ink`) + 4 chỉ số (`Độ chính xác`, `Trôi chảy`, `Ngữ điệu`, `Đầy đủ`).
  - Khối **So sánh tiến bộ** (lưới `grid-cols-1 sm:grid-cols-2 gap-3`):
    - Thẻ **So sánh lần đầu tiên**: giá trị `Lần đầu: X/100`, chênh lệch `+Δ` (`text-good`) / `-Δ` (`text-bad`) / `= 0` (`text-ink-soft`), hoặc nhãn `"Đây là lần shadow cả bài đầu tiên của bạn"` nếu `attemptCount === 1`.
    - Thẻ **So sánh lần tốt nhất**: giá trị `Tốt nhất: Y/100`, nếu `isNewBest` (từ lần 2 trở đi và `overall > previousBestScore`) hiện badge `bg-good/15 text-good` + icon `Trophy` + `"Kỷ lục mới!"`; ngược lại hiện chênh lệch so với kỷ lục.
  - Nút `"Shadow lại cả bài"` (`tone="blue"`) và `"Quay lại chế độ"` (`tone="outlineInk"`).
  - Danh sách **Kết quả theo từng câu** (`splitPassageAssessmentBySentence(lesson.segments, result)`).
- Chuyển động: `motion/react` tôn trọng `useReducedMotion` (opacity/y nhẹ 0.2s, tắt dịch chuyển khi reduced motion).

### 6.4 `/settings` — `ShadowSettingsCard`
- Thẻ `rounded-3xl bg-mist p-6 sm:p-8 max-w-xl` đồng bộ `AccountSettings`.
- Tiêu đề `"Luyện nói (Shadowing)"`, nút `role="switch"` `aria-checked={requirePass}` `min-h-11` kèm nhãn `"Yêu cầu đạt Shadow có chữ trước khi mở Shadow không chữ"`, mô tả ngắn, thông báo `aria-live="polite"` `"Đã lưu cài đặt."` khi cập nhật xong.

## 7. Các bước thực hiện

### Bước 1 — Migration DB, pgTAP và `db:types`
- [x] Xong
- **File:** `db/migrations/20261220110000_shadow_blind_gate.sql` (tạo), `db/tests/20_shadow_blind_gate.test.sql` (tạo), `src/lib/db/types.ts` (sinh lại)
- **Làm gì:** Tạo migration thêm cột `shadow_blind_require_pass boolean not null default true` trên `public.profile`. Viết test pgTAP kiểm tra cột tồn tại, mặc định `true`, chủ nhân đọc/cập nhật được thành `false`/`true`, người dùng B không đọc/cập nhật được dòng của A. Chạy `npm run db:reset && npm run db:types && npm run db:test`.
- **Kiểm tra xong bước:** `npm run db:test` → pass toàn bộ kể cả `20_shadow_blind_gate.test.sql`.
- **AC:** AC1, Trọng tâm review #2.

### Bước 2 — Cài đặt `/settings` và copy tiếng Việt
- [x] Xong
- **File:** `src/app/(app)/settings/actions.ts` (tạo), `src/app/(app)/settings/shadow-settings-card.tsx` (tạo), `src/app/(app)/settings/page.tsx` (sửa), `src/content/shadowing.ts` (sửa)
- **Tạo ra:** `updateShadowBlindGateAction(requirePass: boolean)`
- **Làm gì:**
  - `actions.ts`: `"use server"`, `requireUser("/settings")`, upsert `public.profile (user_id, shadow_blind_require_pass)` trong `withUser(user, ...)`, `revalidatePath("/settings")`, trả `{ ok: true, requirePass }`.
  - `shadow-settings-card.tsx`: `"use client"`, nhận `initialRequirePass: boolean`, dùng `useTransition` gọi `updateShadowBlindGateAction(!requirePass)`, cập nhật optimistic + rollback nếu lỗi.
  - `page.tsx`: trong `AccountSettings` (hoặc `SettingsContent`), đọc `shadow_blind_require_pass` của user từ `public.profile` (mặc định `true` nếu chưa có dòng) và render `ShadowSettingsCard` cùng thẻ Tài khoản.
  - `src/content/shadowing.ts`: thêm `shadowBlind`, `shadowFull`, và `settings` copy tiếng Việt chuẩn.
- **Skill:** `react-best-practices`: `server-auth-actions`, `rerender-transitions`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` → pass.
- **AC:** AC1.

### Bước 3 — Logic thuần trong `src/features/shadowing/passages.ts`
- [x] Xong
- **File:** `src/features/shadowing/passages.ts` (sửa), `src/features/shadowing/passages.test.ts` (sửa)
- **Tạo ra:**
  - `export const PEEK_DURATION_MS = 3_000;`
  - `export function canAccessShadowBlind(input: { speakerLocked: boolean; mode: "learner" | "preview"; requirePass: boolean; hasPassedShadowText: boolean }): { allowed: boolean; reason: "speaker" | "need_shadow_text" | null }`
  - `export function summarizeShadowFullComparison(history: ShadowFullHistory | null, currentOverall: number): ShadowFullComparison`
  - `export function buildShadowFullHistory(scoresOldestFirst: readonly number[]): ShadowFullHistory | null`
- **Làm gì:**
  - `canAccessShadowBlind`: ưu tiên `speakerLocked` → `{ allowed: false, reason: "speaker" }`; sau đó nếu `mode === "learner" && requirePass && !hasPassedShadowText` → `{ allowed: false, reason: "need_shadow_text" }`; ngược lại `{ allowed: true, reason: null }`.
  - `summarizeShadowFullComparison`: nếu `history === null` (lần đầu tiên): `firstScore = current`, `bestScore = current`, `previousBestScore = null`, `attemptCount = 1`, `deltaFromFirst = 0`, `deltaFromBest = 0`, `isNewBest = false`. Nếu đã có `history`: `firstScore = history.firstScore`, `previousBestScore = history.bestScore`, `bestScore = Math.max(history.bestScore, current)`, `attemptCount = history.attemptCount + 1`, `deltaFromFirst = round1(current - firstScore)`, `deltaFromBest = round1(current - history.bestScore)`, `isNewBest = current > history.bestScore`.
- **Kiểm tra xong bước:** `npx vitest run src/features/shadowing/passages.test.ts` → pass.
- **AC:** AC1, AC3.

### Bước 4 — Mở rộng Scoring & `POST /api/speech-assess`
- [x] Xong
- **File:** `src/lib/scoring/types.ts`, `src/lib/scoring/wav.ts`, `src/lib/scoring/azure.ts`, `src/lib/scoring/fake.ts`, `src/lib/scoring/client.ts`, `src/app/api/speech-assess/route.ts`, `src/app/api/speech-assess/route.test.ts`
- **Tạo ra:**
  - `export type AssessMode = "repeat" | "shadow_text" | "shadow_blind" | "shadow_passage";`
  - `export function getModeAudioLimits(mode?: AssessMode): { maxSeconds: number; maxBytes: number; maxReferenceTextLen: number; timeoutMs: number }`
- **Làm gì:**
  - `wav.ts`: `getModeAudioLimits`: `repeat` → 30s / 2MB / 500 / 8000ms; `shadow_text` & `shadow_blind` → 45s / 2MB / 1200 / 15000ms; `shadow_passage` → 180s / 6MB / 4000 / 30000ms.
  - `azure.ts` & `fake.ts`: gọi `parseWavInfo(bytes, getModeAudioLimits(options?.mode))`.
  - `types.ts`: mở rộng `AssessMode`, thêm `peekCount?: number` vào `AssessPersistContext`, thêm `ShadowFullComparison` & `shadowFullComparison?: ShadowFullComparison` vào `AssessmentResult`, thêm `"locked"` vào `ScoringErrorCode`.
  - `client.ts`: gửi `peekCount` trong `FormData` khi có; chọn timeout theo `getModeAudioLimits(effectiveMode).timeoutMs`; xử lý `403` với `body.code === "locked"` ném `ScoringError("locked", ...)`; gán `data.shadowFullComparison` vào kết quả trả về nếu có.
  - `route.ts`:
    - Chấp nhận `mode` trong 4 giá trị `AssessMode`.
    - Validate `peekCount` (số nguyên `0..100`, mặc định `0` nếu bỏ trống với `shadow_blind`; sai trả `400`).
    - Validate `passageSegmentIds` tối đa `120` câu cho `shadow_passage`, `30` câu cho `shadow_text`/`shadow_blind`.
    - Kiểm kích thước `audioField.size` và `parseWavInfo` theo `getModeAudioLimits(mode)`.
    - Khi `persist === "1"` và `mode === "shadow_blind"`: đọc `profile.shadow_blind_require_pass` (mặc định `true`); nếu `true` thì kiểm tra `exists (select 1 from public.speech_attempt where user_id = $1 and lesson_id = $2 and mode = 'shadow_text' and overall >= 75)`; chưa đạt trả `403` `{ code: "locked", message: "..." }` **trước khi gọi máy chấm**.
    - Lưu `speech_attempt` với `mode = 'shadow_blind'` (`raw.peekCount`) hoặc `mode = 'shadow_passage'` (1 dòng duy nhất, sau đó truy vấn các lượt `mode = 'shadow_passage'` của bài theo `created_at asc` để tính và trả `shadowFullComparison`).
- **Kiểm tra xong bước:** `npx vitest run src/app/api/speech-assess/route.test.ts src/lib/scoring/` → pass.
- **AC:** AC1, AC2, AC3, Trọng tâm review #1, #4, #5.

### Bước 5 — Tải dữ liệu học (`getLearnLesson`) và nối props
- [x] Xong
- **File:** `src/features/player/data.ts`, `src/features/listening/components/lesson-flow.tsx`, `src/app/(app)/lesson/[slug]/learn/page.tsx`
- **Làm gì:**
  - `data.ts`: đọc thêm `shadow_blind_require_pass` trong query `profile`; thêm 2 query song song trong `Promise.all`: (a) `select exists(select 1 from public.speech_attempt where user_id = $1 and lesson_id = $2 and mode = 'shadow_text' and overall >= 75) as passed`, (b) `select overall from public.speech_attempt where user_id = $1 and lesson_id = $2 and mode = 'shadow_passage' and overall is not null order by created_at asc`. Trả về `hasPassedShadowText`, `shadowBlindRequirePass` (mặc định `true`), `shadowFullHistory` (`buildShadowFullHistory(...)`).
  - `lesson-flow.tsx` & `learn/page.tsx`: truyền 3 prop tùy chọn mới xuống `ShadowingStep`.
- **Skill:** `react-best-practices`: `async-parallel`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` → pass.
- **AC:** AC1, AC3.

### Bước 6 — UI `ShadowTextSession (blind)`, `ShadowFullSession`, và `ShadowingStep`
- [x] Xong
- **File:** `src/features/shadowing/components/shadow-text-session.tsx` (sửa), `src/features/shadowing/components/shadow-full-session.tsx` (tạo), `src/features/shadowing/components/shadowing-step.tsx` (sửa)
- **Làm gì:**
  - `shadow-text-session.tsx`:
    - Thêm `variant?: "text" | "blind"` (mặc định `"text"`), `onPassedShadowText?: () => void`.
    - Trong `createShadowTextController`: thêm state `isPeeking: boolean`, `peekRemainingSec: number`, `peekCount: number`, `totalPeeks: number`, `peeksByPassage: Record<number, number>`; hành động `triggerPeek()` chỉ chạy khi `variant === "blind" && phase === "shadowing" && !isPeeking`, tăng `peekCount` & `totalPeeks`, đặt timer 3s (`PEEK_DURATION_MS`) cập nhật đếm ngược 3→2→1 rồi tự ẩn; dọn sạch timer peek trong `stopHardware()`, `dispose()`, `cancel()`, `stopAndScore()`.
    - Gửi `mode: variant === "blind" ? "shadow_blind" : "shadow_text"` và `peekCount` (khi `blind`) tới adapter; gửi analytics `sentence_recorded` với đúng mode; gọi `onPassedShadowText?.()` khi `variant === "text" && result.overall >= SHADOW_PASS_SCORE`.
  - `shadow-full-session.tsx`:
    - Viết `createShadowFullController` + component `ShadowFullSession` cho toàn bộ bài học ở tốc độ cố định `1×`.
    - Quản lý lịch sử `history: ShadowFullHistory | null` (khởi tạo từ `initialHistory`), cập nhật sau mỗi lượt chấm (`shadowFullComparison` từ server hoặc `summarizeShadowFullComparison(history, result.overall)` ở chế độ preview).
    - Hiển thị điểm tổng, 4 chỉ số, khối so sánh **Lần đầu tiên** và **Lần tốt nhất** (có badge **Kỷ lục mới!**), bảng kết quả từng câu (`splitPassageAssessmentBySentence`), nút **Shadow lại cả bài**.
  - `shadowing-step.tsx`:
    - Quản lý state `hasPassedShadowText` khởi tạo từ prop `initialHasPassedShadowText ?? false` (cập nhật `true` qua `onPassedShadowText`).
    - Mở rộng `activeMode`: `"none" | "repeat" | "shadowText" | "shadowBlind" | "shadowFull"`.
    - Dùng `canAccessShadowBlind` để render thẻ `shadowBlind` (khóa loa / khóa chưa đạt Shadow có chữ + link `/settings` / nút Bắt đầu luyện) và render thẻ `shadowFull`.
- **Skill:** `react-best-practices`: `rerender-memo`, `rerender-derived-state-no-effect`; `composition-patterns`: tránh truyền quá nhiều boolean rời, dùng `variant`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` → pass.
- **AC:** AC1, AC2, AC3.

### Bước 7 — Unit test UI & Controller
- [x] Xong
- **File:** `src/features/shadowing/components/shadow-text-session.test.tsx` (sửa), `src/features/shadowing/components/shadow-full-session.test.tsx` (tạo), `src/features/shadowing/components/shadowing-step.test.tsx` (tạo)
- **Làm gì:**
  - `shadow-text-session.test.tsx`: kiểm tra `variant="blind"` ẩn transcript, bấm Nhìn trộm mở đúng 3 giây rồi tự ẩn, không đếm đúp trong 3 giây, gửi `mode="shadow_blind"` kèm `peekCount`, hủy timer khi `cancel()`/`dispose()`, và `variant="text"` gọi `onPassedShadowText` khi `overall >= 75`.
  - `shadow-full-session.test.tsx`: kiểm tra khóa loa, chạy cả bài ở tốc độ cố định `1×`, gửi 1 request `mode="shadow_passage"` với toàn bộ câu, hiển thị so sánh với lần đầu tiên và lần tốt nhất (cả khi có `initialHistory` lẫn luyện 2 lần liên tiếp trong cùng buổi và đạt kỷ lục mới).
  - `shadowing-step.test.tsx`: kiểm tra `shadowBlind` bị khóa khi chưa đạt `shadowText` và `shadowBlindRequirePass=true` (có link `/settings`), mở khi `shadowBlindRequirePass=false` hoặc `hasPassedShadowText=true`, khóa cả 3 chế độ đồng thời khi đang dùng loa.
- **Kiểm tra xong bước:** `npx vitest run src/features/shadowing/` → pass.
- **AC:** AC1, AC2, AC3, Trọng tâm review #3.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC1 · Khóa Shadow không chữ & tắt trong cài đặt | pgTAP | `db/tests/20_shadow_blind_gate.test.sql` | Cột mặc định `true`, đổi `false`/`true`, RLS chặn người khác |
| AC1 · Logic mở khóa & UI ShadowingStep | unit | `passages.test.ts`, `shadowing-step.test.tsx` | Khóa khi chưa đạt & `requirePass=true`; mở khi `requirePass=false` hoặc `hasPassedShadowText=true` |
| Trọng tâm #1 · Client gọi thẳng API `shadow_blind` khi chưa đạt | unit | `src/app/api/speech-assess/route.test.ts` | Trả `403` (`code: "locked"`) khi chưa đạt `shadow_text` ≥ 75 và `requirePass=true`; cho qua khi `requirePass=false` hoặc đã đạt |
| AC2 · Nhìn trộm 3 giây & ghi nhận `peekCount` | unit | `shadow-text-session.test.tsx`, `route.test.ts` | Bấm nhìn trộm hiện đúng 3s rồi ẩn; không đếm đúp; `peekCount` lưu vào `speech_attempt.raw.peekCount` |
| Trọng tâm #3 · Dọn timer khi hủy/dừng giữa lúc nhìn trộm | unit | `shadow-text-session.test.tsx` | `cancel()`/`dispose()` xóa timer 3s, không bật/tắt state sau khi dừng |
| Trọng tâm #5 · Validate `peekCount` | unit | `route.test.ts` | `peekCount` âm / không nguyên / > 100 trả `400` |
| AC3 · Shadow cả bài 1 bản ghi & so sánh lần đầu / tốt nhất | unit | `passages.test.ts`, `route.test.ts`, `shadow-full-session.test.tsx` | Lưu 1 dòng `speech_attempt` (`mode='shadow_passage'`), tính đúng `firstScore`/`bestScore`/`isNewBest`, hiển thị trên UI |
| Trọng tâm #4 · WAV 60–180s qua route & adapter | unit | `route.test.ts` | WAV 90s chấp nhận ở `shadow_passage`, > 180s bị từ chối `400` |
| UI responsive & console sạch | Playwright | `docs/work/E05-US04/screens/` | 375 / 768 / 1280 px cho `/settings` và bước Shadowing |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs
npm run db:check
```

## 10. Không được làm

- Không sửa migration đã merge.
- Không thêm thư viện npm mới.
- Không viết hex/px rời trong component (dùng token `src/app/globals.css`).
- Không làm hỏng hành vi hiện có của `repeat` và `shadowText`.

## 11. Câu hỏi còn mở

(rỗng)
