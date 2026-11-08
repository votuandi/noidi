---
id: E03-US04
verdict: approved
round: 2
reviewer: claude
updated: 2026-11-08
---

# Review · E03-US04 · vòng 1

## Tóm tắt

Phần lớn story đã chạy đúng: trình phát dùng chung, 6 tốc độ giữ cao độ, đổi câu, lặp câu và A–B, vùng chạm 44 px, preview DB không ghi tiến độ, route `/api/progress` kiểm theo thứ tự Origin → phiên → kích thước → body → bài. Còn 3 phát hiện major nên chưa duyệt:
1. AC "lưu khi rời trang" chưa đạt khi chuyển trang trong app (không có `pagehide`). Khi đóng tab thì beacon gửi vị trí cũ, có thể chậm tới 5 s. E2E chưa kiểm cả nhánh 5 s lẫn nhánh rời trang.
2. Listener `keydown` gắn trên `window` chiếm Space/←/→/R/S cả khi focus đang ở nút hoặc link ngoài trình phát, nhất là tab Audio của admin vốn có nhiều nút.
3. Nhánh preview đọc bài local và nút **Xem như người học** ở tab Audio chưa có test hay kiểm tra UI nào.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| 6 tốc độ 0.5–1.25×, giữ cao độ | đạt | `controls.ts:3-6`; `lesson-player.tsx:30-36,48-52`; unit `cycles and validates speed`; e2e `điều khiển, phím tắt…` (`playbackRate`/`preservesPitch` = [0.75, true], phím `s` → 0.9) |
| Câu trước/sau, lặp câu, lặp A–B | đạt | `controls.ts:7-22`, `lesson-player.tsx:53-85,107-115`; unit `finds sentences…`, `orders A–B…`; e2e lặp câu 2 rồi A–B "A–B: câu 1–2". Lặp không chạy khi tab ẩn (phát hiện 7) |
| Phím Space/←/→/R/S trên desktop | đạt, kèm lỗi phạm vi | `controls.ts:24-27`, `lesson-player.tsx:92-106`; e2e Space trên nút Phát đang focus → đúng 1 lần chuyển trạng thái. Phím bị chiếm cả ngoài trình phát (phát hiện 2) |
| Lưu vị trí mỗi 5 s và khi rời trang; preview không ghi | đạt một phần | 5 s: `lesson-player.tsx:117-122` (không có test riêng). Rời trang: `learner-player.tsx:18-26` chỉ bắt `pagehide`/`visibilitychange`; chuyển trang trong app thì không lưu, và vị trí gửi đi có thể cũ (phát hiện 1). E2E tiếp tục câu 3 chỉ dựa vào lần lưu khi tua (`seek`). Preview không ghi: e2e `admin xem bài DB…` đạt (0 request) |
| Phát < 1 s trên 4G (tải trước) | đạt | `preload="auto"` `lesson-player.tsx:127`; `e03-us04-player-perf.spec.ts`; điều phối viên đo trung vị 10.7 ms trên build production :8051 |
| Nút ≥ 44 px | đạt | e2e đo bounding box mọi `button` trong region ở 375 px; implement-report mục Kiểm tra UI |
| Preview chỉ admin mở được, đọc cả bài local lẫn DB | đạt một phần | `requireAdmin` ở đầu `getPreviewLesson` (`admin/data.ts:200-201`); e2e người học bị chặn, admin xem được bài DB published và draft. Bài **local**: chỉ có unit `choosePreviewSource`/`localSegments`, nhánh local của `getPreviewLesson` và tab Audio chưa được chạy (phát hiện 3) |
| (Kỳ vọng) Tab Audio dùng trình phát chung + nút **Xem như người học** | không kiểm được | `audio/page.tsx:43`; repo không có bài local nào có audio được commit, nên không có e2e hay ảnh UI cho trang này |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt (reviewer chạy lại) |
| types | đạt (reviewer chạy lại) |
| test | đạt (reviewer chạy lại) |
| build | đạt (điều phối viên, verify.mjs đủ 8 bước) |
| e2e `e03-us04-player.spec.ts` | 3/3 đạt (điều phối viên, build production :8051) |
| perf 4G | trung vị 10.7 ms (điều phối viên) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `src/features/player/components/learner-player.tsx:7-26`; `lesson-player.tsx:117-122` | AC "lưu khi rời trang" chưa đạt. (a) Chuyển trang trong app (link "Giới thiệu bài", menu, Back phía client) không phát `pagehide`/`visibilitychange`. Khi unmount, `<audio>` bị gỡ khỏi DOM và React không còn handler `pause` nên không có gì được lưu; đã nghe dưới 5 s thì mất toàn bộ. (b) Ref `position` chỉ cập nhật qua `onPosition` (5 s/pause/tua), nên beacon lúc đóng tab gửi vị trí cũ tới 5 s, có thể lùi một câu. (c) E2E không kiểm nhánh 5 s và nhánh rời trang: tiếp tục câu 3 chỉ nhờ lần lưu khi bấm "Câu sau" | Trong `LessonPlayer`, thêm một effect gọi `onPosition?.(Math.round(current.current), false)` khi `pagehide`, khi `visibilitychange` sang `hidden` và trong cleanup lúc unmount. `current` đã được rAF cập nhật mỗi khung; không dùng `audio.current` vì lúc cleanup ref đã null. `LearnerPlayer` giữ `fetch keepalive` (dùng được trong `pagehide`), bỏ hoặc giữ beacon nhưng lấy giá trị mới. Thêm e2e: (1) phát ~6 s không thao tác, kiểm DB > vị trí đầu; (2) phát ~2 s rồi bấm "Giới thiệu bài", kiểm DB đã đổi | implementer | đã sửa: flush trong cleanup unmount/pagehide/visibilitychange lấy `current`; e2e rời trang bằng link và lưu 5 s đạt |
| 2 | major | `src/features/player/components/lesson-player.tsx:92-106`; `controls.ts:24-26` | Listener `keydown` trên `window` xử lý Space/←/→/R/S cho mọi phần tử focus không phải ô nhập và gọi `preventDefault`. Focus ở nút ngoài trình phát (tab Audio của admin: tạo/duyệt audio, nghe thử giọng; nút trên header) thì Space không bấm nút đó mà phát/dừng audio. Phím một ký tự R/S hoạt động toàn trang (WCAG 2.1.4). Giữ Space thì `event.repeat` bật tắt liên tục | Truyền `ref` của `section` vào `onKey`: nếu `event.target` là phần tử tương tác (`closest("button, a, summary, [role=button], [role=radio], [role=checkbox], [role=tab], [role=menuitem]")`) và không nằm trong section thì bỏ qua. Bỏ qua `event.repeat`. Không dùng `defaultPrevented` vì `blockSpace` của chính trình phát đã chặn trước. Thêm unit cho `keyAction` (nhận cờ `insidePlayer`/`repeat`) và e2e: focus link "Giới thiệu bài" rồi nhấn Space thì audio vẫn dừng | điều phối viên | đã sửa: bỏ `repeat`, lọc `closest` ngoài section; e2e Space trên link. Còn nit N1 |
| 3 | major | `src/features/admin/data.ts:215-221`; `src/app/admin/lessons/[slug]/audio/page.tsx:43` | AC "đọc được cả gói bài local" và kỳ vọng "tab Audio có nút Xem như người học" chưa có test hay kiểm tra UI nào. Nhánh local của `getPreviewLesson` (URL file admin `?v=`, tên người nói, `audioState`) chưa từng chạy; ảnh UI chỉ có trang hệ thống/DB | Chạy `ui-verifier` trên `/admin/lessons/clarify-requirement-b1/audio` và `/admin/lessons/clarify-requirement-b1/preview` (working tree đang có `audio/` chưa commit của bài này) ở 375/768/1280, ghi vào implement-report. Nếu được, thêm unit cho `getPreviewLesson` với `getProductionLesson`/`getAudioTab` được mock (local có audio, local `missing` → `lesson: null`, `?source=db`) | điều phối viên | đã sửa: ui-verifier chạy bài local (implement-report); không thêm unit, chấp nhận |
| 4 | minor | `src/app/api/progress/route.ts:13-14` | `request.text()` đọc cả body vào bộ nhớ rồi mới kiểm 1 KB. `/api` không nằm trong matcher của `src/proxy.ts`, nên giới hạn `proxyClientMaxBodySize` không áp dụng. Người có phiên (Origin giả được ngoài trình duyệt) có thể gửi body hàng trăm MB. Phải có tài khoản nên chỉ là DoS bộ nhớ, không lộ dữ liệu | Từ chối 413 khi `Content-Length` > 1024. Đọc `request.body` theo stream, cộng dồn byte và `cancel()` khi vượt 1024. Thêm test với body có Content-Length lớn | điều phối viên | đã sửa: `readLimited` kiểm Content-Length rồi đọc stream; test `limits UTF-8 bytes` qua nhánh stream; nhánh Content-Length chưa có test (nit) |
| 5 | minor | `src/features/player/components/lesson-player.tsx:53-62,132` | Thanh tua gọi `seek` ở mỗi sự kiện `input`, `seek` gọi `onPosition`, nên kéo thanh tua hoặc giữ phím mũi tên gửi hàng chục `POST /api/progress` (mỗi lần là một upsert DB) | Chỉ gọi `onPosition` khi tua xong (sự kiện `change`/`pointerup`), hoặc throttle trong `LearnerPlayer` (ví dụ ≥ 1 s giữa hai lần gửi, trừ lần pause/rời trang) | điều phối viên | đã sửa: debounce 500 ms; flush xóa timer rồi gửi ngay |
| 6 | minor | `src/features/player/components/learner-player.tsx:19-25` | Beacon `visibilitychange`/`pagehide` gửi cả khi người học chưa phát lần nào. Chỉ cần mở `/learn` rồi chuyển tab là đã có dòng `lesson_progress`, mà thư viện đọc bảng này (`src/features/library/data.ts:23`) nên bài bị coi là đã bắt đầu | Chỉ gửi khi vị trí khác giá trị ban đầu hoặc đã có ít nhất một lần phát (`lastSent.current !== null` hay cờ `played`) | điều phối viên | đã sửa: cờ `touched` |
| 7 | minor | `src/features/player/components/lesson-player.tsx:107-122` | Lặp câu/A–B chỉ dựa vào rAF. Tab ẩn hoặc màn hình điện thoại khóa thì rAF dừng, audio chạy quá câu và mất tác dụng lặp. Spec chọn rAF, nhưng người học trên điện thoại hay tắt màn hình | Thêm kiểm biên trong `onTimeUpdate` khi `document.hidden` (chỉ để dự phòng; rAF vẫn là đường chính). Cần điều phối viên ghi Ruling vì lệch câu "Không dùng `timeupdate` cho lặp" | điều phối viên | đã sửa: `timeupdate` khi `document.hidden`; Ruling chấp nhận |
| 8 | minor | `src/features/player/components/lesson-player.tsx:30-36` | `initialize` (`onLoadedMetadata`) luôn tua về `startMs` ban đầu. Bấm "Thử lại" (`audio.load()`) sau lỗi mạng giữa bài thì quay về câu lưu lúc mở trang, mất vị trí hiện tại | Dùng `current.current` thay cho `startMs` trong `initialize` | điều phối viên | đã sửa: `initialize` dùng `current` |
| 9 | minor | `src/features/player/components/lesson-player.tsx:134-136` | ◀/▶ dùng `disabled` ở câu đầu/cuối. Khi dùng bàn phím (Enter) đi tới câu cuối, nút đang focus bị disabled và focus rơi về `body`. Ở câu 1, ◀ cũng không còn "về đầu câu" như mô tả ở `jump` | Dùng `aria-disabled` + bỏ qua click thay cho `disabled`, hoặc chuyển focus sang nút Phát khi nút đang focus bị vô hiệu | điều phối viên | đã sửa: `aria-disabled` + chặn click |
| 10 | nit | `src/content/library.ts:27` | `libraryCopy.soon` không còn chỗ dùng; cooking bước 4 yêu cầu xóa | Xóa khóa `soon` | điều phối viên | đã sửa |
| 11 | nit | `src/features/player/progress.ts:6`, `src/app/api/progress/route.ts:1,4,20`, `src/features/player/data.ts:8` | Regex slug chép ở 3 chỗ trong khi đã có `isValidSlug` (`src/features/admin/content-dir`). Route dùng import tương đối `../../../` thay vì alias `@/` | Tách `isLessonSlug` dùng chung; đổi sang `@/lib/auth/origin`, `@/features/player/progress` | điều phối viên | một phần; đồng ý phản biện (Vitest không có alias), gộp regex hoãn |
| 12 | nit | `src/features/admin/data.ts:204-218` | Preview local gọi `getProductionLesson` hai lần (trực tiếp và trong `getAudioTab`) và kéo theo `getVoiceOptions` (CLI, cache 60 s) dù không cần. `requireAdmin`/`redirect` của `getAudioTab` nằm trong `try/catch` nên một redirect sẽ thành `error` | Tách hàm đọc transcript + `audioState` khỏi `getAudioTab` để preview dùng riêng | implementer | hoãn (chấp nhận) |
| 13 | nit | `src/features/player/components/lesson-player.tsx:92,140`; `src/app/admin/lessons/[slug]/preview/page.tsx:26`; `src/app/api/progress/route.test.ts:19` | `{ ...event }` trên KeyboardEvent không có tác dụng. `role="radio"` không có điều hướng bằng mũi tên (mũi tên đang đổi câu), nên ngữ nghĩa radiogroup lệch. Preview dùng `Suspense fallback={null}`. Test môi trường production gọi `vi.unstubAllEnvs()` ở cuối test thay vì trong `afterEach` | Bỏ spread. Cân nhắc dùng nhóm nút `aria-pressed` cho tốc độ. Thêm skeleton giống trang học. Chuyển `unstubAllEnvs` vào `afterEach` | điều phối viên | một phần: bỏ spread, nhóm `aria-pressed`; hoãn skeleton và `unstubAllEnvs` (chấp nhận) |

