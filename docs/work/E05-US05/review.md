---
id: E05-US05
verdict: approved
round: 2
reviewer: reviewer
updated: 2026-12-19
---

# Review · E05-US05 · vòng 2

## Tóm tắt

Vòng 2 đã xử lý đầy đủ tất cả 5 phát hiện từ Vòng 1 (1 `major`, 2 `minor`, 2 `nit`) trong diff `efcded7..b6c74ee`, không phát sinh lỗi mới. Lỗi `major` khi seek với `readyState < 1` đã được khắc phục sạch sẽ (đợi `loadedmetadata`, có xử lý `error` và dọn listener khi `stop()`/`runId` đổi, kèm unit test kiểm chứng cả nhánh phát sau metadata lẫn hủy lúc đang chờ). Toàn bộ 4 tiêu chí chấp nhận đều **đạt** và `node scripts/agents/verify.mjs lint types test` đều **ĐẠT**. Đủ điều kiện phê duyệt (`approved`).

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| Phát lần lượt gốc → người học, có nút đổi thứ tự và lặp | đạt | `src/features/shadowing/components/compare-panel.tsx:52-65, 240-306, 558-592`, `src/features/shadowing/compare.ts:45-61`, `src/features/shadowing/waveform.ts:81-220`; test `compare.test.ts`, `waveform.test.ts`, `compare-panel.test.tsx` (bao gồm test đợi `loadedmetadata` khi `readyState = 0` và hủy lúc đang chờ); ảnh `compare-375/768/1280.png` |
| Bấm vào từ phát đúng đoạn của từ trong cả hai bản (dùng timestamp từ kết quả chấm) | đạt | `src/features/shadowing/compare.ts:63-125`, `src/features/shadowing/components/compare-panel.tsx:669-684, 835-875`; test `compare.test.ts` (đệm ±40 ms, omission, insertion, thiếu timing), `compare-panel.test.tsx` (`hỗ trợ đổi thứ tự... phát từ riêng lẻ`) |
| Giữ bản ghi đầu tiên và bản tốt nhất của mỗi câu để so tiến bộ (mặc định 30 ngày trước khi có E07-US04; tôn trọng retention=0) | đạt | `db/migrations/20261219213000_speech_recordings_retention.sql:1-20`, `src/lib/scoring/recordings.ts:99-235`, `src/app/api/speech-assess/route.ts:389-515`, `src/features/player/data.ts:222-252`; test `recordings.test.ts`, `speech-assess/route.test.ts`, `db/tests/17_speech_recordings_retention.test.sql` (16 assertions pgTAP) |
| Admin xem trước dùng được nút So sánh với bản ghi của chính mình (không lưu) | đạt | `src/features/shadowing/components/repeat-session.tsx:523-532, 983-1034`, `src/app/api/speech-assess/route.ts:380-389`; test `repeat-session.test.tsx` (`chế độ preview không gửi persist...`), `speech-assess/route.test.ts` (`persist=0`) |

## Lệnh xác minh

