---
id: E02-US01
status: implemented
implementer: codex
updated: 2026-12-26
pr: https://github.com/votuandi/noidi/pull/54
---

# Cooking · E02-US01 · Onboarding và bài xếp trình độ

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong `docs/work/E02-US01/implement-report.md`. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:**
- Migration `db/migrations/20261226190000_placement_onboarding.sql` + pgTAP `db/tests/25_placement_onboarding.test.sql`: mở rộng `public.profile`, thêm `public.placement_item` và `public.placement_attempt` có RLS + GRANT `noidi_app`.
- Logic thuần `src/features/placement/` (6 mức `A2`..`B2+`, 4 mục tiêu, 3 câu đọc mẫu, chấm đoạn nghe bằng `gradeDictation`, luật dừng sớm khi sai 2 đoạn liên tiếp, quy đổi `listen_level`/`speak_level`, chọn bài gợi ý đầu tiên) + unit tests.
- Admin CMS: mục menu **Xếp trình độ** (`/admin/placement`), trang kiểm tra đủ 6 mức + cảnh báo thiếu + sửa/xóa, và khối đánh dấu "Đoạn xếp trình độ" trên `/admin/lessons/system/[slug]`.
- Learner APIs: `POST /api/placement/start`, `POST /api/placement/answer`, `POST /api/placement/speak`, `POST /api/placement/complete`, `POST /api/placement/feedback`.
- Learner UI: trang `/onboarding` 5 bước, thẻ mời onboarding trên `/library` khi chưa hoàn tất, và thẻ **Trình độ & mục tiêu** (mặc định B1, sửa được `listen_level`, `speak_level`, `goal`) trên `/settings`.

**Không làm:**
- Không đổi thuật toán gợi ý bài hằng ngày (E02-US03) hay trình phát của `/lesson/[slug]/learn`.
- Không tự sinh câu hỏi xếp trình độ bằng LLM.
- Không thêm thư viện npm mới, không thêm biến môi trường mới.

## 2. Chuẩn bị (điều phối viên làm trước)

Không cần cài gói npm hay biến môi trường mới. Bước cần Docker (`npm run db:reset`, `npm run db:types`, `node scripts/agents/verify.mjs db`) do điều phối viên chạy nếu sandbox không có Docker; người implement viết đủ migration + pgTAP test + code và ghi chú trong báo cáo nếu không chạy được DB trong sandbox.

