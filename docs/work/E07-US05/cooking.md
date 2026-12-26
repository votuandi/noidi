---
id: E07-US05
status: implemented
implementer: codex
updated: 2026-12-26
pr: https://github.com/votuandi/noidi/pull/51
---

# Cooking · E07-US05 · Admin: người học và chỉ số beta

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo `docs/work/E07-US05/implement-report.md`. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:**
- Migration `public.admin_account_deletion_log` + pgTAP test + chạy `npm run db:types` (điều phối viên chạy nếu cần Docker).
- Logic thuần `src/features/admin/learners-metrics.ts` (giữ chân ngày 7, chưa học 3 ngày, lọc/sắp xếp, ẩn danh email audit) + unit test.
- DAL server-only `src/features/admin/learners.ts` (dùng `requireAdmin` + `system()`, không mở thêm RLS đọc dữ liệu người khác cho `noidi_app`) + unit test.
- Menu trái admin thêm mục **Người học** (`/admin/learners`).
- Dashboard `/admin/dashboard` thêm 3 ô chỉ số beta: **Người học 7 ngày**, **Giữ chân ngày 7**, **Phút học trung bình (7 ngày)**.
- Trang `/admin/learners` (danh sách người học, lọc "Chưa học 3 ngày", tìm theo email, sắp xếp, lịch sử xóa tài khoản).
- Trang `/admin/learners/[id]` (tóm tắt tiến độ dùng chung `fetchProgressSummaryWithDb` + `WeeklyCharts`, không lộ bài viết/bản ghi/đáp án; nút **Xóa tài khoản** xác nhận 2 bước dùng `deleteUserAccount` của E07-US04 + ghi `admin_account_deletion_log`).

**Không làm:**
- Không thêm policy đọc dữ liệu người khác cho role `noidi_app` trên `profile`, `daily_activity`, `lesson_progress`, `speech_attempt`, `summary_attempt`, `test_attempt`.
- Không hiển thị bài viết tóm tắt (`summary_attempt.text`), bản ghi giọng (`audio_path`), hay đáp án chi tiết (`test_attempt.answers`).
- Không cho admin tự xóa chính mình hoặc xóa tài khoản admin khác.
- Không thêm thư viện npm mới.

## 2. Chuẩn bị

Không có gói npm mới, không có biến môi trường mới.
Bước cần Docker/DB (`npm run db:reset`, `npm run db:types`, `npm run db:check`): nếu môi trường implement không có Docker/DB thì ghi rõ "chưa xác minh được DB" trong `docs/work/E07-US05/implement-report.md`; điều phối viên sẽ chạy ở mục 9.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `db/migrations/20261226163000_admin_account_deletion_log.sql` | tạo | Bảng audit log xóa tài khoản từ admin + RLS chỉ admin SELECT | 1 |
| `db/tests/23_admin_account_deletion_log.test.sql` | tạo | Test pgTAP cho RLS và ràng buộc `admin_account_deletion_log` | 1 |
| `src/features/admin/learners-metrics.ts` | tạo | Logic thuần: giữ chân ngày 7, chưa học 3 ngày, lọc/sắp xếp, che email | 2 |
| `src/features/admin/learners-metrics.test.ts` | tạo | Unit test cho toàn bộ hàm thuần ở bước 2 | 2 |
| `src/features/admin/learners.ts` | tạo | DAL server-only dùng `requireAdmin` + `system()` và `fetchProgressSummaryWithDb` | 3 |
| `src/features/admin/learners.test.ts` | tạo | Unit test kiểm tra chặn non-admin, không rò dữ liệu nhạy cảm, chuẩn hóa output | 3 |
| `src/content/admin.ts` | sửa | Thêm copy tiếng Việt cho chỉ số beta và mục Người học | 4 |
| `src/features/admin/nav.ts` | sửa | Thêm mục **Người học** (`/admin/learners`, icon `Users`) | 4 |
| `src/app/admin/dashboard/page.tsx` | sửa | Thêm 3 ô chỉ số beta vào mục Người học | 5 |
| `src/features/admin/components/learners-table-client.tsx` | tạo | Bảng/thẻ người học có lọc, tìm kiếm, sắp xếp | 6 |
| `src/app/admin/learners/page.tsx` | tạo | Trang `/admin/learners` (danh sách + lịch sử xóa tài khoản) | 6 |
| `src/app/admin/learners/[id]/actions.ts` | tạo | Server action `deleteLearnerAccountAction` (xóa tài khoản + ghi audit log) | 7 |
| `src/app/admin/learners/[id]/actions.test.ts` | tạo | Unit test chặn non-admin, sai UUID, tự xóa, xóa admin, sai email, lỗi xóa file | 7 |
| `src/features/admin/components/delete-learner-card.tsx` | tạo | Component xác nhận 2 bước để xóa tài khoản từ admin | 8 |
| `src/app/admin/learners/[id]/page.tsx` | tạo | Trang chi tiết người học `/admin/learners/[id]` | 8 |

