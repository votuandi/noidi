# Prompt review lại (vòng 2+)

Điều phối viên điền rồi gửi cho **subagent `story-reviewer` mới** (không resume reviewer vòng trước). Model: `sonnet`; dùng `opus` nếu bản sửa đụng bảo mật/phân quyền hoặc lớn (xem `docs/agents/run-story/05-review.md`).

```text
Review lại story <ID>, vòng <N>. Không review lại cả story.

Mốc diff: <SHA lúc đăng review vòng trước>..HEAD
  git diff <SHA>..HEAD -- . ':!package-lock.json' ':!supabase/seed.sql' ':!src/lib/supabase/database.types.ts' ':!**/*.generated.ts' ':!**/lesson.json' ':!.claude/skills/**' ':!.agents/skills/**'

Phát hiện cũ: bảng "Phát hiện" trong docs/work/<ID>/review.md.
Đã sửa (tóm tắt của điều phối viên):
- #1 <mức> — <đã sửa thế nào, file:dòng>
- #2 <mức> — <phản biện: vì sao không sửa>

Việc cần làm:
1. Với từng phát hiện cũ: kiểm tra bản sửa đúng chưa, ghi cột Trạng thái (đã sửa / chưa sửa / hoãn / không còn áp dụng). Phát hiện có phản biện: đồng ý hoặc giữ nguyên kèm lý do.
2. Đọc diff mới tìm lỗi bản sửa gây ra (hồi quy, test bị nới lỏng).
3. Chạy: node scripts/agents/verify.mjs (cộng db nếu bản sửa đụng supabase/).
4. Cập nhật docs/work/<ID>/review.md: round: <N>, verdict, bảng phát hiện, mốc diff. Hết blocker/major → approved.
```