Sự thật đã kiểm:
- `public.profile` đã có `listen_level text check (listen_level in ('A2', 'B1', 'B2'))`, `speak_level text check (speak_level in ('A2', 'B1', 'B2'))`, `goal text`, `daily_minutes integer`, `timezone text`, `reminder_time time`, `reminder_enabled boolean`.
- `gradeDictation(items, segments, answers)` ở `src/features/tests/dictation.ts:517` nhận `DictationPublicItem[]`, `DictationSegment[]`, `Record<string, string>` và trả `DictationGradeResponse` có `results[0].score` (0–100).
- `createWavRecorder()` ở `src/features/scoring/recorder.ts:46` ghi WAV 16 kHz mono; `createServerScoringAdapter()`, `getActiveSpeechConfig()`, `getUserSpeechQuota()`, `recordSpeechUsage()` ở `src/lib/scoring/`.
- `DAILY_GOAL_OPTIONS = [10, 15, 20]`, `parseDailyMinutes`, `parseReminderTime`, `isValidTimezone` ở `src/features/habits/config.ts`.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `db/migrations/20261226190000_placement_onboarding.sql` | tạo | Mở rộng `profile`, tạo `placement_item` & `placement_attempt` + RLS + GRANT | 1 |
| `db/tests/25_placement_onboarding.test.sql` | tạo | Kiểm RLS `placement_item`, `placement_attempt` và cột mới của `profile` | 1 |
| `src/lib/db/types.ts` | sửa | Cập nhật kiểu bảng `profile`, `placement_item`, `placement_attempt` (khớp `npm run db:types`) | 1 |
| `src/content/placement.ts` | tạo | Toàn bộ chuỗi tiếng Việt cho onboarding, cài đặt trình độ và admin xếp trình độ | 2 |
| `src/features/placement/config.ts` | tạo | Hằng số 6 band, 4 goal, 3 câu nói mẫu, parser/validator thuần | 2 |
| `src/features/placement/scoring.ts` | tạo | Chấm đoạn nghe (60% chép + 40% câu hỏi), dừng sớm khi sai 2 liên tiếp, quy đổi CEFR, chọn bài gợi ý | 2 |
| `src/features/placement/scoring.test.ts` | tạo | Unit test đầy đủ cho chấm điểm, dừng sớm, quy đổi CEFR, gợi ý bài | 2 |
| `src/features/placement/data.ts` | tạo | DAL `server-only` cho admin và learner (ẩn `answer_index` & `text` với learner) | 3 |
| `src/features/placement/data.test.ts` | tạo | Unit test DTO ẩn đáp án và hành vi khi bài bị `archived` | 3 |
| `src/content/admin.ts` | sửa | Thêm nhãn menu `placement: "Xếp trình độ"` | 4 |
| `src/features/admin/nav.ts` | sửa | Thêm mục `{ label: adminCopy.placement, href: "/admin/placement", icon: Compass }` | 4 |
| `src/app/admin/placement/actions.ts` | tạo | Server actions `savePlacementItemAction`, `deletePlacementItemAction` (`requireAdmin`) | 4 |
| `src/app/admin/placement/actions.test.ts` | tạo | Unit test validation & phân quyền admin actions | 4 |
| `src/app/admin/placement/page.tsx` | tạo | Trang admin kiểm đủ 6 mức `A2` → `B2+`, báo thiếu, sửa/xóa | 4 |
| `src/features/admin/components/placement-overview.tsx` | tạo | UI quản lý 6 mức trên `/admin/placement` | 4 |
| `src/features/admin/components/placement-marker.tsx` | tạo | Khối đánh dấu đoạn xếp trình độ trên `/admin/lessons/system/[slug]` | 4 |
| `src/app/admin/lessons/system/[slug]/page.tsx` | sửa | Gắn `PlacementMarker` với transcript & danh sách band đang gắn của bài | 4 |
| `src/app/api/placement/start/route.ts` | tạo | Tạo `placement_attempt`, trả danh sách câu nghe ẩn đáp án | 5 |
| `src/app/api/placement/answer/route.ts` | tạo | Chấm 1 đoạn nghe, kiểm thứ tự & dừng sớm, cập nhật `placement_attempt` | 5 |
| `src/app/api/placement/speak/route.ts` | tạo | Chấm 1 câu nói qua `createServerScoringAdapter()` + kiểm quota + `speech_usage_log` | 5 |
| `src/app/api/placement/complete/route.ts` | tạo | Chốt `listen_level`/`speak_level`, lưu `profile`, trả bài đầu tiên gợi ý | 5 |
| `src/app/api/placement/feedback/route.ts` | tạo | Lưu `onboarding_fit_feedback` vào `profile` | 5 |
| `src/app/api/placement/routes.test.ts` | tạo | Unit/route tests cho 5 route (Origin, auth, ẩn đáp án, sai 2 liên tiếp, bỏ qua nói) | 5 |
| `src/features/placement/components/onboarding-flow.tsx` | tạo | Luồng onboarding 5 bước (mục tiêu, lịch học, nghe thích ứng, nói 3 câu, kết quả) | 6 |
| `src/features/placement/components/clip-player.tsx` | tạo | Trình phát cắt đoạn `[startMs, endMs]` gọn, tự dừng ở `endMs` | 6 |
| `src/app/(app)/onboarding/page.tsx` | tạo | Trang `/onboarding` cho người học | 6 |
| `src/app/(app)/library/page.tsx` | sửa | Hiện thẻ mời làm onboarding khi `profile.onboarding_completed_at == null` | 6 |
| `src/app/(app)/settings/actions.ts` | sửa | Thêm `updateLearningProfileAction` sửa `listen_level`, `speak_level`, `goal` | 7 |
| `src/app/(app)/settings/actions.test.ts` | sửa | Thêm test cho `updateLearningProfileAction` | 7 |
| `src/app/(app)/settings/profile-settings-card.tsx` | tạo | Thẻ **Trình độ & mục tiêu** (mặc định B1, chỉnh tay bất kỳ lúc nào, link `/onboarding`) | 7 |
| `src/app/(app)/settings/page.tsx` | sửa | Truy vấn `listen_level, speak_level, goal, onboarding_completed_at` và render `LearningProfileCard` | 7 |

## 4. Dữ liệu

