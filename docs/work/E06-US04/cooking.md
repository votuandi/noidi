---
id: E06-US04
status: implemented
implementer: story-implementer
updated: 2026-12-20
pr: https://github.com/votuandi/noidi/pull/41
---

# Cooking · E06-US04 · Báo chấm sai

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:**
- Migration SQL mở rộng `public.score_report`, siết policy INSERT của người học, thêm RLS admin cho `score_report` và policy RLS trên `speech_attempt` chỉ cho admin đọc lượt chấm có `score_report`.
- Test pgTAP `db/tests/19_score_reports.test.sql` và cập nhật `src/lib/db/types.ts`.
- Logic thuần `src/lib/scoring/score-reports.ts` + unit test.
- API `POST /api/score-reports` + unit test.
- Component `ScoreReportPanel` gắn vào `RepeatSession` khi có `lastResult.attemptId` + copy tiếng Việt + unit test.
- Mục menu trái **Báo chấm sai** (`/admin/score-reports`), DAL `src/features/admin/score-reports.ts`, Server Actions `src/app/admin/score-reports/actions.ts`, trang `/admin/score-reports` + `ScoreReportsClient` + unit test.

**Không làm:**
- Không tự động tính lại điểm hay sửa luật phát âm từ báo cáo.
- Không thêm trang hay API liệt kê kho `recordings` của người học.
- Không gửi email/thông báo đẩy; không thêm thư viện npm mới.

## 2. Chuẩn bị (điều phối viên làm trước)

Không cần gói npm mới, không cần biến môi trường mới.

### Sự thật đã kiểm

- `db/migrations/20261107150000_baseline.sql:321-331` đã có bảng `public.score_report (id, attempt_id, user_id, reason, note, created_at)` với `grant select, insert on public.score_report to noidi_app;`.
- `db/tests/02_user_data.test.sql:32,184-186` chèn `reason = 'Sai điểm'` vào `score_report`, nên DB dùng `check (char_length(btrim(reason)) between 1 and 80)` thay vì enum cứng; API validate đúng 3 mã chuẩn `correct_marked_wrong | wrong_not_caught | other`.
- `src/lib/storage/recordings.ts:37-46`: `createRecordingSignedUrl(userId, path, expiresInSeconds = 3600, now = Date.now())` kiểm `isOwnRecordingPath(userId, path)` và trả URL `/media/recordings/...` ký HMAC ≤ 1 giờ.
- `src/app/api/speech-assess/route.ts:555-565` trả `result.attemptId` khi `persist=1`; ở chế độ preview admin (`persist=0`) `attemptId` là `undefined`.
- `src/features/scoring/components/pronunciation-feedback.tsx` là client component hiển thị điểm tổng, chip từ 3 màu + bỏ sót/thừa, thẻ chi tiết từ (IPA, âm vị, nghe từ của mình qua `userAudioUrl`) và 2 lỗi ưu tiên.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `db/migrations/20261220090000_score_reports.sql` | tạo | Mở rộng `score_report`, thêm RLS admin trên `score_report` & `speech_attempt` | 1 |
| `db/tests/19_score_reports.test.sql` | tạo | Test pgTAP cột, ràng buộc, RLS người học & admin (chặn đọc `speech_attempt` không có báo cáo) | 1 |
| `src/lib/db/types.ts` | sửa | Cập nhật kiểu bảng `score_report` (bổ sung 5 cột mới) | 1 |
| `src/lib/scoring/score-reports.ts` | tạo | Kiểu, validator, trích xuất âm vị, lọc danh sách báo cáo | 2 |
| `src/lib/scoring/score-reports.test.ts` | tạo | Unit test logic thuần `score-reports.ts` | 2 |
| `src/app/api/score-reports/route.ts` | tạo | `POST /api/score-reports` cho người học gửi báo cáo | 3 |
| `src/app/api/score-reports/route.test.ts` | tạo | Unit test API (Origin, auth, sở hữu attempt, 409 trùng, 201, chặn ghi đè cột admin) | 3 |
| `src/content/shadowing.ts` | sửa | Thêm copy `repeat.report` cho người học | 4 |
| `src/features/scoring/components/score-report-panel.tsx` | tạo | Nút **Chấm sai?** + form chọn lý do & gửi nhanh (< 10 s) | 4 |
| `src/features/scoring/components/score-report-panel.test.tsx` | tạo | Unit test `ScoreReportPanel` | 4 |
| `src/features/shadowing/components/repeat-session.tsx` | sửa | Gắn `ScoreReportPanel` khi có `lastResult.attemptId`, dừng countdown khi mở | 4 |
| `src/features/shadowing/components/repeat-session.test.tsx` | sửa | Test hiển thị/ẩn `Chấm sai?` và dừng auto-next khi mở form | 4 |
| `src/content/admin.ts` | sửa | Thêm `scoreReports` và `scoreReportsPage` | 5 |
| `src/features/admin/nav.ts` | sửa | Thêm mục menu **Báo chấm sai** (`/admin/score-reports`) | 5 |
| `src/features/admin/score-reports.ts` | tạo | DAL `server-only` đọc danh sách, chi tiết (có `createRecordingSignedUrl`), cập nhật trạng thái/ghi chú | 5 |
| `src/features/admin/score-reports.test.ts` | tạo | Unit test DAL (signed URL ≤ 1h, hết hạn/null → `null`, không lộ `audio_path`) | 5 |
| `src/app/admin/score-reports/actions.ts` | tạo | Server Actions `getScoreReportDetailAction`, `updateScoreReportAction` | 5 |
| `src/app/admin/score-reports/actions.test.ts` | tạo | Unit test Server Actions (chặn non-admin, validate UUID/input) | 5 |
| `src/app/admin/score-reports/page.tsx` | tạo | Trang quản trị `/admin/score-reports` | 6 |
| `src/features/admin/components/score-reports-client.tsx` | tạo | Giao diện master-detail danh sách, bộ lọc, chi tiết, nghe audio, ghi chú & Đã xem | 6 |
| `src/features/admin/components/score-reports-client.test.tsx` | tạo | Unit test UI trang quản trị (lọc âm vị/lý do/trạng thái, mở chi tiết, đánh dấu Đã xem) | 6 |