## 4. Dữ liệu

```sql
-- db/migrations/20261226163000_admin_account_deletion_log.sql
-- E07-US05: Nhật ký xóa tài khoản người học do admin thực hiện (chỉ system() ghi, chỉ admin đọc).

create table public.admin_account_deletion_log (
  id uuid primary key default gen_random_uuid(),
  target_user_id uuid not null,
  target_email_masked text not null check (char_length(target_email_masked) between 3 and 254),
  actor_id uuid references auth.users (id) on delete set null,
  actor_email text not null check (char_length(actor_email) between 3 and 254),
  reason text check (reason is null or char_length(reason) <= 200),
  deleted_files integer not null default 0 check (deleted_files >= 0),
  deleted_at timestamptz not null default now()
);

create index admin_account_deletion_log_deleted_at_idx
  on public.admin_account_deletion_log (deleted_at desc);

comment on table public.admin_account_deletion_log is
  'Nhật ký kiểm toán khi admin xóa tài khoản người học hộ người dùng thử; lưu email đã che để không giữ PII sau xóa.';

alter table public.admin_account_deletion_log enable row level security;

create policy admin_account_deletion_log_admin_select
  on public.admin_account_deletion_log
  for select
  to noidi_app
  using (public.is_admin());

grant select on public.admin_account_deletion_log to noidi_app;
```

Kiểu TypeScript chính trong `src/features/admin/learners-metrics.ts`:

```ts
export type AdminLearnerSortKey =
  | "lastActiveAt"
  | "joinedAt"
  | "minutes7d"
  | "lessonsDone"
  | "email";

export type AdminLearnerFilter = "all" | "inactive3d";

export type AdminLearnerRow = {
  id: string;
  email: string;
  joinedAt: string;
  listenLevel: string | null;
  speakLevel: string | null;
  lastActiveDate: string | null;
  minutes7d: number;
  lessonsDone: number;
  isAdmin: boolean;
  inactive3d: boolean;
};

export type AdminBetaMetrics = {
  activeLearners7d: number;
  totalMinutes7d: number;
  avgMinutes7d: number;
  day7EligibleCount: number;
  day7RetainedCount: number;
  day7RetentionPercent: number | null;
};
```

## 5. API / hợp đồng

| Route / Action | Method | Ai gọi | Input | Output | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `deleteLearnerAccountAction` (`src/app/admin/learners/[id]/actions.ts`) | Server Action | Admin từ `/admin/learners/[id]` | `{ userId: string; confirmEmail: string; reason?: string \| null }` | `{ ok: true; deletedFiles: number } \| { ok: false; message: string }` | Non-admin → `requireAdmin` redirect; `userId` không phải UUID; `userId === admin.id` ("Không thể tự xóa tài khoản của chính bạn."); target nằm trong `admin_user` ("Không thể xóa tài khoản có quyền quản trị."); không tìm thấy tài khoản; `confirmEmail` không khớp; `reason` > 200 ký tự; lỗi `deleteUserAccount` ("Không thể xóa tài khoản lúc này. Thử lại sau.") |

## 6. UI spec

### Màn hình 1 · Dashboard admin — `/admin/dashboard` (bổ sung mục Người học)