```sql
-- db/migrations/20261226190000_placement_onboarding.sql
alter table public.profile
  add column if not exists onboarding_completed_at timestamptz,
  add column if not exists onboarding_fit_feedback text
    check (onboarding_fit_feedback is null or onboarding_fit_feedback in ('too_easy', 'just_right', 'too_hard'));

alter table public.profile
  drop constraint if exists profile_goal_check,
  add constraint profile_goal_check
    check (goal is null or goal in ('meetings_work', 'presentations', 'daily_conversation', 'news'));

create table public.placement_item (
  id uuid primary key default gen_random_uuid(),
  band text not null unique check (band in ('A2', 'A2+', 'B1', 'B1+', 'B2', 'B2+')),
  lesson_id uuid not null references public.lesson (id) on delete cascade,
  segment_id text not null check (segment_id ~ '^s[1-9][0-9]*$'),
  question text not null check (char_length(trim(question)) between 5 and 300),
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 4),
  answer_index integer not null check (answer_index >= 0 and answer_index < jsonb_array_length(options)),
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index placement_item_lesson_idx on public.placement_item (lesson_id);

create trigger placement_item_set_updated_at before update on public.placement_item
  for each row execute function public.set_updated_at();

alter table public.placement_item enable row level security;

create policy placement_item_admin_all on public.placement_item
  for all to noidi_app
  using (public.is_admin())
  with check (public.is_admin());

create policy placement_item_learner_select on public.placement_item
  for select to noidi_app
  using (
    exists (
      select 1 from public.lesson l
      where l.id = placement_item.lesson_id and l.status = 'published'
    )
  );

grant select, insert, update, delete on public.placement_item to noidi_app;

create table public.placement_attempt (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  goal text check (goal is null or goal in ('meetings_work', 'presentations', 'daily_conversation', 'news')),
  daily_minutes integer check (daily_minutes is null or daily_minutes in (10, 15, 20)),
  reminder_time time,
  reminder_enabled boolean not null default false,
  timezone text not null default 'Asia/Ho_Chi_Minh',
  listening_results jsonb not null default '[]'::jsonb,
  speaking_results jsonb not null default '[]'::jsonb,
  stopped_early boolean not null default false,
  highest_band text check (highest_band is null or highest_band in ('A2', 'A2+', 'B1', 'B1+', 'B2', 'B2+')),
  listen_level text check (listen_level is null or listen_level in ('A2', 'B1', 'B2')),
  speak_level text check (speak_level is null or speak_level in ('A2', 'B1', 'B2')),
  skipped_speaking boolean not null default false,
  recommended_lesson_slug text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index placement_attempt_user_idx on public.placement_attempt (user_id, created_at desc);

create trigger placement_attempt_set_updated_at before update on public.placement_attempt
  for each row execute function public.set_updated_at();

alter table public.placement_attempt enable row level security;

create policy placement_attempt_own_all on public.placement_attempt
  for all to noidi_app
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy placement_attempt_admin_select on public.placement_attempt
  for select to noidi_app
  using (public.is_admin());

grant select, insert, update, delete on public.placement_attempt to noidi_app;
```

## 5. API / hợp đồng

Mọi route `/api/placement/*` đặt `Cache-Control: no-store`, kiểm `resolveAppOrigin(request.headers.get("origin"))` (403 nếu sai Origin) và `getCurrentUser()` (401 nếu chưa đăng nhập).

| Route | Method | Ai gọi | Request | Response (200) | Lỗi |
| --- | --- | --- | --- | --- | --- |
| `/api/placement/start` | POST | Người học | `{ goal, dailyMinutes, reminderTime, reminderEnabled, timezone }` | `{ attemptId, items: PlacementPublicClip[], speakingPrompts: SpeakingPrompt[] }` (KHÔNG có `answerIndex` hay `text`) | 400 (input sai), 401, 403 |
| `/api/placement/answer` | POST | Người học | `{ attemptId, band, dictation, selectedIndex }` | `{ band, passed, score, dictationScore, questionCorrect, expectedText, stoppedEarly, nextBand }` | 400 (sai thứ tự/đã chấm/đã dừng sớm), 401, 403, 404 |
| `/api/placement/speak` | POST | Người học | `FormData`: `attemptId`, `sentenceIndex` (`0|1|2`), `audio` (WAV 16kHz mono) | `{ sentenceIndex, score, accuracy, fluency, completedCount }` | 400, 401, 403, 429 (hết hạn mức), 503 (chưa cấu hình chấm phát âm) |
| `/api/placement/complete` | POST | Người học | `{ attemptId, skipSpeaking, manualLevel? }` | `{ listenLevel, speakLevel, highestBand, stoppedEarly, skippedSpeaking, recommendedLesson: RecommendedLesson \| null }` | 400, 401, 403, 404 |
| `/api/placement/feedback` | POST | Người học | `{ feedback: "too_easy" \| "just_right" \| "too_hard" }` | `{ ok: true, feedback }` | 400, 401, 403 |

