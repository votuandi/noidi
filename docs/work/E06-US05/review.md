---
id: E06-US05
verdict: changes-requested
round: 1
reviewer: reviewer
updated: 2026-12-19
---

# Review · E06-US05 · vòng 1

## Tóm tắt

Phần triển khai đáp ứng đầy đủ 5 tiêu chí chấp nhận, phân quyền RLS/API chặt chẽ (khách/người học chỉ SELECT luật `approved`, admin mới đọc/ghi/xóa; TTS escape XML/SSML, fail-closed, không gửi PII, redact key), và kiểm tra UI ở 375/768/1280 px sạch sẽ. Tuy nhiên còn 1 lỗi `major` ở bảng **Thử luật** (dán JSON thiếu trường `phonemes` hoặc phần tử `null` gây crash runtime) cùng 5 góp ý `minor` (validate `audioPath`, cleanup audio unmount, xử lý lỗi/state trong `handleGenerateAllAudio`, bổ sung test `NOIDI_TTS_FAKE="0"`, chỉnh 3 mẫu tiếng Anh chưa chuẩn trong file seed).

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Đọc/ghi `vn_error_rule` chỉ qua server với quyền admin; người học chỉ đọc được luật đã duyệt | đạt | Migration `db/migrations/20261219223000_vn_error_rules_admin.sql:33-54`, pgTAP `db/tests/18_vn_error_rule.test.sql` (19 assertions) & `db/tests/01_lessons.test.sql`, DAL `src/features/admin/error-rules.ts` (`requireAdmin` + `withUser`), actions `src/app/admin/error-rules/actions.ts` & `actions.test.ts`, route `src/app/api/admin/error-rules/tts/route.ts` & `route.test.ts` |
| Form kiểm tra đủ trường bắt buộc theo E06-US03; điều kiện khớp lưu dạng JSON có schema | đạt | `normalizeMatchCondition()` và `validateErrorRuleInput()` trong `src/lib/scoring/error-rules.ts:154-346`, unit test `src/lib/scoring/error-rules.test.ts:67-149`, server action `src/app/admin/error-rules/actions.ts:56-63` |
| Hai luật có điều kiện khớp trùng nhau thì cảnh báo khi lưu | đạt | `findOverlappingRules()` trong `src/lib/scoring/error-rules.ts:356-401` (chuẩn hóa IPA và xử lý `"any"`), unit test `src/lib/scoring/error-rules.test.ts:152-203`, action `src/app/admin/error-rules/actions.ts:65-66`, banner cảnh báo trong `src/features/admin/components/error-rule-editor.tsx:359-375` |
| "Thử luật" dùng đúng hàm ánh xạ mà E06-US03 dùng cho người học (một chỗ code) | đạt (có bug biên ở UI dán JSON) | Một hàm thuần duy nhất `matchErrorRules()` trong `src/lib/scoring/error-rules.ts:529-568`, được `src/features/admin/components/error-rule-tester.tsx:53,59` gọi trực tiếp; unit test `src/lib/scoring/error-rules.test.ts:206-291` |
| Có lệnh nạp bộ luật khởi đầu từ file trong repo để không phải nhập tay lại khi dựng DB | đạt | `db/seed/vn-error-rules.json` (22 luật), `db/scripts/seed-error-rules.mjs` (idempotent theo `slug`), `package.json:28` (`db:seed:error-rules`), tích hợp `db/scripts/seed.mjs:43`, unit test `src/lib/scoring/error-rules-seed.test.ts` |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt (theo `implement-report.md`) |
| types | đạt (theo `implement-report.md`) |
| test | đạt (theo `implement-report.md`) |
| build | đạt (theo `implement-report.md`) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `src/features/admin/components/error-rule-tester.tsx:21-31,189`, `src/lib/scoring/error-rules.ts:444-450` | `parseAssessmentWords()` chỉ kiểm tra `Array.isArray(words)` rồi ép kiểu `words as WordScore[]`. Nếu admin dán JSON như `{"words":[null]}` hoặc `{"words":[{"word":"works","score":50}]}` (thiếu `phonemes` hoặc `phoneme` không phải chuỗi), `matchWordAgainstRule()` và `word.phonemes.map(...)` sẽ ném `TypeError` làm sập toàn bộ màn hình Thử luật. | Validate kỹ từng phần tử `words` và `phonemes` trong `parseAssessmentWords()` (trả `null` để hiện `t.invalidJson` nếu sai cấu trúc, chuẩn hóa các trường tùy chọn), đồng thời phòng thủ `if (!word \|\| typeof word !== "object")` và `typeof p?.phoneme === "string"` trong `matchWordAgainstRule()`. Bổ sung unit test cho input lỗi cấu trúc. | implementer | |
| 2 | minor | `src/lib/scoring/error-rules.ts:288-323` | `validateErrorRuleInput()` không kiểm tra định dạng của `audioPathA`, `audioPathB` và `drill.audioPath` trước khi lưu DB, cho phép lưu chuỗi đường dẫn tùy ý hoặc chứa `..`. | Thêm hàm kiểm tra định dạng `audioPath` hợp lệ (ví dụ khớp `^error-rules\/[a-z0-9-]+\/[a-z0-9_-]+(?:-[0-9a-f]{10})?\.mp3$` và không có `..`) trong `validateErrorRuleInput()` và thêm test tương ứng. | implementer | |
| 3 | minor | `src/features/admin/components/error-rule-editor.tsx:130,164-174` | `audioRef` phát audio bằng `new Audio(...)` không có `useEffect` cleanup gọi `audioRef.current?.pause()` khi unmount, nên âm thanh vẫn tiếp tục phát nền khi admin chuyển luật hoặc chuyển sang tab Thử luật. | Thêm `useEffect(() => () => { audioRef.current?.pause(); }, []);` trong `ErrorRuleEditor`. | implementer | |
| 4 | minor | `src/features/admin/components/error-rule-editor.tsx:182,234-264` | Trong `handleGenerateAllAudio()`, mỗi lần gọi `requestTts()` đều `setErrorMessage(null)` nên nếu mục trước lỗi mà mục sau thành công thì thông báo lỗi bị xóa mất; đồng thời chụp bản sao `nextPairs`/`nextDrills` từ đầu hàm nên có thể ghi đè chỉnh sửa text nếu admin gõ trong lúc đang tạo audio hàng loạt. | Cập nhật từng cặp từ/câu luyện bằng functional state update (`setMinimalPairs(prev => ...)`, `setDrills(prev => ...)`) ngay sau khi mỗi slot xong và gom lỗi của cả đợt để hiển thị sau cùng. | implementer | |
| 5 | minor | `src/lib/tts/error-rule-tts.test.ts:40-45` | Trọng tâm review #3 nêu rõ cần unit test fail-closed cho cả trường hợp `NOIDI_TTS_FAKE` rỗng và bằng `"0"`; hiện mới test chuỗi rỗng `""`. | Bổ sung assertion khi `vi.stubEnv("NOIDI_TTS_FAKE", "0")` khẳng định `resolveErrorRuleTtsProvider()` trả `null` và `synthesizeErrorRuleAudio` ném lỗi `503`. | implementer | |
| 6 | minor | `db/seed/vn-error-rules.json:104,129,296` | Một vài ví dụ tiếng Anh trong bộ seed chưa chuẩn: cặp `check` (`/tʃɛk/`) – `cheque` (`/tʃɛk/`) là từ đồng âm (không phân biệt âm cuối `/k/`); câu `"Can you give me a quick approve today?"` sai ngữ pháp (`approval`); cặp `push`/`puss` và `cash`/`cass` kém tự nhiên cho ngữ cảnh công sở. | Đổi `check`/`cheque` thành cặp tối thiểu thật (vd `pack`/`pat` hoặc `week`/`we`), sửa `approve` → `approval`, và đổi `push`/`puss`, `cash`/`cass` thành `mesh`/`mess`, `leash`/`lease` (hoặc `wash`/`was`). | implementer | |
| 7 | nit | `src/app/admin/error-rules/actions.ts:46-92` | Khi luật đang ở trạng thái `approved`, nếu admin sửa chữ câu luyện (reset `audioPath: null`) rồi lưu thì vẫn lưu được luật `approved` bị thiếu audio câu luyện (hơi lệch nhẹ với rule duyệt ở `setErrorRuleStatusAction`). | Tùy chọn: hiển thị nhắc nhẹ trên UI sau khi lưu nếu luật đang `approved` bị thiếu audio câu luyện, hoặc giữ nguyên để linh hoạt với bộ seed. | implementer | |

Mốc diff của vòng này: `main..90a0c230464c92ea914a45864383749573b4516d`.

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `/admin/error-rules` (Danh sách + Editor) | Đạt | Đạt | Đạt | Theo báo cáo Playwright 3 vòng trong `implement-report.md`: 0 tràn ngang, 0 lỗi console, 0 request >= 400, đủ a11y (`lang="en"`, label, icon+chữ) |
| `/admin/error-rules` (Tạo luật + Tạo audio + Cảnh báo trùng + Duyệt) | — | — | Đạt | 5/5 audio HTTP 200 (`audio/mpeg`), hiện đủ banner lưu thành công + cảnh báo trùng, duyệt & xóa sạch sẽ |
| `/admin/error-rules` (Tab Thử luật) | — | — | Đạt | Mẫu thiếu `/s/` cuối `"works"` khớp đúng luật **Thiếu âm cuối /s/** (cần bổ sung chống crash khi dán JSON lỗi ở phát hiện #1) |
