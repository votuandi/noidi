
## Báo cáo thực hiện · 2026-12-20

### Các bước đã xong
- **Bước 1 — Migration DB, pgTAP và `db:types`**: Tạo `db/migrations/20261220120000_commute_listening.sql`, `db/tests/21_commute_listening.test.sql` (13 assertions pgTAP), sinh lại `src/lib/db/types.ts`.
- **Bước 2 — API `POST /api/commute/activity`**: Tạo `src/app/api/commute/activity/route.ts` và `src/app/api/commute/activity/route.test.ts` (7 tests: kiểm Origin/403, 401, 413, 400, cộng dồn giây thành phút, trần 14.400s/ngày, ẩn lỗi DB 500).
- **Bước 3 — Module thuần `playlist.ts`, `engine.ts`, `media-session.ts`**: Tạo 3 module + 3 bộ unit test (14 tests) cho thứ tự danh sách phát, lặp câu 2 lần + khoảng lặng giữa câu, và tích hợp Media Session API chịu lỗi.
- **Bước 4 — DAL, copy, `CommutePlayer` và trang `/commute`**: Tạo `src/content/commute.ts`, `src/features/commute/data.ts` (mọi truy vấn bài học lọc tường minh `l.status = 'published'`), `src/features/commute/components/commute-player.tsx` (1 thẻ `<audio playsInline preload="auto">` không unmount khi đổi bài, tôn trọng `useReducedMotion`, vùng chạm ≥ 44px, không hex/px rời), `commute-player.test.tsx` (3 tests), và `src/app/(app)/commute/page.tsx`.
- **Bước 5 — Nút lối vào và Admin Dashboard**: Thêm nút **Nghe khi di chuyển** ở `src/app/(app)/library/page.tsx` và `src/features/listening/components/lesson-flow.tsx`; thêm `getAdminCommuteStats()` (`src/features/admin/data.ts`), copy (`src/content/admin.ts`) và ô **Phút nghe khi di chuyển / tổng phút (7 ngày)** tại `src/app/admin/dashboard/page.tsx`.

### Lệnh xác minh
- `npm run db:reset && npm run db:types && npm run db:test` — ĐẠT (21/21 file pgTAP, trong đó `21_commute_listening.test.sql` đạt 13/13).
- `npx vitest run src/app/api/commute/activity/route.test.ts` — ĐẠT (7/7 tests).
- `npx vitest run src/features/commute/` — ĐẠT (4 files, 17/17 tests).
- `node scripts/agents/verify.mjs lint types test` — ĐẠT (`lint`, `types`, `test`).

### Chặn
- Không có.

### Ghi chú cho reviewer
- **Ruling (`CommutePlayer` preferences)**: Dùng `useSyncExternalStore` đọc/đồng bộ `localStorage` (`noidi:commute:v1`) thay vì `setState` trong `useEffect` để tuân thủ rule `react-hooks/set-state-in-effect` của React 19 và tránh hydration mismatch.
- **Ruling (`lesson-flow.tsx`)**: Đặt liên kết **Nghe khi di chuyển** ở cả nhánh `view === "shadowing"` và nhánh `summary` (khi `mode === "learner"`) để người học luôn thấy lối vào ở cuối bài học.
- **Ruling (Vitest relative imports)**: Dùng relative imports trong các module chạy dưới Vitest (`src/app/api/commute/activity/route.ts`, `src/content/commute.ts`, `src/features/commute/components/commute-player.tsx`) nhất quán với convention dự án.
