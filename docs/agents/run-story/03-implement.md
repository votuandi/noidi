# Pha 3 · Implement (cooking)

Mục tiêu: code đúng `cooking.md`, mọi lệnh xác minh đạt, giao diện khớp UI spec.

## 3a. Chuẩn bị (điều phối viên làm)

1. Cài gói mới ghi trong mục **Chuẩn bị** của `cooking.md` (`npm install ...`, `pip install ...`). Sandbox của Codex hạn chế mạng nên không để Codex tự cài.
2. Biến môi trường mới: thêm vào `.env.example` (giá trị giả). Thiếu giá trị thật trong `.env.local` → hỏi bạn, không tự bịa khóa.

## 3b. Viết code

**Chạy trong Claude Code (mặc định giao cho Codex):**

```bash
scripts/agents/codex-implement.sh <ID>
```

- Script gọi `codex exec --full-auto` với đầu vào duy nhất là `cooking.md`, ghi báo cáo vào `docs/work/<ID>/implement-report.md`.
- Có thể mất 5–30 phút: chạy nền (Bash `run_in_background`) và chờ tín hiệu xong; không chạy song song lệnh git khác trong lúc đó.
- Script thoát mã 3 (không có `codex`) → giao cho subagent `story-implementer` (`.claude/agents/story-implementer.md`, model Sonnet), chỉ đưa ID story.

**Chạy trong Codex:** tự làm theo `cooking.md`, từng bước một, đánh dấu `[x]` sau mỗi bước đạt kiểm tra.

Quy tắc cho người implement (dù là ai):

- Làm đúng thứ tự bước; không thêm tính năng ngoài `cooking.md`.
- Spec sai hoặc không làm được → dừng ở bước đó, ghi rõ vào `implement-report.md` mục **Chặn**, không tự thiết kế lại.
- Không sửa file trong mục **Không được làm**.
- Không commit (điều phối viên commit ở pha 4).

## 3c. Xác minh (điều phối viên làm)

1. Đọc `implement-report.md`. Có mục **Chặn** → xử lý: lỗi spec nhỏ thì sửa `cooking.md` rồi chạy lại phần còn lại; thay đổi thiết kế → hỏi bạn.
2. Chạy lệnh xác minh, chỉ in phần lỗi:

   ```bash
   npm run lint 2>&1 | tail -n 60
   npx tsc --noEmit 2>&1 | tail -n 60
   npm test --if-present 2>&1 | tail -n 60
   npm run build 2>&1 | tail -n 40
   ```

3. Lỗi → vòng sửa (tối đa 2 vòng):
   - Lỗi nhỏ, rõ nguyên nhân (≤ ~30 dòng): điều phối viên tự sửa.
   - Lỗi lớn: gọi lại `scripts/agents/codex-implement.sh <ID> --fix` kèm log lỗi (script ghép log vào prompt).
   - Sau 2 vòng vẫn lỗi → dừng, báo bạn lỗi còn lại và đề xuất.

4. **Kiểm tra UI** (story có giao diện):
   - Claude Code: giao subagent `ui-verifier` (Playwright MCP) với danh sách route + UI spec trong `cooking.md`.
   - Codex: dùng Playwright MCP trực tiếp nếu đã cấu hình; nếu chưa thì chạy test e2e Playwright.
   - Ghi kết quả vào `implement-report.md` mục **Kiểm tra UI**: mỗi màn hình × 375/768/1280 px → đạt / lệch gì.
   - Ảnh chụp lưu ở `docs/work/<ID>/screens/` (đã gitignore).

5. Đạt hết:

   ```bash
   node scripts/agents/story.mjs mark docs/work/<ID>/cooking.md status implemented
   node scripts/agents/story.mjs status <ID> in-review
   ```
