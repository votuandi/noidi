## E00-US03 · Cơ sở dữ liệu, lưu trữ và phân quyền

Story: [E00-US03](https://github.com/votuandi/noidi/blob/story/e00-us03-co-so-du-lieu-luu-tru-va-phan-quyen/docs/plan/stories/E00-US03.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e00-us03-co-so-du-lieu-luu-tru-va-phan-quyen/docs/work/E00-US03/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e00-us03-co-so-du-lieu-luu-tru-va-phan-quyen/docs/work/E00-US03/cooking.md)

### Tóm tắt

Thêm Supabase chạy local qua Docker: 12 bảng trong mô hình dữ liệu (migration SQL, mỗi bảng có RLS), bucket `lessons` công khai và `recordings` riêng tư theo thư mục `<user_id>/`. `npm run db:reset` dựng lại DB từ đầu và nạp 2 bài mẫu có audio TTS thật, transcript, bài test. Kiểu DB sinh tự động nằm trong `src/lib/supabase/database.types.ts`; job CI mới `db` chạy test RLS bằng pgTAP và báo lỗi khi kiểu lệch với migration.

Kèm thêm: `npm run dev`/`start` chạy cổng 8050 (commit `chore` đầu nhánh).

### Tiêu chí chấp nhận

- [x] Mọi bảng trong Mô hình dữ liệu có migration và chính sách RLS. Bằng chứng: `supabase/migrations/*`; pgTAP `00_schema` (12 bảng, RLS bật, mỗi bảng có policy), `01_lessons` (anon/authenticated chỉ đọc bài published, không ai ghi trừ service role), `02_user_data` (A không đọc/thêm/sửa/xóa dữ liệu B ở 8 bảng; anon không đọc; báo chấm sai chỉ cho lượt chấm của mình).
- [x] Bucket `lessons` đọc công khai; `recordings` riêng tư, đường dẫn `user_id/`, chỉ qua URL ký tối đa 1 giờ. Bằng chứng: pgTAP `00_schema`, `03_storage` (A không thêm/đọc/xóa object của B, không ghi ngoài thư mục mình); `src/lib/supabase/recordings.ts` kẹp thời hạn ≤ 3600 s và từ chối đường dẫn của người khác (`recordings.test.ts`); `seed-storage.mjs` kiểm URL public của audio trả 200 `audio/mp4`.
- [x] Lệnh seed tạo 2 bài mẫu đầy đủ (audio, transcript, bài test). Bằng chứng: `supabase/seed/lessons/{standup-delay-b1,repeat-on-call-b1}/v1/` hợp lệ theo schema; `seed-sql.mjs --check` trong `npm run check`; pgTAP `04_seed`.
- [x] Kiểu TypeScript sinh từ DB nằm trong repo và CI báo lỗi nếu lệch. Bằng chứng: `db-types.mjs --check` trong job `db`; đã thử tay: thêm cột tạm → thoát 1 với thông báo lệch.

### Cách kiểm thử

```bash
npm install
npm run check          # lint, kiểu, test, schema, seed, pytest
npm run db:start       # cần Docker Desktop; lần đầu tải image vài phút
npm run db:reset       # migration + seed 2 bài + tải audio lên bucket lessons
npm run db:check       # 98 assert pgTAP + kiểu DB khớp migration
# Mở Studio http://127.0.0.1:54323 → bảng lesson có 2 bài; Storage → lessons/<slug>/v1/audio.m4a nghe được
```

### Giao diện

Không có.

### Thay đổi dữ liệu / môi trường

- Migration: có — `20261103120000_core_schema.sql`, `20261103120100_rls_and_storage.sql` (chỉ chạy local; staging/production thuộc E08).
- Biến môi trường mới: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` (đã thêm vào `.env.example`).
- Gói mới: `supabase` 2.121.0 (dev, CLI), `@supabase/supabase-js` 2.118.0.

### Rủi ro và việc còn lại

- Job CI `db` chạy lần đầu trên PR này (khởi động Supabase trên runner mất ~2–4 phút).
- Audio seed là giọng TTS Windows (en-US); tạo lại bằng `node supabase/seed/tts/build-audio.mjs <slug>` (chỉ Windows, cần ffmpeg).
- CLI tải `objects_path` với MIME sai nên media seed được tải bằng script riêng (`npm run db:seed:storage`, đã gộp trong `db:reset`).
- Để story sau: tạo `profile` khi đăng nhập và client SSR (E00-US02); cột admin, thời hạn giữ bản ghi (E01-US05, E07-US04); áp migration lên staging (E08-US01).

### Trước khi merge

- [x] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

**approved** sau 2 vòng (subagent `story-reviewer`, ngữ cảnh sạch). Vòng 1: 1 major — người dùng tự ký URL `recordings` với hạn tùy ý; đã sửa theo phương án được duyệt: chỉ giữ policy insert, URL ký ≤ 1 giờ và xóa bản ghi làm ở server bằng khóa secret. Các minor/nit đã sửa (IPA giọng Mỹ, test nhánh WITH CHECK, siết `audio_path`, lỗi CLI rõ hơn). Còn lại để story sau: chuyển phần ghi điểm sang server (E04/E05). Chi tiết: `docs/work/E00-US03/review.md`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
