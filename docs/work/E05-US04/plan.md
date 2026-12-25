---
id: E05-US04
status: approved
updated: 2026-12-20
---

# Plan · E05-US04 · Shadow không chữ và shadow cả đoạn

## 1. Hiểu story

Người học sau khi đã luyện **Shadow có chữ** (E05-US03) muốn nâng mức thử thách bằng tai:
1. **Shadow không chữ** (`shadowBlind` / `shadow_blind`): ẩn transcript khi nói đồng thời theo từng đoạn 15–30 giây; có nút **"Nhìn trộm"** hiện chữ đúng 3 giây và đếm lại số lần nhìn trộm để lưu cùng bản ghi chấm. Chế độ này mặc định chỉ mở khi đã có ít nhất một lần Shadow có chữ đạt ngưỡng (≥ 75 điểm) trong bài, nhưng người học có thể tắt điều kiện khóa này trong trang **Cài đặt** (`/settings`).
2. **Shadow cả đoạn** (`shadowFull` / `shadow_passage`): nói đuổi theo liền một mạch toàn bộ bài học ở tốc độ cố định **1×**, lưu thành **một bản ghi** `speech_attempt` duy nhất và hiển thị điểm tổng kèm so sánh trực tiếp với **lần shadow cả bài đầu tiên** và **lần tốt nhất**.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `src/features/shadowing/components/shadowing-step.tsx` | Hiện 4 chế độ (`repeat`, `shadowText`, `shadowBlind`, `shadowFull`); `shadowBlind` và `shadowFull` đang gắn nhãn "Sắp có" | Mở hai chế độ `shadowBlind` (kèm điều kiện khóa theo Shadow có chữ / Cài đặt) và `shadowFull` |
| `src/features/shadowing/components/shadow-text-session.tsx` | `createShadowTextController` + `ShadowTextSession` hoàn chỉnh cho shadow theo đoạn 15–30 s | Mở rộng biến thể `variant?: "text" | "blind"` (ẩn transcript, nút Nhìn trộm 3 giây, đếm `peekCount`) và callback `onPassedShadowText` |
| `src/features/shadowing/passages.ts` | `resolveShadowPassages`, `splitPassageAssessmentBySentence`, `SHADOW_PASS_SCORE = 75` | Tái sử dụng chia đoạn cho `shadowBlind`, chia điểm từng câu cho cả `shadowBlind` và `shadowFull`; bổ sung helper thuần tính so sánh `first` / `best` cho `shadowFull` |
| `src/features/shadowing/mic-check.ts` | `modeAvailability` đã khóa `shadowText`, `shadowBlind`, `shadowFull` khi `issues.includes("speaker")` | Tái sử dụng trực tiếp khóa loa cho cả hai chế độ mới |
| `src/app/api/speech-assess/route.ts`, `src/lib/scoring/client.ts`, `src/lib/scoring/types.ts` | Hiện hỗ trợ `mode = "repeat" | "shadow_text"` | Mở rộng hỗ trợ `shadow_blind` (kiểm cổng mở khóa ở server + ghi `peekCount`) và `shadow_passage` (giới hạn 180 s / 6 MB / 4.000 ký tự, lưu 1 bản ghi, trả so sánh `first` & `best`) |
| `src/lib/scoring/azure.ts`, `src/lib/scoring/fake.ts`, `src/lib/scoring/wav.ts` | `parseWavInfo(bytes)` trong `azure.ts` và `fake.ts` đang dùng ngưỡng mặc định 30 s / 2 MB | Truyền `maxSeconds` / `maxBytes` theo `options?.mode` để `shadow_text`, `shadow_blind` (45 s) và `shadow_passage` (180 s / 6 MB) không bị từ chối ở tầng adapter |
| `src/features/player/data.ts`, `src/features/listening/components/lesson-flow.tsx`, `src/app/(app)/lesson/[slug]/learn/page.tsx` | `getLearnLesson()` tải `profile`, `speech_attempt` (hiện chỉ lấy `mode = 'repeat'`) và truyền vào `LessonFlow` → `ShadowingStep` | Bổ sung `hasPassedShadowText`, `shadowBlindRequirePass` và `shadowFullHistory` (`firstScore`, `bestScore`, `latestScore`, `attemptCount`) |
| `src/app/(app)/settings/page.tsx` | Hiện chỉ có mục Tài khoản (email + Đăng xuất) | Thêm mục **Cài đặt luyện nói** với nút bật/tắt yêu cầu đạt Shadow có chữ trước khi mở Shadow không chữ (lưu vào `public.profile`) |
| `src/content/shadowing.ts`, `src/content/auth.ts` | Chuỗi tiếng Việt cho shadowing và trang cài đặt | Bổ sung copy cho `shadowBlind`, `shadowFull` và cài đặt mở khóa |
| `src/lib/analytics/catalog.ts` | `SHADOW_MODES` đã có sẵn `"shadow_blind"` và `"shadow_passage"` | Gửi `sentence_recorded` với đúng mode khi ở chế độ người học |

