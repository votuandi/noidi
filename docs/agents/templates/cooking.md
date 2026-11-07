---
id: <ID>
status: draft
implementer: codex
updated: <YYYY-MM-DD>
---

# Cooking · <ID> · <tiêu đề story>

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:** <gạch đầu dòng>

**Không làm:** <gạch đầu dòng>

## 2. Chuẩn bị (điều phối viên làm trước)

| Loại | Tên | Phiên bản / giá trị mẫu | Ghi chú |
| --- | --- | --- | --- |
| npm | | | |
| env | `NEXT_PUBLIC_...` | `example` | thêm vào `.env.example` |

### Đã chuẩn bị và sự thật đã kiểm

(Bỏ mục này nếu không có.) File điều phối viên đã làm sẵn — chỉ phần cần Docker/mạng hoặc quyết định bảo mật — **không sửa**, sai thì báo Chặn:

| Đường dẫn | Nội dung |
| --- | --- |
| | |

Sự thật đã kiểm trên máy (hành vi CLI/thư viện, định dạng output, mã lỗi) để người implement không phải đoán. Hành vi thư viện ghi kèm nguồn `node_modules/<gói>/<file>:<dòng>`:

-

Bước cần Docker/mạng: người implement viết code, ghi "chưa xác minh được" trong báo cáo; điều phối viên chạy lệnh ở mục 9.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `src/app/(app)/.../page.tsx` | tạo | | 3 |

## 4. Dữ liệu

```sql
-- db/migrations/<YYYYMMDDHHMMSS>_<tên>.sql (bật RLS + policy `to noidi_app` + GRANT cho noidi_app; test pgTAP trong db/tests/)
```

Kiểu TypeScript tương ứng:

```ts
```

## 5. API / hợp đồng

| Route | Method | Ai gọi | Request | Response | Lỗi |
| --- | --- | --- | --- | --- | --- |
| | | | | | |

## 6. UI spec

### <Tên màn hình> — route `<...>`

Wireframe (375 px):

```
┌──────────────────────────┐
│                          │
└──────────────────────────┘
```

| Mục | Giá trị |
| --- | --- |
| Lưới / container | ví dụ `shell` (max-w-7xl, px-5 → sm:px-8) |
| Khoảng cách | ví dụ khối cách nhau 24 px (`gap-6`), padding thẻ 20 px (`p-5`) |
| Màu | token: `bg-azure`, `text-ink`, `text-ink-soft`, `bg-mist`... |
| Kiểu chữ | ví dụ tiêu đề `font-display text-3xl font-extrabold`; nội dung `text-base` |
| Bo góc, bóng | ví dụ thẻ `rounded-3xl`, nút `rounded-full` |
| Component dùng lại | `ButtonLink` (tone=blue)... |
| Trạng thái | mặc định / hover / focus / active / disabled / loading / rỗng / lỗi — mô tả từng cái |
| Responsive | 375: …; 768: …; 1280: … |
| Chuyển động | thời lượng, easing; bản `prefers-reduced-motion` |
| A11y | label, role, thứ tự tab, vùng chạm ≥ 44 px, tương phản ≥ 4.5:1 |
| Chữ trên giao diện | chép chính xác từng chuỗi tiếng Việt |

## 7. Các bước thực hiện

### Bước 1 — <mục tiêu>

- [ ] Xong
- **File:** `...` (tạo/sửa)
- **Dùng:** <hàm/kiểu từ bước trước, kèm chữ ký> · **Tạo ra:** <hàm/kiểu bước sau dùng, kèm chữ ký>
- **Làm gì:** chữ ký, giá trị bắt buộc, hành vi lỗi. Khung code chỉ cho thuật toán khó hoặc chuỗi phải chính xác — không viết sẵn thân hàm.
- **Skill:** (nếu có) ví dụ `react-best-practices`: `async-parallel`, `bundle-dynamic-imports`
- **Code hiện tại liên quan:** (nếu sửa file có sẵn) vị trí + đoạn trích ngắn

- **Kiểm tra xong bước:** `<lệnh chạy được trong sandbox, không dùng npm/npx>` → `<kết quả mong đợi>`
- **AC:** <số AC>

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| | unit / e2e / pgTAP | | |

Mỗi dòng **Trọng tâm review** của plan có ít nhất một ca kiểm thử ở đây.

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs            # trong sandbox
```

Ngoài sandbox (điều phối viên, nếu story cần Docker/mạng): <lệnh, ví dụ `npm run db:reset && node scripts/agents/verify.mjs db`>

## 10. Không được làm

-

## 11. Câu hỏi còn mở

(phải rỗng trước khi duyệt)