## 6. UI spec

### A. Admin `/admin/placement` (layout `AdminPage`)
- Container: `AdminPage` title `"Xếp trình độ"`, breadcrumb `Quản trị / Xếp trình độ`.
- Khối tóm tắt trên cùng: thẻ `rounded-3xl bg-mist p-6` hiển thị `Đã gắn X/6 mức`. Nếu `< 6` mức → `StateNotice` tone `"error"` (hoặc viền `border-tangerine`) liệt kê rõ tên các mức còn thiếu (`Thiếu mức: A2+, B2...`) kèm nút `ButtonLink` tone `blue` tới `/admin/lessons?group=system` (`"Chọn bài để đánh dấu"`). Nếu bài gắn cho mức nào chưa xuất bản (`status !== 'published'`) → gắn nhãn cảnh báo `bg-warn/15 text-warn` `"Bài chưa xuất bản"`.
- Lưới 6 mức (`grid gap-4 md:grid-cols-2`): mỗi thẻ `rounded-2xl border border-ink/10 bg-white p-5`:
  - Đầu thẻ: huy hiệu mức `font-display text-lg font-bold text-ink` + trạng thái (`bg-good/15 text-good` `"Đã gắn"` có icon `CheckCircle2`, hoặc `bg-warn/15 text-warn` `"Còn thiếu"` có icon `AlertCircle`).
  - Nếu đã gắn: tên bài (link `/admin/lessons/system/<slug>`), mã câu + trích đoạn `lang="en"`, câu hỏi & số đáp án, nút `"Gỡ đoạn"` (`tone="outlineInk"`).
  - Nếu còn thiếu: mô tả `"Chưa có đoạn cho mức này."` + link `"Mở danh sách bài"` (`/admin/lessons?group=system`).

### B. Admin `/admin/lessons/system/[slug]` — khối `PlacementMarker`
- Đặt trong `LessonSection title="Đoạn xếp trình độ"` ngay trên hoặc cạnh mục Transcript.
- Hiện các mức đang gắn trong bài này (nếu có) dạng chip `bg-mist text-ink` kèm nút `"Gỡ"`.
- Form đánh dấu đoạn mới/cập nhật:
  - Chọn câu (`<select>` liệt kê từng `segment.id` + 60 ký tự đầu của câu).
  - Chọn mức (`A2`, `A2+`, `B1`, `B1+`, `B2`, `B2+`) — ghi chú nhỏ nếu mức đó đang gắn ở bài khác (`"Lưu sẽ thay thế đoạn hiện tại của mức này"`).
  - Ô nhập **Câu hỏi hiểu ý** (`<input>` tiếng Việt, 5–300 ký tự).
  - 2–4 ô nhập **Lựa chọn trả lời** + nút radio chọn **Đáp án đúng** (mặc định 3 lựa chọn, nút thêm/bớt trong khoảng 2–4).
  - Nút `"Lưu đoạn xếp trình độ"` (`Button` tone `blue`, `min-h-13 rounded-full`). Phản hồi lưu thành công/lỗi bằng `role="status"` / `role="alert"`.

### C. Người học `/onboarding` (trong `src/app/(app)/layout.tsx`)
Wireframe 375 px:
```
┌──────────────────────────────┐
│ Bước 3 / 5  [=====>    ]     │
│ Kiểm tra nghe · Mức B1       │
│ ┌──────────────────────────┐ │
│ │ [▶ Nghe đoạn]  0:00/0:04 │ │
│ │ Chép lại câu bạn nghe:   │ │
│ │ [______________________] │ │
│ │ Câu hỏi hiểu ý:          │ │
│ │ ( ) Lựa chọn A           │ │
│ │ (•) Lựa chọn B           │ │
│ │ [Nộp đoạn này]           │ │
│ └──────────────────────────┘ │
└──────────────────────────────┘
```
- Container: `mx-auto max-w-2xl` bên trong `<main className="shell ...">`.
- Thanh tiến độ 5 bước: `role="progressbar"` (`aria-valuenow`, `aria-valuemin=1`, `aria-valuemax=5`), thanh nền `bg-mist`, phần hoàn thành `bg-azure`, chuyển độ rộng `duration-300 ease-out motion-reduce:transition-none`.
- Bước 1 (Mục tiêu): 4 thẻ chọn (`grid gap-3 sm:grid-cols-2`), `rounded-2xl border-2 p-5 text-left min-h-16`: chưa chọn `border-ink/10 bg-white`, đang chọn `border-azure bg-mist`.
  - `"Họp và công việc"` (`meetings_work`) · `"Thuyết trình"` (`presentations`) · `"Giao tiếp hằng ngày"` (`daily_conversation`) · `"Tin tức"` (`news`).