## 3. Câu hỏi và quyết định

Người dùng yêu cầu tự chốt theo phương án khuyến nghị:

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Lưu cài đặt "tắt khóa Shadow không chữ" ở DB hay `localStorage`? | Lưu ở cột `public.profile.shadow_blind_require_pass boolean not null default true` (1 migration nhỏ + pgTAP + `db:types`). Đồng bộ mọi thiết bị và cho phép server kiểm tra cổng mở khóa tại `POST /api/speech-assess`. | Khuyến nghị |
| 2 | Ngưỡng "đạt Shadow có chữ" để mở khóa Shadow không chữ là bao nhiêu? | `overall >= 75` (`SHADOW_PASS_SCORE = 75`, thống nhất toàn Epic E05), tính trên bất kỳ lượt `speech_attempt` nào có `mode = 'shadow_text'` trong cùng bài học (hoặc vừa đạt trong phiên hiện tại). Ở chế độ `preview` của admin, luôn mở để admin kiểm thử được ngay. | Khuyến nghị |
| 3 | Cơ chế "Nhìn trộm 3 giây" trong Shadow không chữ hoạt động ra sao? | Trong pha `shadowing`, transcript mặc định ẩn. Bấm **Nhìn trộm (3s)** sẽ tăng `peekCount` lên 1, hiện transcript sáng theo từ trong đúng `3000 ms` (kèm đếm ngược `3s → 2s → 1s`), rồi tự ẩn lại. Nút bị khóa trong lúc đang hiện để tránh bấm đúp làm lệch số lần. `peekCount` đặt lại `0` mỗi lượt mới và gửi lên server lưu ở `speech_attempt.raw.peekCount`. | Khuyến nghị |
| 4 | Giới hạn audio cho **Shadow cả đoạn** (`shadow_passage`) là bao nhiêu? | `maxSeconds = 180` (3 phút), `maxBytes = 6 MB` (180 s × 32 KB/s ≈ 5,76 MB), `maxReferenceTextLen = 4000`, `timeoutMs = 30_000`. Toàn bộ bài được ghi thành một WAV duy nhất ở tốc độ cố định `1×` và lưu thành 1 dòng `speech_attempt` (`mode = 'shadow_passage'`, `segment_id = segments[0].id`). | Khuyến nghị |
| 5 | Cách tính so sánh "lần đầu tiên" và "lần tốt nhất" cho Shadow cả đoạn? | Từ toàn bộ lượt `mode = 'shadow_passage'` của người học trong bài (sắp theo `created_at asc`): `firstScore` = lượt đầu tiên, `bestScore` = điểm `overall` cao nhất trước hoặc tính cả lượt hiện tại; đánh dấu **Kỷ lục mới** khi từ lượt thứ 2 trở đi lượt hiện tại vượt `previousBestScore`. Ở chế độ preview, tính trên lịch sử trong phiên hiện tại. | Khuyến nghị |

## 4. Phạm vi

**Trong phạm vi:**

- Migration `db/migrations/20261220110000_shadow_blind_gate.sql`: thêm `shadow_blind_require_pass boolean not null default true` vào `public.profile`, cập nhật `src/lib/db/types.ts`, thêm test pgTAP.
- Trang `/settings`: thêm mục **Cài đặt luyện nói** với switch/form server action bật/tắt `shadow_blind_require_pass`.
- Server `getLearnLesson()`: tải thêm `hasPassedShadowText`, `shadowBlindRequirePass`, `shadowFullHistory` và truyền qua `LessonFlow` → `ShadowingStep`.
- `POST /api/speech-assess`, `src/lib/scoring/client.ts`, `azure.ts`, `fake.ts`, `types.ts`:
  - Hỗ trợ `mode = "shadow_blind"` (kiểm tra cổng mở khóa ở server khi `persist=1`, validate và lưu `peekCount` vào `raw.peekCount`).
  - Hỗ trợ `mode = "shadow_passage"` (giới hạn 180 s / 6 MB / 4.000 ký tự / timeout 30 s, lưu 1 bản ghi `speech_attempt`, trả `shadowFullComparison`).
  - Truyền đúng `maxSeconds` / `maxBytes` vào `parseWavInfo()` ở tầng adapter (`azure.ts`, `fake.ts`).
