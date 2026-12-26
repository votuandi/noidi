---
id: E07-US01
status: implemented
implementer: codex
updated: 2026-12-26
pr: https://github.com/votuandi/noidi/pull/50
---

# Cooking · E07-US01 · Trang tiến độ

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo `docs/work/E07-US01/implement-report.md`. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:**
- Hàm tính số liệu thuần `src/features/progress/metrics.ts` (dùng lại được cho E07-US05) + unit test.
- Helper ghi `phoneme_stat` và `daily_activity` tức thì trong `src/features/progress/record.ts` + gắn vào `POST /api/speech-assess`, `POST /api/listening-result`, `POST /api/listen-pass` + unit test.
- DAL dùng chung `src/features/progress/data.ts` (`fetchProgressSummaryWithDb(db, userId)` nhận bất kỳ `Db` client nào — `withUser` cho người học, `system` cho E07-US05; kèm `getLearnerProgress(user)` tải thêm luật `vn_error_rule` đã duyệt và câu chứa âm yếu từ bài đã học) + unit test.
- Nội dung chữ `src/content/progress.ts`, điều hướng tab **Tiến độ** trong `src/app/(app)/layout.tsx`, `src/components/app/account-menu.tsx`, bảo vệ route `/progress/:path*` trong `src/proxy.ts`.
- Trang `/progress` (`src/app/(app)/progress/page.tsx`) và các component trong `src/features/progress/components/` (tổng quan tuần, 4 biểu đồ SVG, 3 âm yếu + ngăn luyện âm tái sử dụng `ErrorRuleTips`, 3 nhóm lỗi nghe + bài gợi ý) + component test.

**Không làm:**
- Không thêm thư viện npm mới, không tạo migration SQL mới.
- Không sửa các file chưa commit sẵn trong repo (`.agents/plugins/noidi/scripts/safety-guard.*`, `.claude/settings.json`).
- Không làm trang Admin `/admin/learners` (E07-US05), sổ từ (E07-US02), nhắc học (E07-US03), hay trang `/today` (E02-US03).

## 2. Chuẩn bị (điều phối viên làm trước)

Không cần cài gói npm mới hay biến môi trường mới.

### Sự thật đã kiểm

- `db/migrations/20261107150000_baseline.sql` đã có sẵn các bảng `phoneme_stat`, `daily_activity`, `lesson_progress`, `listening_test_result`, `test_attempt`, `speech_attempt`, `vn_error_rule` với RLS bật và GRANT đầy đủ cho `noidi_app`.
- `src/lib/scoring/quota.ts` đã export `DEFAULT_TIMEZONE = "Asia/Ho_Chi_Minh"` và `getLocalDateString(date: Date, timeZone: string): string` (trả `YYYY-MM-DD`).
- `src/lib/scoring/phonemes.ts` đã export `normalizePhonemeToIpa(raw: string): string`.
- `src/lib/scoring/error-rules-server.ts` đã export `loadApprovedErrorRules(user)` và `toMatchedErrorRuleView(matched)`.
- `src/features/scoring/components/error-rule-tips.tsx` đã export `ErrorRuleTips` nhận `{ rules, threshold, levelKey, initialOpenRuleId }`.
- `src/features/tests/results.ts` đã export `LISTENING_ERROR_GROUPS`, `normalizeErrorStats`, `emptyErrorStats`.
- Trong sandbox Codex, chạy kiểm tra bằng `node scripts/agents/verify.mjs [lint types test schema]` (không gọi `npm`/`npx` trực tiếp nếu báo EPERM).

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `src/features/progress/metrics.ts` | tạo | Hàm thuần tính tổng quan tuần, streak, 8 tuần biểu đồ, top 3 âm yếu (≥10 lần, xu hướng 4 tuần), top 3 nhóm lỗi nghe | 1 |
| `src/features/progress/metrics.test.ts` | tạo | Unit test đầy đủ cho `metrics.ts` | 1 |
| `src/features/progress/record.ts` | tạo | Helper cập nhật `phoneme_stat` và `daily_activity` trong transaction | 2 |
| `src/features/progress/record.test.ts` | tạo | Unit test cho `record.ts` | 2 |
| `src/app/api/speech-assess/route.ts` | sửa | Gọi `recordSpeechProgress` khi `persist=1` sau khi chèn `speech_attempt` | 2 |
| `src/app/api/speech-assess/route.test.ts` | sửa | Cập nhật mock và thêm test kiểm cập nhật `phoneme_stat` + `daily_activity` | 2 |
| `src/app/api/listening-result/route.ts` | sửa | Đánh dấu `lesson_progress.completed_at` và gọi `recordListeningCompletion` khi chèn kết quả mới | 2 |
| `src/app/api/listening-result/route.test.ts` | sửa | Cập nhật mock và thêm test kiểm không cộng trùng `lessons_done` | 2 |
| `src/app/api/listen-pass/route.ts` | sửa | Gọi `recordListenPassMinutes` khi `action = 'complete'` | 2 |
| `src/app/api/listen-pass/route.test.ts` | sửa | Cập nhật mock và thêm test kiểm cộng phút học | 2 |
| `src/features/progress/data.ts` | tạo | DAL `fetchProgressSummaryWithDb(db, userId)` (dùng lại cho E07-US05) + `getLearnerProgress(user)` (kèm luật `approved` & câu đã học) | 3 |
| `src/features/progress/data.test.ts` | tạo | Unit test cho DAL (kể cả lọc `status = 'approved'`, `user_id = $1`, ghép câu đã học) | 3 |
| `src/content/progress.ts` | tạo | Toàn bộ chuỗi tiếng Việt cho trang `/progress` và điều hướng | 4 |
| `src/proxy.ts` | sửa | Thêm `"/progress/:path*"` vào `config.matcher` | 4 |
| `src/components/app/app-nav.tsx` | tạo | Thanh điều hướng `(app)` (`Thư viện`, `Tiến độ`, `Nghe di chuyển`) có trạng thái active | 4 |
| `src/app/(app)/layout.tsx` | sửa | Gắn `AppNav` vào header | 4 |
| `src/components/app/account-menu.tsx` | sửa | Thêm mục `Tiến độ` (`/progress`) trong menu tài khoản | 4 |
| `src/features/progress/components/weekly-charts.tsx` | tạo | 4 biểu đồ SVG theo tuần (phút học, điểm nghe, điểm phát âm, tỷ lệ đúng nhóm lỗi nghe) | 5 |
| `src/features/progress/components/phoneme-practice-panel.tsx` | tạo | Ngăn luyện âm yếu tái sử dụng `ErrorRuleTips` + danh sách câu đã học chứa âm đó | 5 |
| `src/features/progress/components/progress-dashboard.tsx` | tạo | Thành phần tổng hợp trang `/progress` (tổng quan, biểu đồ, 3 âm yếu, 3 nhóm lỗi nghe) | 5 |
| `src/features/progress/components/progress-dashboard.test.tsx` | tạo | Component test (render trạng thái đầy đủ, rỗng, mở ngăn luyện âm) | 5 |
| `src/app/(app)/progress/page.tsx` | tạo | Route `/progress` Server Component với `Suspense` + `requireUser("/progress")` | 5 |