- Bước 2 (Thời gian & nhắc học): 3 nút chọn `10 phút`, `15 phút`, `20 phút` (`rounded-full min-h-11`), công tắc bật nhắc học, input giờ `type="time"` (mặc định `20:00`), tự nhận `Intl.DateTimeFormat().resolvedOptions().timeZone` (fallback `Asia/Ho_Chi_Minh`).
- Bước 3 (Nghe thích ứng):
  - Nếu admin chưa gắn đoạn nào (`items.length === 0`): hiện thẻ dự phòng cho chọn tay `A2`, `B1`, `B2` để đi tiếp.
  - Nếu có đoạn: `ClipPlayer` phát đúng `[startMs, endMs]`, nút `"Nghe đoạn"` / `"Nghe lại"` (`min-h-13 rounded-full`), ô `<textarea>` chép chính tả (`lang="en"`), danh sách radio câu hỏi hiểu ý (`min-h-11`), nút `"Kiểm tra đoạn này"`. Sau khi nộp hiện phản hồi ngắn (đạt / chưa đạt + câu gốc `lang="en"`) rồi nút `"Đoạn tiếp theo"` (hoặc `"Chuyển sang bước nói"` khi xong hoặc dừng sớm do sai 2 đoạn liên tiếp — giải thích nhẹ nhàng: `"Đã đủ dữ liệu để ước lượng trình độ nghe của bạn."`).
- Bước 4 (Đọc to 3 câu — bỏ qua được):
  - Hiển thị từng câu tiếng Anh (`lang="en" text-xl font-semibold text-ink`), nút `"Ghi âm"` / `"Dừng và chấm"` dùng `createWavRecorder()`, trạng thái đang ghi (`animate-ring motion-reduce:animate-none`), điểm sau khi chấm.
  - Luôn có nút phụ rõ ràng `"Bỏ qua bước nói"` (`Button` tone `outlineInk`) ở mọi trạng thái (kể cả khi trình duyệt không có micro hoặc lỗi 503).
- Bước 5 (Kết quả):
  - 2 thẻ điểm trình độ (`grid gap-4 sm:grid-cols-2`): **Trình độ nghe** (`A2`/`B1`/`B2`) và **Trình độ nói** (`A2`/`B1`/`B2`, kèm chú thích nếu bỏ qua bước nói).
  - Thẻ **Bài đầu tiên gợi ý cho bạn**: tiêu đề bài, trình độ CEFR, thời lượng, nút `ButtonLink` tone `orange` `"Bắt đầu học bài này"` (`/lesson/<slug>`).
  - Khối hỏi cảm nhận `"Bài đầu tiên này có vừa sức với bạn không?"`: 3 nút `Hơi dễ` (`too_easy`), `Vừa sức` (`just_right`), `Hơi khó` (`too_hard`); bấm gửi `POST /api/placement/feedback` và hiện `"Cảm ơn phản hồi của bạn."`.
  - Link phụ `"Chỉnh lại trong Cài đặt"` (`/settings`).

### D. Thẻ mời trên `/library` & Thẻ **Trình độ & mục tiêu** trên `/settings`
- `/library`: khi `onboarding_completed_at == null`, hiện thẻ `mt-6 rounded-3xl border border-azure/20 bg-mist p-5 sm:p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between` với tiêu đề `"Chưa biết bắt đầu từ bài nào?"`, mô tả `"Làm bài xếp trình độ 5 phút để NóiĐi gợi ý bài vừa sức nhất."`, nút `ButtonLink` tone `blue` `"Làm bài xếp trình độ"` (`/onboarding`).
- `/settings`: thẻ `LearningProfileCard` (`mt-8 flex max-w-xl flex-col gap-6 rounded-3xl bg-mist p-6 sm:p-8`):
  - Tiêu đề `"Trình độ và mục tiêu"`, mô tả `"Mặc định là B1 cho đến khi bạn làm bài xếp trình độ hoặc tự chỉnh tại đây."`.
  - Nhóm nút chọn **Trình độ nghe** (`A2`, `B1`, `B2`), **Trình độ nói** (`A2`, `B1`, `B2`), **Mục tiêu học** (4 lựa chọn).
  - Nút `"Lưu trình độ và mục tiêu"` (`tone="blue"`) + link `"Làm lại bài xếp trình độ"` (`/onboarding`).

