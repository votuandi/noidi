# Pha 2 · Cooking guide

Mục tiêu: `docs/work/<ID>/cooking.md` — danh sách việc cụ thể đến mức người implement **không cần đọc plan, không cần khám phá repo, không phải tự quyết định thiết kế**. Đây là đầu vào duy nhất của pha 3.

**Cooking là các quyết định người implement không tự đưa ra được — không phải bản code viết sẵn.** Cooking dài hơn code nó mô tả là đã viết code hộ (tốn token output đắt nhất). Mỗi bước ghi đúng thứ làm cho cách làm trở nên duy nhất: chữ ký hàm, file, giá trị bắt buộc, tên test + assert, lệnh kiểm tra + kết quả mong đợi. Trỏ tới file đã có thay vì chép lại nội dung. Mục tiêu dưới khoảng 15 KB cho story 5 điểm.

## Đầu vào

- `docs/work/<ID>/plan.md` đã `approved`.
- Code sẽ bị sửa: đọc đúng các file đó (hoặc đoạn liên quan) để ghi vị trí và đoạn trích cần thiết.
- UI: `docs/context/design-system.md` + [`../checklists/ui-spec.md`](../checklists/ui-spec.md); dùng skill `apple-design` cho chuyển động, cử chỉ, phản hồi, nhưng **mọi giá trị phải nằm trong token của design system**; hai bên mâu thuẫn (ví dụ font hệ thống) thì `design-system.md` thắng. Thư viện chuyển động của repo là `motion`, đã có sẵn.
- Kiểm thử: skill `engineering:testing-strategy` nếu có.

## Viết `cooking.md` theo [mẫu](../templates/cooking.md)

1. **Phạm vi:** trong/ngoài, chép từ plan, rút gọn.
2. **Chuẩn bị:** gói npm/pip mới (tên + phiên bản, bản đã phát hành ≥ 2 tuần), biến môi trường (tên, ví dụ giá trị giả, nơi lấy), dịch vụ cần bật. Điều phối viên sẽ cài gói trước pha 3.
   - Story cần Docker/mạng (DB, storage, dịch vụ ngoài): điều phối viên thử công cụ thật ngay trong pha này, làm sẵn **chỉ** phần Codex không làm được trong sandbox hoặc cần quyết định bảo mật, rồi ghi vào mục **Đã chuẩn bị và sự thật đã kiểm** (file đã có — không sửa; hành vi CLI đã kiểm). Phần còn lại vẫn giao Codex.
   - **Thư viện bên thứ ba:** mọi giá trị cấu hình, hook lọc (`before_send`, `beforeSend`…) và hành vi mà spec dựa vào phải được kiểm trong **mã nguồn** `node_modules/<gói>` (file `.d.ts` chỉ cho tên tùy chọn, không cho hành vi lúc chạy); ghi `file:dòng` vào **Sự thật đã kiểm**. Spec có bộ lọc/allowlist trên payload do SDK tạo → liệt kê các khóa SDK tự thêm mà bộ lọc phải giữ. (Bài học E00-US04: allowlist viết theo trí nhớ vứt mất `token` của posthog-js; `tracesSampleRate: 0` vẫn bật tracing của Sentry.)
   - **Ngân sách và ngưỡng** trong plan (kích thước bundle, thời gian, số request): một bước kiểm có lệnh đo + ngưỡng; cần build/mạng thì ghi vào mục 9 cho điều phối viên.