## 4. Dữ liệu

Không có migration mới. Dùng các bảng hiện có trong `src/lib/db/types.ts`:
- `daily_activity(user_id, date, minutes, sentences_shadowed, lessons_done, commute_minutes, commute_seconds)`
- `phoneme_stat(user_id, phoneme, attempts, avg_score, updated_at)`
- `listening_test_result(user_id, lesson_id, overall_score, error_stats, created_at)`
- `test_attempt(user_id, lesson_id, type, answers, score, created_at)`
- `speech_attempt(user_id, lesson_id, segment_id, mode, overall, words, created_at)`
- `lesson_progress(user_id, lesson_id, completed_at, content_version)`
- `vn_error_rule(id, slug, status, priority, match, title_vi, explain_vi, tip_vi, minimal_pairs, drills)`

Kiểu đầu ra chính trong `src/features/progress/metrics.ts`:

```ts
export type ProgressOverview = {
  minutesThisWeek: number;
  dailyGoalMinutes: number;
  weeklyGoalMinutes: number; // dailyGoalMinutes * 5
  lessonsDoneThisWeek: number;
  lessonsDoneTotal: number;
  sentencesShadowedThisWeek: number;
  streakDays: number;
};

export type WeeklyMetricPoint = {
  weekStart: string; // YYYY-MM-DD (Thứ Hai)
  label: string; // dd/MM
  minutes: number;
  listeningAvg: number | null;
  pronunciationAvg: number | null;
  errorGroupRates: Record<ListeningErrorGroup, number | null>;
};

export type PhonemeWeeklyPoint = {
  weekStart: string;
  label: string;
  avgScore: number | null;
  attempts: number;
};

export type WeakPhonemeSummary = {
  phoneme: string; // IPA đã chuẩn hóa, ví dụ "s", "θ"
  attempts: number;
  avgScore: number;
  weeklyTrend: PhonemeWeeklyPoint[]; // 4 tuần gần nhất (cũ → mới)
  delta4w: number | null; // tuần có dữ liệu mới nhất - tuần có dữ liệu sớm nhất trong 4 tuần (null nếu < 2 tuần có dữ liệu)
};

export type TopListeningErrorSummary = {
  group: ListeningErrorGroup;
  totalErrors: number;
  accuracyRate: number | null; // % đúng trong 4 tuần gần nhất
  delta4w: number | null; // % thay đổi tỷ lệ đúng 4 tuần
};

export type ProgressSummary = {
  timezone: string;
  overview: ProgressOverview;
  weeks: WeeklyMetricPoint[]; // 8 tuần gần nhất (cũ → mới)
  weakPhonemes: WeakPhonemeSummary[]; // tối đa 3, chỉ gồm attempts >= 10
  trackedPhonemesCount: number; // tổng số âm có >= 10 lần
  nearThresholdPhoneme: { phoneme: string; attempts: number } | null; // âm gần ngưỡng 10 nhất khi weakPhonemes rỗng
  topListeningErrors: TopListeningErrorSummary[]; // tối đa 3 nhóm có totalErrors > 0
  hasAnyActivity: boolean;
};
```