## 4. Dữ liệu

```sql
-- db/migrations/20261220090000_score_reports.sql
-- E06-US04: Mở rộng score_report cho quản trị và siết RLS bản ghi của người học.

alter table public.score_report
  add column status text not null default 'new'
    check (status in ('new', 'reviewed')),
  add column admin_note text
    check (admin_note is null or char_length(admin_note) <= 1000),
  add column reviewed_by uuid references auth.users (id) on delete set null,
  add column reviewed_at timestamptz,
  add column phonemes text[] not null default '{}',
  add constraint score_report_reason_len_check
    check (char_length(btrim(reason)) between 1 and 80),
  add constraint score_report_note_len_check
    check (note is null or char_length(note) <= 500);

create unique index score_report_attempt_user_uidx
  on public.score_report (attempt_id, user_id);
create index score_report_status_created_idx
  on public.score_report (status, created_at desc);
create index score_report_phonemes_gin_idx
  on public.score_report using gin (phonemes);

-- Chỉ cấp quyền UPDATE cho 4 cột quản trị; người học vẫn không có policy UPDATE.
grant update (status, admin_note, reviewed_by, reviewed_at)
  on public.score_report to noidi_app;

-- Siết policy INSERT: người học chỉ được tạo báo cáo mới, không tự điền cột quản trị.
drop policy "score_report: chủ nhân thêm" on public.score_report;
create policy "score_report: chủ nhân thêm" on public.score_report
  for insert to noidi_app
  with check (
    (select auth.uid()) = user_id
    and status = 'new'
    and admin_note is null
    and reviewed_by is null
    and reviewed_at is null
    and exists (
      select 1 from public.speech_attempt a
      where a.id = score_report.attempt_id and a.user_id = (select auth.uid())
    )
  );

create policy "score_report: admin đọc" on public.score_report
  for select to noidi_app
  using ((select public.is_admin()));

create policy "score_report: admin cập nhật" on public.score_report
  for update to noidi_app
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- AC #3: Admin chỉ đọc được speech_attempt có gắn ít nhất một score_report.
create policy "speech_attempt: admin đọc lượt có báo cáo" on public.speech_attempt
  for select to noidi_app
  using (
    (select public.is_admin())
    and exists (
      select 1 from public.score_report r
      where r.attempt_id = speech_attempt.id
    )
  );
```

Kiểu TypeScript trong `src/lib/db/types.ts` (bảng `score_report`):

```ts
score_report: {
  id: string;
  attempt_id: string;
  user_id: string;
  reason: string;
  note: string | null;
  created_at: string;
  status: string;
  admin_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  phonemes: string[];
};
```

## 5. API / hợp đồng

