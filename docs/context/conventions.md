# Quy ước code và làm việc

## Code

- TypeScript strict; không dùng `any` (dùng `unknown` rồi thu hẹp).
- Component React: hàm có tên, export có tên (`export function LessonCard`), file `kebab-case.tsx` — theo đúng kiểu `src/components/*` hiện có.
- Server component mặc định; `"use client"` chỉ cho component cần state, effect, API trình duyệt (audio, micro).
- Styling: Tailwind v4 với token trong `src/app/globals.css`; không viết hex hay px rời trong component — thiếu token thì thêm vào `@theme` trước.
- Nội dung chữ giao diện tiếng Việt; chuỗi dùng nhiều nơi để trong `src/content/`.
- Icon: `lucide-react`. Chuyển động: `motion/react`, luôn tôn trọng `useReducedMotion`.
- Alias import `@/` trỏ tới `src/`.
- Thời gian audio luôn là số nguyên mili giây, tên biến có hậu tố `Ms` (`startMs`, `durationMs`).
- Không thêm thư viện mới nếu `cooking.md` không ghi.

## Kiểm thử

- Unit: Vitest, file `*.test.ts` cạnh file nguồn (thiết lập ở E00-US01).
- Python (pipeline): pytest trong `pipeline/tests/`.
- DB: migration SQL `db/migrations/<YYYYMMDDHHMMSS>_<tên>.sql` (không sửa migration đã merge); truy vấn bằng SQL tham số hóa (`$1`), không nối chuỗi. Dữ liệu người dùng/admin đọc ghi qua `withUser(user, fn)`; `system(fn)` chỉ cho auth, script, việc hệ thống. Sau migration chạy `npm run db:types`.
- RLS: pgTAP trong `db/tests/NN_<tên>.test.sql` (`set local role noidi_app; set local app.user_id = '<uuid>';`); mỗi bảng mới có test "A không đọc/sửa/xóa được dữ liệu B". Chạy: `npm run db:test` (cần `npm run db:start`); đủ bộ DB: `npm run db:check`.
- Thêm migration → `npm run db:reset` rồi `npm run db:types`, commit cả `database.types.ts`.
- E2E: Playwright trong `tests/e2e/`, đặt tên theo story: `e03-us04-player.spec.ts`.
- Mỗi AC có ít nhất một kiểm thử tự động, trừ khi `cooking.md` ghi lý do chỉ kiểm tay.
- Sửa `lesson.schema.json` → chạy `npm run schema:generate` và commit cả file kiểu sinh ra; thêm fixture đúng/sai trong `packages/lesson-schema/fixtures/`.

## Git

- Nhánh: `story/<id>-<slug>` (tạo bởi `node scripts/agents/story.mjs resolve`), ví dụ `story/e01-us02-tao-audio-va-timestamp-tung-tu`.
- Commit: Conventional Commits có ID — `feat(E01-US02): ...`, `fix(...)`, `test(...)`, `docs(...)`, `chore(...)`.
- Không push thẳng `main`, không `--force` (được `--force-with-lease` trên nhánh story của mình sau rebase).
- PR: tiêu đề `[E01-US02] <tiêu đề story>`, body theo `docs/agents/templates/pr-body.md`. Bạn là người merge.
- CI (`.github/workflows/ci.yml`) phải xanh trước khi merge. Repo không có branch protection, nên không merge khi CI đỏ là quy tắc bắt buộc.

## Hồ sơ story

- `docs/work/<ID>/plan.md`, `cooking.md`, `implement-report.md`, `review.md`, `pr-body.md` — commit cùng PR.
- `docs/work/<ID>/screens/` — ảnh chụp kiểm tra UI, không commit.

## Lệnh

| Việc | Lệnh |
| --- | --- |
| Chạy dev | `npm run dev` |
| Lint | `npm run lint` |
| Kiểm tra kiểu | `npm run typecheck` |
| Test | `npm test` |
| Build | `npm run build` |
| Kiểm tra toàn bộ (lint, kiểu, test, schema, seed, pytest) | `npm run check` |
| Schema bài học | `npm run schema:check` · `npm run schema:generate` |
| Pytest | `npm run pipeline:test` |
| DB local | `npm run db:start` · `npm run db:reset` · `npm run db:types` · `npm run db:check` |
| Tra story | `node scripts/agents/story.mjs resolve <ID>` |
| Story tiếp theo (ưu tiên story đang dở) | `node scripts/agents/story.mjs next` |
