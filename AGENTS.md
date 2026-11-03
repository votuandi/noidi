<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# NóiĐi — hướng dẫn cho agent

Ứng dụng web luyện nghe + shadowing tiếng Anh cho người Việt đi làm. Giao diện tiếng Việt.

## Đọc gì trước

| Cần | File |
| --- | --- |
| Kiến trúc, cấu trúc thư mục | `docs/context/architecture.md` |
| Quy ước code, git, lệnh | `docs/context/conventions.md` |
| Màu, chữ, khoảng cách, component | `docs/context/design-system.md` |
| Một user story | `node scripts/agents/story.mjs resolve <ID>` → đọc file `docs/plan/stories/<ID>.md` |
| Kế hoạch tổng | `docs/plan/README.md` (chỉ đọc đoạn cần, dùng `rg -n`) |

## Làm một story

Dùng playbook `run-story` (`docs/agents/README.md`): Claude Code `/run-story <ID>`, Codex `$run-story <ID>`; không nhớ story nào thì dùng `next` thay cho ID. Hồ sơ của từng story nằm ở `docs/work/<ID>/`.

## Lệnh

- `npm run dev` · `npm run check` (lint, kiểu, test, schema, pytest) · `npm run build`
- Trong sandbox Codex (`npm`/`npx` báo EPERM): `node scripts/agents/verify.mjs [lint types test schema pipeline build]`

## Quy tắc bắt buộc

- Màu, khoảng cách, cỡ chữ dùng token trong `src/app/globals.css`; không hex/px rời trong component.
- Server component mặc định; `"use client"` chỉ khi cần.
- Không commit `.env*` hay khóa; biến mới ghi vào `.env.example`.
- Không push thẳng `main`, không `--force`, không tự merge PR. Ngoại lệ: `--force-with-lease` lên nhánh `story/*` của mình sau khi rebase.
- Không thêm thư viện ngoài những gì `cooking.md` của story ghi.
