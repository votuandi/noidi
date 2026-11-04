# Pha 0 · Chuẩn bị

Mục tiêu: biết chính xác đang làm story nào, ở pha nào, trên nhánh nào. Không viết code.

## Các bước

1. **Đọc tham số.** Tham số đầu là ID story hoặc chữ `next`; tùy chọn: `--from <pha>`, `--only <pha>`, `--auto` (bỏ cổng duyệt cooking). Pha hợp lệ: `plan`, `cook`, `implement`, `pr`, `review`.

2. **Tra story:**

   ```bash
   git fetch origin --prune --quiet      # để biết nhánh story nào đã merge
   node scripts/agents/story.mjs resolve <ID hoặc next>
   ```

   Kết quả JSON cho: `id`, `title`, `file`, `branch`, `unfinished_deps`, `work` (các file đã có), `suggested_phase`. Báo lỗi ID sai thì dừng và đưa ví dụ ID đúng.

   **Với `next`**, JSON có thêm mục `picked`; làm theo `picked.kind`:

   | `kind` | Ý nghĩa | Làm gì |
   | --- | --- | --- |
   | `resume` | Có story đang làm dở trên một nhánh `story/*` chưa merge (ưu tiên nhánh đang đứng) | Báo một dòng "Làm tiếp <ID> · <tên>, đang ở pha <pha>" rồi chạy luôn |
   | `new` | Không có gì dở dang; đây là story `todo` đầu tiên theo sprint có mọi phụ thuộc đã xong trên `main` | Hỏi xác nhận nhanh: story được chọn (khuyến nghị) và các story trong `picked.alternatives`. Trong câu hỏi nêu thêm 1–3 story đáng chú ý trong `picked.blocked` kèm lý do ("E00-US02 chờ E00-US03") để bạn khỏi phải hỏi vì sao không đề xuất |
   | `choose` | Nhiều story đang dở dang | Hỏi bạn chọn một trong `picked.candidates` |
   | `none` | Không còn story sẵn sàng | Báo `picked.reason` và dừng |

   `picked.waiting_merge` không rỗng → nhắc bạn các PR đã review xong đang chờ merge (chúng chặn story phụ thuộc).

   `picked.merged_local` không rỗng (nhánh story đã merge vẫn còn ở local) → chạy `node scripts/agents/story.mjs cleanup` trước khi tạo nhánh mới (về `main`, pull, xóa nhánh đã merge bằng `git branch -d`).

3. **Kiểm tra cây làm việc:** `git status --porcelain`. Có thay đổi chưa commit không thuộc story này → hỏi bạn (commit, stash, hay dừng). Không tự stash.

4. **Kiểm tra phụ thuộc.** `unfinished_deps` không rỗng → báo danh sách và hỏi: làm tiếp (ghi rủi ro vào plan), làm story phụ thuộc trước, hay dừng.

5. **Nhánh:**

   ```bash
   git fetch origin main
   git switch <branch> 2>/dev/null || git switch -c <branch> origin/main
   ```

   Nhánh đã tồn tại trên remote mà chưa có ở local → `git switch --track origin/<branch>`.

6. **Chọn pha bắt đầu.** Trạng thái và hồ sơ của story nằm trên nhánh story, nên sau khi chuyển nhánh **chạy lại** `node scripts/agents/story.mjs resolve <ID>` và dùng `suggested_phase` mới (kết quả tra lúc còn ở `main` có thể sai pha). `--from`/`--only` nếu có thì ưu tiên hơn. Báo bạn một dòng: story, nhánh, pha bắt đầu.

7. **Tạo thư mục làm việc** `docs/work/<ID>/` nếu chưa có.

## Bảng trạng thái

Trạng thái story nằm ở frontmatter `status:` của `docs/plan/stories/<ID>.md`, cập nhật bằng `node scripts/agents/story.mjs status <ID> <trạng thái>`:

| Pha | Trạng thái story | Frontmatter file làm việc |
| --- | --- | --- |
| Bắt đầu pha 1 | `planning` | `plan.md` → `status: draft` |
| Bạn duyệt plan | `cooking` | `plan.md` → `status: approved` |
| Duyệt cooking | `implementing` | `cooking.md` → `status: approved` |
| Implement xong, kiểm tra đạt | `in-review` | `cooking.md` → `status: implemented` |
| Review đạt | `done` (có hiệu lực khi PR được merge) | `review.md` → `verdict: approved` |

Trên `main`, story chỉ chuyển `done` khi PR được merge — đúng với thực tế.