## 5. API / hợp đồng

Không thêm endpoint API công khai mới. Các route hiện có được mở rộng hành vi ghi phụ (giữ nguyên hoàn toàn request/response schema và mã lỗi):

| Route | Method | Thay đổi bên trong transaction hiện có |
| --- | --- | --- |
| `/api/speech-assess` | POST (`persist=1`) | Sau `insert into public.speech_attempt`: upsert `phoneme_stat` từ `result.words` và upsert `daily_activity` (`sentences_shadowed`, `minutes`) theo `timezone` |
| `/api/listening-result` | POST | Khi chèn dòng mới vào `listening_test_result`: cập nhật `lesson_progress.completed_at = coalesce(completed_at, now())` (hoặc chèn nếu chưa có); nếu đây là lần hoàn thành đầu tiên (`wasAlreadyCompleted === false`) thì cộng `lessons_done += 1`, `minutes += 2` vào `daily_activity` |
| `/api/listen-pass` | POST (`action='complete'`) | Sau khi chèn `listen_pass`: cộng `greatest(1, round(duration_ms / 60000.0))` vào `daily_activity.minutes` theo timezone người dùng |

## 6. UI spec

### Trang Tiến độ — route `/progress` (trong `src/app/(app)/layout.tsx`)

Wireframe (375 px):
```
┌─────────────────────────────────┐
│ [NóiĐi]  Thư viện | Tiến độ | … │
├─────────────────────────────────┤
│ Tiến độ học                     │
│ Theo dõi nghe và phát âm...     │
│                                 │
│ ┌─────────────┐ ┌─────────────┐ │
│ │ Phút tuần   │ │ Chuỗi ngày  │ │
│ │ 65 / 75 ph  │ │ 5 ngày      │ │
│ └─────────────┘ └─────────────┘ │
│ ┌─────────────┐ ┌─────────────┐ │
│ │ Bài xong    │ │ Câu shadow  │ │
│ │ 3 bài       │ │ 42 câu      │ │
│ └─────────────┘ └─────────────┘ │
│                                 │
│ [3 âm yếu nhất]                 │
│  /s/  58đ · 24 lần  +6đ  [Luyện]│
│  /θ/  62đ · 14 lần  -2đ  [Luyện]│
│  [Ngăn luyện âm mở ngay dưới]   │
│                                 │
│ [3 nhóm lỗi nghe hay gặp nhất]  │
│  Âm cuối · 8 lỗi · 68%  [Luyện] │
│                                 │
│ [Biểu đồ theo tuần (8 tuần)]    │
│  1. Phút học mỗi tuần           │
│  2. Điểm nghe trung bình        │
│  3. Điểm phát âm trung bình     │
│  4. Tỷ lệ đúng theo nhóm lỗi    │
└─────────────────────────────────┘
```

Wireframe (1280 px):
- Hàng 1: 4 thẻ tổng quan tuần ngang (`grid-cols-2 lg:grid-cols-4 gap-4`).
- Hàng 2: 2 cột (`grid-cols-1 lg:grid-cols-2 gap-6`) — trái: **3 âm yếu nhất**, phải: **3 nhóm lỗi nghe hay gặp nhất**. Khi chọn một âm yếu, **Ngăn luyện âm** mở rộng ngay bên dưới khối 2 cột (toàn chiều rộng, dễ đọc thẻ `ErrorRuleTips` + danh sách câu đã học).
- Hàng 3: lưới biểu đồ `grid-cols-1 lg:grid-cols-2 gap-6` gồm 4 thẻ biểu đồ tuần.

