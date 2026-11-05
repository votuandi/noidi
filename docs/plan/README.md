# Kế hoạch: Luyện nghe + Shadowing

Bản chuẩn của kế hoạch sản phẩm. Sửa kế hoạch bằng PR.

| File | Nội dung |
| --- | --- |
| [01-overview.md](01-overview.md) | Mục tiêu, 3 mốc, persona, hành vi người học, phạm vi MVP |
| [02-content-plan.md](02-content-plan.md) | Đặc tả gói bài học, ma trận 30 bài, nguồn nội dung, pipeline sản xuất, thiết kế bài test, video, kiểm duyệt |
| [03-software-plan.md](03-software-plan.md) | Kiến trúc, stack, mô hình dữ liệu, môi trường và quy trình |
| [04-epics.md](04-epics.md) | 9 epic, 46 user story: ưu tiên, điểm, sprint, phụ thuộc; cấu trúc menu Admin CMS |
| [05-roadmap.md](05-roadmap.md) | Lộ trình 8 sprint, thứ tự làm từng story, Definition of Done, chỉ số, rủi ro, việc tuần này |
| [stories/](stories/) | Mỗi user story một file: mô tả, kỳ vọng (kèm "Bạn tự kiểm tra được"), user journey phía Admin và Người học, tiêu chí chấp nhận |

## ID story

ID chuẩn `E<epic>-US<story>`, ví dụ `E01-US02`. Tài liệu gốc ghi `US-102` — cùng một story. Mọi công cụ nhận cả hai cách viết.

## Trạng thái

Trạng thái nằm ở frontmatter `status:` của mỗi file story: `todo`, `planning`, `cooking`, `implementing`, `in-review`, `done`, `blocked`. Trên `main`, story chuyển `done` khi PR của nó được merge.

```bash
node scripts/agents/story.mjs list                  # tất cả story và trạng thái
node scripts/agents/story.mjs list --sprint S0      # theo sprint
node scripts/agents/story.mjs next                  # story đang dở, hoặc story sẵn sàng làm tiếp (theo sprint rồi `order`)
```

## Ghi chú khác với tài liệu gốc

- E00-US01: repo đã có app Next.js ở thư mục gốc (`src/`), nên AC đổi từ "`apps/web`" thành giữ nguyên app ở gốc, thêm `packages/lesson-schema/` và `pipeline/`.
- Hai hình vẽ (kiến trúc, lộ trình) được vẽ lại bằng Mermaid.
- 2026-11-05: Admin CMS làm trước như MVP; mỗi tính năng làm phía admin và phía người học trong một story hoặc hai story liền nhau; thêm E01-US08, E01-US09, E04-US06, E06-US05, E07-US05 và sprint S7; mỗi story có mục Kỳ vọng và User journey tách Admin/Người học. Lý do và giá phải trả: [05-roadmap.md](05-roadmap.md#lộ-trình-sprint).
