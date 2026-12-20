---
id: E06-US03
verdict: approved
round: 2
reviewer: antigravity-reviewer
updated: 2026-12-20
---

# Review · E06-US03 · vòng 2

## Tóm tắt

Vòng 2 xác nhận cả **4 phát hiện của vòng 1** (2 major, 2 minor) đều đã được sửa đúng và gọn trong commit `f30a2bb`, không phát sinh lỗi mới. Toàn bộ tiêu chí chấp nhận (AC1–AC5), bảo mật/phân quyền phía server, cleanup audio/recorder khi đổi lượt chấm và lệnh xác minh (`lint`, `types`, `test`) đều đạt. Đủ điều kiện duyệt (`approved`).

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| AC1: ≥ 20 luật đã duyệt phủ đủ nhóm âm vị (`/s,z,t,d,k,v,l/`, cụm phụ âm, `/θ,ð/`, `/ʃ–s/`, `/ʒ,dʒ/`, `/r–l/` đầu từ, nguyên âm dài–ngắn, trọng âm từ) | đạt | `src/lib/scoring/error-rules-seed.test.ts:62-123` (kiểm đủ 22 luật và từng nhóm âm vị) |
| AC2: Mỗi luật có tên lỗi, giải thích ≤ 2 câu, mẹo khẩu hình, cặp từ tối thiểu, 3 câu luyện có audio | đạt | `src/lib/scoring/error-rules-seed.test.ts:70-74`, `db/scripts/seed-error-rules-audio.mjs:99-189`, `src/features/scoring/components/error-rule-tips.tsx:266-597` |
| AC3: Kết quả chấm ánh xạ sang luật bằng điều kiện âm vị và vị trí (đầu, giữa, cuối từ) | đạt | `src/lib/scoring/error-rules-server.ts:183-199`, `src/app/api/speech-assess/route.ts:419-439`, `src/app/api/speech-assess/route.test.ts:718-752`, `tests/e2e/e06-us03-error-tips.spec.ts:87-176` |
| AC4: Không khớp luật nào thì chỉ hiện thông tin âm vị, không bịa giải thích | đạt | `src/app/api/speech-assess/route.test.ts:788-803`, `src/features/scoring/components/pronunciation-feedback.test.tsx:213-223`, `src/features/scoring/components/error-rule-tips.test.tsx:99-109` |
| AC5: Nội dung luật do người có chuyên môn duyệt (`status = 'approved'`), admin thấy `matches_7d` và sửa giải thích có hiệu lực ngay | đạt | `src/lib/scoring/error-rules-server.ts:154-160`, `src/lib/scoring/error-rules-server.test.ts:127-177`, `tests/e2e/e06-us03-error-tips.spec.ts:141-175` |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | Đạt (đã xác minh qua `node scripts/agents/verify.mjs lint types test` sau commit `f30a2bb`) |
| types | Đạt (đã xác minh qua `node scripts/agents/verify.mjs lint types test` sau commit `f30a2bb`) |
| test | Đạt (unit đạt sau commit `f30a2bb`; E2E `e06-us03-error-tips.spec.ts` đạt vòng 1) |
| build | Đạt (đã xác minh qua `verify.mjs` ở vòng 1) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `src/features/scoring/components/error-rule-tips.tsx:517` | Nút **"Dừng & chấm"** khi đang ghi âm drill dùng `bg-orange text-white`, nhưng `orange` không phải token màu trong `src/app/globals.css` (token đúng là `--color-tangerine`) và Tailwind v4 không có utility `bg-orange` (không số). Khi bấm **Ghi âm** drill, nút **Dừng & chấm** mất nền — chữ trắng nằm trên nền trắng/trong suốt nên gần như tàng hình. | Thay `bg-orange` bằng `bg-tangerine` (token cam chính thức trong `src/app/globals.css`, đồng bộ với `Button` tone `orange`). | điều phối viên | đã sửa (`f30a2bb` — đổi sang `bg-tangerine`) |
| 2 | major | `src/features/scoring/components/pronunciation-feedback.tsx:460-465`, `src/features/scoring/components/error-rule-tips.tsx:680-693` | `PronunciationFeedback` luôn render `<ErrorRuleTips rules={result.matchedErrorRules ?? []} ... />` không có điều kiện và không có `key` theo lượt chấm. Khi `result` thay đổi mà `PronunciationFeedback` không unmount (ví dụ chấm câu mới ở `/dev/scoring` hoặc chuyển sang kết quả có `matchedErrorRules: []`), `ErrorRuleTips` vẫn giữ nguyên `openRuleId`, `drillStates` cũ và không chạy cleanup để dừng audio đang phát / hủy recorder đang mở (vi phạm Trọng tâm review #5). | Trong `pronunciation-feedback.tsx`, chỉ render `<ErrorRuleTips />` khi `(result.matchedErrorRules?.length ?? 0) > 0` và gắn `key` thay đổi theo kết quả chấm (ví dụ `key={result.attemptId ?? \`${result.referenceText}:${result.latencyMs}:${result.audioSeconds}\`}` hoặc reset/dọn dẹp audio & recorder trong `ErrorRuleTips` khi danh sách `rules` thay đổi). | điều phối viên | đã sửa (`f30a2bb` — render có điều kiện khi có luật và gắn `key` theo lượt chấm để unmount/cleanup audio & recorder) |
| 3 | minor | `src/features/scoring/components/error-rule-tips.tsx:669-678` | `cancelActiveRecording` gọi `setDrillStates(...)` bên trong updater function của `setActiveRecordingKey((prev) => ...)`. Gọi `setState` khác bên trong state updater là side-effect không thuần khiết, dễ gây cảnh báo/hành vi lặp trong React 19 StrictMode. | Tách ra 2 lệnh độc lập: gọi `setActiveRecordingKey(null)` rồi gọi `setDrillStates((states) => ...)` duyệt reset mọi mục có `status === "recording"` về `"idle"`. | điều phối viên | đã sửa (`f30a2bb` — tách 2 lệnh `setState` độc lập, trả về `states` cũ nếu không đổi) |
| 4 | minor | `src/features/scoring/components/error-rule-tips.tsx:585` | Nút **"Thử lại"** trong hộp lỗi drill dùng `min-h-9` (36 px), nhỏ hơn vùng chạm tối thiểu 44 × 44 px của design system và UI spec (`min-h-11`). | Đổi `min-h-9` thành `min-h-11`. | điều phối viên | đã sửa (`f30a2bb` — đổi sang `min-h-11`) |

Mốc diff của vòng này: `79f277a..f30a2bb` (tổng PR: `3986935..f30a2bb`).

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/dev/scoring` — `ErrorRuleTips` (đóng & mở) | đạt | đạt | đạt | Đã sửa token nền nút **Dừng & chấm** (`bg-tangerine`) và vùng chạm nút **Thử lại** (`min-h-11`) ở `f30a2bb`. |
