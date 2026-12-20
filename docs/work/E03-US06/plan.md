---
id: E03-US06
status: approved
updated: 2026-12-20
---

# Plan · E03-US06 · Nghe khi di chuyển

## 1. Hiểu story

Người học đi làm (xe buýt, grab, đi bộ) mở chế độ **Nghe khi di chuyển** (`/commute`) từ Thư viện hoặc màn hình tổng kết bài học. Ứng dụng tự tạo danh sách phát gồm bài vừa học, các bài trong 7 ngày qua và các câu shadowing điểm thấp (`< 75`), phát liên tục bằng một phần tử `<audio>` bền vững kèm **Media Session API** để hiển thị tên bài và điều khiển phát/tạm dừng/chuyển bài ngay trên màn hình khóa hoặc tai nghe (Android Chrome & iOS Safari). Người học có thể bật tùy chọn **lặp mỗi câu 2 lần** và chọn **khoảng lặng giữa các câu** (`0s / 1.5s / 3s / 5s`) để nhẩm theo. Thời gian nghe ở chế độ này được cộng vào `daily_activity` (mục tiêu ngày) và hiển thị trên Dashboard admin qua ô **Phút nghe khi di chuyển / tổng phút (7 ngày)**.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `db/migrations/20261107150000_baseline.sql` | Bảng `public.daily_activity (user_id, date, minutes, sentences_shadowed, lessons_done)` có RLS chủ nhân | Thêm `commute_minutes` và `commute_seconds` + hàm RPC `public.admin_commute_stats(p_days)` kiểm `is_admin()` |
| `src/app/(app)/library/page.tsx` | Trang Thư viện hiển thị tiêu đề, mô tả, danh sách bài | Thêm nút **Nghe khi di chuyển** dẫn tới `/commute` |
| `src/features/listening/components/lesson-flow.tsx` | Điều phối học bài + bước Shadowing + tổng kết bài nghe | Thêm nút **Nghe khi di chuyển** dẫn tới `/commute` ở khu vực tổng kết / luyện tập |
| `src/app/admin/dashboard/page.tsx`, `src/features/admin/data.ts`, `src/content/admin.ts` | Mục Người học hiện có ô "Lượt nghe hoàn thành (7 ngày)" | Bổ sung `getAdminCommuteStats()` và ô **Phút nghe khi di chuyển / tổng phút (7 ngày)** |
| `src/features/player/controls.ts` | `segmentsFromPayload()` trích mảng câu + thời gian `startMs..endMs` | Tái sử dụng để lấy danh sách câu cho chế độ lặp mỗi câu 2 lần & khoảng lặng |
| `src/lib/storage/objects.ts` | `lessonMediaUrl()` tạo URL `/media/lessons/...` hỗ trợ Range | Tái sử dụng để phát audio từng bài trong danh sách phát |

## 3. Câu hỏi và quyết định

Người dùng yêu cầu tự chốt theo phương án khuyến nghị:

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Lưu thời gian nghe khi di chuyển vào đâu để vừa cộng vào mục tiêu ngày vừa tính được tỷ lệ trên Admin Dashboard? | Thêm `commute_minutes integer not null default 0` và `commute_seconds integer not null default 0` vào `public.daily_activity`. Mỗi lần `POST /api/commute/activity` cộng `deltaSeconds` (giới hạn `1..120` s/lần, tối đa `14.400` s/ngày), tự cộng số phút nguyên mới đạt vào cả `commute_minutes` lẫn `minutes`. | Khuyến nghị |
| 2 | Cách bảo đảm phát tiếp và lặp câu/khoảng lặng ổn định khi khóa màn hình điện thoại? | Giữ duy nhất 1 phần tử `<audio playsInline preload="auto">` không unmount khi chuyển bài; đăng ký đầy đủ `navigator.mediaSession.metadata`, `playbackState`, `setPositionState`, và action handlers (`play`, `pause`, `previoustrack`, `nexttrack`, `seekbackward`, `seekforward`, `seekto`) có bọc `try/catch`; dùng sự kiện `timeupdate` + `ended` của `<audio>` thay vì chỉ dựa vào `requestAnimationFrame` (bị tạm dừng khi khóa màn hình). | Khuyến nghị |
| 3 | Danh sách phát tạo ra khi người học chưa học bài nào thì hiện gì? | Ưu tiên: (1) Bài vừa học gần nhất, (2) Các bài đã học trong 7 ngày qua, (3) Tối đa 8 câu shadowing điểm `< 75` gần nhất; nếu người học chưa có bài nào trong lịch sử thì lấy tối đa 5 bài `published` mới nhất làm danh sách gợi ý (nếu hệ thống cũng chưa có bài thì hiện trạng thái rỗng kèm nút về Thư viện). | Khuyến nghị |
| 4 | Mức khoảng lặng giữa các câu để nhẩm theo gồm những tùy chọn nào? | `0` (Tắt), `1500` (1,5 giây), `3000` (3 giây), `5000` (5 giây), mặc định `0` (Tắt); cùng công tắc bật/tắt **Lặp mỗi câu 2 lần** và tốc độ `0.75× / 0.9× / 1× / 1.15×`. Nhớ tùy chọn vào `localStorage`. | Khuyến nghị |