3. **Bản đồ thay đổi:** bảng `đường dẫn | tạo/sửa/xóa | mục đích | bước`. Đường dẫn đầy đủ từ gốc repo.
4. **Dữ liệu:** migration SQL đầy đủ (bảng, cột, kiểu, ràng buộc, index, RLS policy), seed, kiểu TypeScript tương ứng.
5. **API / hợp đồng:** route, method, kiểu request/response, mã lỗi, ai được gọi.
6. **UI spec** cho từng màn hình/thành phần (theo checklist ui-spec): route, wireframe ASCII, lưới và khoảng cách (px), token màu, kiểu chữ, component dùng lại, mọi trạng thái (mặc định, hover, focus, active, disabled, loading, rỗng, lỗi), responsive 375 / 768 / 1280 px, chuyển động (và bản giảm chuyển động), a11y (label, role, thứ tự tab, tương phản), **chữ tiếng Việt chính xác** trên giao diện.
7. **Các bước thực hiện:** mỗi bước `### Bước N — <mục tiêu>` gồm:
   - File và hành động; chữ ký hàm/props/kiểu dữ liệu; khung code cho phần khó hoặc dễ sai.
   - Với file đang có: chỉ ra vị trí (tên hàm/khối) và đoạn trích ngắn của code hiện tại.
   - Bước dùng hàm/kiểu của bước khác: dòng **Dùng / Tạo ra** ghi chữ ký chính xác, để mỗi bước tự đọc được.
   - Story React/Next: dòng **Skill** nêu tên quy tắc cụ thể của `react-best-practices` / `composition-patterns` cần áp dụng (người implement chỉ mở các file quy tắc đó).
   - **Kiểm tra xong bước:** lệnh chạy được trong sandbox Codex và kết quả mong đợi. Không dùng `npm`, `npx`, lệnh cần mạng; dùng `node scripts/agents/verify.mjs <bước>` hoặc `node node_modules/...`.
   - AC được đáp ứng.
   - Ô `- [ ]` để người implement đánh dấu.
   Bước nhỏ (≤ khoảng 150 dòng thay đổi), theo thứ tự chạy được: dữ liệu → logic → API → UI → test.
8. **Kiểm thử:** unit (file, ca kiểm thử), e2e Playwright (file spec, kịch bản theo user journey), kiểm tra tay; ánh xạ mỗi AC **và mỗi dòng Trọng tâm review của plan** tới ít nhất một kiểm thử. Test của bộ lọc trên payload SDK dùng payload có đủ khóa SDK tự thêm (chép từ mã nguồn), không chỉ dữ liệu tự dựng — test dựng từ spec chỉ xác nhận spec, kể cả khi spec sai.
9. **Lệnh xác minh cuối** (phải đạt): `node scripts/agents/verify.mjs`.
10. **Không được làm:** file không được đụng, thư viện không được thêm, hành vi không được đổi.
11. **Câu hỏi còn mở:** phải rỗng thì mới duyệt.

## Tự kiểm tra trước khi trình

- Mọi AC và mọi dòng Trọng tâm review có ít nhất một bước và một kiểm thử.
- Tên và kiểu nhất quán giữa các bước (hàm tạo ở bước 1 trùng tên, trùng chữ ký với chỗ bước 4 dùng).
- Không có dòng "không quyết gì" ("xử lý lỗi phù hợp", "viết test cho phần trên") và không có thân hàm mà chữ ký + test đã quyết định.
- Kích thước: dưới khoảng 15 KB cho story 5 điểm; dài hơn thì tìm chỗ đang chép code/nội dung file có sẵn.
- Không còn chữ "tùy chọn", "có thể", "nếu cần" ở chỗ cần quyết định — chọn một.
- Mọi màu/khoảng cách/kích cỡ chữ là token hoặc lớp Tailwind có trong design system.
- Mỗi giá trị cấu hình/hành vi thư viện ngoài mà spec chốt có nguồn `file:dòng` trong **Sự thật đã kiểm**.
- Mỗi ngân sách/ngưỡng của plan có bước đo với lệnh và ngưỡng.
- Cổng an toàn (trang dev, cờ, quyền) **đóng mặc định**: chỉ mở với giá trị tốt đã biết (`=== "preview"`, không phải `!== "production"`), có test cho trường hợp thiếu biến môi trường.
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