| Route / Action | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/score-reports` | `POST` | Người học đã đăng nhập (cùng Origin) | JSON `{ attemptId: string (UUID), reason: "correct_marked_wrong" \| "wrong_not_caught" \| "other", note?: string }` | `201` `{ id: string, attemptId: string, reason: ScoreReportReason, createdAt: string }` (`Cache-Control: no-store`) | `403` sai Origin; `401` chưa đăng nhập; `400` payload sai; `404` không tìm thấy `attemptId` thuộc user; `409` đã báo cáo lượt chấm này; `500` lỗi DB |
| `getScoreReportDetailAction` | Server Action | Admin (`requireAdmin`) | `reportId: string` (UUID) | `{ ok: true, detail: AdminScoreReportDetail }` \| `{ ok: false, message: string }` | Redirect nếu không phải admin; `{ ok: false }` nếu UUID sai hoặc không tìm thấy |
| `updateScoreReportAction` | Server Action | Admin (`requireAdmin`) | `{ id: string, status: "new" \| "reviewed", adminNote: string \| null }` | `{ ok: true, report: AdminScoreReportDetail }` \| `{ ok: false, message: string }` | Redirect nếu không phải admin; `{ ok: false }` nếu dữ liệu sai / không tìm thấy |

## 6. UI spec

### 6.1. Thành phần người học: `ScoreReportPanel` (trong `RepeatSession`, trang `/lesson/[slug]/learn`)

Wireframe (375 px, gắn trong hàng nút phụ ngay dưới `PronunciationFeedback`):

```
┌─────────────────────────────────┐
│ [⇄ So sánh]   [⚑ Chấm sai?]     │
├─────────────────────────────────┤
│ Báo chấm sai                  ✕ │
│ Chọn lý do:                     │
│ (●) Tôi đọc đúng nhưng bị chấm  │
│     sai                         │
│ ( ) Tôi đọc sai mà không bị bắt │
│ ( ) Khác                        │
│ [Ghi chú thêm (không bắt buộc)] │
│ [Gửi báo cáo]          [Hủy]    │
└─────────────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Vị trí | `src/features/shadowing/components/repeat-session.tsx`, cạnh nút `So sánh` (chỉ render khi `lastResult.attemptId` có giá trị; ẩn ở chế độ preview admin) |
| Khoảng cách | Form mở ra cách hàng nút `mt-2`, padding `p-4` (16 px), khoảng cách nội bộ `gap-3` (12 px) |
| Màu | Nút mở: `border-ink/15 bg-white text-ink-soft hover:bg-mist hover:text-ink`; panel: `border-ink/10 bg-mist/40`; pill lý do chọn: `border-azure bg-azure/10 text-ink font-semibold`, chưa chọn: `border-ink/15 bg-white text-ink hover:bg-mist/60`; lời cảm ơn: `bg-good/10 text-good border-good/25`; lỗi: `text-bad` |
| Kiểu chữ | Tiêu đề panel `text-sm font-bold text-ink`; pill lý do `text-sm`; ghi chú `text-sm`; chú thích ký tự `text-xs text-ink-soft` |
| Bo góc | Panel `rounded-2xl`, nút `rounded-full`, pill lý do `rounded-2xl`, textarea `rounded-2xl` |
| Component dùng lại | `Button` (`src/components/ui/button.tsx`) cho nút gửi (`tone="blue"`) |
| Trạng thái | Mặc định: nút `Chấm sai?` với icon `Flag`. Mở: hiện 3 lựa chọn lý do (chưa chọn sẵn để tránh bấm nhầm, hoặc chọn 1 chạm rồi bấm Gửi). Đang gửi: nút hiển thị `Đang gửi…`, disabled. Đã gửi (201 hoặc 409): hiện khối cảm ơn có icon `Check`, nút đổi thành `Đã báo cáo` (disabled). Lỗi mạng/server: hiện thông báo lỗi `role="alert"` và cho bấm gửi lại |
| Responsive | 375 px: các pill xếp 1 cột full-width, nút gửi & hủy xếp hàng ngang `flex-wrap gap-2`; 768/1280 px: giữ rộng tối đa `max-w-xl` gọn trong thẻ kết quả |
| Chuyển động | `AnimatePresence` + `motion.div` (`initial={{ opacity: 0, y: reduced ? 0 : -6 }}`, `animate={{ opacity: 1, y: 0 }}`, `transition={reduced ? { duration: 0.12 } : { type: "spring", bounce: 0, duration: 0.25 }}`), nhấn nút `active:scale-[0.98] motion-reduce:transform-none` |
| A11y | Nút mở có `aria-expanded={open}`; nhóm lý do `role="radiogroup"` + `aria-label="Lý do báo chấm sai"`, mỗi lựa chọn là `button` `role="radio"` `aria-checked`, vùng chạm `min-h-11` (≥ 44 px); nút đóng có `aria-label="Đóng biểu mẫu báo chấm sai"`; trạng thái thành công `role="status"`, lỗi `role="alert"` |
| Chữ trên giao diện | Nút mở: `Chấm sai?`; Đã gửi: `Đã báo cáo`; Tiêu đề: `Báo chấm sai`; Nhãn lý do: `Tôi đọc đúng nhưng bị chấm sai`, `Tôi đọc sai mà không bị bắt`, `Khác`; Placeholder ghi chú: `Ghi chú thêm (không bắt buộc)…`; Nút gửi: `Gửi báo cáo`; Đang gửi: `Đang gửi…`; Nút hủy: `Hủy`; Cảm ơn: `Cảm ơn bạn đã báo cáo! Đội ngũ sẽ nghe lại để cải thiện độ chính xác.`; Đã báo trước đó: `Bạn đã gửi báo cáo cho lượt chấm này rồi.`; Thiếu lý do: `Chọn một lý do trước khi gửi.`; Lỗi chung: `Không gửi được báo cáo lúc này. Thử lại sau.` |

