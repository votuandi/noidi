# Pha 0 · Chuẩn bị

Mục tiêu: biết chính xác đang làm story nào, ở pha nào, trên nhánh nào. Không viết code.

## Các bước

1. **Đọc tham số.** Tham số đầu là ID story; tùy chọn: `--from <pha>`, `--only <pha>`, `--auto` (bỏ cổng duyệt cooking). Pha hợp lệ: `plan`, `cook`, `implement`, `pr`, `review`.

2. **Tra story:**

   ```bash
   node scripts/agents/story.mjs resolve <ID>
   ```

   Kết quả JSON cho: `id`, `title`, `file`, `branch`, `unfinished_deps`, `work` (các file đã có), `suggested_phase`. Báo lỗi ID sai thì dừng và đưa ví dụ ID đúng.

3. **Kiểm tra cây làm việc:** `git status --porcelain`. Có thay đổi chưa commit không thuộc story này → hỏi bạn (commit, stash, hay dừng). Không tự stash.

4. **Kiểm tra phụ thuộc.** `unfinished_deps` không rỗng → báo danh sách và hỏi: làm tiếp (ghi rủi ro vào plan), làm story phụ thuộc trước, hay dừng.

5. **Nhánh:**

   ```bash
   git fetch origin main
   git switch <branch> 2>/dev/null || git switch -c <branch> origin/main
   ```

   Nhánh đã tồn tại trên remote mà chưa có ở local → `git switch --track origin/<branch>`.

6. **Chọn pha bắt đầu:** `--from`/`--only` nếu có; nếu không thì `suggested_phase`. Báo bạn một dòng: story, nhánh, pha bắt đầu.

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
