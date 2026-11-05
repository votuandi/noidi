# Pha 1 · Plan (hỏi đến khi rõ)

Mục tiêu: một `docs/work/<ID>/plan.md` mà bạn đã duyệt, không còn câu hỏi mở. Không viết code ở pha này.

## Đầu vào được đọc

- File story `docs/plan/stories/<ID>.md` (đọc toàn bộ).
- `docs/context/architecture.md`, `docs/context/conventions.md`; thêm `docs/context/design-system.md` nếu story có UI.
- Story phụ thuộc: chỉ đọc phần **Tiêu chí chấp nhận** và `docs/work/<dep>/plan.md` mục Giải pháp nếu có.
- Phần liên quan của `docs/plan/02-content-plan.md` hoặc `03-software-plan.md`: tìm bằng `grep -n`, chỉ đọc đoạn cần.
- Code hiện có: biết file cần đọc hoặc repo còn nhỏ → Grep/Read trực tiếp vài file (rẻ nhất); chỉ dùng subagent `Explore` (Claude Code) khi phải quét rộng nhiều thư mục; Codex dùng `rg` có giới hạn. Chỉ lấy về đường dẫn + tóm tắt.
- Với Next.js: đọc hướng dẫn tương ứng trong `node_modules/next/dist/docs/` trước khi đề xuất API (bản 16.4 khác dữ liệu huấn luyện).

## Các bước

1. `node scripts/agents/story.mjs status <ID> planning`. Tạo `plan.md` từ [`../templates/plan.md`](../templates/plan.md), `status: draft`. Commit ngay để phiên hoặc agent khác thấy story đang làm dở: `git add docs/work/<ID>/plan.md docs/plan/stories/<ID>.md && git commit -m "docs(<ID>): start plan"`.

2. **Tự trả lời trước khi hỏi.** Ghi vào plan những gì đã suy ra được từ story, code, tài liệu. Chỉ hỏi những điều thật sự không suy ra được hoặc là lựa chọn của bạn.

3. **Vòng hỏi đáp.** Mỗi vòng tối đa 4 câu, ưu tiên câu nào làm thay đổi thiết kế nhiều nhất. Mỗi câu:
   - Nêu bối cảnh một dòng (vì sao cần hỏi).
   - Đưa 2–4 lựa chọn cụ thể; lựa chọn khuyến nghị đứng đầu, ghi "(khuyến nghị)" và lý do ngắn.
   - Claude Code: dùng tool `AskUserQuestion`. Codex: hỏi trong chat dạng danh sách đánh số, chờ trả lời.

   Ghi mỗi câu và câu trả lời vào bảng **Câu hỏi và quyết định**. Câu trả lời mở ra câu hỏi mới → vòng tiếp theo.

4. **Tiêu chí "đủ rõ"** — chỉ dừng hỏi khi mọi ô dưới đây đánh dấu được:
   - [ ] Mỗi AC có cách hiểu cụ thể và cách kiểm thử.
   - [ ] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới.
   - [ ] UI (nếu có): biết các màn hình, trạng thái, nội dung chữ chính, cho cả phía Admin và phía Người học theo mục User journey; mỗi dòng "Bạn tự kiểm tra được" trong mục Kỳ vọng có cách kiểm thử.
   - [ ] Biết dịch vụ ngoài, biến môi trường, khóa cần có — và bạn đã có hay chưa.
   - [ ] Đã liệt kê rõ phần **ngoài phạm vi** và một dòng **anti-goal** (điều gì khiến story thất bại dù vẫn chạy đúng kỹ thuật).
   - [ ] Đã viết **Trọng tâm review**: 3–5 tình huống lỗi mà AC không nhắc nhưng dễ gặp, mỗi tình huống có cách kiểm thử. Story có dữ liệu riêng tư/phân quyền: luôn có câu "client có tự vượt qua giới hạn này được không (gọi thẳng API bằng khóa công khai + phiên của mình)?". Story gửi dữ liệu ra dịch vụ ngoài (đo lường, LLM, log lỗi): luôn có câu "SDK/framework tự gắn gì vào payload (URL kèm query/hash, header, cookie, thuộc tính người dùng)?". Cổng chặn (trang dev, cờ, quyền): luôn có câu "thiếu biến môi trường thì cổng đóng hay mở?".
   - [ ] Mỗi ràng buộc định lượng (ngân sách bundle, thời gian, số request) có cách đo và ngưỡng, để cooking biến thành một bước kiểm.
   - [ ] Không còn chữ `TODO`, `?`, `chưa rõ` trong plan.

5. **Viết plan** theo mẫu: hiểu story, hiện trạng code, quyết định, phạm vi (kèm anti-goal), giải pháp (kèm phương án đã loại và lý do), thiết kế mức khái niệm, bảng AC → cách đáp ứng → cách kiểm thử, trọng tâm review, rủi ro, chia bước lớn.

   Story cần chọn công nghệ (ví dụ E00-US05) → viết thêm ADR vào `docs/adr/NNNN-<tên>.md` (skill `architecture` nếu có).

6. **Cổng duyệt.** Tóm tắt plan cho bạn trong 5–8 dòng (mở đầu bằng một câu nhắc lại story bằng lời của mình để bạn thấy đã hiểu đúng), rồi hỏi: *Duyệt* / *Sửa (ghi chú)* / *Dừng*.
   - Sửa → cập nhật, hỏi lại.
   - Duyệt → `node scripts/agents/story.mjs mark docs/work/<ID>/plan.md status approved` và `node scripts/agents/story.mjs status <ID> cooking`.

7. **Commit:** `git add docs/work/<ID>/plan.md docs/plan/stories/<ID>.md docs/adr && git commit -m "docs(<ID>): plan"`.

## Không làm

- Không viết code, không tạo migration ở pha này.
- Không tự bịa yêu cầu không có trong story; muốn thêm → hỏi.
- Không hỏi những gì đã có câu trả lời trong story, plan gốc hoặc code.