### 6.2. Trang quản trị: `/admin/score-reports` (trong `AdminLayout` → `AdminPage`)

Wireframe (375 px):

```
┌─────────────────────────────────┐
│ Quản trị / Báo chấm sai         │
│ Báo chấm sai                    │
│ [Tất cả (4)] [Mới (3)] [Đã xem] │
│ Lý do: [Tất cả ▾] Âm vị: [Tất ▾]│
├─────────────────────────────────┤
│ ● Mới · 20/12/2026 09:15   [🔊] │
│ "Could you send me the..."      │
│ Đọc đúng bị chấm sai · /θ/ /s/  │
├─────────────────────────────────┤
│ Chi tiết báo cáo                │
│ Câu tham chiếu + Điểm + Audio   │
│ [PronunciationFeedback]         │
│ Ghi chú của admin: [          ] │
│ [Đánh dấu Đã xem] [Lưu ghi chú] │
└─────────────────────────────────┘
```

Wireframe (1280 px): `grid-cols-1 xl:grid-cols-[minmax(0,25rem)_minmax(0,1fr)] gap-6` — cột trái danh sách cuộn độc lập, cột phải chi tiết.

| Mục | Giá trị |
| --- | --- |
| Lưới / container | Bọc trong `AdminPage` (`src/features/admin/components/admin-page.tsx`); thanh lọc phía trên trong thẻ `rounded-3xl border border-ink/10 bg-white p-5`; thân 2 cột `grid-cols-1 gap-6 xl:grid-cols-[minmax(0,25rem)_minmax(0,1fr)]` |
| Khoảng cách | Giữa khối `gap-6` (24 px), padding thẻ `p-5` đến `p-6`, giữa thẻ danh sách `gap-3` (12 px) |
| Màu | Trạng thái `Mới`: `bg-warn/10 text-warn border-warn/25` kèm icon `Clock`; `Đã xem`: `bg-good/10 text-good border-good/25` kèm icon `CheckCircle2`; chip âm vị: `bg-mist text-ink font-mono`; thẻ đang chọn: `border-azure bg-mist/40 ring-2 ring-azure/20`; nền chi tiết `bg-white border-ink/10` |
| Kiểu chữ | Tiêu đề trang dùng `AdminPage`; tiêu đề khối `font-display text-xl font-bold text-ink`; câu tham chiếu `text-lg font-semibold text-ink` (`lang="en"`); mô tả/thời gian `text-sm text-ink-soft` |
| Bo góc | Thẻ lớn `rounded-3xl`, thẻ mục danh sách & ô nhập `rounded-2xl`, nút & badge `rounded-full` |
| Component dùng lại | `AdminPage`, `StateNotice` (`src/features/admin/components/state-notice.tsx`), `Button` (`src/components/ui/button.tsx`), `PronunciationFeedback` (`src/features/scoring/components/pronunciation-feedback.tsx`) |
| Trạng thái | Loading trang: skeleton `animate-pulse rounded-3xl bg-mist motion-reduce:animate-none`. Loading chi tiết khi đổi mục: hiển thị chỉ báo tải gọn trong cột phải. Rỗng toàn bộ: `StateNotice` *"Chưa có báo cáo chấm sai nào."* Rỗng theo bộ lọc: `StateNotice` *"Không có báo cáo nào khớp bộ lọc hiện tại."* kèm nút `Xóa bộ lọc`. Không có bản ghi / đã hết hạn: hộp `bg-mist/50 rounded-2xl p-4 text-sm text-ink-soft` *"Người học không lưu bản ghi hoặc bản ghi đã hết hạn lưu trữ."* Lưu thành công: `role="status"` *"Đã cập nhật báo cáo."* Lỗi: `role="alert"` |
| Responsive | 375/768 px: 1 cột (danh sách trên, chi tiết dưới); 1280 px (`xl:`): 2 cột 400 px / 1fr |
| Chuyển động | Nhấn chọn thẻ `transition active:scale-[0.99] motion-reduce:transform-none` |
| A11y | Bộ lọc trạng thái dùng `role="group"` `aria-label="Lọc theo trạng thái"`; `<select>` lý do và âm vị có `<label>` gắn `htmlFor`; thẻ báo cáo là `<button type="button" aria-pressed={isSelected}>`, vùng chạm `min-h-11`; trình phát `<audio controls aria-label="Bản ghi của người học">`; câu tiếng Anh đặt `lang="en"` |
| Chữ trên giao diện | Menu trái: `Báo chấm sai`; Tiêu đề trang: `Báo chấm sai`; Mô tả: `Xem lại các câu người học báo máy chấm lệch, nghe bản ghi và theo dõi âm vị hay sai.`; Trạng thái: `Tất cả`, `Mới`, `Đã xem`; Lý do: `Tất cả lý do`, `Đọc đúng bị chấm sai`, `Đọc sai không bị bắt`, `Khác`; Âm vị: `Tất cả âm vị`; Xóa bộ lọc: `Xóa bộ lọc`; Chi tiết: `Câu tham chiếu`, `Lý do người học báo`, `Ghi chú của người học`, `Bản ghi giọng nói`, `URL nghe có hiệu lực 15 phút (tạo riêng cho báo cáo này).`, `Kết quả chấm theo từ và âm vị`, `Ghi chú của admin`, `Đánh dấu Đã xem`, `Chuyển về Mới`, `Lưu ghi chú`, `Đang lưu…`, `Đã cập nhật báo cáo.` |

