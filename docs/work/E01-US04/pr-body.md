## E01-US04 · Sinh bài test và đưa bài lên (tab Bài test)

Story: [E01-US04](https://github.com/votuandi/noidi/blob/story/e01-us04-sinh-bai-test-va-dua-bai-len-tab-bai/docs/plan/stories/E01-US04.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e01-us04-sinh-bai-test-va-dua-bai-len-tab-bai/docs/work/E01-US04/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e01-us04-sinh-bai-test-va-dua-bai-len-tab-bai/docs/work/E01-US04/cooking.md)

### Tóm tắt

Khép kín pipeline: LLM sinh bài test 4 phần + gợi ý 5–8 câu shadowing (`tests.json`), luật tự động chấm từng câu, admin sửa trong tab **Bài test**; tab **Đưa lên** đóng gói `lesson.json`, kiểm schema rồi ghi media vào kho `lessons/<slug>/v<N>/` và DB ở trạng thái nháp (`system()` sau `requireAdmin`). DB thêm `lesson.published_version` + `lesson_content.media`: đưa lại bài đang xuất bản tạo phiên bản chờ duyệt, người học vẫn dùng bản đã xuất bản (payload và audio) cho tới khi admin xuất bản lại.

### Tiêu chí chấp nhận

- [x] Sinh đủ 4 loại theo bảng thiết kế — `test_lesson_tests_workflow.py`, e2e `e01-us04-tests-publish`
- [x] Chỗ trống ưu tiên âm cuối, từ yếu, nối âm, số, tên riêng; có đáp án chấp nhận — luật `gap-kind`/`gap-answer` trong `test_lesson_tests_rules.py`
- [x] Trắc nghiệm có id câu bằng chứng; nhiễu không trùng nghĩa — `mcq-evidence`, `mcq-options` (Jaccard token ≥ 0.8)
- [x] Luật mục 5; còn lỗi thì không đóng gói — `test_lesson_package.py`, nút Đưa lên khóa
- [x] Gợi ý 5–8 câu shadowing — luật `shadow-count`, bật/tắt trong e2e
- [x] Gói đạt JSON Schema; đưa lại cùng slug tạo phiên bản mới, không ghi đè; CLI `lesson tests`, `lesson publish --draft` — pgTAP `11_lesson_ingest` (28 ca), `publish.db.test.ts`, e2e v1 → xuất bản → v2 (`published_version` giữ 1)
- [ ] Kỳ vọng "≥ 8/10 bài đạt luật lần đầu": **chưa đo** — mỗi lần sinh ghi `firstPass` vào `runs.jsonl`, `lesson tests-report` in tỷ lệ; đo khi đủ 10 bài (quyết định trong plan)

### Cách kiểm thử

```bash
npm run db:start && npm run db:reset
NOIDI_ADMIN_PIPELINE=1 npm run dev
# Bài đã duyệt chú thích → /admin/lessons/<slug>/tests → Sinh bài test → sửa → Lưu
# /admin/lessons/<slug>/publish → Đưa lên bản nháp → Mở trên hệ thống → checklist → Xuất bản
# CLI: npm run lesson -- tests <slug> · package <slug> --json · publish <slug> --draft · tests-report
```

Đã chạy: `node scripts/agents/verify.mjs` (lint, types, test, schema, seed, skills, pipeline, build) đạt; `npm run db:check` + `NOIDI_DB_TESTS=1` đạt; e2e trên prod build sau `db:reset`: 20/21 đạt — lỗi còn lại `e02-us02-library` "giới thiệu bài, nghe thử…" có sẵn trước story (test chờ nút "Bắt đầu" bị khóa, nay là link từ E03), không liên quan.

### Giao diện

Tab Bài test và Đưa lên kiểm ở 375/768/1280 px: không tràn ngang, không lỗi console, mọi input có nhãn, trạng thái có icon + chữ. Đã sửa radio "Đáp án đúng" lên vùng chạm 44 px. Chưa kiểm bằng mắt: trạng thái stale/invalid, dialog sinh lại, thông báo lỗi khi đưa lên (có test logic).

### Thay đổi dữ liệu / môi trường

- Migration: `20261112120000_lesson_published_version.sql` — cột `lesson.published_version`, `lesson_content.media` (null = hành vi cũ), hàm `ingest_lesson_draft` (security definer, **không** grant `noidi_app`), `publish_lesson` cho phép xuất bản phiên bản mới của bài đang xuất bản và chép metadata từ payload, `save_lesson_content` chép media theo phiên bản.
- Biến môi trường mới: không.

### Rủi ro và việc còn lại

- Tab Đưa lên suy ra dòng "Bài test đạt mọi luật" bằng cách khớp chữ trong thông điệp lỗi của `package` — đổi thông điệp sẽ làm sai dòng này.
- `publish.db.test.ts` gọi thẳng hàm SQL; lớp TS `uploadLessonDraft` chỉ có test mock.
- Phần lớn bước 6–10 do subagent Claude làm (Codex hết hạn mức giữa chừng); migration do điều phối viên viết.

### Trước khi merge

- [x] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

**approved** sau 2 vòng ([review.md](https://github.com/votuandi/noidi/blob/story/e01-us04-sinh-bai-test-va-dua-bai-len-tab-bai/docs/work/E01-US04/review.md)). Vòng 1: 1 major (luật tên riêng so với id người nói) + 2 minor đã sửa; hoãn 2 minor (stale theo chú thích; RLS `lesson_content` cho đọc bản chờ → backlog). Vòng 2: không phát hiện mới.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