| Mục | Giá trị |
| --- | --- |
| Lưới / container | Kế thừa `shell` (`max-w-7xl px-5 sm:px-8`) từ `AppLayout` |
| Khoảng cách | Các khối chính `space-y-8` (32 px); lưới thẻ `gap-4` hoặc `gap-6`; padding thẻ `p-5 sm:p-6` |
| Màu | Nền trang `bg-white`; thẻ tổng quan `bg-mist`, thẻ biểu đồ & danh sách `bg-white border border-ink/10`; chữ chính `text-ink`, phụ `text-ink-soft`; cột/đường chính `azure` (`#1857f0`), điểm nhấn tích cực `good` (`#16a34a`), cần cải thiện `warn` (`#d97706`), yếu `bad` (`#dc2626`), hành động nổi bật `tangerine` (`#ff7a1a`) |
| Kiểu chữ | Tiêu đề trang `font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.12] text-ink`; tiêu đề khối `font-display text-2xl font-bold text-ink`; số lớn `font-display text-3xl font-extrabold tabular-nums text-ink`; nội dung `text-base`, chú thích `text-sm text-ink-soft` |
| Bo góc, bóng | Thẻ `rounded-3xl`, thẻ con `rounded-2xl`, nút `rounded-full`; bóng nhẹ chỉ khi nổi (`shadow-sm` cho thanh chọn tab biểu đồ) |
| Component dùng lại | `ButtonLink` (`src/components/button-link.tsx`), `Button` (`src/components/ui/button.tsx`), `StateNotice` (`src/features/admin/components/state-notice.tsx`), `ErrorRuleTips` (`src/features/scoring/components/error-rule-tips.tsx`) |
| Trạng thái | Loading: skeleton `animate-pulse motion-reduce:animate-none` cho 4 thẻ + 2 khối; Rỗng hoàn toàn: thẻ `bg-mist rounded-3xl p-6 sm:p-8` + nút `ButtonLink` tone `blue` tới `/library`; Rỗng âm yếu (< 10 lần): hiển thị tiến độ âm gần ngưỡng nhất (`X/10 lần`); Lỗi tải: `StateNotice` tone `error` + nút tải lại `/progress`; Hover/focus: viền `border-azure/40`, focus toàn cục `3px tangerine`; Active tab nav: `bg-mist text-azure font-semibold` |
| Responsive | 375: tổng quan 2×2, hành động & biểu đồ 1 cột, thanh nav gọn có chữ rõ; 768 (`md`): biểu đồ & hành động có thể 1–2 cột rộng rãi; 1280 (`xl`): tổng quan 4 cột, hành động 2 cột, biểu đồ 2×2 |
| Chuyển động | `motion/react` cho ngăn luyện âm (`AnimatePresence`, opacity + y `8px`, `duration: 0.25`, easing `[0.22, 1, 0.36, 1]`), tắt dịch chuyển khi `useReducedMotion()` là `true` |
| A11y | Mọi nút/tab vùng chạm ≥ 44×44 px (`min-h-11`); mỗi biểu đồ SVG có `role="img"` + `aria-label` tóm tắt số liệu mới nhất và kèm phần tóm tắt dạng chữ/bảng dễ đọc; không truyền đạt xu hướng chỉ bằng màu (luôn kèm icon `TrendingUp` / `TrendingDown` / `Minus` và chữ `+6đ` / `-2đ`); ký hiệu IPA dùng `lang="en"` |
| Chữ trên giao diện | Đặt toàn bộ trong `src/content/progress.ts` (tiêu đề "Tiến độ học", các thẻ "Phút học tuần này", "Bài đã xong", "Câu đã shadow", "Chuỗi ngày", "3 âm yếu nhất", "3 nhóm lỗi nghe hay gặp nhất", "Biểu đồ theo tuần", "Luyện âm này", "Luyện bài gợi ý", "Các câu có âm này trong bài đã học", trạng thái rỗng "Chưa có dữ liệu học", nút "Mở thư viện bài học") |

## 7. Các bước thực hiện

### Bước 1 — Hàm tính số liệu thuần `metrics.ts` và unit test