## 7. Các bước thực hiện

### Bước 1 — Migration SQL, cập nhật `types.ts` và test pgTAP

- [x] Xong
- **File:** `db/migrations/20261220090000_score_reports.sql` (tạo), `db/tests/19_score_reports.test.sql` (tạo), `src/lib/db/types.ts` (sửa)
- **Làm gì:**
  - Tạo migration đúng như mục 4.
  - Cập nhật bảng `score_report` trong `src/lib/db/types.ts` thêm 5 cột mới (`status`, `admin_note`, `reviewed_by`, `reviewed_at`, `phonemes`).
  - Viết `db/tests/19_score_reports.test.sql` (pgTAP, `begin; select plan(...); ... select * from finish(); rollback;`) kiểm tra:
    1. Các cột mới của `score_report` tồn tại, `status` mặc định `'new'`, chặn giá trị `status` lạ (`23514`), chặn `note > 500`, `admin_note > 1000`.
    2. Người học A tạo báo cáo cho `attempt` của mình thành công; bị chặn khi tạo trùng cùng `(attempt_id, user_id)` (`23505`); bị chặn khi tự điền `status='reviewed'` hoặc `admin_note` (`42501`); bị chặn UPDATE `score_report` (0 dòng ảnh hưởng).
    3. Người học B không đọc được `score_report` của A và không tạo báo cáo cho `attempt` của A (`42501`).
    4. Admin đọc được `score_report` của A và cập nhật được `status='reviewed'`, `admin_note`, `reviewed_by`, `reviewed_at`.
    5. **AC #3:** A có 2 `speech_attempt` (`att-reported` có `score_report` và `att-private` không có `score_report`). Dưới role `noidi_app` là admin, `select count(*) from public.speech_attempt where id = att-reported` trả `1`, còn `where id = att-private` trả `0`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` → 0 lỗi TypeScript (pgTAP chạy ở bước xác minh DB ngoài sandbox).
- **AC:** AC 1, AC 3.

### Bước 2 — Module logic thuần `src/lib/scoring/score-reports.ts`