## 7. Các bước thực hiện

### Bước 1 — Migration DB, pgTAP và kiểu DB

- [x] Xong
- **File:** `db/migrations/20261226190000_placement_onboarding.sql` (tạo), `db/tests/25_placement_onboarding.test.sql` (tạo), `src/lib/db/types.ts` (sửa)
- **Làm gì:** Tạo migration đúng mục 4. Viết pgTAP test kiểm: (1) admin tạo/sửa/xóa được `placement_item`, learner không INSERT/UPDATE/DELETE được `placement_item`, learner chỉ SELECT được `placement_item` thuộc bài `published`; (2) learner A không đọc/sửa/xóa được `placement_attempt` của learner B, admin đọc được `placement_attempt`; (3) `profile.onboarding_completed_at` và `profile.onboarding_fit_feedback` nhận giá trị hợp lệ và từ chối giá trị ngoài enum. Cập nhật `src/lib/db/types.ts` cho `profile`, `placement_item`, `placement_attempt`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` → 0 lỗi.
- **AC:** AC 1, AC 2, AC 3

### Bước 2 — Copy và logic thuần `src/features/placement/`

- [x] Xong
- **File:** `src/content/placement.ts` (tạo), `src/features/placement/config.ts` (tạo), `src/features/placement/scoring.ts` (tạo), `src/features/placement/scoring.test.ts` (tạo)
- **Tạo ra:**
  - `PLACEMENT_BANDS = ["A2", "A2+", "B1", "B1+", "B2", "B2+"] as const`
  - `LEARNING_GOALS = ["meetings_work", "presentations", "daily_conversation", "news"] as const`
  - `SPEAKING_PROMPTS` (3 câu tiếng Anh cố định A2/B1/B2)
  - `DEFAULT_LEVEL = "B1"`
  - `gradePlacementClip(segment, expectedAnswerIndex, dictation, selectedIndex)` → `{ score, dictationScore, questionCorrect, passed }` (dùng `gradeDictation` từ `src/features/tests/dictation.ts`, `score = Math.round(dictationScore * 0.6 + (questionCorrect ? 100 : 0) * 0.4)`, `passed = score >= 65 && dictationScore >= 50`)
  - `shouldStopEarly(results)` → `true` khi 2 phần tử cuối liên tiếp có `passed === false`
  - `computeListenLevel(results)` → `{ highestBand, listenLevel }` (`null|A2|A2+` → `A2`, `B1|B1+` → `B1`, `B2|B2+` → `B2`)
  - `computeSpeakLevel(scores, fallbackLevel)` → `< 60` → `A2`, `60..79` → `B1`, `>= 80` → `B2` (trống → `fallbackLevel`)
  - `pickRecommendedLesson(lessons, listenLevel, goal)` → ưu tiên bài `published` khớp `cefr === listenLevel` và `topic` thuộc nhóm của `goal`, sau đó khớp `cefr`, sau đó gần `cefr` nhất.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → pass `scoring.test.ts`.
- **AC:** AC 1, AC 2, AC 4

### Bước 3 — DAL `src/features/placement/data.ts`

- [x] Xong
- **File:** `src/features/placement/data.ts` (tạo), `src/features/placement/data.test.ts` (tạo)
- **Làm gì:** Các hàm `server-only` dùng `withUser`:
  - `listAdminPlacementItems(admin)`: lấy đủ 6 band ghép với `lesson` (`title`, `slug`, `status`, `version`) và trích đoạn text từ `lesson_content`.
  - `listPlacementItemsForLesson(admin, lessonId)`: trả các band đang gắn cho bài này.
  - `loadPublishedPlacementClips(user)`: chỉ lấy `placement_item` có `lesson.status = 'published'`, giải mã segment `[startMs, endMs, text, words]` từ `lesson_content` của phiên bản `coalesce(published_version, version)`, và helper `toPublicPlacementClip()` loại bỏ hoàn toàn `answerIndex`, `text`, `words` trước khi trả client.
  - `recommendFirstLesson(user, listenLevel, goal)`: truy vấn bài `published` rồi gọi `pickRecommendedLesson`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → pass `data.test.ts`.
- **AC:** AC 1, AC 2

### Bước 4 — Admin CMS (`/admin/placement` và `/admin/lessons/system/[slug]`)

- [x] Xong
- **File:** `src/content/admin.ts` (sửa), `src/features/admin/nav.ts` (sửa), `src/app/admin/placement/actions.ts` (tạo), `src/app/admin/placement/actions.test.ts` (tạo), `src/features/admin/components/placement-overview.tsx` (tạo), `src/app/admin/placement/page.tsx` (tạo), `src/features/admin/components/placement-marker.tsx` (tạo), `src/app/admin/lessons/system/[slug]/page.tsx` (sửa)
- **Skill:** `vercel-react-best-practices`: `async-parallel`, `server-auth-actions`
- **Làm gì:**
  - Thêm mục **Xếp trình độ** (`/admin/placement`) vào `adminNav`.
  - `savePlacementItemAction` và `deletePlacementItemAction` gọi `requireAdmin`, kiểm tra `band`, `lessonId`, `segmentId` tồn tại trong `lesson_content`, `question` 5–300 ký tự, `options` 2–4 mục không rỗng, `answerIndex` hợp lệ; upsert theo `band` (`on conflict (band) do update`); `revalidatePath("/admin/placement")` và `revalidatePath("/admin/lessons/system/" + slug)`.
  - Trên `/admin/lessons/system/[slug]`, tải song song danh sách band hiện tại của bài và render `PlacementMarker` cho phép đánh dấu câu bất kỳ làm đoạn xếp trình độ.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` và `node scripts/agents/verify.mjs test` → pass `actions.test.ts` và `nav.test.ts`.
