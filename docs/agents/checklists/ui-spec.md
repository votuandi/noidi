# Checklist viết UI spec trong `cooking.md`

Một UI spec đạt khi người implement dựng được giao diện mà không phải tự chọn bất kỳ màu, cỡ chữ, khoảng cách hay câu chữ nào.

## Bắt buộc cho mỗi màn hình / thành phần

- [ ] **Route và vị trí** trong cấu trúc `src/app/...`; layout cha.
- [ ] **Wireframe ASCII** ở 375 px; thêm 1280 px nếu bố cục khác hẳn.
- [ ] **Lưới:** container (`shell` hay max-width riêng), số cột theo breakpoint, khoảng cách giữa khối (px và lớp Tailwind, ví dụ `gap-6` = 24 px).
- [ ] **Màu:** chỉ dùng token trong [`docs/context/design-system.md`](../../context/design-system.md). Ghi rõ nền, chữ, viền, trạng thái.
- [ ] **Kiểu chữ:** font (`font-display` hay `font-sans`), cỡ, độ đậm, line-height cho tiêu đề, nội dung, chú thích.
- [ ] **Hình khối:** bo góc, viền, bóng — theo bảng trong design system.
- [ ] **Component dùng lại** (đường dẫn) và component mới (tên file, props + kiểu).
- [ ] **Trạng thái:** mặc định, hover, focus-visible, active, disabled, loading (skeleton hay spinner, kích thước), rỗng (chữ + hành động), lỗi (chữ + cách thử lại).
- [ ] **Responsive:** 375, 768, 1280 px — cái gì đổi (cột, ẩn/hiện, cỡ chữ).
- [ ] **Chuyển động:** thuộc tính, thời lượng, easing (mặc định của repo: `[0.22, 1, 0.36, 1]`), và hành vi khi `prefers-reduced-motion`.
- [ ] **A11y:** phần tử ngữ nghĩa (`button`, `nav`, `main`…), `aria-label` cho nút chỉ có icon, thứ tự tab, vùng chạm ≥ 44 × 44 px, tương phản chữ ≥ 4.5:1, không truyền đạt thông tin chỉ bằng màu.
- [ ] **Chữ hiển thị:** chép chính xác mọi chuỗi tiếng Việt (tiêu đề, nút, thông báo lỗi, trạng thái rỗng). Không để "Lorem ipsum" hay "TBD".
- [ ] **Âm thanh / micro** (nếu có): trạng thái xin quyền, đang ghi, đang chấm, lỗi thiết bị.

## Mẫu một dòng spec tốt

> Nút "Bắt đầu nghe": `ButtonLink` tone `blue`, cao 52 px (`min-h-13`), bo `rounded-full`, padding ngang 28 px (`px-7`), chữ `font-semibold`; hover `bg-azure-deep` + nhấc 2 px; disabled `opacity-50 cursor-not-allowed`; trên 375 px rộng 100%.

## Mẫu không đạt

> "Nút chính màu xanh, đặt ở dưới, đẹp và hiện đại."