- [x] Xong
- **File:** `src/lib/scoring/score-reports.ts` (tạo), `src/lib/scoring/score-reports.test.ts` (tạo)
- **Tạo ra:**
  - `SCORE_REPORT_REASONS = ["correct_marked_wrong", "wrong_not_caught", "other"] as const` & type `ScoreReportReason`
  - `SCORE_REPORT_STATUSES = ["new", "reviewed"] as const` & type `ScoreReportStatus`
  - `SCORE_REPORT_SIGNED_URL_SECONDS = 900`
  - `AdminScoreReportSummary`, `AdminScoreReportDetail`, `ScoreReportFilters`
  - `validateCreateScoreReportInput(raw: unknown): { ok: true; value: { attemptId: string; reason: ScoreReportReason; note: string | null } } | { ok: false; message: string }`
  - `validateAdminUpdateScoreReportInput(raw: unknown): { ok: true; value: { status: ScoreReportStatus; adminNote: string | null } } | { ok: false; message: string }`
  - `parseStoredWords(raw: unknown): WordScore[]`
  - `parseReferenceText(raw: unknown, words?: readonly WordScore[]): string`
  - `extractReportPhonemes(words: readonly WordScore[], goodThreshold?: number): string[]` — lấy các âm vị có `score !== null && score < goodThreshold` (chuẩn hóa `trim()` không rỗng, bỏ trùng, giữ thứ tự ưu tiên điểm thấp nhất trước, tối đa 12 âm); nếu không có âm vị nào dưới ngưỡng, lấy các âm vị xuất hiện trong `words` (tối đa 12).
  - `isRecordingAvailable(audioPath: string | null, audioExpiresAt: string | Date | null, nowMs?: number): boolean`
  - `filterScoreReports(items: readonly AdminScoreReportSummary[], filters: ScoreReportFilters): AdminScoreReportSummary[]`
  - `collectAvailablePhonemes(items: readonly AdminScoreReportSummary[]): string[]`
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test -- src/lib/scoring/score-reports.test.ts` → tất cả ca test xanh.
- **AC:** AC 1, AC 2.

### Bước 3 — API `POST /api/score-reports`

- [x] Xong
- **File:** `src/app/api/score-reports/route.ts` (tạo), `src/app/api/score-reports/route.test.ts` (tạo)
- **Dùng:** `resolveAppOrigin`, `getCurrentUser`, `withUser`, `getActiveSpeechThresholds`, `validateCreateScoreReportInput`, `parseStoredWords`, `extractReportPhonemes`
- **Làm gì:**
  - Kiểm `Origin` khớp `resolveAppOrigin(new URL(request.url).origin)` (sai → `403`, `Cache-Control: no-store`).
  - Kiểm `getCurrentUser()` (`null` → `401`).
  - Parse JSON body → `validateCreateScoreReportInput(body)` (sai → `400`).
  - Trong `withUser(user, async (db) => ...)`:
    - `select id, words from public.speech_attempt where id = $1 and user_id = $2` — không có → trả `404`.
    - Tính `phonemes = extractReportPhonemes(parseStoredWords(attempt.words), goodThreshold)`.
    - `insert into public.score_report (attempt_id, user_id, reason, note, phonemes) values ($1, $2, $3, $4, $5) returning id, created_at` (chỉ dùng `user.id`, không nhận trường ngoài whitelist).
  - Bắt lỗi Postgres `23505` → `409` `{ code: "duplicate", message: "Bạn đã gửi báo cáo cho lượt chấm này rồi." }`.
  - Trả `201` `{ id, attemptId, reason, createdAt }`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test -- src/app/api/score-reports/route.test.ts` → xanh.
- **AC:** AC 1, Trọng tâm review #1.

### Bước 4 — UI người học (`ScoreReportPanel` + gắn vào `RepeatSession`)

