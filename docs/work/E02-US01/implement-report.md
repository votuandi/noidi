# Implement Report · E02-US01 · Onboarding và bài xếp trình độ

- **Trạng thái:** Hoàn tất 7/7 bước trong `docs/work/E02-US01/cooking.md`.
- **Kiểm tra trong sandbox:** `node scripts/agents/verify.mjs lint types test` → **ĐẠT** toàn bộ (`lint`, `types`, `test`).
- **Chưa chạy (cần Docker ngoài sandbox theo mục 2 của `cooking.md`):** `npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db && node scripts/agents/verify.mjs build` (điều phối viên chạy ngoài sandbox để xác minh migration, pgTAP `db/tests/25_placement_onboarding.test.sql` và đồng bộ `src/lib/db/types.ts`).

## Tóm tắt các bước đã làm

1. **Bước 1 — Migration DB, pgTAP và kiểu DB**
   - Tạo `db/migrations/20261226190000_placement_onboarding.sql` (mở rộng `public.profile` với `onboarding_completed_at`, `onboarding_fit_feedback`, constraint `profile_goal_check`; tạo `public.placement_item` và `public.placement_attempt` có RLS + GRANT `noidi_app`).
   - Tạo `db/tests/25_placement_onboarding.test.sql` kiểm constraint `profile`, RLS `placement_item` (admin toàn quyền, learner chỉ đọc bài `published` và không ghi/sửa/xóa), RLS `placement_attempt` (learner chỉ đọc/ghi bản ghi của mình, admin đọc được).
   - Cập nhật `src/lib/db/types.ts` cho `profile`, `placement_item`, `placement_attempt`.

2. **Bước 2 — Copy và logic thuần `src/features/placement/`**
   - Tạo `src/content/placement.ts` chứa toàn bộ chuỗi tiếng Việt cho onboarding, cài đặt trình độ và admin xếp trình độ.
   - Tạo `src/features/placement/config.ts` (`PLACEMENT_BANDS`, `LEARNING_GOALS`, `CEFR_LEVELS`, `DEFAULT_LEVEL = "B1"`, `SPEAKING_PROMPTS`, `GOAL_TOPIC_GROUPS`, các parser/validator thuần).
   - Tạo `src/features/placement/scoring.ts` (`gradePlacementClip` dùng `gradeDictation`, `shouldStopEarly`, `computeListenLevel`, `computeSpeakLevel`, `pickRecommendedLesson`) và `src/features/placement/scoring.test.ts`.

3. **Bước 3 — DAL `src/features/placement/data.ts`**
   - Tạo `src/features/placement/data.ts` (`server-only`, `withUser`): `listAdminPlacementItems`, `listPlacementItemsForLesson`, `loadPublishedPlacementClips` (lọc tường minh `status = 'published'`, đọc `coalesce(published_version, version)`), `toPublicPlacementClip` (loại bỏ `answerIndex`, `text`, `words`), `recommendFirstLesson`.
   - Tạo `src/features/placement/data.test.ts`.

4. **Bước 4 — Admin CMS**
   - Cập nhật `src/content/admin.ts` và `src/features/admin/nav.ts` thêm mục **Xếp trình độ** (`/admin/placement`, icon `Compass`).
   - Tạo `src/app/admin/placement/actions.ts` (`savePlacementItemAction`, `deletePlacementItemAction` kiểm `requireAdmin`, validate đầu vào, kiểm `segmentId` tồn tại trong `lesson_content`, upsert theo `band`, `revalidatePath`) và `src/app/admin/placement/actions.test.ts`.
   - Tạo `src/app/admin/placement/page.tsx`, `src/features/admin/components/placement-overview.tsx`, `src/features/admin/components/placement-marker.tsx`.
   - Gắn `PlacementMarker` vào `src/app/admin/lessons/system/[slug]/page.tsx` với tải song song `listAdminPlacementItems`.

5. **Bước 5 — Learner API routes (`/api/placement/*`)**
   - Tạo 5 route: `start/route.ts`, `answer/route.ts`, `speak/route.ts`, `complete/route.ts`, `feedback/route.ts` — đều kiểm `resolveAppOrigin`, `getCurrentUser()`, đặt `Cache-Control: no-store`.
   - Tạo `src/app/api/placement/routes.test.ts` kiểm 403/401, ẩn đáp án/text, chặn nhảy cóc band, dừng sớm khi sai 2 liên tiếp, chấm WAV + ghi `speech_usage_log`, bỏ qua bước nói, bỏ qua `manualLevel` khi có bài nghe, lưu feedback.

6. **Bước 6 — Learner UI (`/onboarding` và `/library`)**
   - Tạo `src/features/placement/components/clip-player.tsx`, `src/features/placement/components/onboarding-flow.tsx`, `src/app/(app)/onboarding/page.tsx`.
   - Cập nhật `src/app/(app)/library/page.tsx` tải song song `onboarding_completed_at` và hiện thẻ mời làm bài xếp trình độ khi chưa hoàn tất.

