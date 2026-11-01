# Pha 3 · Implement (cooking)

Mục tiêu: code đúng `cooking.md`, mọi lệnh xác minh đạt, giao diện khớp UI spec.

## 3a. Chuẩn bị (điều phối viên làm)

1. Cài gói mới ghi trong mục **Chuẩn bị** của `cooking.md` (`npm install ...`, `pip install ...`). Sandbox của Codex không có mạng nên không để Codex tự cài.
2. Biến môi trường mới: thêm vào `.env.example` (giá trị giả). Thiếu giá trị thật trong `.env.local` → hỏi bạn, không tự bịa khóa.

## 3b. Viết code

**Chạy trong Claude Code (mặc định giao cho Codex):**

```bash
scripts/agents/codex-implement.sh <ID>
```

- Script gọi `codex exec -s workspace-write` với đầu vào duy nhất là `cooking.md`, nối báo cáo vào cuối `docs/work/<ID>/implement-report.md`.
- Có thể mất 5–30 phút: chạy nền (Bash `run_in_background`) và chờ tín hiệu xong; không chạy song song lệnh git khác trong lúc đó.
- Không đổi sang `--dangerously-bypass-approvals-and-sandbox` để né lỗi sandbox.

| Mã thoát | Nghĩa | Làm gì |
| --- | --- | --- |
| 0 | Xong | Sang 3c |
| 2 | Sai tham số hoặc thiếu file | Sửa lời gọi |
| 3 | Không có `codex` | Giao subagent `story-implementer` (`.claude/agents/story-implementer.md`, model Sonnet), chỉ đưa ID story |
| 4 | Codex lỗi hoặc không báo cáo; báo cáo cũ giữ nguyên | Đọc `codex.log`. Lỗi tạm thời → chạy lại một lần (các bước đã `[x]` được bỏ qua). Hết hạn mức, lỗi đăng nhập → hỏi bạn: chờ, hay dùng `story-implementer` |

**Chạy trong Codex:** tự làm theo `cooking.md`, từng bước một, đánh dấu `[x]` sau mỗi bước đạt kiểm tra.

Quy tắc cho người implement (dù là ai):

- Làm đúng thứ tự bước; không thêm tính năng ngoài `cooking.md`.
- Spec sai hoặc không làm được → dừng ở bước đó, ghi rõ vào `implement-report.md` mục **Chặn**, không tự thiết kế lại.
- Không sửa file trong mục **Không được làm**.
- Không commit (điều phối viên commit ở pha 4).

## 3c. Xác minh (điều phối viên làm)

1. Đọc khối cuối của `implement-report.md` (lần chạy mới nhất). Có mục **Chặn** → xử lý: lỗi spec nhỏ thì sửa `cooking.md` rồi chạy lại phần còn lại; thay đổi thiết kế → hỏi bạn.
2. Chạy lệnh xác minh, ghi log (mỗi bước một dòng, chỉ in phần lỗi; test bị bỏ qua nếu chưa cài Vitest):

   ```bash
   node scripts/agents/verify.mjs > docs/work/<ID>/verify.log 2>&1
   ```

3. Lỗi → vòng sửa (tối đa 2 vòng):
   - Lỗi nhỏ, rõ nguyên nhân (≤ ~30 dòng): điều phối viên tự sửa.
   - Lỗi lớn: `scripts/agents/codex-implement.sh <ID> --fix docs/work/<ID>/verify.log` (tiếp tục phiên Codex trước, Codex tự đọc log).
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