- **AC:** AC 1 (User journey Admin)

### Bước 5 — Learner API routes (`/api/placement/*`)

- [x] Xong
- **File:** `src/app/api/placement/start/route.ts`, `answer/route.ts`, `speak/route.ts`, `complete/route.ts`, `feedback/route.ts`, `routes.test.ts` (tạo)
- **Làm gì:**
  - Mọi route kiểm Origin (`resolveAppOrigin`), `getCurrentUser()`, trả header `Cache-Control: no-store`.
  - `answer`: kiểm tra `attempt` thuộc `user.id`, chưa `completed_at`, chưa `stopped_early`, `band` đúng thứ tự đoạn tiếp theo (chống gửi lặp/nhảy cóc); chấm bằng `gradePlacementClip`, tính `stoppedEarly = shouldStopEarly(nextResults)`, lưu vào `placement_attempt`.
  - `speak`: kiểm tra `sentenceIndex` (`0|1|2`), đọc file WAV từ `FormData`, kiểm `parseWavInfo` (`mode: "repeat"`), kiểm hạn mức `getActiveSpeechConfig` + `getUserSpeechQuota`, chấm bằng `createServerScoringAdapter()`, ghi `recordSpeechUsage`, lưu điểm vào `placement_attempt.speaking_results`.
  - `complete`: chốt `listen_level` (từ `listening_results` hoặc `manualLevel` chỉ khi không có đoạn nào), `speak_level` (từ `speaking_results` hoặc fallback `listen_level` khi `skipSpeaking`), chọn `recommendedLesson`, cập nhật `placement_attempt` và upsert `public.profile` (`listen_level`, `speak_level`, `goal`, `daily_minutes`, `reminder_time`, `reminder_enabled`, `timezone`, `onboarding_completed_at = now()`).
  - `feedback`: kiểm `feedback` thuộc `('too_easy', 'just_right', 'too_hard')`, upsert `profile.onboarding_fit_feedback`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs test` → pass `routes.test.ts`.
- **AC:** AC 1, AC 2

### Bước 6 — Learner UI (`/onboarding` và thẻ mời trên `/library`)

- [x] Xong
- **File:** `src/features/placement/components/clip-player.tsx` (tạo), `src/features/placement/components/onboarding-flow.tsx` (tạo), `src/app/(app)/onboarding/page.tsx` (tạo), `src/app/(app)/library/page.tsx` (sửa)
- **Skill:** `vercel-react-best-practices`: `async-parallel`, `rerender-functional-setstate`; `apple-design`: phản hồi tức thì, tôn trọng `useReducedMotion`
- **Làm gì:**
  - `ClipPlayer`: phát `<audio>` từ `audioUrl`, seek tới `startMs / 1000`, theo dõi `timeupdate` để `pause()` khi chạm `endMs / 1000`, hiện nút Nghe / Tạm dừng / Nghe lại (`min-h-13 rounded-full`).
  - `OnboardingFlow`: 5 bước đúng UI spec mục 6C, hỗ trợ bỏ qua bước nói, hỗ trợ chế độ dự phòng chọn trình độ khi chưa có đoạn nào.
  - `/library`: tải song song `onboarding_completed_at` từ `profile`; nếu `null` thì hiện thẻ mời làm onboarding.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types` và `node scripts/agents/verify.mjs lint` → 0 lỗi.