## 4. Phạm vi

**Trong phạm vi:**

- Migration `db/migrations/20261220120000_commute_listening.sql`: thêm `commute_minutes`, `commute_seconds` vào `public.daily_activity` và hàm SECURITY DEFINER `public.admin_commute_stats(p_days integer default 7)` (kiểm `is_admin()`). Cập nhật `src/lib/db/types.ts` và test pgTAP `db/tests/21_commute_listening.test.sql`.
- API `POST /api/commute/activity` (`src/app/api/commute/activity/route.ts` + `route.test.ts`): kiểm Origin + phiên + `seconds` nguyên `1..120`, cộng vào `daily_activity` theo timezone `profile` (trần 14.400 s/ngày), trả về `{ minutes, commuteMinutes, commuteSeconds, dailyGoalMinutes }`.
- Module thuần `src/features/commute/playlist.ts`, `engine.ts`, `media-session.ts` + unit tests.
- Server DAL `src/features/commute/data.ts` (`getCommutePlaylist`).
- Trang `/commute` (`src/app/(app)/commute/page.tsx`) và trình phát `CommutePlayer` (`src/features/commute/components/commute-player.tsx` + `commute-player.test.tsx`).
- Nút **Nghe khi di chuyển** ở `/library` và màn hình tổng kết bài học (`src/features/tests/components/listening-result-view.tsx` / `lesson-flow.tsx`).
- Dashboard admin (`/admin/dashboard`): `getAdminCommuteStats()` + ô **Phút nghe khi di chuyển / tổng phút (7 ngày)**.

**Ngoài phạm vi:**

- Nút trên trang Hôm nay (thuộc E02-US03).
- Tải audio offline (Service Worker cache file m4a).
- Tạo playlist tùy chỉnh kéo thả bởi người học.

**Anti-goal:** Chuyển bài unmount `<audio>` khiến iOS/Android ngắt phát nền khi khóa màn hình; hoặc `POST /api/commute/activity` cho phép client gửi số phút tùy ý làm giả mục tiêu ngày; hoặc `admin_commute_stats` lộ dữ liệu cho người học thường.

## 5. Giải pháp

1. **DB & RPC**: Thêm `commute_minutes`, `commute_seconds` vào `daily_activity` (check `>= 0` và `commute_minutes <= minutes`) + hàm `public.admin_commute_stats(p_days)` kiểm `is_admin()`.
2. **API ghi nhận phút nghe**: `POST /api/commute/activity` dùng `withUser`, kiểm Origin/session, validate `seconds` (`1..120`), đọc `profile.timezone`, upsert `daily_activity` cộng dồn giây (trần 14.400 s/ngày) và quy đổi sang phút nguyên cộng đồng thời vào `commute_minutes` và `minutes`.
3. **Danh sách phát & Trình phát di chuyển**:
   - `buildCommutePlaylist()` ghép bài vừa học, bài 7 ngày qua và tối đa 8 câu shadowing `< 75` điểm.
   - `decideSentenceStep()` xử lý thuần logic lặp mỗi câu 2 lần và khoảng lặng `0 / 1.5 / 3 / 5s`.
   - `syncMediaSession()` cập nhật metadata, vị trí, trạng thái phát và 7 action handlers của Media Session API an toàn trên mọi trình duyệt.
   - `CommutePlayer` dùng 1 thẻ `<audio playsInline>` cố định, lắng nghe `timeupdate`/`ended`, flush thời gian nghe định kỳ 30s + khi tạm dừng / ẩn trang (`keepalive: true`).
4. **Lối vào & Admin Dashboard**: Thêm nút **Nghe khi di chuyển** trên `/library` và màn hình tổng kết bài; thêm ô **Phút nghe khi di chuyển / tổng phút (7 ngày)** vào mục Người học của `/admin/dashboard`.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Tạo bảng mới `commute_session` để lưu từng lần nghe | Dư thừa cho mục tiêu tổng phút ngày & tỷ lệ 7 ngày; mở rộng `daily_activity` sẵn có gọn hơn, trực tiếp cập nhật mục tiêu ngày trong 1 câu SQL. |
| Dùng `requestAnimationFrame` để canh hết câu khi lặp 2 lần | Trình duyệt di động tạm dừng rAF khi khóa màn hình, làm hỏng lặp câu và khoảng lặng; sự kiện `timeupdate` của `<audio>` vẫn chạy nền. |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:** `daily_activity.commute_minutes`, `daily_activity.commute_seconds`, RPC `public.admin_commute_stats(p_days integer default 7)`.
- **API / server:** `POST /api/commute/activity`; `getCommutePlaylist(userId)`; `getAdminCommuteStats()`.
- **UI:**
  - `/commute`: thanh mục tiêu ngày, thẻ đang phát lớn (nút lớn ≥ 48 px dễ bấm một tay khi di chuyển: Trước / Phát-Tạm dừng / Sau, tua ±10s), thanh tùy chọn **Lặp mỗi câu 2 lần** + **Khoảng lặng giữa câu (0s / 1.5s / 3s / 5s)** + tốc độ, và danh sách phát chia nhóm (Bài vừa học / Tuần này / Câu cần luyện).
  - `/library`: nút **Nghe khi di chuyển** ở phần đầu trang.
  - Tổng kết bài học: nút **Nghe khi di chuyển** để chuyển thẳng sang luyện nghe khi di chuyển.
  - `/admin/dashboard`: ô **Phút nghe khi di chuyển / tổng phút (7 ngày)** trong mục Người học.