- [x] Xong
- **File:** `src/features/progress/metrics.ts` (tạo), `src/features/progress/metrics.test.ts` (tạo)
- **Dùng:** `LISTENING_ERROR_GROUPS`, `normalizeErrorStats` từ `src/features/tests/results.ts`; `DEFAULT_TIMEZONE`, `getLocalDateString` từ `src/lib/scoring/quota.ts`; `normalizePhonemeToIpa` từ `src/lib/scoring/phonemes.ts`
- **Tạo ra:** `WEAK_PHONEME_MIN_ATTEMPTS = 10`, `WEEKLY_CHART_WEEKS = 8`, `PHONEME_TREND_WEEKS = 4`, `getMondayDateString(localDate: string): string`, `computeStreakDays(activeDates: Iterable<string>, todayLocalDate: string): number`, `computeProgressSummary(input: ProgressRawInput): ProgressSummary`
- **Làm gì:**
  - `getMondayDateString("YYYY-MM-DD")`: tính ngày Thứ Hai của tuần ISO chứa `localDate` (dùng UTC date arithmetic thuần trên `YYYY-MM-DD`, tránh lệch DST).
  - `computeStreakDays`: đếm chuỗi ngày liên tiếp có hoạt động kết thúc ở `todayLocalDate` (hoặc `yesterday` nếu hôm nay chưa học — để sáng hôm sau người học không bị mất streak trước khi học).
  - Gom 8 tuần gần nhất kết thúc ở tuần hiện tại (`weeks[0]` cũ nhất → `weeks[7]` tuần hiện tại), nhãn `dd/MM`.
  - Tính `minutes` mỗi tuần từ `daily_activity.minutes`, `listeningAvg` từ `listening_test_result.overall_score`, `pronunciationAvg` từ `speech_attempt.overall`.
  - Tính `errorGroupRates` cho từng tuần và 5 nhóm lỗi nghe: ưu tiên gom `(correct, total)` từ `test_attempt` (`type === 'gap'`: mỗi item trong `answers.items` thuộc `group`, `status === 'correct'` tính đúng; `type === 'dictation'`: mỗi item trong `answers.items` đóng góp 1 lượt kiểm cho các nhóm dictation `final-sound`, `weak-form`, `word-miss`, tính đúng nếu không có lỗi nhóm đó trong `item.errors`); với nhóm chưa có mẫu `test_attempt` trong tuần nhưng có `listening_test_result`, fallback `Math.max(0, Math.round(100 - (errors / resultCount) * 20))`.
  - `weakPhonemes`: lọc `phoneme_stat` với `attempts >= 10`, sắp `avg_score ASC, attempts DESC, phoneme ASC`, lấy tối đa 3. Với mỗi âm yếu, tính `weeklyTrend` 4 tuần gần nhất từ `speech_attempt.words` (duyệt từng word → phonemes, chuẩn hóa `normalizePhonemeToIpa`, gom trung bình theo tuần) và `delta4w`.
  - `topListeningErrors`: gom tổng `error_stats` trong 4 tuần gần nhất (nếu 4 tuần rỗng thì dùng toàn bộ 8 tuần), lọc `totalErrors > 0`, sắp giảm dần, lấy tối đa 3, kèm `accuracyRate` và `delta4w`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → `metrics.test.ts` pass toàn bộ (kiểm biên 9 vs 10 lần, dữ liệu rỗng, múi giờ sát nửa đêm VN/UTC, streak hôm nay/hôm qua, fallback tỷ lệ lỗi nghe).
- **AC:** AC 1, AC 2, AC 5

### Bước 2 — Đồng bộ dữ liệu tức thì (`record.ts`) & tích hợp 3 API routes

- [x] Xong
- **File:** `src/features/progress/record.ts` (tạo), `src/features/progress/record.test.ts` (tạo), `src/app/api/speech-assess/route.ts` (sửa), `src/app/api/speech-assess/route.test.ts` (sửa), `src/app/api/listening-result/route.ts` (sửa), `src/app/api/listening-result/route.test.ts` (sửa), `src/app/api/listen-pass/route.ts` (sửa), `src/app/api/listen-pass/route.test.ts` (sửa)
- **Dùng:** `Db` từ `src/lib/db`, `WordScore` từ `src/lib/scoring/types`, `normalizePhonemeToIpa` từ `src/lib/scoring/phonemes`, `getLocalDateString`, `DEFAULT_TIMEZONE` từ `src/lib/scoring/quota`
- **Tạo ra:** `aggregateWordPhonemes(words: readonly WordScore[])`, `recordSpeechProgress(db, params)`, `recordListeningCompletion(db, params)`, `recordListenPassMinutes(db, params)`
- **Làm gì:**
  - `aggregateWordPhonemes`: duyệt `words[*].phonemes[*]`, bỏ qua chuỗi rỗng hoặc score không hữu hạn, chuẩn hóa IPA bằng `normalizePhonemeToIpa`, trả mảng `{ phoneme, count, avgScore }`.
  - `recordSpeechProgress(db, { userId, timezone, words, sentencesCount, audioSeconds, now })`:
    1. Nếu có âm vị hợp lệ: 1 câu lệnh SQL `insert into public.phoneme_stat (user_id, phoneme, attempts, avg_score) select $1, p, c, s from unnest($2::text[], $3::int[], $4::numeric[]) as t(p, c, s) on conflict (user_id, phoneme) do update set attempts = public.phoneme_stat.attempts + excluded.attempts, avg_score = round(((public.phoneme_stat.avg_score * public.phoneme_stat.attempts) + (excluded.avg_score * excluded.attempts)) / (public.phoneme_stat.attempts + excluded.attempts), 2)`
    2. Upsert `public.daily_activity` cho `localDate = getLocalDateString(now, timezone)`: cộng `sentences_shadowed += max(1, sentencesCount)` và `minutes += minutesToAdd` (nếu `audioSeconds >= 30` thì `Math.round(audioSeconds / 60)`, còn nếu ngắn hơn thì dùng `greatest(1, public.daily_activity.minutes)` khi update / `1` khi insert để ngày có shadow luôn ≥ 1 phút và tính vào streak).
  - Trong `src/app/api/speech-assess/route.ts`: gọi `recordSpeechProgress` trong cùng `withUser` transaction ở cả 3 nhánh `persist=1` (`shadow_text`/`shadow_blind`, `shadow_passage`, `repeat`). Bọc `try/catch` không nuốt lỗi? Không — chạy thẳng trong transaction để đồng bộ dữ liệu, lưu ý cập nhật mock trong `src/app/api/speech-assess/route.test.ts` để chấp nhận các câu SQL `insert into public.phoneme_stat` và `insert into public.daily_activity`.
  - `recordListeningCompletion(db, { userId, lessonId, contentVersion, timezone, now })`:
    - Cập nhật `lesson_progress`: `insert into public.lesson_progress (user_id, lesson_id, step, content_version, completed_at) values ($1, $2, 'test', $3, now()) on conflict (user_id, lesson_id) do update set completed_at = coalesce(public.lesson_progress.completed_at, now()) returning (xmax = 0) as inserted` — hoặc đơn giản hơn, `listening-result/route.ts` đã đọc `progress.completed_at` ngay trước đó! Nếu `progress?.completed_at === null || !progress`, đặt `completed_at = now()` và upsert `daily_activity` cộng `lessons_done += 1, minutes += 2`. Nếu đã có `completed_at` thì KHÔNG cộng trùng `lessons_done`.
  - `recordListenPassMinutes(db, { userId, durationMs, timezone, now })`: đọc timezone (fallback `DEFAULT_TIMEZONE`), tính `mins = Math.max(1, Math.round(durationMs / 60_000))`, upsert `daily_activity` cộng `minutes += mins`. Gắn vào `listen-pass/route.ts` khi `body.action === "complete"` (đọc thêm `duration_ms` trong câu select `lesson` sẵn có).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → toàn bộ test route cũ + `record.test.ts` pass 100%.
