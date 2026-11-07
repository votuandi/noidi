---
id: E02-US02
verdict: approved
round: 1
reviewer: claude
updated: 2026-11-07
---

# Review · E02-US02 · vòng 1

## Tóm tắt

Story đạt cả 5 AC và có kiểm thử cho từng AC: unit cho lọc, lưu trữ, trạng thái và giới hạn nghe thử; pgTAP cho cột `situation`; e2e 6 ca; đo 4G cho 100 bài, trung vị 594 ms. DAL không dùng service role, mọi truy vấn phía người học đều có `.eq("status", "published")` và lọc `user_id`. Không có blocker hay major. Có 4 phát hiện minor: thử nghe lại sau lỗi không chạy được, khôi phục lọc làm danh sách nhảy, giá trị lọc không còn chip, và chưa có test hiển thị thẻ "Đã xong · N điểm". Ba điểm điều phối viên nêu được xếp lần lượt nit (#5), nit (#6) và minor (#2).

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Chỉ bài `published`; lọc 4 nhóm, kết hợp được; nhớ lọc | đạt | `src/features/library/data.ts:21,40` (`.eq("status","published")`); `filters.ts:29-33`; `filters.test.ts` "filters each group and combines them with AND", "handles blocked, absent, and invalid storage"; e2e ca 1, 2, 4 (tài khoản admin không thấy bài archived, `/lesson/repeat-on-call-b1` hiện không tìm thấy) |
| Thẻ có tiêu đề, tình huống, CEFR, giọng, thời lượng, tốc độ nói, trạng thái | đạt (trạng thái done/điểm chỉ có unit cho logic, xem #4) | `lesson-card.tsx:11-20`; `status.test.ts` 4 ca; e2e ca 1 (tình huống, B1, "Chưa học") |
| Trang giới thiệu có nghe thử 10 giây đầu | đạt | `preview.ts:1-2`, `preview-player.tsx:23-26`; `preview.test.ts`; e2e ca 3 kiểm phát → tự dừng → `currentTime = 0`; ca 6 kiểm lỗi audio |
| Dưới 1 giây với 100 bài trên 4G | đạt | `e02-us02-library-perf.spec.ts`; bản build đo 565 / 622 / 594 ms (implement-report, mục điều phối viên); DAL chỉ đọc 9 cột metadata, không đọc `lesson_content` |
| Trạng thái rỗng (kèm Xóa lọc) và chưa có bài nào | đạt | `library-browser.tsx:44-50`, `library/page.tsx:30-34`; e2e ca 2 (`?cefr=B2` → rỗng → Xóa lọc), ca 5 |

Trọng tâm review (plan mục 8): admin chỉ thấy bài published có e2e ca 4. Đọc dữ liệu người khác: DAL dùng phiên người dùng (`createServerSupabaseClient`), có `.eq("user_id", userId)` (`data.ts:22-23`), RLS sẵn có. Giá trị lạ trong URL/localStorage có unit "rejects invalid values" và kiểm storage ném lỗi. Khôi phục không đè URL: e2e ca 2 giữ nguyên `?cefr=B2`, không có vòng lặp vì dùng `replaceState` trong effect `[]`. Audio lỗi có e2e ca 6.

## Lệnh xác minh

Điều phối viên đã chạy (implement-report, mục xác minh). Reviewer không chạy lại vì không có gì đáng nghi.

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt |
| types | đạt |
| test | đạt |
| schema / seed / skills / pipeline | đạt |
| build | đạt |
| `db:reset` + pgTAP | đạt |
| e2e `e02-us02-library.spec.ts` (bản build) | 6/6 đạt |
| perf 4G 100 bài | trung vị 594 ms |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | minor | `src/features/library/components/preview-player.tsx:38-44` | Sau lỗi tải (mạng chập chờn), bấm "Nghe thử" lần nữa không bao giờ thành công. Thẻ `<audio>` đã có `error` (MEDIA_ERR_SRC_NOT_SUPPORTED) nên theo chuẩn HTML `play()` từ chối ngay mà không tải lại. Người dùng phải tải lại cả trang. | Trong `toggle`, nếu `state === "error"` hoặc `audio.error` khác null thì gọi `audio.load()` trước `play()`. Thêm 1 ca e2e: chặn request lần đầu, `unroute`, bấm lại thì phát được. | điều phối viên | |
| 2 | minor | `src/features/library/components/library-browser.tsx:19-25` | Khôi phục lọc từ localStorage chạy sau hydrate. Người dùng thấy toàn bộ danh sách (tới 100 thẻ) rồi danh sách nhảy sang kết quả lọc, `aria-live` đọc số bài hai lần. Spec chọn cách này nên không sai spec, nhưng có layout shift thấy được. | Chấp nhận cho S1. Nếu muốn giảm: khi `!hasFilters(URL)` mà storage có lọc, ẩn lưới tới khi effect chạy xong (state `restoring`, ban đầu `false` ở server, đặt trong effect), hoặc chuyển lưu lọc sang cookie để server render đúng ngay (cần cập nhật spec). | implementer (hoặc hoãn) | |
| 3 | minor | `src/features/library/components/library-browser.tsx:35-38`, `filters.ts:34-42` | Giá trị lọc hợp lệ về cú pháp nhưng không còn trong `options` (ví dụ lọc đã lưu `topic=news` sau khi admin gỡ bài Tin tức cuối cùng, hoặc `duration=long` khi không có bài dài) thì không có chip nào ở trạng thái "đã chọn", kể cả "Tất cả". Người học thấy rỗng mà không biết đang lọc gì; chỉ còn nút "Xóa lọc" để thoát. | Khi giá trị đang chọn không có trong `options`, thêm nó vào danh sách chip (nhãn qua `topicLabel`/`accentLabel`/`durations`) để người học bỏ chọn được, hoặc bỏ giá trị đó khi khôi phục từ storage. | điều phối viên | |
| 4 | minor | `src/features/library/components/lesson-card.tsx:9-14` | AC yêu cầu thẻ hiện "đang học, đã xong, điểm" nhưng chỉ có unit cho logic `learnerStates`; phần hiển thị icon/màu/" · N điểm" của thẻ chưa có test nào chạy qua. Trong UI cũng chưa thấy được vì chưa có luồng ghi `lesson_progress`. | Thêm vào e2e ca 1 một bước dùng service client ghi `lesson_progress` (`completed_at` có giá trị) và `test_attempt` (score 88.6) cho người học test, rồi tải lại và kiểm thẻ có "Đã xong · 89 điểm". Thêm một dòng `completed_at = null` ở bài kia để kiểm "Đang học". | implementer | |
| 5 | nit | `src/features/library/components/library-browser.tsx:18,26` | (Điểm 1 của điều phối viên.) `filters` là object mới mỗi lần render nên `useMemo` của `filtered` luôn tính lại. Thực tế component không có state riêng, chỉ render lại khi `searchParams` đổi (lúc đó vẫn phải tính lại), nên không ảnh hưởng hiệu năng. `new URLSearchParams(params.toString())` cũng thừa. | `const filters = useMemo(() => parseFilters(params), [params]);` (`ReadonlyURLSearchParams` là `URLSearchParams`). | điều phối viên | |
| 6 | nit | `src/app/(app)/lesson/[slug]/page.tsx:21,36` | (Điểm 2 của điều phối viên.) `/lesson/<slug-sai>` trả HTTP 200. Đây là hành vi Next 16 đã ghi trong tài liệu: `notFound()` gọi sau khi `<Suspense>` bắt đầu stream giữ 200 và Next tự chèn `noindex` (`node_modules/next/dist/docs/01-app/03-api-reference/04-functions/not-found.md:193-195`). Trang cần đăng nhập nên không ảnh hưởng SEO, UI 404 hiện đúng. | Chấp nhận. Nếu sau này cần 404 thật: kiểm slug trong Proxy, hoặc dùng `generateStaticParams` cho bài published. | — | |
| 7 | nit | `src/features/library/components/library-browser.tsx:23,30` | Cả khôi phục lẫn đổi lọc đều ghi đè toàn bộ query, làm mất `?notice=no-admin`. Thông báo vẫn hiện vì đã render ở server, nhưng tải lại trang thì mất. | Giữ các khóa không phải lọc khi tạo query, hoặc chấp nhận vì `notice` chỉ cần hiện một lần. | điều phối viên | |
| 8 | nit | `src/features/library/components/preview-player.tsx:56,59` | `aria-valuenow` là số thực (ví dụ 2.345678), trình đọc màn hình đọc lẻ. Nhãn "Nghe thử 10 giây" vẫn giữ nguyên khi bài ngắn hơn 10 giây. | Làm tròn `aria-valuenow={Math.round(time)}`. Nhãn đang đúng spec chữ, để nguyên. | điều phối viên | |
| 9 | nit | `filter-group.tsx:3,10`; `library-browser.tsx:35-38`; `lesson-card.tsx:11-14` | Dòng rất dài, JSX dồn nhiều mức lồng vào một dòng, khó đọc và khó diff. | Tách props/className ra biến hoặc xuống dòng khi chạm vào các file này lần sau. Không bắt buộc. | — | |

Mốc diff của vòng này: `9e7f5c6..b3bb7b0`.

Ghi chú ngoài phạm vi (không tính là phát hiện): bucket `lessons` công khai, nên giới hạn 10 giây chỉ áp ở client và audio của bài draft cũng tải được nếu biết đường dẫn. Đây là thiết kế có sẵn (architecture, mục Storage), không do story này gây ra. Cần cân nhắc lại nếu sau này có bài trả phí.

## Kiểm tra UI

Reviewer đối chiếu ảnh trong `docs/work/E02-US02/screens/` (Codex chụp trên bản build :8051) với spec mục 6 và đọc class trong code. Không chạy Playwright MCP lại.

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/library` mặc định | đạt | đạt | đạt | 1/2/3 cột; chip `min-h-11`, `aria-pressed`; nhãn và chip cùng hàng ở xl |
| Lọc B1 / rỗng `?cefr=B2` | đạt | đạt | đạt | Chữ khối rỗng đúng `libraryCopy`; nút "Xóa lọc" ở hàng đếm và trong khối rỗng |
| `/lesson/standup-delay-b1` đang phát | đạt | đạt | đạt | Thanh tiến độ và `0:02 / 0:10`; "Bắt đầu · Sắp có" bị vô hiệu |
| `/lesson/khong-co` | đạt (HTTP 200, #6) | đạt | đạt | |
| Đang tải / lỗi tải / chưa có bài | không kiểm ảnh | | | Chưa có bài: e2e ca 5. Đang tải và lỗi: chỉ đọc code (`library/page.tsx:21-29`), khớp spec |

## Xử lý sau review (điều phối viên)

| # | Trạng thái | Ghi chú |
| --- | --- | --- |
| 1 | đã sửa | `preview-player.tsx`: gọi `audio.load()` khi đang lỗi trước `play()`; e2e "audio lỗi" bỏ chặn rồi bấm lại → phát được |
| 2 | hoãn | Đã chấp nhận ở cooking (rủi ro nêu khi duyệt); xem lại nếu người học phàn nàn |
| 3 | đã sửa | `filterOptions(lessons, selected)` luôn thêm giá trị đang chọn vào chip; unit test mới |
| 4 | đã sửa | e2e "thẻ hiện đang học và đã xong kèm điểm cao nhất" (ghi `lesson_progress`/`test_attempt` 72.4, 88.6 → "89 điểm") |
| 5 | đã sửa | `filters` dùng `useMemo` theo `params` |
| 6 | không sửa | Hành vi Next 16 có tài liệu; trang cần đăng nhập, có `noindex` |
| 7 | không sửa | `notice=no-admin` chỉ là thông báo một lần sau chuyển hướng; mất khi đổi lọc là chấp nhận được |
| 8 | đã sửa | `aria-valuenow={Math.round(time)}` |
| 9 | không sửa | Nit trình bày |

Xác minh sau sửa: `verify.mjs lint types test build` đạt; e2e 7/7 đạt trên bản build.
