---
id: E04-US03
verdict: approved
round: 1
reviewer: reviewer
updated: 2026-12-18
---

# Review · E04-US03 · vòng 1

## Tóm tắt

Đạt yêu cầu (0 blocker, 0 major, 3 minor). Toàn bộ 4 tiêu chí chấp nhận, user journey người học & admin (chọn/đổi/thêm/xóa 3–5 câu và Làm thử không lưu), cùng 5 trọng tâm review bảo mật/ca biên đều được đáp ứng đầy đủ và có test chứng minh. Chỉ còn 3 điểm nhỏ ở ca biên (lọc `segmentId` lệch giữa loader và API, reset state khi admin sửa câu lúc đang mở Làm thử, và câu giải thích chiều dư `-s`/`-ed`) có thể ghi nhận xử lý sau hoặc bổ sung nhẹ.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| AC 1: Căn hai chuỗi theo từ (khoảng cách chỉnh sửa); bỏ qua hoa thường và dấu câu; coi viết tắt và dạng đầy đủ là tương đương (`I'm` = `I am`) | đạt | `src/features/tests/dictation.ts:121-170,257-259,331-454`; unit test `src/features/tests/dictation.test.ts:69-76,130-167` (hoa thường, dấu câu, `I'm` ↔ `I am`, `cannot` ↔ `can't`, `Do not` ↔ `don't`, không mở rộng `'s` sở hữu cách `client's`, khớp nửa viết tắt `I'm` → `I`). |
| AC 2: Phân loại tự động từng lỗi: thiếu âm cuối (`-s`, `-ed`), thiếu từ chức năng, sai từ, thừa từ | đạt | `src/features/tests/dictation.ts:312-329,605-696`; unit test `src/features/tests/dictation.test.ts:169-208` (đủ 5 loại: `missing-final-sound`, `missing-function-word`, `missing-word`, `wrong-word`, `extra-word`) và kiểm tra UI Playwright trong `implement-report.md` (bỏ `-s`, bỏ `to`, thêm thừa). |
| AC 3: Điểm câu = tỷ lệ từ đúng; lưu từng lỗi kèm nhóm | đạt | Công thức `correct / max(ref, input) * 100` tại `src/features/tests/dictation.ts:699-719`; lưu server `POST /api/test-attempt` (`type = 'dictation'`, `StoredDictationAnswers` kèm `errors[].kind` và `byKind`, chấm theo `pinnedVersion`) tại `src/app/api/test-attempt/route.ts:121-167`; test `src/features/tests/dictation.test.ts:210-246` và `src/app/api/test-attempt/route.test.ts:326-461`. |
| AC 4: Bấm vào lỗi phát đoạn audio của đúng từ đó | đạt | Tính khoảng `[startMs, endMs]` đệm ±80 ms trong biên câu và `≥ 350 ms` cho từ thừa tại `src/features/tests/dictation.ts:456-496`; `useClipPlayer` hỗ trợ `playbackRate` + `preservesPitch` tại `src/features/vocab/use-clip-player.ts:4-45`; nút lỗi trên diff và danh sách giải thích đồng bộ qua `err.id` tại `src/features/tests/components/dictation-test.tsx:144-157,430-452,494-515`; unit test `src/features/tests/dictation.test.ts:248-269`. |
| User journey Admin: chọn/đổi/thêm 3–5 câu và Làm thử không lưu kết quả | đạt | `DictationSection` có chọn/đổi/xóa, **Thêm câu** (tối đa 5) và **Làm thử** tại `src/features/admin/components/tests-editor.tsx:146-186`, kèm `wordTimings` từ `src/app/admin/lessons/[slug]/tests/page.tsx:36`; `mode="preview"` ở `TestsEditor` và `LessonFlow` (`src/features/listening/components/lesson-flow.tsx:128-131`) chấm cục bộ, không gọi `/api/test-attempt` hay `track("test_submitted")`. |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt (`node scripts/agents/verify.mjs lint types test` → `ĐẠT lint`) |
| types | đạt (`node scripts/agents/verify.mjs lint types test` → `ĐẠT types`) |
| test | đạt (`node scripts/agents/verify.mjs lint types test` → `ĐẠT test`) |
| build | đạt (theo `implement-report.md`: `node scripts/agents/verify.mjs build` → `ĐẠT build`) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | minor | `src/features/player/data.ts:32`, `src/features/admin/data.ts:329,337` | Chưa lọc `dictation` theo danh sách `segments` tồn tại trước khi truyền xuống client, trong khi `POST /api/test-attempt` (`src/app/api/test-attempt/route.ts:124-126`) có lọc. Nếu payload cũ có `segmentId` không tồn tại, client vẫn render thẻ câu hỏng và gửi khóa đó lên server làm API trả `400` (trái với biện pháp giảm rủi ro ở `plan.md:105`). | Lọc `publicDictationFrom(payload).filter((item) => segIds.has(item.segmentId))` thống nhất ở loader trang học và preview (hoặc thêm helper dùng chung với route). | implementer | — |
| 2 | minor | `src/features/admin/components/tests-editor.tsx:170-176` | `<DictationTest>` trong khung **Làm thử** không có `key` theo cấu hình `value` hiện tại. Nếu admin bấm **Kiểm tra** xong rồi đổi `segmentId`, thêm hoặc xóa câu ngay bên dưới trong lúc khung Làm thử đang mở, state `result` và `inputs` cũ vẫn hiển thị lệch với danh sách câu mới. | Thêm `key={value.map((d) => `${d.id}:${d.segmentId}`).join(",")}` cho `<DictationTest>` trong `DictationSection`. | implementer | — |
| 3 | minor | `src/features/tests/dictation.ts:323-325,504-505` | `isMissingFinalSound` khớp cả hai chiều (cả khi người học gõ dư `-s`/`-ed`, ví dụ gốc `report` nhưng gõ `reports`), nhưng `buildExplanation` luôn trả `"Bạn thiếu âm cuối ở từ “report” (bạn gõ “reports”)..."`, gây ngược nghĩa khi người học gõ dư đuôi. | Phân nhánh nhẹ trong `buildExplanation` khi `(actual?.length ?? 0) > (expected?.length ?? 0)` (vd `"Bạn gõ dư âm cuối..."`) hoặc chỉ gán `missing-final-sound` khi `isInflectedFormOf(refNorm, hypNorm)`. | implementer | — |