- Layout cha: `src/app/admin/layout.tsx` (`AdminPage`, `max-w-5xl`).
- Trong mục `<section>` **Người học**, hiển thị lưới 3 ô chỉ số beta (`grid gap-4 sm:grid-cols-3`) ngay phía trên lưới 2 ô hiện có (`mt-4 grid gap-4 sm:grid-cols-2`):
  1. **Người học 7 ngày**: số lớn `font-display text-4xl font-extrabold tabular-nums text-ink`, chú thích `text-sm text-ink-soft` ("Tài khoản có hoạt động học trong 7 ngày qua").
  2. **Giữ chân ngày 7**: nếu `day7RetentionPercent !== null` hiển thị `${day7RetentionPercent}%` (kèm nhãn trạng thái `text-good` nếu `>= 30`, `text-warn` nếu `< 30` có icon `CircleCheck` / `TriangleAlert` — không chỉ dùng màu), nếu `null` hiển thị `Chưa đủ dữ liệu` (`text-2xl`); dòng phụ `text-sm text-ink-soft tabular-nums`: `${day7RetainedCount}/${day7EligibleCount} người quay lại từ ngày thứ 7 (mục tiêu ≥ 30%)`.
  3. **Phút học trung bình (7 ngày)**: `${avgMinutes7d} phút`, dòng phụ `text-sm text-ink-soft`: `Trên mỗi người học có hoạt động trong 7 ngày`.
- Nền thẻ: `rounded-2xl bg-mist p-5`. Trạng thái lỗi DB: `StateNotice tone="error"` với nút tải lại `ButtonLink tone="mist" href="/admin/dashboard"`.

### Màn hình 2 · Danh sách người học — `/admin/learners`