- UI **Shadow không chữ**: mở rộng `ShadowTextSession` hỗ trợ `variant="blind"` (ẩn transcript, nút **Nhìn trộm (3s)** có đếm ngược 3 giây, hiển thị và ghi nhận `peekCount`, gửi analytics `shadow_blind`).
- UI **Shadow cả đoạn**: tạo `ShadowFullSession` (`src/features/shadowing/components/shadow-full-session.tsx`) cho shadow liền cả bài ở tốc độ `1×` (khóa khi đang dùng loa, xác nhận tai nghe, đếm ngược 3 s, phát + ghi âm liên tục toàn bài, hiển thị điểm tổng + so sánh với lần đầu tiên và lần tốt nhất + kết quả theo từng câu, gửi analytics `shadow_passage`).
- Cập nhật `ShadowingStep`: mở khóa/hiển thị trạng thái cho `shadowBlind` (kèm liên kết sang `/settings` khi bị khóa) và `shadowFull`; tự động mở khóa `shadowBlind` ngay khi vừa đạt Shadow có chữ trong phiên.

**Ngoài phạm vi:**

- Giao diện admin mới (story ghi rõ không có).
- Lưu file audio của `shadow_blind` hoặc `shadow_passage` lên kho recordings (chỉ `repeat` lưu audio theo E05-US05).
- Biểu đồ lịch sử chi tiết nhiều buổi trên trang `/progress` (thuộc Epic E07).

**Anti-goal:** Người học bấm "Nhìn trộm" nhưng chữ không tự ẩn sau 3 giây hoặc không ghi nhận số lần; hoặc người học chưa đạt Shadow có chữ vẫn vào được (hoặc gọi thẳng API) chế độ không chữ khi cài đặt khóa đang bật; hoặc Shadow cả bài bị từ chối vì giới hạn 30 s/2 MB cũ.

## 5. Giải pháp

1. **DB & Cài đặt (`/settings`)**: thêm cột `shadow_blind_require_pass` (mặc định `true`) vào `public.profile` bằng migration mới, thêm server action `updateShadowBlindGateAction` trong `src/app/(app)/settings/actions.ts` và component client `ShadowSettingsCard` trên `/settings`.
2. **Logic thuần (`src/features/shadowing/passages.ts`)**:
   - Thêm hàm `summarizeShadowFullComparison(history, currentOverall)` tính `firstScore`, `bestScore`, `previousBestScore`, `attemptCount`, `deltaFromFirst`, `deltaFromBest`, `isNewBest`.
   - Thêm hàm `canAccessShadowBlind({ speakerLocked, mode, requirePass, hasPassedShadowText })` trả `{ allowed, reason }`.
3. **API & Scoring Adapter**:
   - Mở rộng `AssessMode` thành `"repeat" | "shadow_text" | "shadow_blind" | "shadow_passage"` với bảng giới hạn tập trung (`getModeLimits(mode)`).
   - `AzurePronunciationAdapter` và `FakePronunciationAdapter` đọc `getModeLimits(options?.mode)` khi gọi `parseWavInfo`.
   - `POST /api/speech-assess`:
     - Với `shadow_blind` + `persist=1`: kiểm tra `profile.shadow_blind_require_pass` và `speech_attempt` (`mode='shadow_text' and overall >= 75`), trả `403` nếu chưa đạt; validate `peekCount` (`0..100`) và lưu vào `raw.peekCount`.
     - Với `shadow_passage` + `persist=1`: validate `passageSegmentIds` là tập con hợp lệ không trùng thuộc bài (tối đa 120 câu), lưu 1 dòng `speech_attempt` (`mode = 'shadow_passage'`), truy vấn lịch sử `shadow_passage` của bài để trả `shadowFullComparison`.