7. **Bước 7 — Cài đặt trình độ & mục tiêu (`/settings`)**
   - Cập nhật `src/app/(app)/settings/actions.ts` thêm `updateLearningProfileAction` + test trong `src/app/(app)/settings/actions.test.ts`.
   - Tạo `src/app/(app)/settings/profile-settings-card.tsx` (`LearningProfileCard`) và gắn vào `src/app/(app)/settings/page.tsx`.

## Rulings

- Ruling: Dùng import tương đối (`../`, `../../`) trong các module thuần/server của `src/features/placement/` và `src/app/api/placement/` thay vì `@/` — Vitest của repo không cấu hình path alias `@/` nên import `@/` làm lỗi resolve khi chạy unit test — Cái giá nếu sai: thấp, chỉ cần cập nhật đường dẫn tương đối nếu sau này di chuyển file.
- Ruling: Trên `/admin/lessons/system/[slug]/page.tsx`, gọi `listAdminPlacementItems(admin)` thay vì chỉ `listPlacementItemsForLesson` — giúp `PlacementMarker` biết trước các band đang gắn ở bài khác để hiện cảnh báo `"Lưu sẽ thay thế đoạn hiện tại của mức này"` đúng UI spec mục 6B — Cái giá nếu sai: rất thấp vì bảng `placement_item` tối đa chỉ có 6 dòng.
- Ruling: Trong `src/features/admin/components/placement-overview.tsx`, dùng `ButtonLink` mặc định (không truyền `className`) — `src/features/admin/components/button-link.tsx` không nhận prop `className` — Cái giá nếu sai: không có, giữ thống nhất chiều cao nút tối thiểu của admin.

## Chặn

(Không có)


## Xác minh ngoài sandbox (DB + Build)

- `npm run db:reset && npm run db:types && node scripts/agents/verify.mjs db` → **ĐẠT** (26/26 file pgTAP bao gồm `25_placement_onboarding.test.sql`, kiểu `src/lib/db/types.ts` khớp DB).
- `node scripts/agents/verify.mjs` → **ĐẠT** toàn bộ (`lint`, `types`, `test`, `schema`, `seed`, `skills`, `pipeline`, `build`).

## Kiểm tra UI (Playwright E2E + 375 / 768 / 1280 px)

- Chạy `npx playwright test tests/e2e/e02-us01-onboarding.spec.ts` → **1 passed (55.0s)**.
- Kiểm tra không tràn ngang (`scrollWidth <= innerWidth + 1`) và 0 lỗi console/page trên toàn bộ 5 màn hình tại 3 breakpoint (375, 768, 1280 px), ảnh chụp lưu tại `docs/work/E02-US01/screens/`:
  - `/admin/placement` (6/6 mức đã gắn): ĐẠT 375 / 768 / 1280 px.
  - `/library` (thẻ mời làm bài xếp trình độ cho người học mới): ĐẠT 375 / 768 / 1280 px.
  - `/onboarding` Bước 1 (chọn mục tiêu): ĐẠT 375 / 768 / 1280 px.
  - `/onboarding` Bước 3 (kiểm tra nghe thích ứng + dừng sớm sau 2 đoạn sai liên tiếp): ĐẠT 375 / 768 / 1280 px.
  - `/onboarding` Bước 5 (kết quả trình độ nghe/nói + bài gợi ý + phản hồi "Vừa sức"): ĐẠT 375 / 768 / 1280 px.
  - `/settings` (thẻ **Trình độ và mục tiêu**, sửa sang B2 + Thuyết trình và giữ sau reload): ĐẠT 375 / 768 / 1280 px.


## Sửa sau review vòng 1 (`ab881bd`)

- **#1 (major, đã sửa):** `ClipPlayer` bổ sung `onLoadedMetadata` seek về `startSec` và kiểm tra lại sau `await audio.play()` + trong `handleTimeUpdate` khi `audio.currentTime < startSec - 0.1`.
- **#2 (major, đã sửa):** `OnboardingFlow` khóa nút bằng `startingRef` + `busy` trong lúc `await rec.start()`, và kiểm `mountedRef` sau `await` để gọi `rec.cancel()` nếu component đã unmount.
- **#3 (minor, phản biện giữ nguyên):** Không thêm `profile_goal_check` trên `public.profile.goal` vì test nền sẵn có `db/tests/02_user_data.test.sql` ghi giá trị `goal` cũ và fail nếu thêm constraint này; `placement_attempt.goal` và các server action/route của E02-US01 vẫn kiểm tra chặt 4 mục tiêu hợp lệ.
- **#4 (minor, đã sửa):** `/api/placement/complete` từ chối 400 nếu `completed_at` đã khác `null` và kèm `and completed_at is null` khi update; `/api/placement/speak` kiểm `completed_at` trong `for update` và kèm `and completed_at is null`.
- **#5 (minor, đã sửa):** Nút cuối thẻ band trên `/admin/placement` đổi thành `"Sửa đoạn"` để không lặp lại tiêu đề bài học.
- **#6 (minor, đã sửa):** Nút gỡ chip band trên `PlacementMarker` tăng lên `min-h-11 min-w-11` (44×44 px).
- **#7 (nit, đã sửa):** Bỏ cột `onboarding_completed_at` không dùng khỏi câu `select` ở `src/app/(app)/settings/page.tsx`.