Wireframe (375 px):
```
┌──────────────────────────────────┐
│ Quản trị / Người học             │
│ Người học                        │
│ [Tất cả (N)] [Chưa học 3 ngày(M)]│
│ [Tìm theo email...             ] │
│ [Sắp xếp: Lần học gần nhất v][↕] │
│ ┌──────────────────────────────┐ │
│ │ a@example.com  [Chưa học 3n] │ │
│ │ Tham gia · Trình độ · 7 ngày │ │
│ │ Mở tiến độ →                 │ │
│ └──────────────────────────────┘ │
│ Lịch sử xóa tài khoản            │
└──────────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Lưới / container | `AdminPage` trong `src/app/admin/layout.tsx` (`max-w-5xl`, khối cách `gap-6` = 24 px) |
| Màu | Nền thẻ `bg-mist`, nền bảng `bg-white border border-ink/10`, chữ chính `text-ink`, chữ phụ `text-ink-soft`, chip đang chọn `bg-ink text-white`, chip chưa chọn `bg-mist text-ink`, nhãn "Chưa học 3 ngày" `bg-warn/15 text-warn`, nhãn "Admin" `bg-azure/10 text-azure` |
| Kiểu chữ | Tiêu đề trang qua `AdminPage`; tiêu đề mục `font-display text-2xl font-bold text-ink`; số liệu `tabular-nums`; chữ bảng `text-sm` |
| Bo góc, bóng | Thẻ `rounded-2xl`, thanh chip/nút `rounded-full`, ô input `rounded-2xl border border-ink/15 bg-white px-4 min-h-11` |
| Component dùng lại | `AdminPage`, `StateNotice`, `ButtonLink` (`src/components/button-link.tsx`) |
| Trạng thái | Loading: 2 khối skeleton `animate-pulse rounded-2xl bg-mist motion-reduce:animate-none`; Rỗng toàn bộ: "Chưa có tài khoản người học nào."; Rỗng sau lọc: "Không có người học nào khớp bộ lọc hiện tại." + nút "Xóa bộ lọc"; Lỗi DB: `StateNotice tone="error"` + nút tải lại |
| Responsive | 375 px: danh sách thẻ (`md:hidden`), nút/ô nhập rộng 100%, chạm ≥ 44 px (`min-h-11`); 768 px & 1280 px (`hidden md:block`): bảng đầy đủ 6 cột (`Email`, `Ngày tham gia`, `Trình độ`, `Lần học gần nhất`, `Phút học 7 ngày`, `Bài xong`) + cột hành động `Xem tiến độ` |
| Chuyển động | Hover hàng bảng `transition-colors duration-150 hover:bg-mist/50`; tôn trọng `motion-reduce:transition-none` |
| A11y | Bộ lọc dùng `role="group"` + `aria-pressed`; `<label className="sr-only">` cho ô tìm kiếm & select sắp xếp; bảng dùng `<th scope="col">`; mọi nút/link cao tối thiểu 44 px |

### Màn hình 3 · Chi tiết người học — `/admin/learners/[id]`

- Breadcrumb: `Quản trị` (`/admin/dashboard`) → `Người học` (`/admin/learners`) → email người học.
- Khối 1 · Thông tin tài khoản (`rounded-2xl bg-mist p-5 sm:p-6`): email, ngày tham gia, trình độ nghe/nói, mục tiêu ngày, múi giờ, lần học gần nhất, nhãn `Admin` (nếu có) và nhãn `Chưa học 3 ngày` (nếu có). Kèm dòng ghi chú quyền riêng tư (`rounded-2xl border border-ink/10 bg-white px-4 py-3 text-sm text-ink-soft` có icon `ShieldCheck`): "Chỉ hiển thị tóm tắt tiến độ tổng hợp. Không hiển thị bài viết tóm tắt, bản ghi giọng nói hay đáp án chi tiết của người học."
- Khối 2 · Tổng quan tuần (`grid gap-4 sm:grid-cols-2 xl:grid-cols-4`): 4 thẻ `rounded-2xl bg-mist p-5`:
  1. Phút học tuần này (`${overview.minutesThisWeek} / ${overview.weeklyGoalMinutes} phút`)
  2. Bài hoàn thành (`${overview.lessonsDoneThisWeek} tuần này · ${overview.lessonsDoneTotal} tổng`)
  3. Câu shadowing tuần này (`${overview.sentencesShadowedThisWeek} câu`)
  4. Chuỗi ngày học (`${overview.streakDays} ngày`)
- Khối 3 · Biểu đồ 8 tuần: dùng lại trực tiếp `<WeeklyCharts weeks={summary.weeks} />` từ `src/features/progress/components/weekly-charts.tsx` (khi `summary.hasAnyActivity` là `true`; khi `false` hiện `StateNotice`: "Người học này chưa có hoạt động học nào.").
- Khối 4 · Tóm tắt âm yếu và lỗi nghe (`grid gap-6 lg:grid-cols-2`):
  - Cột trái **Âm cần cải thiện** (`summary.weakPhonemes`): danh sách IPA `/phoneme/`, số lần luyện, điểm TB, `delta4w` (KHÔNG hiển thị câu hay audio). Rỗng → "Chưa đủ dữ liệu âm vị (cần ít nhất 10 lần chấm mỗi âm)."
  - Cột phải **Nhóm lỗi nghe** (`summary.topListeningErrors`): dùng `listeningErrorGroupLabels` từ `src/content/progress.ts`, hiển thị số lỗi, tỷ lệ đúng %, `delta4w`. Rỗng → "Chưa có dữ liệu bài test nghe."
- Khối 5 · Xóa tài khoản (`DeleteLearnerCard`, `rounded-2xl border border-bad/25 bg-white p-5 sm:p-6`):
  - Nếu `isAdmin || isSelf`: hiển thị thông báo `text-sm text-ink-soft` ("Không thể xóa tài khoản quản trị hoặc tài khoản đang đăng nhập từ trang này.") và không hiện nút xóa.
  - Nếu là người học thường:
    - Bước 1: Nút `Button tone="outlineInk"` chữ **Xóa tài khoản** (icon `Trash2`).
    - Bước 2 (khi mở): Cảnh báo `text-bad font-semibold` ("Xóa vĩnh viễn tài khoản và toàn bộ dữ liệu học, điểm số, sổ từ, bản ghi giọng nói. Thao tác này không thể hoàn tác."), ô nhập email xác nhận (`label`: `Nhập chính xác email "${email}" để xác nhận`), ô nhập lý do tùy chọn (`maxLength={200}`, placeholder `Ví dụ: Người dùng thử yêu cầu xóa qua email`), nút **Xác nhận xóa vĩnh viễn** (`Button tone="ink"`, disabled khi email chưa khớp hoặc đang gửi) và nút **Hủy** (`Button tone="mist"`).
    - Thành công: chuyển về `/admin/learners?deleted=1` (dùng `router.push("/admin/learners?deleted=1")` + `router.refresh()`).
    - Lỗi: hiện thông báo `role="alert" className="text-sm font-medium text-bad"`.

## 7. Các bước thực hiện

### Bước 1 — Migration và pgTAP cho `admin_account_deletion_log`

- [x] Xong
- **File:** `db/migrations/20261226163000_admin_account_deletion_log.sql` (tạo), `db/tests/23_admin_account_deletion_log.test.sql` (tạo)
- **Làm gì:**
  - Tạo migration đúng SQL ở mục 4.
  - Tạo test pgTAP kiểm tra: bảng tồn tại, bật RLS, check constraint (`deleted_files >= 0`, `char_length(reason) <= 200`), người học thường (`noidi_app`) thấy 0 dòng và không INSERT/UPDATE/DELETE được (`42501`), admin (`noidi_app` + `admin_user`) đọc được dòng log nhưng không INSERT/UPDATE/DELETE được (`42501`), và người học thường vẫn không đọc được `profile` / `daily_activity` của người khác.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint` → exit 0 (DB check chạy ở mục 9).
