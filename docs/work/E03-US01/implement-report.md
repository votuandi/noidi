
## Codex · implement · 2026-11-08 17:16

### Các bước đã xong (số bước + file đã đổi)

Đã đánh `[x]` **bước 2–5** trong `docs/work/E03-US01/cooking.md`:

- **2:** `cards.ts`, `known-storage.ts` và test trong `src/features/vocab/`.
- **3:** `save.ts` và test; route `/api/vocab` và test; `read-limited.ts`; route progress.
- **4:** `player/data.ts`, `admin/data.ts`, `annotation-state.ts` và test.
- **5:** `content/vocab.ts`, `use-clip-player.ts`, ba component `vocab-card`, `vocab-step`, `lesson-steps`.

Đã viết code nhưng giữ `[ ]`:

- **1:** migration `20261108150000_vocab_item_unique.sql`, pgTAP `10_vocab_item.test.sql`.
- **6:** hai trang learn và preview.
- **7:** spec vocab mới, 4 spec cũ và `architecture.md`.

### Lệnh xác minh

Qua `node scripts/agents/verify.mjs`:

| Mục | Kết quả |
|---|---|
| lint, types, test | Đạt |
| schema, seed, skills, pipeline | Đạt |
| build | Chưa xác minh được: không hoàn tất tại “Creating an optimized production build…”. Lần chẩn đoán giới hạn 60 giây kết thúc mã `124`. |

Migration, pgTAP và e2e **chưa xác minh được** vì cần Docker/Postgres/Mailpit; không chạy trong sandbox.

### Chặn

### Ghi chú cho reviewer

- Ruling: Hai nút đánh dấu dùng button HTML với style chung — `Button` chưa hỗ trợ `aria-pressed`/`aria-busy`, nằm ngoài bản đồ sửa — cái giá nếu sai: cần đồng bộ khi component chung đổi.
- Ruling: Giữ trạng thái lưu từ tại `LessonSteps` qua callback nội bộ — quay lại Từ vựng cần phản ánh thao tác vừa thực hiện — cái giá nếu sai: thêm một callback tùy chọn vào `VocabStep`.
- Ruling: Spec cũ bấm Bỏ qua có điều kiện khi tải lại — tiến độ có thể đã tồn tại — cái giá nếu sai: lỗi chọn bước ban đầu cần được bắt bởi spec vocab mới.
- Audio có cơ chế bỏ qua promise lỗi từ lần phát cũ khi bấm liên tục; hành vi thực tế vẫn cần e2e/kiểm tay.

### Kiểm tra UI

Môi trường: bản build production `http://localhost:8051`, Chromium headless qua script Playwright (Playwright MCP không khởi chạy được: thiếu Chrome tại `/opt/google/chrome/chrome`). Tài khoản `ui-e03us01-*@test.local`, cấp admin cho route preview. Ảnh: `docs/work/E03-US01/screens/` (`learn-*`, `admin-preview-*`).

| Màn hình | 375 | 768 | 1280 |
|---|---|---|---|
| `/lesson/standup-delay-b1/learn` (Từ vựng) | Lệch (L1) | Đạt | Đạt |
| Khối nghe + "Xem lại từ vựng" | Đạt | Đạt (cùng lớp) | Đạt (cùng lớp) |
| `/admin/lessons/standup-delay-b1/preview?source=db` | Lệch (L1) | Đạt | Đạt |

Đạt theo spec: h2 `tabIndex=-1`, 24 px, Bricolage; section bg mist (234,241,255), radius 24, padding 20 (375) / 32 (>=768); article trắng radius 16, padding 20/24; `mark` bg sun/60; chữ UI khớp `vocabCopy`; nav `aria-label="Chuyển thẻ"`; Trước disabled ở thẻ 1; thẻ cuối: Trước + "Bắt đầu nghe" (tone vàng); mọi nút cao >= 52 px; không cuộn ngang; thứ tự Tab Bỏ qua, Nghe từ, Nghe cả câu, Đã biết, Lưu vào sổ từ, Tiếp; focus-visible outline 3 px; ←/→ đổi thẻ (không đổi focus); "Đã biết"/"Lưu vào sổ từ" đổi `aria-pressed` false thành true, nền ink, chữ đổi thành "Đã lưu vào sổ"; trạng thái giữ khi tải lại; bấm Nghe từ thì chữ đổi "Dừng"; sau Bắt đầu nghe và Bỏ qua, focus vào "Phần nghe"; "Xem lại từ vựng" có, rộng 335 px ở 375, bấm thì về thẻ 1; ở 768 đầu bước một hàng, Bỏ qua tự rộng (117 px); preview: nhãn "Xem trước — đánh dấu không được lưu" có icon mắt, bg sun/40, pill; preview đánh dấu hoạt động ở client.

