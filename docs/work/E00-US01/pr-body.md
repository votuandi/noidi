## E00-US01 · Khởi tạo dự án và triển khai tự động

Story: [E00-US01](https://github.com/votuandi/noidi/blob/story/e00-us01-khoi-tao-du-an-va-trien-khai-tu-dong/docs/plan/stories/E00-US01.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e00-us01-khoi-tao-du-an-va-trien-khai-tu-dong/docs/work/E00-US01/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e00-us01-khoi-tao-du-an-va-trien-khai-tu-dong/docs/work/E00-US01/cooking.md) · [Implement report](https://github.com/votuandi/noidi/blob/story/e00-us01-khoi-tao-du-an-va-trien-khai-tu-dong/docs/work/E00-US01/implement-report.md)

### Tóm tắt

Repo giờ có npm workspaces và chạy Node 24. Thêm `packages/lesson-schema`: `lesson.schema.json` là nguồn chuẩn, kiểu TS sinh tự động, có `validateLesson()` dùng Ajv và fixture đúng/sai. Thêm `pipeline/`: dự án uv, Python 3.12, lệnh `noidi validate`. CI GitHub Actions có 2 job (`web`, `pipeline`), cùng lệnh `npm run check` để chạy toàn bộ kiểm tra ở local. Triển khai dùng Vercel Git integration, không có token trong repo.

### Tiêu chí chấp nhận

- [x] AC 1: app vẫn ở gốc; có `packages/lesson-schema/` và `pipeline/`; README có `npm run check`. Bằng chứng: Vitest 15 test, pytest 16 test, `npm run check` đạt trên Windows.
- [ ] AC 2: CI báo lỗi trên PR khi lint, kiểu, unit test hoặc schema lỗi. Cần xác nhận CI xanh trên PR này, sau đó mở một PR nháp làm hỏng từng kiểm tra để xác nhận CI đỏ.
- [ ] AC 3: mỗi PR có link preview; không có khóa trong repo. Quét secret: không có kết quả. Link preview có sau khi kết nối project Vercel.
- [ ] AC 4: `main` tự triển khai production; rollback bằng Instant Rollback. Kiểm tra sau khi merge.

### Cách kiểm thử

```bash
nvm use 24
npm install
uv --directory pipeline sync
npm run check          # lint, typecheck, test, schema, pytest
uv --directory pipeline run noidi validate ../packages/lesson-schema/fixtures/valid/standup-delay-b1.json
```

### Giao diện

Không đổi UI. Preview vẫn là landing page hiện tại.

### Thay đổi dữ liệu / môi trường

- Migration: không.
- Biến môi trường mới: không. Có thêm `.env.example` làm chỗ ghi biến sau này.
- Yêu cầu máy dev: Node 24 (`.nvmrc`), [uv](https://docs.astral.sh/uv/).

### Rủi ro và việc còn lại

- Repo gói free không có branch protection, nên "không merge khi CI đỏ" là quy tắc làm việc, không có gì chặn tự động.
- Gói Vercel Hobby chỉ dành cho dự án phi thương mại; cần xem lại trước khi thu phí.
- `verify.mjs` chạy pytest với `-p no:cacheprovider` và `--basetemp` riêng, vì sandbox Codex và user thật xung đột quyền trên thư mục tạm.

### Trước khi merge

- [ ] CI xanh (`web`, `pipeline`) — không merge khi CI đỏ
- [ ] Đã xem link preview Vercel

### Review

Chưa review.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