- **AC:** AC 4

### Bước 3 — DAL dùng chung `data.ts` và unit test

- [x] Xong
- **File:** `src/features/progress/data.ts` (tạo), `src/features/progress/data.test.ts` (tạo)
- **Dùng:** `withUser`, `type Db`, `type DbUser` từ `src/lib/db`; `computeProgressSummary` từ `./metrics`; `loadApprovedErrorRules`, `toMatchedErrorRuleView` từ `src/lib/scoring/error-rules-server`; `getActiveSpeechThresholds`, `resolveThresholdsForLevel`, `THRESHOLD_LEVEL_KEYS` từ `src/lib/scoring/thresholds`; `segmentsFromPayload` từ `src/features/player/controls`
- **Tạo ra:** `fetchProgressSummaryWithDb(db: Db, userId: string, options?: { now?: Date }): Promise<ProgressSummary>`, `getLearnerProgress(user: DbUser, options?: { now?: Date }): Promise<LearnerProgressResult>`
- **Làm gì:**
  - `fetchProgressSummaryWithDb(db, userId)`: chạy song song `Promise.all` trên cùng `db` (KHÔNG gọi `withUser` bên trong để E07-US05 có thể gọi qua `system(db => fetchProgressSummaryWithDb(db, learnerId))`!):
    1. `profile` (`timezone`, `daily_minutes`, `speak_level`, `listen_level`)
    2. `daily_activity` trong 90 ngày gần nhất (`where user_id = $1 and date >= current_date - 90`)
    3. `listening_test_result` trong 8 tuần gần nhất (`where user_id = $1 and created_at >= now() - interval '64 days'`)
    4. `test_attempt` (`type in ('gap', 'dictation')`) trong 8 tuần gần nhất
    5. `speech_attempt` (`overall`, `words`, `lesson_id`, `segment_id`, `created_at`) trong 8 tuần gần nhất (`limit 500`)
    6. `phoneme_stat` (`where user_id = $1`)
    7. Đếm tổng `lesson_progress` có `completed_at is not null` (`where user_id = $1 and completed_at is not null`)
    → gọi `computeProgressSummary(...)` và trả về `ProgressSummary` (cộng metadata `speakLevel` nếu cần).
  - `getLearnerProgress(user)`: gọi `withUser(user, ...)` lấy `ProgressSummary`, đồng thời:
    - Với mỗi âm trong `summary.weakPhonemes`:
      - Khớp các luật `vn_error_rule` có `status = 'approved'` (qua `loadApprovedErrorRules(user)`) mà `rule.match.phonemes` chứa âm đó (đã chuẩn hóa IPA), sắp theo `priority ASC`, chuyển sang `MatchedErrorRuleView` bằng `toMatchedErrorRuleView` (evidence để rỗng `[]`, lowestScore = `weak.avgScore`).
      - Tìm tối đa 5 câu từ các bài đã học (`speech_attempt` của user có `words` chứa âm đó, join `lesson` `status = 'published'` và `lesson_content`), trích xuất `{ lessonSlug, lessonTitle, segmentId, text, vi, lastScore }`.
    - Với mỗi nhóm trong `summary.topListeningErrors`: tìm 1 bài gợi ý (`suggestedLesson: { slug, title } | null`) — ưu tiên bài `published` mà người học gặp nhiều lỗi nhóm đó gần đây nhất hoặc bài `published` chưa làm.
    - Lấy `speechThresholds` từ `getActiveSpeechThresholds()` + `resolveThresholdsForLevel(...)` để truyền vào `ErrorRuleTips`.
  - Trả `{ kind: "ok", data: LearnerProgressData } | { kind: "error" }`.
