# Pha 2 · Cooking guide

Mục tiêu: `docs/work/<ID>/cooking.md` — danh sách việc cụ thể đến mức người implement **không cần đọc plan, không cần khám phá repo, không phải tự quyết định thiết kế**. Đây là đầu vào duy nhất của pha 3.

## Đầu vào

- `docs/work/<ID>/plan.md` đã `approved`.
- Code sẽ bị sửa: đọc đúng các file đó (hoặc đoạn liên quan) để ghi vị trí và đoạn trích cần thiết.
- UI: `docs/context/design-system.md` + [`../checklists/ui-spec.md`](../checklists/ui-spec.md); dùng skill `apple-design` cho chuyển động, cử chỉ, phản hồi, nhưng **mọi giá trị phải nằm trong token của design system**; hai bên mâu thuẫn (ví dụ font hệ thống) thì `design-system.md` thắng. Thư viện chuyển động của repo là `motion`, đã có sẵn.
- Kiểm thử: skill `engineering:testing-strategy` nếu có.

## Viết `cooking.md` theo [mẫu](../templates/cooking.md)

1. **Phạm vi:** trong/ngoài, chép từ plan, rút gọn.
2. **Chuẩn bị:** gói npm/pip mới (tên + phiên bản), biến môi trường (tên, ví dụ giá trị giả, nơi lấy), dịch vụ cần bật. Điều phối viên sẽ cài gói trước pha 3.
3. **Bản đồ thay đổi:** bảng `đường dẫn | tạo/sửa/xóa | mục đích | bước`. Đường dẫn đầy đủ từ gốc repo.
4. **Dữ liệu:** migration SQL đầy đủ (bảng, cột, kiểu, ràng buộc, index, RLS policy), seed, kiểu TypeScript tương ứng.
5. **API / hợp đồng:** route, method, kiểu request/response, mã lỗi, ai được gọi.
6. **UI spec** cho từng màn hình/thành phần (theo checklist ui-spec): route, wireframe ASCII, lưới và khoảng cách (px), token màu, kiểu chữ, component dùng lại, mọi trạng thái (mặc định, hover, focus, active, disabled, loading, rỗng, lỗi), responsive 375 / 768 / 1280 px, chuyển động (và bản giảm chuyển động), a11y (label, role, thứ tự tab, tương phản), **chữ tiếng Việt chính xác** trên giao diện.
7. **Các bước thực hiện:** mỗi bước `### Bước N — <mục tiêu>` gồm:
   - File và hành động; chữ ký hàm/props/kiểu dữ liệu; khung code cho phần khó hoặc dễ sai.
   - Với file đang có: chỉ ra vị trí (tên hàm/khối) và đoạn trích ngắn của code hiện tại.
   - **Kiểm tra xong bước:** lệnh chạy được trong sandbox Codex và kết quả mong đợi. Không dùng `npm`, `npx`, lệnh cần mạng; dùng `node scripts/agents/verify.mjs <bước>` hoặc `node node_modules/...`.
   - AC được đáp ứng.
   - Ô `- [ ]` để người implement đánh dấu.
   Bước nhỏ (≤ khoảng 150 dòng thay đổi), theo thứ tự chạy được: dữ liệu → logic → API → UI → test.
8. **Kiểm thử:** unit (file, ca kiểm thử), e2e Playwright (file spec, kịch bản theo user journey), kiểm tra tay; ánh xạ mỗi AC tới ít nhất một kiểm thử.
9. **Lệnh xác minh cuối** (phải đạt): `node scripts/agents/verify.mjs`.
10. **Không được làm:** file không được đụng, thư viện không được thêm, hành vi không được đổi.
11. **Câu hỏi còn mở:** phải rỗng thì mới duyệt.

## Tự kiểm tra trước khi trình

- Mọi AC trong story có ít nhất một bước và một kiểm thử.
- Không còn chữ "tùy chọn", "có thể", "nếu cần" ở chỗ cần quyết định — chọn một.
- Mọi màu/khoảng cách/kích cỡ chữ là token hoặc lớp Tailwind có trong design system.
- Một người chưa từng thấy repo đọc xong làm được.

## Cổng duyệt

- Mặc định: tóm tắt số bước, file chính, điểm rủi ro; hỏi *Duyệt và implement* / *Sửa* / *Dừng*.
- `--auto`: bỏ qua cổng này.

Duyệt xong:

```bash
node scripts/agents/story.mjs mark docs/work/<ID>/cooking.md status approved
node scripts/agents/story.mjs status <ID> implementing
git add docs/work/<ID> docs/plan/stories/<ID>.md && git commit -m "docs(<ID>): cooking guide"
```