4. **UI Shadowing**:
   - `ShadowTextSession` nhận `variant?: "text" | "blind"` và `onPassedShadowText?: () => void`: ở `variant="blind"`, ẩn transcript trong `ready/countdown/shadowing`, hiển thị khung tập trung nghe + nút **Nhìn trộm (3s)** mở transcript trong `3000 ms` rồi tự ẩn, ghi nhận `peekCount`.
   - `ShadowFullSession`: controller thuần `createShadowFullController` + UI cho cả bài ở tốc độ `1×`, hiển thị thẻ so sánh **Lần đầu tiên** và **Lần tốt nhất** nổi bật ngay trên kết quả, kèm bảng chi tiết từng câu.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Lưu cài đặt mở khóa Shadow không chữ chỉ ở `localStorage` | Không đồng bộ giữa các thiết bị và server không thể chặn client gọi thẳng `POST /api/speech-assess` với `mode=shadow_blind`. |
| Nhân bản toàn bộ `ShadowTextSession` thành file riêng `ShadowBlindSession` dài ~1.400 dòng | Trùng lặp 90% logic audio/recorder/countdown/scoring/summary, khó bảo trì; thêm prop `variant="blind"` gọn và chia sẻ test dễ hơn. |
| Gộp `ShadowFullSession` vào `ShadowTextSession` | `ShadowFullSession` có luồng khác rõ: cố định 1×, không chọn đoạn/tăng tốc, và hiển thị khối so sánh `Lần đầu` vs `Tốt nhất`; tách riêng giữ component sạch và dễ đọc. |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:**
  - Migration `db/migrations/20261220110000_shadow_blind_gate.sql`: `alter table public.profile add column shadow_blind_require_pass boolean not null default true;`
  - `public.speech_attempt`: lưu `mode = 'shadow_blind'` (`raw.peekCount`, `raw.passageIndex`, `raw.passageSegmentIds`, `raw.speed`) và `mode = 'shadow_passage'` (`raw.passageSegmentIds`, `raw.speed = 1`).
- **API / server:**
  - `POST /api/speech-assess`: mở rộng `shadow_blind` (kiểm khóa server, nhận `peekCount`) và `shadow_passage` (180 s / 6 MB / 4.000 ký tự, trả `shadowFullComparison`).
  - Server action `updateShadowBlindGateAction(requirePass: boolean)` trong `src/app/(app)/settings/actions.ts`.
  - `getLearnLesson()`: đọc thêm `shadow_blind_require_pass`, `hasPassedShadowText`, `shadowFullHistory`.
- **UI:**
  - `/settings`: thêm thẻ **Cài đặt luyện nói** có công tắc bật/tắt điều kiện mở Shadow không chữ, thông báo trạng thái đã lưu.
  - `ShadowingStep`: thẻ **Shadow không chữ** hiện khóa loa / khóa chưa đạt Shadow có chữ (kèm link `/settings`) / nút **Bắt đầu luyện**; thẻ **Shadow cả đoạn** hiện khóa loa / nút **Bắt đầu luyện**.
  - `ShadowTextSession (variant="blind")`: ẩn chữ, nút **Nhìn trộm (3s)** với đếm ngược, badge số lần nhìn trộm trong lúc luyện, trên kết quả và tổng kết.
  - `ShadowFullSession`: thông tin cả bài ở tốc độ `1×`, xác nhận tai nghe, đếm ngược 3 s, ghi âm liền cả bài (tùy chọn hiện/ẩn chữ khi đang nói không có — ẩn chữ mặc định hoặc hiển thị tiến độ câu? Trong Shadow cả đoạn người học luyện bằng tai, hiển thị thanh tiến độ + câu hiện tại số mấy/tổng số câu, sau khi chấm hiện điểm tổng + thẻ so sánh Lần đầu & Tốt nhất + chi tiết từng câu).