| Lệnh | Kết quả |
| --- | --- |
| lint | Đạt (`node scripts/agents/verify.mjs lint types test` — vòng 2) |
| types | Đạt (`node scripts/agents/verify.mjs lint types test` — vòng 2) |
| test | Đạt (`node scripts/agents/verify.mjs lint types test` — vòng 2) |
| build | Đạt (theo báo cáo Pha 3c; đã chạy cùng `schema`, `seed`, `skills`, `pipeline`, `db`) |

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `src/features/shadowing/components/compare-panel.tsx:210-248` | Khi `autoPlayOnMount` chạy ngay lúc `<audio ref={refAudioRef} src={referenceAudioUrl} />` vừa mount (hoặc ngay sau khi đổi nguồn sang `Bản đầu tiên` / `Bản tốt nhất`), `targetAudio.readyState` có thể bằng `0` (`HAVE_NOTHING`). Gán `targetAudio.currentTime = step.range.startMs / 1000` trong `try/catch` rồi gọi `play()` ngay sẽ bị trình duyệt bỏ qua hoặc reset về `0` khi metadata tải xong, khiến mọi câu có `startMs > 0` (từ câu 2 trở đi) phát từ đầu file audio thay vì đúng câu đang so sánh. | Thêm `readonly readyState?: number` và event `"loadedmetadata"` vào `CompareAudioLike`. Nếu `typeof targetAudio.readyState === "number" && targetAudio.readyState < 1 && step.range.startMs > 0`, đăng ký listener `loadedmetadata` (kèm hủy trong `activeCleanup` khi `stop()`/`runId` đổi) rồi mới gán `currentTime` và gọi `play()`. Bổ sung 1 unit test trong `compare-panel.test.tsx` cho trường hợp `readyState = 0` với `startMs > 0`. | điều phối viên | Đã sửa (`compare-panel.tsx:52-65, 240-306`; `compare-panel.test.tsx:333-382`) |
| 2 | minor | `src/features/shadowing/components/compare-panel.tsx:521-533` & `src/features/shadowing/components/repeat-session.tsx:1023` | `RepeatSession` truyền `referenceRange={{ startMs: currentItem.startMs, endMs: currentItem.endMs }}` là object literal mới mỗi lần render; `useEffect` tải waveform câu gốc và `useMemo` phụ thuộc thẳng vào tham chiếu `referenceRange`, gây chạy lại `loadAudioWaveformPeaks` + `setRefWaveResult` mỗi khi `RepeatSession` re-render do state khác (`showVi`, `handsFree`, v.v.). | Destructure `const { startMs: refStartMs, endMs: refEndMs } = referenceRange;` trong `ComparePanel` và dùng 2 biến nguyên thủy này trong dependency array thay cho object `referenceRange`. | điều phối viên | Đã sửa (`compare-panel.tsx:558-592`) |
| 3 | minor | `src/features/shadowing/components/repeat-session.tsx:983-1034` | Khi `ComparePanel` đang mở và đang phát âm thanh, `PronunciationFeedback` ngay phía trên vẫn có nút nghe từng từ bằng `<audio>` riêng; nếu người học bấm nghe từ ở `PronunciationFeedback` lúc `ComparePanel` đang chạy thì hai luồng âm thanh có thể phát chồng nhau. | Cân nhắc truyền một `playbackEpoch` / callback dừng hoặc ẩn nút nghe trùng khi `compareOpen === true` (hoặc tạm ghi nhận cho vòng cải thiện UX sau). | điều phối viên | Đã sửa (`repeat-session.tsx:986-988`: truyền `null` cho `referenceAudioUrl` & `userAudioUrl` khi `compareOpen`) |
| 4 | nit | `src/features/shadowing/components/compare-panel.tsx:604` | Trong `userDurationMs`, khi đang chọn `effectiveSource` là `"first"` hoặc `"best"` mà `activeWords` chưa có `endMs` và metadata chưa load xong, dòng 604 fallback về `latestResult.audioSeconds` (thời lượng của bản `Vừa ghi`). | Chỉ dùng `latestResult.audioSeconds` khi `effectiveSource === "latest"`; ngược lại trả `null` (hiển thị `--`) cho đến khi có metadata/waveform của bản đã chọn. | điều phối viên | Đã sửa (`compare-panel.tsx:648-650`) |
| 5 | nit | `src/features/shadowing/components/repeat-session.tsx:1010-1016` | Nút bật/tắt **So sánh** chưa khai báo `aria-expanded={compareOpen}` cho trình đọc màn hình. | Thêm `aria-expanded={compareOpen}` trên `Button` mở/đóng bảng So sánh. | điều phối viên | Đã sửa (`repeat-session.tsx:1012`) |

Mốc diff của vòng này: `efcded7..b6c74ee` (tổng thể story từ `e41ef68..b6c74ee`).

## Kiểm tra UI

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| `ComparePanel` trong `RepeatSession` (`/lesson/standup-delay-b1/learn`) | Đạt (`375/375`, 11/11 nút ≥ 44 px) | Đạt (`768/768`, 11/11 nút ≥ 44 px) | Đạt (`1280/1280`, 11/11 nút ≥ 44 px) | 2 hàng sóng xếp trên – dưới (`Câu gốc` màu `azure`, `Giọng của bạn` màu `tangerine`), khớp 100% copy tiếng Việt và token design system; không có console/page error. Ở 375 px cụm 3 nút điều khiển xếp 3 hàng do khung lồng nhiều lớp padding nhưng không tràn hay vỡ bố cục. |
