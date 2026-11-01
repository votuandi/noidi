---
id: <ID>
status: draft
implementer: codex
updated: <YYYY-MM-DD>
---

# Cooking · <ID> · <tiêu đề story>

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Spec sai hoặc không làm được → dừng và ghi vào `implement-report.md` mục **Chặn**. Không commit.

## 1. Phạm vi

**Làm:** <gạch đầu dòng>

**Không làm:** <gạch đầu dòng>

## 2. Chuẩn bị (điều phối viên làm trước)

| Loại | Tên | Phiên bản / giá trị mẫu | Ghi chú |
| --- | --- | --- | --- |
| npm | | | |
| env | `NEXT_PUBLIC_...` | `example` | thêm vào `.env.example` |

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `src/app/(app)/.../page.tsx` | tạo | | 3 |

## 4. Dữ liệu

```sql
-- supabase/migrations/<timestamp>_<tên>.sql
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
- **Làm gì:**
- **Code hiện tại liên quan:** (nếu sửa file có sẵn)

```ts
```

- **Kiểm tra xong bước:** `<lệnh>` → `<kết quả mong đợi>`
- **AC:** <số AC>

## 8. Kiểm thử

| AC | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| | unit / e2e | | |

## 9. Lệnh xác minh cuối

```bash
npm run lint
npx tsc --noEmit
npm test --if-present
npm run build
```

## 10. Không được làm

-

## 11. Câu hỏi còn mở

(phải rỗng trước khi duyệt)