- [x] Xong
- **File:** `src/content/shadowing.ts` (sửa), `src/features/scoring/components/score-report-panel.tsx` (tạo), `src/features/scoring/components/score-report-panel.test.tsx` (tạo), `src/features/shadowing/components/repeat-session.tsx` (sửa), `src/features/shadowing/components/repeat-session.test.tsx` (sửa)
- **Skill:** `composition-patterns` (tách `ScoreReportPanel` độc lập thay vì thêm boolean props vào `PronunciationFeedback`), `react-best-practices` (`rerender-derived-state-no-effect`: reset state khi đổi `attemptId` bằng `key={lastResult.attemptId}`)
- **Code hiện tại liên quan:** `src/features/shadowing/components/repeat-session.tsx:1013-1025` — hàng nút ngay sau `<PronunciationFeedback ... />` đang có nút `So sánh`.
- **Làm gì:**
  - Thêm khối `report` trong `shadowingCopy.repeat` đúng câu chữ mục 6.1.
  - Tạo `ScoreReportPanel({ attemptId, onOpen }: { attemptId: string; onOpen?: () => void })` theo đúng UI spec mục 6.1. Gọi `fetch("/api/score-reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ attemptId, reason, note }) })`.
  - Trong `RepeatSession`: ở hàng nút dưới `PronunciationFeedback`, render `<ScoreReportPanel key={lastResult.attemptId} attemptId={lastResult.attemptId} onOpen={controller.clearCountdown} />` khi `lastResult.attemptId` có giá trị (luôn hiện kể cả khi không có `audioUrl`/`lastWavUrl`).
  - Viết test cho `ScoreReportPanel` (chọn lý do → gửi → lời cảm ơn; lỗi thiếu lý do; 409; lỗi mạng) và bổ sung test trong `repeat-session.test.tsx` (hiện nút khi có `attemptId`, ẩn khi preview không có `attemptId`, bấm mở gọi dừng auto-next).
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test -- src/features/scoring/components/score-report-panel.test.tsx src/features/shadowing/components/repeat-session.test.tsx` → xanh.
- **AC:** AC 1, AC 4, Trọng tâm review #5.

### Bước 5 — Admin nav, copy, DAL và Server Actions

- [x] Xong
- **File:** `src/content/admin.ts` (sửa), `src/features/admin/nav.ts` (sửa), `src/features/admin/score-reports.ts` (tạo), `src/features/admin/score-reports.test.ts` (tạo), `src/app/admin/score-reports/actions.ts` (tạo), `src/app/admin/score-reports/actions.test.ts` (tạo)
- **Dùng:** `requireAdmin`, `withUser`, `createRecordingSignedUrl`, `getActiveSpeechThresholds`, `resolveThresholdsForLevel`, `SCORE_REPORT_SIGNED_URL_SECONDS`, `isRecordingAvailable`, `parseStoredWords`, `parseReferenceText`, `validateAdminUpdateScoreReportInput`
- **Làm gì:**
  - Thêm `scoreReports: "Báo chấm sai"` và `scoreReportsPage` vào `src/content/admin.ts`.
  - Thêm `{ label: adminCopy.scoreReports, href: "/admin/score-reports", icon: Flag }` vào `src/features/admin/nav.ts` (sau `errorRules`).
  - Tạo `src/features/admin/score-reports.ts` (`import "server-only"`):
    - `listAdminScoreReports()`: `requireAdmin("/admin/score-reports")` → `withUser(admin, ...)` query `score_report r join speech_attempt a on a.id = r.attempt_id left join lesson l on l.id = a.lesson_id order by r.created_at desc limit 200`. Không trả `audio_path` hay `user_id` ra ngoài; chỉ trả `hasRecording: isRecordingAvailable(row.audio_path, row.audio_expires_at)`.
    - `getAdminScoreReportDetail(reportId: string)`: `requireAdmin("/admin/score-reports")` → kiểm UUID → `withUser(admin, ...)` query 1 báo cáo kèm `speech_attempt` và `lesson`; nếu `isRecordingAvailable(row.audio_path, row.audio_expires_at)` thì gọi `createRecordingSignedUrl(row.attempt_user_id, row.audio_path, SCORE_REPORT_SIGNED_URL_SECONDS)` (900 s ≤ 3600 s), ngược lại `recordingUrl = null`. Trả `AdminScoreReportDetail` kèm `assessment: AssessmentResult`, `threshold`, `levelKey`.
    - `updateAdminScoreReport(reportId: string, input)`: `requireAdmin("/admin/score-reports")` → `withUser(admin, ...)` `update public.score_report set status = $2, admin_note = $3, reviewed_by = $4, reviewed_at = $5 where id = $1 returning id` (khi `status === "reviewed"` đặt `reviewed_by = admin.id`, `reviewed_at = now()`, khi `"new"` đặt cả hai `null`), rồi gọi lại `getAdminScoreReportDetail(reportId)`.
  - Tạo `src/app/admin/score-reports/actions.ts` (`"use server"`): `getScoreReportDetailAction(reportId)` và `updateScoreReportAction({ id, status, adminNote })` gọi `requireAdmin("/admin/score-reports")` và `revalidatePath("/admin/score-reports")`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test -- src/features/admin/score-reports.test.ts src/app/admin/score-reports/actions.test.ts` → xanh.
- **AC:** AC 2, AC 3, Trọng tâm review #3, #4.

### Bước 6 — Trang quản trị `/admin/score-reports` và UI `ScoreReportsClient`

