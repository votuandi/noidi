## <ID> · <tiêu đề story>

<!-- Link trong PR phải là link tuyệt đối: https://github.com/votuandi/noidi/blob/<branch>/<đường dẫn> -->
Story: [<ID>](https://github.com/votuandi/noidi/blob/<branch>/docs/plan/stories/<ID>.md) · [Plan](https://github.com/votuandi/noidi/blob/<branch>/docs/work/<ID>/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/<branch>/docs/work/<ID>/cooking.md)

### Tóm tắt

<2–4 câu.>

### Tiêu chí chấp nhận

- [ ] AC 1 — <bằng chứng: test / ảnh>
- [ ] AC 2

### Cách kiểm thử

```bash
npm install
npm run dev
# <các bước kiểm tra tay>
```

### Giao diện

<Màn hình nào, kiểm ở 375/768/1280 px; lệch spec nếu có.>

### Thay đổi dữ liệu / môi trường

- Migration: <có/không>
- Biến môi trường mới: <tên> (đã thêm vào `.env.example`)

### Rủi ro và việc còn lại

-

### Trước khi merge

- [ ] Đã xem link preview
- [ ] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

<verdict + số vòng; link comment review.>