- **Dịch vụ ngoài, biến môi trường:** Không thêm dịch vụ hoặc biến môi trường mới.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Chế độ không chữ chỉ mở khi đã có ít nhất một lần shadow có chữ đạt ngưỡng trong bài (tắt được trong cài đặt) | Cột `profile.shadow_blind_require_pass` (mặc định `true`), công tắc ở `/settings`, kiểm tra ở `ShadowingStep` + cập nhật tức thì khi vừa đạt `shadowText`, và chặn `403` ở `POST /api/speech-assess` | pgTAP (`db/tests/`), unit (`passages.test.ts`, `route.test.ts`, `shadowing-step.test.tsx`), UI Playwright |
| Số lần "nhìn trộm" được ghi lại | Nút **Nhìn trộm (3s)** hiện chữ đúng 3.000 ms rồi ẩn, tăng `peekCount`, hiển thị ở kết quả & tổng kết, gửi `peekCount` lên `/api/speech-assess` lưu vào `speech_attempt.raw.peekCount` | Unit (`shadow-text-session.test.tsx`, `route.test.ts`), UI Playwright |
| Shadow cả bài lưu thành một bản ghi; điểm so sánh với lần đầu tiên và lần tốt nhất | `ShadowFullSession` ghi âm liền cả bài ở 1×, gọi `/api/speech-assess` (`mode = "shadow_passage"`) lưu 1 dòng `speech_attempt`, tính và hiển thị so sánh với `Lần đầu tiên` và `Lần tốt nhất` (kể cả qua tải lại trang) | Unit (`passages.test.ts`, `route.test.ts`, `shadow-full-session.test.tsx`), UI Playwright |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Client tự gọi `POST /api/speech-assess` với `mode=shadow_blind`, `persist=1` khi chưa đạt `shadow_text` ≥ 75 và cài đặt khóa đang bật | Server kiểm tra `profile.shadow_blind_require_pass` và `speech_attempt`, từ chối `403` (`code: "locked"`) trước khi gọi máy chấm | Unit test `route.test.ts` |
| Người dùng B cố đọc/sửa `shadow_blind_require_pass` của người dùng A qua RLS | RLS trên `public.profile` chặn hoàn toàn; chỉ chủ nhân sửa được dòng của mình | pgTAP test trong `db/tests/` |
| Người học bấm "Nhìn trộm" nhiều lần liên tiếp trong 3 giây hoặc hủy/dừng giữa chừng khi timer 3 giây đang chạy | Nút khóa trong 3 giây (chỉ đếm 1 lần); hủy/dừng/unmount phải `clearTimeout` ngay để không rò timer hoặc bật chữ sau khi đã kết thúc | Unit test `shadow-text-session.test.tsx` |
| Bản ghi Shadow cả bài dài 60–180 giây (> 30 s, > 2 MB) đi qua `route.ts` → `AzurePronunciationAdapter` / `FakePronunciationAdapter` | `parseWavInfo` nhận `maxSeconds=180`, `maxBytes=6 MB` cho `shadow_passage` ở cả route lẫn adapter; vượt 180 s hoặc 6 MB bị từ chối 400/413 | Unit test `wav.test.ts`, `route.test.ts` |
| Người học gửi `peekCount` âm, không phải số nguyên, hoặc chuỗi giả mạo lên `POST /api/speech-assess` | Server validate số nguyên `0..100`, trả `400` nếu không hợp lệ | Unit test `route.test.ts` |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Bản ghi WAV 16 kHz mono dài > 2 phút có thể lớn (~4–5.8 MB) và chấm lâu hơn bình thường | Nâng giới hạn `shadow_passage` lên 180 s / 6 MB, timeout 30 s, giữ bản ghi khi timeout để bấm **Chấm lại** mà không phải nói lại từ đầu |
| Chỉnh `ShadowTextSession` cho `variant="blind"` làm vỡ hành vi `shadowText` của E05-US03 | Giữ `variant = "text"` làm mặc định, chạy toàn bộ bộ test `shadow-text-session.test.tsx` hiện có cùng test mới cho `blind` |
| Migration thêm cột trên `profile` cần chạy `db:reset` và `db:types` để CI `db` không báo lệch | Chạy `npm run db:reset`, `npm run db:types`, `npm run db:check` và commit `src/lib/db/types.ts` cùng PR |

## 10. Chia bước lớn

1. Migration DB (`profile.shadow_blind_require_pass`) + `db:types` + test pgTAP.
2. Cài đặt mở khóa Shadow không chữ trên `/settings` (server action + UI).
3. Mở rộng `passages.ts` (hàm kiểm tra quyền mở `shadowBlind` và hàm so sánh `first`/`best` cho `shadowFull`) + unit tests.
4. Mở rộng `src/lib/scoring/*` và `POST /api/speech-assess` cho `shadow_blind` và `shadow_passage` + unit tests.
5. Cập nhật `getLearnLesson()`, `LessonFlow`, `learn/page.tsx` và `src/content/shadowing.ts`.
6. Mở rộng `ShadowTextSession` (`variant="blind"` với Nhìn trộm 3 giây + `peekCount`) và tạo `ShadowFullSession` (shadow cả bài 1× + so sánh lần đầu & tốt nhất) + tích hợp `ShadowingStep` + unit tests.
7. Xác minh toàn bộ (`verify.mjs`, `db:check`, kiểm tra UI Playwright 375/768/1280 px).

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có hay chưa
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