Mốc diff vòng 1: `316f934..4e25667`. Vòng 2: `4e25667..HEAD`.

## Vòng 2

lint, types, test: đạt (reviewer chạy lại). Build và e2e 3/3 theo điều phối viên (prod :8051).

Phát hiện mới (đều nit, không chặn):
- N1 `lesson-player.tsx` bộ lọc phím có `[tabindex]`: phần tử ngoài trình phát mang `tabindex` (kể cả `-1` do Next đặt khi điều hướng, nếu có) sẽ chặn phím tắt cho đến khi bấm ra nền. Cân nhắc chỉ loại `[tabindex]:not([tabindex='-1'])`.
- N2 Cleanup unmount gọi `flushPosition` (useEffectEvent) trong cleanup: chạy đúng (e2e đạt, Strict Mode no-op vì `touched`=false), nhưng ngoài mẫu tài liệu; giữ và theo dõi khi nâng React.
- N3 E2E Space-trên-link chờ 300 ms cố định; yếu nhưng hợp lệ vì toggle đổi `paused` đồng bộ.

Kiểm hồi quy theo yêu cầu: debounce 500 ms không làm mất vị trí vì flush xóa timer và gửi ngay; cleanup `LearnerPlayer` chỉ xóa timer, flush của con tự gửi; dedupe `lastSent` an toàn khi beacon trùng. Không thấy test bị nới lỏng (đổi `radio`→`button` khớp thay đổi ngữ nghĩa).