- [x] Xong
- **File:** `src/app/admin/score-reports/page.tsx` (tạo), `src/features/admin/components/score-reports-client.tsx` (tạo), `src/features/admin/components/score-reports-client.test.tsx` (tạo)
- **Skill:** `react-best-practices` (`async-suspense-boundaries` theo mẫu `src/app/admin/error-rules/page.tsx`)
- **Làm gì:**
  - Tạo `src/app/admin/score-reports/page.tsx` dùng `AdminPage` + `<Suspense>`, đọc `listAdminScoreReports()` và nếu có phần tử đầu thì tải sẵn `getAdminScoreReportDetail(reports[0].id)`.
  - Tạo `ScoreReportsClient` đúng UI spec mục 6.2:
    - Bộ lọc trạng thái (`Tất cả`, `Mới`, `Đã xem`), lý do, âm vị IPA (`collectAvailablePhonemes`) + nút `Xóa bộ lọc`.
    - Chọn 1 báo cáo trong danh sách → gọi `getScoreReportDetailAction(id)` để lấy chi tiết & signed URL mới nhất.
    - Chi tiết hiển thị: câu tham chiếu (`lang="en"`), tên bài học, điểm tổng + điểm thành phần (Chính xác, Trôi chảy, Đầy đủ, Ngữ điệu), lý do + ghi chú người học, trình phát `<audio controls src={detail.recordingUrl} />` (hoặc thông báo không có bản ghi), `<PronunciationFeedback result={detail.assessment} threshold={detail.threshold} levelKey={detail.levelKey} userAudioUrl={detail.recordingUrl} />`, và form ghi chú admin + nút **Đánh dấu Đã xem** / **Chuyển về Mới** / **Lưu ghi chú** gọi `updateScoreReportAction`.
    - Sau khi cập nhật thành công, đồng bộ lại item trong danh sách (`status`, `adminNote`, `reviewedAt`) ngay lập tức.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test -- src/features/admin/components/score-reports-client.test.tsx` → xanh.
- **AC:** AC 2, AC 3.

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| AC 1 · Lưu `score_report` gắn lần chấm & bản ghi | unit + pgTAP | `src/app/api/score-reports/route.test.ts`, `db/tests/19_score_reports.test.sql` | Tạo báo cáo hợp lệ trả 201, lưu đúng `attempt_id`, `phonemes`; trùng trả 409 |
| AC 2 · Admin liệt kê, nghe bản ghi URL ký ≤ 1h, lọc âm vị | unit | `src/features/admin/score-reports.test.ts`, `src/features/admin/components/score-reports-client.test.tsx` | Tạo URL qua `createRecordingSignedUrl` TTL 900 s; lọc theo âm vị/lý do/trạng thái; đánh dấu Đã xem |
| AC 3 · Admin chỉ thấy bản ghi gắn báo cáo | pgTAP + unit | `db/tests/19_score_reports.test.sql`, `src/features/admin/score-reports.test.ts` | Admin đọc được `speech_attempt` có `score_report`, đọc 0 dòng với `speech_attempt` không có `score_report`; không trả `audio_path` thô |
| AC 4 · Gửi báo cáo < 10 giây | unit + Playwright | `src/features/scoring/components/score-report-panel.test.tsx` | Mở → chọn lý do → bấm Gửi (3 thao tác), thấy lời cảm ơn |
| Trọng tâm #1 · Client giả mạo `attemptId`/`status`/`adminNote` | unit + pgTAP | `src/app/api/score-reports/route.test.ts`, `db/tests/19_score_reports.test.sql` | `attemptId` người khác → 404; payload thừa `status: "reviewed"` bị bỏ qua; RLS chặn INSERT cột admin |
| Trọng tâm #2 · Admin đọc kho bản ghi không có báo cáo | pgTAP | `db/tests/19_score_reports.test.sql` | `select count(*) from speech_attempt where id = att-private` = 0 |
| Trọng tâm #3 · Non-admin gọi Server Action | unit | `src/app/admin/score-reports/actions.test.ts` | `requireAdmin` chặn ngay khi không phải admin |
| Trọng tâm #4 · Bản ghi hết hạn hoặc `audio_path = null` | unit | `src/features/admin/score-reports.test.ts`, `src/features/admin/components/score-reports-client.test.tsx` | `recordingUrl` là `null`, UI hiện thông báo rõ ràng |
| Trọng tâm #5 · Mở form khi auto-next đang đếm ngược | unit | `src/features/shadowing/components/repeat-session.test.tsx` | Bấm **Chấm sai?** gọi dừng đếm ngược |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs            # lint, types, test, schema, pipeline
```

Ngoài sandbox (điều phối viên):

```bash
npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db && node scripts/agents/verify.mjs build
```

## 10. Không được làm

- Không sửa migration đã merge trước đó (`db/migrations/20261107150000_baseline.sql` v.v.).
- Không dùng `system()` cho truy vấn đọc/ghi `score_report` hay `speech_attempt` của admin — bắt buộc dùng `withUser(admin, ...)`.
- Không thêm thư viện npm mới; không dùng màu hex hay `px` rời trong component.
- Không commit hoặc push.

## 11. Câu hỏi còn mở

(không có)