- **AC:** AC 1, AC 4.

### Bước 2 — Hàm thuần tính chỉ số beta, lọc và sắp xếp người học

- [x] Xong
- **File:** `src/features/admin/learners-metrics.ts` (tạo), `src/features/admin/learners-metrics.test.ts` (tạo)
- **Tạo ra:** `maskEmailForAudit`, `normalizeEmailConfirm`, `isInactiveForDays`, `computeBetaMetrics`, `filterAndSortLearners`, `formatVnDateString`, cùng các type ở mục 4.
- **Làm gì:**
  - `formatVnDateString(now?: Date): string` trả `YYYY-MM-DD` theo múi giờ `Asia/Ho_Chi_Minh`.
  - `diffCalendarDays(fromYmd: string, toYmd: string): number` tính chênh lệch ngày dương lịch bằng UTC midnight (`Date.UTC`), không bị lệch DST.
  - `isInactiveForDays(lastActiveDate: string | null, todayDate: string, thresholdDays = 3): boolean`: `true` khi `lastActiveDate === null` hoặc `diffCalendarDays(lastActiveDate, todayDate) >= thresholdDays`.
  - `computeBetaMetrics`: tính `activeLearners7d`, `totalMinutes7d`, `avgMinutes7d`, `day7EligibleCount` (`diffCalendarDays(signupDate, todayDate) >= 7`), `day7RetainedCount` (eligible và có ít nhất 1 `hasActivity` với `diffCalendarDays(signupDate, activity.date) >= 7`), `day7RetentionPercent` (`day7EligibleCount > 0 ? Math.round((day7RetainedCount / day7EligibleCount) * 100) : null`).
  - `maskEmailForAudit(email: string): string`: che phần local giữ ký tự đầu + `***` + `@domain` (nếu local ≤ 1 ký tự thì `*@domain`).
  - `filterAndSortLearners`: lọc theo `filter` (`all` / `inactive3d`), lọc `query` theo email (case-insensitive substring), sắp xếp theo `sortBy` + `sortDir` (với `lastActiveDate` null luôn đứng cuối khi `desc` và đứng đầu khi `asc`).
  - Viết unit test bao phủ mọi ca biên (cohort = 0, học ngày 6 không tính giữ chân ngày 7, học ngày 7 và ngày 10 có tính, `lastActiveDate = null`, lọc `inactive3d`, che email ngắn/dài).
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/features/admin/learners-metrics.test.ts` → mọi test pass.
- **AC:** AC 3, AC 4.

### Bước 3 — DAL server-only cho người học và chỉ số beta

- [x] Xong
- **File:** `src/features/admin/learners.ts` (tạo), `src/features/admin/learners.test.ts` (tạo)
- **Dùng:** `requireAdmin` (`src/lib/auth/session.ts`), `system`, `withUser` (`src/lib/db`), `fetchProgressSummaryWithDb` (`src/features/progress/data.ts`), `isUuid` (`src/lib/scoring/score-reports.ts`), hàm từ Bước 2.
- **Tạo ra:**
  - `getAdminBetaMetrics(options?: { now?: Date }): Promise<{ kind: "ok"; data: AdminBetaMetrics } | { kind: "error" }>`
  - `listAdminLearners(options?: { now?: Date }): Promise<{ kind: "ok"; data: AdminLearnerRow[] } | { kind: "error" }>`
  - `getAdminLearnerDetail(userId: string, options?: { now?: Date }): Promise<{ kind: "ok"; data: AdminLearnerDetail } | { kind: "not-found" } | { kind: "error" }>`
  - `listAdminAccountDeletionLogs(limit?: number): Promise<{ kind: "ok"; data: AdminAccountDeletionLogRow[] } | { kind: "error" }>`
- **Làm gì:**
  - Mọi hàm bắt đầu bằng `await requireAdmin(...)` (đúng đường dẫn tương ứng).
  - `getAdminBetaMetrics`: dùng `system()` truy vấn `(id, (created_at at time zone 'Asia/Ho_Chi_Minh')::date::text as signup_date)` từ `auth.users` và `(user_id, date::text as date, minutes, (minutes > 0 or lessons_done > 0 or sentences_shadowed > 0) as has_activity)` từ `public.daily_activity` rồi truyền vào `computeBetaMetrics`.
  - `listAdminLearners`: dùng `system()` truy vấn `auth.users` LEFT JOIN `public.profile`, `public.admin_user`, tổng `minutes` 7 ngày gần nhất (`date >= (now() at time zone 'Asia/Ho_Chi_Minh')::date - 6`) và `max(date)` có hoạt động từ `public.daily_activity`, cùng số bài `completed_at is not null` và `max((updated_at at time zone 'Asia/Ho_Chi_Minh')::date)` từ `public.lesson_progress`.
  - `getAdminLearnerDetail(userId)`: kiểm tra `isUuid(userId)` (sai → `{ kind: "not-found" }`), gọi `system()` lấy thông tin tài khoản + `profile` + `admin_user` + `lastActiveDate` và gọi `fetchProgressSummaryWithDb(db, userId, options)`. Trả `AdminLearnerDetail` chỉ gồm `{ learner, summary, isSelf }` — tuyệt đối không chứa `summary_attempt.text`, `audio_path`, `answers`.
  - `listAdminAccountDeletionLogs`: gọi `withUser(admin, ...)` đọc tối đa `limit` (mặc định 20) dòng mới nhất từ `public.admin_account_deletion_log`.
  - Unit test `learners.test.ts`: mock `requireAdmin`, `system`, `withUser`, `fetchProgressSummaryWithDb`; kiểm tra: (1) non-admin bị chặn trước khi gọi `system()`, (2) `getAdminLearnerDetail` trả `not-found` với UUID sai, (3) dữ liệu trả về không chứa `text`/`audio_path`/`answers`, (4) `getAdminBetaMetrics` tính đúng.
- **Skill:** `react-best-practices`: `async-parallel`, `server-auth-actions`
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/features/admin/learners.test.ts` → mọi test pass.
- **AC:** AC 1, AC 2, AC 3.

