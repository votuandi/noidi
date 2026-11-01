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
- E2E: Playwright trong `tests/e2e/`, đặt tên theo story: `e03-us04-player.spec.ts`.
- Mỗi AC có ít nhất một kiểm thử tự động, trừ khi `cooking.md` ghi lý do chỉ kiểm tay.

## Git

- Nhánh: `story/<id>-<slug>` (tạo bởi `node scripts/agents/story.mjs resolve`), ví dụ `story/e01-us02-tao-audio-va-timestamp-tung-tu`.
- Commit: Conventional Commits có ID — `feat(E01-US02): ...`, `fix(...)`, `test(...)`, `docs(...)`, `chore(...)`.
- Không push thẳng `main`, không `--force` (được `--force-with-lease` trên nhánh story của mình sau rebase).
- PR: tiêu đề `[E01-US02] <tiêu đề story>`, body theo `docs/agents/templates/pr-body.md`. Bạn là người merge.

## Hồ sơ story

- `docs/work/<ID>/plan.md`, `cooking.md`, `implement-report.md`, `review.md`, `pr-body.md` — commit cùng PR.
- `docs/work/<ID>/screens/` — ảnh chụp kiểm tra UI, không commit.

## Lệnh

| Việc | Lệnh |
| --- | --- |
| Chạy dev | `npm run dev` |
| Lint | `npm run lint` |
| Kiểm tra kiểu | `npx tsc --noEmit` |
| Test | `npm test --if-present` |
| Build | `npm run build` |
| Tra story | `node scripts/agents/story.mjs resolve <ID>` |
| Story tiếp theo (ưu tiên story đang dở) | `node scripts/agents/story.mjs next` |