- **AC:** AC 1, AC 2 (User journey Người học)

### Bước 7 — Cài đặt trình độ & mục tiêu (`/settings`)

- [x] Xong
- **File:** `src/app/(app)/settings/actions.ts` (sửa), `src/app/(app)/settings/actions.test.ts` (sửa), `src/app/(app)/settings/profile-settings-card.tsx` (tạo), `src/app/(app)/settings/page.tsx` (sửa)
- **Làm gì:**
  - Thêm `updateLearningProfileAction(input: { listenLevel, speakLevel, goal })`: kiểm `requireUser("/settings")`, validate `listenLevel` & `speakLevel` thuộc `A2|B1|B2`, `goal` thuộc 4 mục tiêu hoặc `null`, upsert `public.profile`, `revalidatePath("/settings")` và `revalidatePath("/library")`.
  - `LearningProfileCard`: hiển thị trình độ nghe/nói (mặc định `B1` khi `null`) và mục tiêu, cho sửa và lưu ngay, kèm link `"Làm lại bài xếp trình độ"` (`/onboarding`).
  - Cập nhật `SettingsPage` truy vấn thêm `listen_level, speak_level, goal` và render `LearningProfileCard`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs lint types test` → 0 lỗi.
- **AC:** AC 3, AC 4

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| Dừng sớm khi sai 2 đoạn liên tiếp | unit | `src/features/placement/scoring.test.ts` | Sai 2 liên tiếp → `shouldStopEarly = true`; sai 1 đúng 1 sai 1 → `false` |
| Tính trình độ nghe từ chép + câu hỏi | unit | `src/features/placement/scoring.test.ts` | 60/40 trọng số, ngưỡng đạt, quy đổi `A2`..`B2+` → `A2`/`B1`/`B2` |
| Trình độ mặc định B1 & sửa trong Cài đặt | unit | `src/app/(app)/settings/actions.test.ts` | Mặc định B1, lưu hợp lệ, từ chối level/goal sai |
| RLS `placement_item` & `placement_attempt` | pgTAP | `db/tests/25_placement_onboarding.test.sql` | Learner không sửa `placement_item`, không đọc `placement_attempt` người khác |
| Không lộ `answerIndex`/`text` trước khi nộp | unit | `src/features/placement/data.test.ts`, `src/app/api/placement/routes.test.ts` | `/api/placement/start` không chứa `answerIndex` hay `text` |
| Chống gửi lặp/nhảy cóc band & sau khi dừng sớm | unit | `src/app/api/placement/routes.test.ts` | Trả 400 khi gửi sai thứ tự hoặc khi `stopped_early = true` |
| Bỏ qua bước nói / lỗi micro | unit | `src/app/api/placement/routes.test.ts` | `complete` với `skipSpeaking: true` vẫn chốt `profile` |
| Bài bị `archived` không xuất hiện ở bài xếp trình độ | unit | `src/features/placement/data.test.ts` | Lọc `status = 'published'` |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs
```

Ngoài sandbox (điều phối viên):
```bash
npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db && node scripts/agents/verify.mjs build
```

## 10. Không được làm

- Không trả `answer_index` hoặc `segment.text` trong `/api/placement/start`.
- Không nhận điểm `listenLevel` hay `score` từ client khi đã có bài kiểm tra nghe.
- Không thêm hex/px rời trong component; chỉ dùng token trong `src/app/globals.css`.
- Không sửa hoặc commit `.agents/plugins/noidi/scripts/safety-guard.*` hay `.claude/settings.json`.
- Không commit/push trong quá trình implement.

## 11. Câu hỏi còn mở

(Không có)