Lệch:

- L1 (Thấp, cosmetic) 375 px, `grid grid-cols-2` của nút nghe/đánh dấu: cột chỉ rộng 122 px nên chữ bị bẻ nhiều dòng ("Nghe từ" 2 dòng, "Nghe cả câu" 3 dòng, "Lưu vào sổ từ" 4 dòng chữ chồng cột hẹp, nút cao 72–100 px, icon lệch). Spec wireframe vẽ 1 dòng. Gợi ý: giảm padding ngang/`whitespace-nowrap` hoặc gom 1 cột < 400 px. Xem `learn-vocab-known-375.png`. Cùng lỗi ở preview 375. File: component bước Từ vựng trong `src/features/vocab/`.
- L2 (Thấp) Có một `p role="alert"` rỗng luôn nằm trong DOM khi không có lỗi (đọc `alerts: ['']`). Vùng alert rỗng là chấp nhận được, nhưng nếu chủ ý chỉ render khi lỗi thì nên bỏ. Không ảnh hưởng người dùng.
- L3 (Thông tin, chưa kiểm được) Dữ liệu `standup-delay-b1` không có thẻ nào có `cardHint` hay reduction, nên chip "Nghe như", dòng "Trong câu: … → …", dấu nối `‿` kiểu `linkNext` trên từ trong term (chỉ thấy `‿` ở câu thẻ 2), và từ `weak` chưa kiểm bằng mắt; cần bài có dữ liệu đó (vd `clarify-requirement-b1` local). Cũng chưa tái tạo được trạng thái lỗi lưu/audio và "Chưa có thời gian của từ".
- Ghi chú: trang preview hiển thị tiêu đề bài hai lần (h1 + tiêu đề trên khối) — kế thừa từ trang cũ, không thuộc spec.

Lỗi console: không có `console.error/warning`. Request: `net::ERR_ABORTED` cho `/media/lessons/standup-delay-b1/v1/audio.m4a` (hủy khi phát/dừng/chuyển thẻ) và `/login` (chuyển hướng sau đăng nhập) — vô hại; không có HTTP >= 400.

Tổng: 0 Cao, 0 Trung bình, 2 Thấp, 1 Thông tin.

### Điều phối viên sau kiểm tra UI

- L1 đã sửa: hai lưới nút trong `vocab-card.tsx` thành `grid-cols-1 sm:grid-cols-2` (375 px mỗi nút một dòng); cooking mục 6 cập nhật theo.
- L2 giữ nguyên: vùng `role="alert"` rỗng có sẵn để trình đọc màn hình đọc được lỗi khi nó xuất hiện.
- L3: bài seed không có reduction/nối âm trong term; phần đó do unit test `cards.test.ts` bao phủ.

## Codex · --review · 2026-11-08 17:30

### Các bước đã xong (số bước + file đã đổi)

- **Bước 5:** sửa `lesson-steps.tsx`, `vocab-step.tsx`, `use-clip-player.ts`.
- **Bước 7:** thêm ca hồi quy vào `tests/e2e/e03-us01-vocab.spec.ts`.

### Đã sửa theo review (số phát hiện → thay đổi)

- **#1 →** Đưa saved/pending/error và request lên `LessonSteps`; giữ khóa mỗi term qua chuyển bước, rollback cập nhật đúng instance đang hiển thị.
- **#2 →** Dừng audio khi tab ẩn, kiểm biên bằng `timeupdate`, gỡ listener khi unmount. Thêm test chuyển bước lúc request chờ và vòng đời audio.

### Lệnh xác minh

- `verify.mjs lint types test schema seed skills pipeline`: **đạt**.
- `timeout 60s node scripts/agents/verify.mjs build`: **chưa xác minh được**, hết thời gian, mã `124`.
- E2E mới: **chưa xác minh được**, cần Postgres/Mailpit ngoài sandbox.

### Chặn

### Ghi chú cho reviewer

- Chỉ sửa hai phát hiện major **#1, #2**; giữ nguyên minor **#3**.
- Test trì hoãn response bao phủ cả lưu/bỏ lưu, thành công/thất bại và thao tác ngược khi request đang chờ.
- Không commit, push hoặc tạo `implement-report.md`.

### Điều phối viên sau vòng sửa review 1

- #3 do điều phối viên sửa: thêm vào `src/app/api/vocab/route.test.ts` ca "checks the term against the pinned version" (gửi v1 + term chỉ có ở v2 → 404, không ghi; gửi v1 + term có ở v1 → 204).
- `node scripts/agents/verify.mjs` đạt toàn bộ, kể cả build.
- E2E `e03-us01`, `e03-us03`, `e03-us04`, `e05-us01` chạy trên bản build :8051: 25/25 đạt.