Mốc diff của vòng này: `bd820ee..091ba71`.

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| Admin tab Bài test · `DictationSection` (`/admin/lessons/<slug>/tests`) | đạt | đạt | đạt | Theo báo cáo Playwright trong `implement-report.md`; không tràn ngang, nút Thêm câu giới hạn ≤ 5, vùng chạm ≥ 44 px. |
| Admin tab Bài test · **Làm thử chép chính tả** | đạt | đạt | đạt | Banner preview, không gửi `POST /api/test-attempt`; tô đúng màu & phân loại lỗi; bấm lỗi phát đúng audio từ; 2 lệch nhỏ về `min-w-11` (`dictation-test.tsx:437`) và bỏ `focus:outline-none` trên `textarea` (`dictation-test.tsx:367`) đã được khắc phục trên HEAD. |
| Người học · Chép chính tả & Kết quả (`/lesson/standup-delay-b1/learn`) | đạt | đạt | đạt | Tốc độ `1× ↔ 0.75×`, giới hạn `0/3 → 3/3`, nộp `200 OK`, focus tiêu đề kết quả, **Làm lại** reset sạch; console/network errors = 0. |
| Admin Preview (`/admin/lessons/standup-delay-b1/preview?source=db`) | — | — | đạt | Hiện banner làm thử, chấm tại chỗ, không gọi `POST /api/test-attempt`. |
