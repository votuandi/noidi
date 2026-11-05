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
- Lệch nhỏ so với spec (tên biến, thứ tự, chi tiết spec bỏ sót nhưng chỉ có một cách hợp lý) → tự quyết, ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo và làm tiếp.
- Dừng ở bước đó, ghi mục **Chặn**, không tự thiết kế lại **chỉ khi**: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán.
- Bước cần Docker/mạng (không chạy được trong sandbox): viết code, ghi "chưa xác minh được" trong báo cáo, không đánh `[x]`.
- Test fail chưa rõ nguyên nhân: dùng skill `systematic-debugging` (tìm nguyên nhân gốc trước khi sửa).
- Không sửa file trong mục **Không được làm**.
- Không commit (điều phối viên commit ở pha 4).

## 3c. Xác minh (điều phối viên làm)

1. Đọc khối cuối của `implement-report.md` (lần chạy mới nhất). Đọc các dòng `Ruling:` — chấp nhận, hoặc sửa nếu sai. Có mục **Chặn** → xử lý: lỗi spec nhỏ thì sửa `cooking.md` rồi chạy lại phần còn lại; thay đổi thiết kế → hỏi bạn.
2. Chạy lệnh xác minh, ghi log (mỗi bước một dòng, chỉ in phần lỗi):

   ```bash
   node scripts/agents/verify.mjs > docs/work/<ID>/verify.log 2>&1
   ```

   Story có bước cần Docker/mạng: điều phối viên chạy thêm lệnh ngoài sandbox ghi ở mục 9 của `cooking.md` (ví dụ `npm run db:reset`, `node scripts/agents/verify.mjs db`), mỗi lệnh riêng, ghi log ra file rồi nối vào `verify.log`.

   Cooking có bước đo/ngưỡng (kích thước bundle, thời gian…) ở mục 9 → điều phối viên chạy, ghi số trước/sau vào `implement-report.md`; vượt ngưỡng tính là lỗi.

3. Lỗi → vòng sửa (tối đa 2 vòng), tìm nguyên nhân gốc trước khi sửa (skill `systematic-debugging`):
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
