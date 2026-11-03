## E00-US01 · Khởi tạo dự án và triển khai tự động

Story: [E00-US01](https://github.com/votuandi/noidi/blob/story/e00-us01-khoi-tao-du-an-va-trien-khai-tu-dong/docs/plan/stories/E00-US01.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e00-us01-khoi-tao-du-an-va-trien-khai-tu-dong/docs/work/E00-US01/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e00-us01-khoi-tao-du-an-va-trien-khai-tu-dong/docs/work/E00-US01/cooking.md) · [Implement report](https://github.com/votuandi/noidi/blob/story/e00-us01-khoi-tao-du-an-va-trien-khai-tu-dong/docs/work/E00-US01/implement-report.md)

### Tóm tắt

Repo giờ có npm workspaces và chạy Node 24. Thêm `packages/lesson-schema`: `lesson.schema.json` là nguồn chuẩn, kiểu TS sinh tự động, có `validateLesson()` dùng Ajv và fixture đúng/sai. Thêm `pipeline/`: dự án uv, Python 3.12, lệnh `noidi validate`. CI GitHub Actions có 2 job: `web` (lint, kiểu, unit test, schema, build) và `pipeline` (pytest), cùng lệnh `npm run check` để chạy toàn bộ kiểm tra ở local. Giai đoạn này chỉ chạy local: phần triển khai Vercel tách sang epic mới **E08** (E08-US01 staging ở S3, E08-US02 production ở S6).

### Tiêu chí chấp nhận

- [x] AC 1: app vẫn ở gốc; có `packages/lesson-schema/` và `pipeline/`; README có `npm run check`. Bằng chứng: Vitest 15 test, pytest 16 test, `npm run check` đạt trên Windows.
- [x] AC 2: CI báo lỗi trên PR khi lint, kiểu, unit test hoặc schema lỗi. PR này xanh. PR nháp #3 (đã đóng) làm hỏng lần lượt lint, kiểu, test, schema, build, pytest: cả 6 ca đều đỏ đúng bước.
- [x] AC 3: không có khóa bí mật trong repo (quét `git grep`; chỉ track `.env.example`).
- ~~Link preview mỗi PR~~ → E08-US01 · ~~Production tự triển khai, rollback~~ → E08-US02.

### Cách kiểm thử

```bash
nvm use 24
npm install
uv --directory pipeline sync
npm run check          # lint, typecheck, test, schema, pytest
uv --directory pipeline run noidi validate ../packages/lesson-schema/fixtures/valid/standup-delay-b1.json
```

### Giao diện

Không đổi UI.

### Thay đổi dữ liệu / môi trường

- Migration: không.
- Biến môi trường mới: không. Có thêm `.env.example` làm chỗ ghi biến sau này.
- Yêu cầu máy dev: Node 24 (`.nvmrc`), [uv](https://docs.astral.sh/uv/).

### Rủi ro và việc còn lại

- Repo gói free không có branch protection, nên "không merge khi CI đỏ" là quy tắc làm việc, không có gì chặn tự động.
- Chưa có bản triển khai nào; thử trên điện thoại thật cần đợi E08-US01 (S3).
- `verify.mjs` chạy pytest với `-p no:cacheprovider` và `--basetemp` riêng, vì sandbox Codex và user thật xung đột quyền trên thư mục tạm.

### Trước khi merge

- [ ] CI xanh (`web`, `pipeline`) — không merge khi CI đỏ

### Review

`story-reviewer` vòng 1: **approved**, không có blocker hay major. Đã sửa cả 2 minor (CI thêm build; bằng chứng CI đỏ ở #3). Chi tiết: [review.md](https://github.com/votuandi/noidi/blob/story/e00-us01-khoi-tao-du-an-va-trien-khai-tu-dong/docs/work/E00-US01/review.md).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