- **Skill:** `react-best-practices`: `async-parallel`
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → `data.test.ts` pass (kiểm `fetchProgressSummaryWithDb` chạy độc lập với `Db` giả lập, kiểm lọc `status = 'approved'`, kiểm lọc `user_id = $1`).
- **AC:** AC 2, AC 3, AC 5

### Bước 4 — Nội dung chữ, proxy và thanh điều hướng `(app)`

- [x] Xong
- **File:** `src/content/progress.ts` (tạo), `src/proxy.ts` (sửa), `src/components/app/app-nav.tsx` (tạo), `src/app/(app)/layout.tsx` (sửa), `src/components/app/account-menu.tsx` (sửa)
- **Làm gì:**
  - `src/content/progress.ts`: toàn bộ copy tiếng Việt cho trang `/progress`, nhãn 5 nhóm lỗi nghe (`Âm cuối`, `Dạng yếu`, `Nối âm`, `Số & tên riêng`, `Bỏ sót từ`), nhãn điều hướng (`Thư viện`, `Tiến độ`, `Nghe di chuyển`), thông báo rỗng/lỗi.
  - `src/proxy.ts`: thêm `"/progress/:path*"` vào `config.matcher`.
  - `src/components/app/app-nav.tsx`: Client Component dùng `usePathname()`, render `<nav aria-label="Điều hướng chính">` với 3 link: `/library` ("Thư viện"), `/progress` ("Tiến độ"), `/commute` ("Nghe di chuyển"); mỗi link `min-h-11 inline-flex items-center gap-2 rounded-full px-3.5 text-sm font-semibold`; active `bg-mist text-azure` (`aria-current="page"`), inactive `text-ink-soft hover:bg-mist/60 hover:text-ink`. Trên mobile 375 px vẫn gọn, không tràn ngang (ẩn chữ "Nghe di chuyển" rút gọn thành "Di chuyển" trên `< sm` hoặc hiển thị đầy đủ gọn gàng).
  - `src/app/(app)/layout.tsx`: đặt `AppNav` trong header giữa `Logo` và `AccountSlot`.
  - `src/components/app/account-menu.tsx`: thêm mục `Tiến độ` (`/progress`, icon `TrendingUp` hoặc `BarChart3`) trước `Cài đặt`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` → không lỗi kiểu.
- **AC:** User journey mở tab Tiến độ, Trọng tâm review #1

### Bước 5 — Giao diện `/progress`, biểu đồ SVG, ngăn luyện âm và test component

- [x] Xong
- **File:** `src/features/progress/components/weekly-charts.tsx` (tạo), `src/features/progress/components/phoneme-practice-panel.tsx` (tạo), `src/features/progress/components/progress-dashboard.tsx` (tạo), `src/features/progress/components/progress-dashboard.test.tsx` (tạo), `src/app/(app)/progress/page.tsx` (tạo)
- **Dùng:** `ErrorRuleTips` (`src/features/scoring/components/error-rule-tips.tsx`), `ButtonLink` (`src/components/button-link.tsx`), `Button` (`src/components/ui/button.tsx`), `StateNotice` (`src/features/admin/components/state-notice.tsx`), `progressCopy` (`src/content/progress.ts`)
- **Làm gì:**
  - `weekly-charts.tsx`: 4 thẻ biểu đồ tuần (SVG responsive `viewBox="0 0 360 150"` + tóm tắt số mới nhất ở góc trên phải):
    1. **Phút học mỗi tuần**: biểu đồ cột bo tròn (`fill="var(--color-azure)"`), hiển thị giá trị trên cột cao nhất / tuần mới nhất, trục X nhãn `dd/MM`.
    2. **Điểm nghe trung bình**: biểu đồ đường + điểm (`stroke="var(--color-azure)"`, vùng tô nhẹ `opacity-10`), thang 0–100, xử lý sạch tuần `null` (không nối bừa về 0).
    3. **Điểm phát âm trung bình**: biểu đồ đường + điểm (`stroke="var(--color-tangerine)"`), thang 0–100, xử lý sạch tuần `null`.
    4. **Tỷ lệ đúng theo nhóm lỗi nghe**: có 5 nút chip chọn nhóm lỗi (`min-h-11` hoặc pill dễ bấm có `aria-pressed`) + biểu đồ cột/đường tỷ lệ % (0–100%) theo tuần cho nhóm đang chọn, kèm tổng quan % tuần mới nhất của các nhóm có dữ liệu.
  - `phoneme-practice-panel.tsx`: ngăn mở khi người học bấm một âm yếu (`AnimatePresence` + `useReducedMotion`):
    - Tiêu đề âm `/<phoneme>/` (`lang="en"`), nút đóng `aria-label="Đóng bảng luyện âm"` (`min-h-11 min-w-11`).
    - Nếu có luật `vn_error_rule` đã duyệt khớp: render trực tiếp `<ErrorRuleTips rules={detail.rules} threshold={threshold} levelKey={levelKey} initialOpenRuleId={detail.rules[0]?.ruleId ?? null} />` để người học đọc mẹo, nghe cặp từ tối thiểu và bấm ghi âm chấm 3 câu luyện ngay!
    - Nếu chưa có luật khớp: hiển thị thông báo ngắn trung thực (không bịa mẹo) kèm nút chuyển sang các câu đã học.
    - Mục **Các câu có âm này trong bài đã học**: danh sách tối đa 5 câu (`lang="en"` cho câu tiếng Anh, bản dịch tiếng Việt nếu có, tên bài, điểm gần nhất, nút `ButtonLink` nhỏ mở `/lesson/<slug>/learn` để luyện lại).
  - `progress-dashboard.tsx`: kết hợp 4 thẻ tổng quan tuần, khối 3 âm yếu nhất (kèm sparkline 4 tuần SVG nhỏ + badge xu hướng icon + chữ `+Xđ`/`-Xđ`), `PhonemePracticePanel` (đồng bộ nhẹ với query `?phoneme=...` nếu có), khối 3 nhóm lỗi nghe hay gặp nhất (kèm nút **Luyện bài gợi ý** tới `/lesson/<slug>/learn`), và `WeeklyCharts`. Khi `!summary.hasAnyActivity`: hiển thị trạng thái rỗng thân thiện + nút tới `/library`.
  - `src/app/(app)/progress/page.tsx`: Server Component với `export const metadata = { title: "Tiến độ – NóiĐi" }`, `<Suspense fallback={<ProgressSkeleton />}>` gọi `requireUser("/progress")` và `getLearnerProgress(user)`.
- **Skill:** `react-best-practices`: `async-parallel`, `rerender-memo`; `composition-patterns`: tách `WeeklyCharts`, `PhonemePracticePanel`, `ProgressDashboard` rõ ràng.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → xanh toàn bộ.
- **AC:** AC 1, AC 2, AC 3, AC 4

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC1: 4 biểu đồ tuần | unit + component | `metrics.test.ts`, `progress-dashboard.test.tsx` | Gom đúng 8 tuần phút học, điểm nghe, điểm phát âm, tỷ lệ đúng 5 nhóm lỗi nghe; xử lý tuần trống `null` |
| AC2: Âm yếu `>= 10` lần + xu hướng 4 tuần | unit | `metrics.test.ts` | Âm có 9 lần bị loại; âm có 10 lần được xếp hạng; lấy tối đa 3; tính `delta4w` chính xác |
| AC3: Bấm âm yếu mở luật E06-US03 + câu đã học | unit + component | `data.test.ts`, `progress-dashboard.test.tsx` | Khớp đúng luật `approved`, render `ErrorRuleTips` + danh sách câu đã học có link `/lesson/<slug>/learn` |
| AC4: Cập nhật ngay sau mỗi bài | unit | `record.test.ts`, `speech-assess/route.test.ts`, `listening-result/route.test.ts`, `listen-pass/route.test.ts` | Upsert `phoneme_stat` trung bình cộng dồn, upsert `daily_activity`, không cộng trùng `lessons_done` khi làm lại bài |
| AC5: Hàm dùng lại cho E07-US05 | unit | `metrics.test.ts`, `data.test.ts` | `fetchProgressSummaryWithDb(db, userId)` chạy với bất kỳ `Db` client nào (không phụ thuộc `withUser`) |
| Review #1: Chặn khách & RLS | unit | `data.test.ts` | Mọi SQL lọc `user_id = $1`, `proxy.ts` chứa `/progress/:path*` |
| Review #2: Lọc `status = 'approved'` | unit | `data.test.ts` | Không trả luật `draft` kể cả khi user là admin |
| Review #5: Múi giờ VN/UTC | unit | `metrics.test.ts` | Sự kiện 00:30 giờ VN tính đúng ngày VN và đúng tuần ISO |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs lint types test schema
```

Ngoài sandbox (điều phối viên): `node scripts/agents/verify.mjs build` và kiểm tra UI bằng Playwright (375 / 768 / 1280 px).

## 10. Không được làm

- Không thêm thư viện biểu đồ ngoài (`recharts`, `chart.js`, ...).
- Không dùng màu hex hay kích thước px rời trong component (dùng token Tailwind trong `globals.css`).
- Không dùng `any`.
- Không sửa hoặc commit `.agents/plugins/noidi/scripts/safety-guard.*` và `.claude/settings.json`.
- Không commit/push git từ implementer.

## 11. Câu hỏi còn mở

(Không có)
