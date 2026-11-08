# Design system — NóiĐi

Nguồn: `src/app/globals.css` (`@theme inline`) và các component landing hiện có. UI của app học dùng cùng hệ này. Thiếu token → thêm vào `@theme` trong PR, ghi vào bảng dưới.

## Màu

| Token | Hex | Lớp Tailwind | Dùng cho |
| --- | --- | --- | --- |
| `ink` | `#0a2259` | `text-ink`, `bg-ink` | Chữ chính, nút tối |
| `ink-soft` | `#46567c` | `text-ink-soft` | Chữ phụ, mô tả |
| `azure` | `#1857f0` | `bg-azure`, `text-azure` | Màu thương hiệu, nút chính, vùng nhấn |
| `azure-deep` | `#0e3cbd` | `bg-azure-deep` | Hover của azure |
| `mist` | `#eaf1ff` | `bg-mist` | Nền thẻ, vùng phụ |
| `tangerine` | `#ff7a1a` | `bg-tangerine` | Kêu gọi hành động nổi bật, viền focus |
| `sun` | `#ffc92e` | `bg-sun` | Nhấn phụ, hover của tangerine |
| `good` | `#16a34a` | `text-good`, `bg-good` | Từ phát âm tốt, đáp án đúng (thêm ở E00-US02) |
| `warn` | `#d97706` | `text-warn`, `bg-warn` | Từ cần chỉnh (thêm ở E00-US02) |
| `bad` | `#dc2626` | `text-bad`, `bg-bad` | Từ sai, lỗi (thêm ở E00-US02) |
| trắng | `#ffffff` | `bg-white` | Nền trang |

Luôn kèm biểu tượng hoặc nhãn — không truyền đạt chỉ bằng màu.

## Kiểu chữ

| Vai trò | Lớp | Ghi chú |
| --- | --- | --- |
| Font nội dung | `font-sans` (Be Vietnam Pro 400–700) | Có subset tiếng Việt |
| Font tiêu đề | `font-display` (Bricolage Grotesque) | Tiêu đề, số lớn |
| Tiêu đề trang | `font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.12]` | Theo `SectionHeading` |
| Tiêu đề khối | `font-display text-2xl font-bold` | |
| Nội dung | `text-base` hoặc `text-lg leading-relaxed` | |
| Chú thích | `text-sm text-ink-soft` | |
| Phụ đề khi nghe | `text-lg sm:text-xl leading-relaxed` | Từ đang nói: nền `bg-sun/60`, bo `rounded-md` |

## Khoảng cách và bố cục

- Container: lớp tiện ích `shell` = `mx-auto w-full max-w-7xl px-5 sm:px-8`.
- Thang khoảng cách Tailwind (4 px mỗi đơn vị): khối cách nhau `gap-6` (24 px) hoặc `gap-8` (32 px); padding thẻ `p-5` (20 px) đến `p-8` (32 px).
- Breakpoint kiểm tra: 375 px (điện thoại), 768 px (`md`), 1280 px (`xl`).
- Vùng chạm tối thiểu 44 × 44 px; nút chính cao 52 px (`min-h-13`).

## Hình khối

| Thành phần | Lớp |
| --- | --- |
| Nút | `rounded-full`, `px-7`, `font-semibold`, hover nhấc `-translate-y-0.5` |
| Thẻ | `rounded-3xl` hoặc `rounded-2xl` |
| Khối lớn, hero | `rounded-[2.5rem]`, `lg:rounded-[4rem]` |
| Bóng | Hạn chế: `shadow` hoặc `shadow-lg` cho phần nổi |

## Component có sẵn

| Component | Đường dẫn | Ghi chú |
| --- | --- | --- |
| `ButtonLink` | `src/components/button-link.tsx` | Link dạng nút, tone: `orange`, `yellow`, `blue`, `outline` (trên nền màu), `outlineInk` (viền trên nền trắng), `ink`, `mist`; dùng chung tone với `Button` |
| `Button` | `src/components/ui/button.tsx` | Nút thật `type="button"` (mặc định) hoặc `submit`, cùng tone với `ButtonLink`; cao tối thiểu 52 px, hỗ trợ disabled và reduced motion |
| `Reveal`, `Stagger`, `StaggerItem`, `SectionHeading` | `src/components/reveal.tsx` | Chuyển động khi cuộn |
| `Phone` | `src/components/phone.tsx` | Khung điện thoại minh họa |
| `Logo` | `src/components/logo.tsx` | |
| `AdminPage` | `src/features/admin/components/admin-page.tsx` | Breadcrumb, tiêu đề và khoảng cách nội dung của trang admin |
| `Captions` | `src/features/player/components/captions.tsx` | Khung phụ đề tự cuộn, tên người nói, song ngữ, từ sáng và chú thích; biến thể chọn từ khi sửa |
| `TranscriptEditor` | `src/features/admin/components/transcript-editor.tsx` | Sửa chữ/timestamp, nghe từ/câu, kiểm lỗi và lưu phiên bản; dùng chung player |
| `StateNotice` | `src/features/admin/components/state-notice.tsx` | Thông báo `info`/`error`, có icon, status/alert và hành động tùy chọn |
| `ScriptBadge`, `StepBadge` | `src/features/admin/components/script-badge.tsx` | Nhãn trạng thái kịch bản và bước sản xuất; luôn có chữ và icon |

## Chuyển động

- Thư viện `motion/react`; easing mặc định `[0.22, 1, 0.36, 1]`, thời lượng 0.2–0.7 s.
- Tôn trọng `prefers-reduced-motion` (`useReducedMotion`); `globals.css` đã tắt animation lặp.
- Hoạt ảnh có sẵn: `animate-wave` (sóng âm), `animate-float`, `animate-ring` — hợp cho trạng thái đang ghi âm.

## Focus và a11y

- Focus: viền `3px` màu `tangerine`, `outline-offset: 3px` (toàn cục).
- `lang="vi"` ở `<html>`; đoạn tiếng Anh trong bài học đặt `lang="en"` để trình đọc màn hình đọc đúng.