- **Dịch vụ ngoài, biến môi trường:** Không thêm mới.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Hiển thị tên bài và điều khiển trên màn hình khóa qua Media Session API trên Android Chrome và iOS Safari | `syncMediaSession()` cài `MediaMetadata`, `playbackState`, `setPositionState` và handlers `play/pause/previoustrack/nexttrack/seekbackward/seekforward/seekto` | Unit (`media-session.test.ts`, `commute-player.test.tsx`) |
| Phát tiếp khi khóa màn hình (với PWA đã cài và trình duyệt thường) | 1 thẻ `<audio playsInline preload="auto">` bền vững không unmount khi đổi bài, tự chuyển bài qua sự kiện `ended`, canh câu qua `timeupdate` | Unit (`commute-player.test.tsx`, `engine.test.ts`) |
| Tùy chọn "lặp mỗi câu 2 lần" và khoảng lặng giữa các câu để nhẩm theo | `decideSentenceStep()` + công tắc **Lặp mỗi câu 2 lần** và bộ chọn **Khoảng lặng (Tắt / 1,5s / 3s / 5s)** trong `CommutePlayer` | Unit (`engine.test.ts`, `commute-player.test.tsx`) |
| Phút nghe ở chế độ này được tính vào mục tiêu ngày | `POST /api/commute/activity` cộng vào `daily_activity.minutes` và `commute_minutes`; hiển thị tiến độ mục tiêu ngày trên `/commute` và tỷ lệ 7 ngày trên `/admin/dashboard` | pgTAP (`21_commute_listening.test.sql`), unit (`route.test.ts`, `commute-player.test.tsx`) |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Người dùng thường gọi `select * from public.admin_commute_stats(7)` qua `withUser` | Hàm kiểm `is_admin()`, từ chối với lỗi `42501` (`forbidden`) | pgTAP (`21_commute_listening.test.sql`) |
| Client tự gọi `POST /api/commute/activity` gửi `seconds = 99999` hoặc số âm / không nguyên để giả mạo phút học | Server validate `1..120` nguyên (sai trả `400`) và áp trần `14.400` s/ngày | Unit (`src/app/api/commute/activity/route.test.ts`) |
| Trình duyệt không hỗ trợ Media Session API hoặc iOS Safari ném lỗi khi gọi `setActionHandler("seekto")` / `setPositionState` | `syncMediaSession()` bọc `try/catch` từng handler và `setPositionState`, không làm vỡ trình phát | Unit (`src/features/commute/media-session.test.ts`) |
| Người dùng bấm chuyển bài / tạm dừng / rời trang khi đang trong khoảng lặng giữa câu (`setTimeout`) | Hủy ngay timer khoảng lặng, không tự phát lại audio sau khi đã tạm dừng hoặc chuyển bài | Unit (`src/features/commute/engine.test.ts`, `commute-player.test.tsx`) |
| Danh sách phát không có bài nháp/đã gỡ rò rỉ cho admin khi vào trang người học `/commute` | Mọi truy vấn `getCommutePlaylist()` lọc tường minh `l.status = 'published'` | Code review + unit test |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Safari iOS yêu cầu thao tác chạm đầu tiên của người dùng mới phát audio | Không tự phát khi vừa vào trang; người học bấm nút Phát lớn (gesture thật), sau đó chuyển bài tiếp theo trong cùng `<audio>` vẫn phát nền bình thường |
| `daily_activity.commute_minutes <= minutes` có thể vi phạm nếu cập nhật không đồng bộ | Cập nhật `minutes` và `commute_minutes` bằng đúng cùng một giá trị `delta_minutes` trong 1 câu SQL `insert ... on conflict do update` |

## 10. Chia bước lớn

1. Migration DB (`daily_activity.commute_minutes`, `commute_seconds`, `admin_commute_stats`) + pgTAP + `db:types`.
2. API `POST /api/commute/activity` + unit tests.
3. Logic thuần `src/features/commute/` (`playlist.ts`, `engine.ts`, `media-session.ts`) + unit tests.
4. Server DAL `src/features/commute/data.ts`, copy `src/content/commute.ts`, và trang `/commute` + `CommutePlayer` + unit tests.
5. Lối vào từ `/library` + màn hình tổng kết bài học, và ô thống kê 7 ngày trên `/admin/dashboard`.
6. Xác minh toàn bộ (`verify.mjs`, `db:check`).

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — không cần thêm mới
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