Trọng tâm review (plan mục 8):
- TT1 (gọi thẳng API): đạt. `route.test.ts` kiểm 403/401/413/400/404/500, Origin được kiểm trước phiên, e2e kiểm 403 và 404 với bài draft. Riêng việc đọc body: phát hiện 4.
- TT2 (Space khi nút đang focus): đạt với nút của trình phát (e2e). Phím bị chiếm ngoài trình phát: phát hiện 2.
- TT3 (lặp câu cuối, B trước A, đổi câu khi đang lặp): đạt. Unit `pressAB`/`loopRange`; `ended` lặp lại câu cuối (`lesson-player.tsx:75-84`). Thiếu unit cho `loopRange` A–B, nên bổ sung.
- TT4 (vị trí vượt độ dài, rơi vào khoảng nghỉ): đạt (unit `segmentIndexAt` 600 → 1, 2000 → 1).
- TT5 (preview thiếu audio, không phải admin): người không phải admin bị chặn (e2e); route file audio local không đổi và vẫn chỉ cho admin. Nhánh local thiếu audio chưa chạy: phát hiện 3.

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/lesson/standup-delay-b1` | đạt | đạt | đạt | Theo implement-report (ui-verifier, build production :8051) |
| `/lesson/standup-delay-b1/learn` | đạt | đạt | đạt | Theo implement-report; dòng phím tắt chỉ hiện ≥ 1024 |
| `/admin/lessons/standup-delay-b1/preview?source=db` | đạt | đạt | đạt | Chip đã đổi sang nhãn tiếng Việt, thân trang dùng `h2` |
| `/admin/lessons/<local>/audio`, `/admin/lessons/<local>/preview` | chưa kiểm | chưa kiểm | chưa kiểm | Phát hiện 3 |

## Phản hồi của điều phối viên sau vòng 1

| # | Xử lý |
| --- | --- |
| 1 | Đã sửa. `LessonPlayer` gọi `onPosition(ms, flush=true)` khi `pagehide`, khi `visibilitychange` sang hidden và trong cleanup lúc unmount (điều hướng trong app); vị trí lấy từ `current` (cập nhật mỗi frame), không còn cũ 5 s. `LearnerPlayer` gửi ngay bằng `sendBeacon` khi flush (bị từ chối thì dùng `fetch` keepalive). E2E mới: rời trang bằng link "Giới thiệu bài" ngay sau khi đổi câu → DB = đầu câu 4; đang phát không thao tác → lần lưu 5 s ghi vị trí mới. |
| 2 | Đã sửa. Bỏ qua `event.repeat`; bỏ qua khi focus là phần tử tương tác nằm ngoài `section` của trình phát. R/S chỉ còn tác dụng khi focus ở nền trang hoặc trong trình phát (story yêu cầu phím một ký tự). E2E mới: focus link ngoài trình phát, nhấn Space → audio vẫn dừng. |
| 3 | Đã kiểm. `ui-verifier` chạy trên `clarify-requirement-b1` (audio nằm trong working tree) ở 375/1280 px: trình phát trong tab Audio, nút Xem như người học, preview hiện tên người nói thật, audio phát qua route file của admin, không có request `/api/progress`; bài chưa có audio thì hiện thông báo kèm nút "Mở tab Audio". Kết quả ở implement-report. Không thêm unit cho `getPreviewLesson` vì phải mock 4 tầng; logic chọn nguồn đã có unit trong `preview.test.ts`. |
| 4 | Đã sửa. Kiểm `Content-Length` trước, rồi đọc stream, vượt 1024 byte thì hủy. |
| 5 | Đã sửa. `LearnerPlayer` chỉ gửi vị trí cuối sau khi dừng tay 500 ms (flush thì gửi ngay). |
| 6 | Đã sửa. Cờ `touched`: chỉ lưu khi đã phát hoặc tua. |
| 7 | Đã sửa. Khi tab ẩn, sự kiện `timeupdate` gọi `tick` (~4 Hz, thô hơn rAF nhưng lặp vẫn chạy). Ruling: thêm đường dự phòng này ngoài spec — rAF không chạy khi tab ẩn — cái giá: lặp khi tab ẩn có thể lố tới khoảng 250 ms. |
| 8 | Đã sửa. `initialize` dùng `current` thay cho vị trí lúc mở trang. |
| 9 | Đã sửa. ◀/▶ dùng `aria-disabled` thay cho `disabled`; `jump` không nhảy quá câu cuối. |
| 10 | Đã sửa. Xóa `libraryCopy.soon`. |
| 11 | Một phần. Không đổi sang alias `@/` vì Vitest không giải alias cho module không bị mock (`route.test.ts` lỗi "Cannot find package"). Hoãn việc gộp regex slug. |
| 12 | Hoãn: tối ưu, không ảnh hưởng hành vi. |
| 13 | Một phần. Bỏ spread `...event`; nhóm tốc độ đổi thành `role="group"` gồm các nút `aria-pressed`. Hoãn skeleton của preview và việc chuyển `unstubAllEnvs`. |

Xác minh: lint, types, test, build đạt; e2e `e03-us04-player.spec.ts` 3/3 đạt trên production build :8051.