### Bước 4 — Cập nhật copy admin và menu trái

- [x] Xong
- **File:** `src/content/admin.ts` (sửa), `src/features/admin/nav.ts` (sửa)
- **Làm gì:**
  - Trong `src/content/admin.ts`: thêm `learnersNav` (hoặc tái dùng `learners: "Người học"` đã có sẵn ở `adminCopy.learners` — kiểm tra trước khi sửa để không trùng khóa!), thêm khối `betaMetrics` và `learnersPage` chứa toàn bộ chuỗi tiếng Việt ở mục 6.
  - Trong `src/features/admin/nav.ts`: import `Users` từ `lucide-react`, thêm `{ label: adminCopy.learners, href: "/admin/learners", icon: Users }` vào `adminNav` (đặt sau `lessons` hoặc cuối danh sách trước `aiSettings`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` → exit 0 (sau bước 6 `nav.test.ts` sẽ pass).

### Bước 5 — Bổ sung 3 ô chỉ số beta lên `/admin/dashboard`

- [x] Xong
- **File:** `src/app/admin/dashboard/page.tsx` (sửa)
- **Dùng:** `getAdminBetaMetrics` từ `src/features/admin/learners.ts`.
- **Làm gì:**
  - Trong `ListenPassCount` (section `adminCopy.learners`), gọi song song `Promise.all([getAdminBetaMetrics(), getListenPassCount(), getAdminCommuteStats()])`.
  - Hiển thị lưới 3 ô chỉ số beta (`Người học 7 ngày`, `Giữ chân ngày 7`, `Phút học trung bình (7 ngày)`) theo đúng UI spec mục 6, phía trên lưới 2 ô `Lượt nghe hoàn thành (7 ngày)` và `Nghe khi di chuyển (7 ngày)`.
- **Skill:** `react-best-practices`: `async-parallel`
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` → exit 0.
- **AC:** AC 3.

### Bước 6 — Trang danh sách người học `/admin/learners`

- [x] Xong
- **File:** `src/features/admin/components/learners-table-client.tsx` (tạo), `src/app/admin/learners/page.tsx` (tạo)
- **Dùng:** `listAdminLearners`, `listAdminAccountDeletionLogs` (`src/features/admin/learners.ts`), `filterAndSortLearners` (`src/features/admin/learners-metrics.ts`), `AdminPage`, `StateNotice`, `formatAdminDate`.
- **Làm gì:**
  - `LearnersTableClient`: nhận `initialLearners: AdminLearnerRow[]`, `deletedBanner?: boolean`; có bộ lọc "Tất cả" / "Chưa học 3 ngày", ô tìm email, chọn sắp xếp (`Lần học gần nhất`, `Ngày tham gia`, `Phút học 7 ngày`, `Bài xong`, `Email`) + nút đảo chiều `asc`/`desc`; hiển thị thẻ trên mobile (`md:hidden`) và bảng trên tablet/desktop (`hidden md:block`); mỗi người có link tới `/admin/learners/${learner.id}`.
  - `src/app/admin/learners/page.tsx`: Server Component với `<Suspense>`, đọc `searchParams` (`deleted === "1"` để hiện `StateNotice` "Đã xóa tài khoản người học và ghi nhận vào nhật ký."), tải song song `listAdminLearners()` và `listAdminAccountDeletionLogs()`, hiển thị `LearnersTableClient` và bảng/danh sách **Lịch sử xóa tài khoản** (ai xóa `actorEmail`, lúc nào `formatAdminDate(deletedAt)`, tài khoản đã che `targetEmailMasked`, số file xóa, lý do).
- **Skill:** `react-best-practices`: `async-parallel`, `rerender-derived-state-no-effect`
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/features/admin/nav.test.ts` → pass.
- **AC:** AC 1, AC 4.

### Bước 7 — Server action xóa tài khoản từ admin + unit test

- [x] Xong
- **File:** `src/app/admin/learners/[id]/actions.ts` (tạo), `src/app/admin/learners/[id]/actions.test.ts` (tạo)
- **Dùng:** `requireAdmin`, `system`, `deleteUserAccount` (`src/lib/privacy/account.ts`), `isUuid`, `maskEmailForAudit`, `normalizeEmailConfirm`, `revalidatePath`.
- **Làm gì:**
  - `deleteLearnerAccountAction(input: { userId: string; confirmEmail: string; reason?: string | null }): Promise<{ ok: true; deletedFiles: number } | { ok: false; message: string }>`:
    1. `const admin = await requireAdmin("/admin/learners");`
    2. Kiểm tra `isUuid(input?.userId)` → sai trả lỗi.
    3. Kiểm tra `input.userId === admin.id` → trả lỗi không cho tự xóa.
    4. Kiểm tra `reason`: trim, nếu dài > 200 ký tự → trả lỗi.
    5. Trong `system()`: lấy `id, email` từ `auth.users` và kiểm tra có tồn tại trong `public.admin_user` không. Không tồn tại → trả lỗi; là admin → trả lỗi.
    6. So sánh `normalizeEmailConfirm(input.confirmEmail) === normalizeEmailConfirm(target.email)` → sai trả lỗi.
    7. Gọi `const { deletedFiles } = await deleteUserAccount({ id: target.id });`. Nếu lỗi → bắt và trả `{ ok: false, message: ... }`, KHÔNG ghi audit log.
    8. Sau khi xóa thành công, ghi vào `public.admin_account_deletion_log` trong `system()` với `(target_user_id, target_email_masked, actor_id, actor_email, reason, deleted_files)`.
    9. `revalidatePath("/admin/learners"); revalidatePath("/admin/dashboard");` và trả `{ ok: true, deletedFiles }`.
  - Unit test `actions.test.ts` phủ đủ mọi ca Trọng tâm review: non-admin bị chặn, UUID sai, tự xóa chính mình, xóa admin khác, sai email xác nhận, lỗi `deleteUserAccount` không ghi log, xóa thành công ghi đúng `actor_id`/`actor_email`/`target_email_masked`/`deleted_files` và gọi `revalidatePath`.
- **Skill:** `react-best-practices`: `server-auth-actions`
- **Kiểm tra xong bước:** `node node_modules/vitest/vitest.mjs run src/app/admin/learners/[id]/actions.test.ts` → mọi test pass.
- **AC:** AC 1, AC 4.

### Bước 8 — Trang chi tiết người học `/admin/learners/[id]` và `DeleteLearnerCard`

- [x] Xong
- **File:** `src/features/admin/components/delete-learner-card.tsx` (tạo), `src/app/admin/learners/[id]/page.tsx` (tạo)
- **Dùng:** `getAdminLearnerDetail`, `WeeklyCharts` (`src/features/progress/components/weekly-charts.tsx`), `listeningErrorGroupLabels` (`src/content/progress.ts`), `deleteLearnerAccountAction`, `AdminPage`, `StateNotice`, `Button`, `formatAdminDate`.
- **Làm gì:**
  - `DeleteLearnerCard`: component `"use client"` thực hiện xác nhận 2 bước đúng UI spec mục 6; khi thành công gọi `router.push("/admin/learners?deleted=1")` và `router.refresh()`.
  - `src/app/admin/learners/[id]/page.tsx`: Server Component nhận `params: Promise<{ id: string }>`, bọc `<Suspense>`, gọi `getAdminLearnerDetail(id)`. `not-found` → gọi `notFound()`; `error` → `StateNotice tone="error"`; `ok` → render 5 khối theo mục 6 (thông tin + ghi chú quyền riêng tư, 4 thẻ tổng quan tuần, `WeeklyCharts`, top âm yếu & lỗi nghe, `DeleteLearnerCard`).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → mọi kiểm tra pass.
- **AC:** AC 1, AC 2, AC 4.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC 1 · Non-admin bị chặn trước `system()` | unit | `src/features/admin/learners.test.ts`, `src/app/admin/learners/[id]/actions.test.ts` | `requireAdmin` reject → `system` và `deleteUserAccount` không được gọi |
| AC 1 · RLS không mở cho `noidi_app` | pgTAP | `db/tests/23_admin_account_deletion_log.test.sql` | User thường thấy 0 dòng log, không ghi được; admin chỉ SELECT; user thường không đọc được dữ liệu người khác |
| AC 2 · Không lộ bài viết/bản ghi/đáp án | unit | `src/features/admin/learners.test.ts` | Kết quả `getAdminLearnerDetail` không chứa `audio_path`, `text`, `answers` |
| AC 3 · Giữ chân ngày 7 đúng định nghĩa | unit | `src/features/admin/learners-metrics.test.ts` | Cohort = 0 → `null`; học ngày 6 không tính; học ngày 7/10 có tính; phút TB chia đúng |
| AC 4 · Xóa tài khoản ghi ai xóa, lúc nào | unit | `src/app/admin/learners/[id]/actions.test.ts` | Gọi `deleteUserAccount` rồi insert `admin_account_deletion_log` với `actor_id`, `actor_email`, `target_email_masked`, `deleted_files` |
| Trọng tâm · Chặn tự xóa, xóa admin, sai email, lỗi xóa file | unit | `src/app/admin/learners/[id]/actions.test.ts` | 4 ca riêng lẻ đều trả `{ ok: false }` và không ghi audit log |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs            # trong sandbox
```

Ngoài sandbox (điều phối viên):
```bash
npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db
```

## 10. Không được làm

- Không sửa migration cũ đã merge.
- Không thêm policy đọc dữ liệu người khác cho `noidi_app`.
- Không sửa `src/lib/privacy/account.ts` trừ khi thực sự có bug; chỉ gọi lại `deleteUserAccount`.
- Không commit/push từ phía implementer.
- Không đụng tới các file không liên quan (`.agents/plugins/noidi/scripts/safety-guard.*`, `.claude/settings.json`).

## 11. Câu hỏi còn mở

(Không có)
