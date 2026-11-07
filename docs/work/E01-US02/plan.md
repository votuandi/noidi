---
id: E01-US02
status: approved
updated: 2026-11-06
---

# Plan · E01-US02 · Tạo audio và timestamp từng từ (tab Audio)

## 1. Hiểu story

Người sản xuất nội dung (admin, chạy ở máy local) mở một bài có kịch bản đã duyệt, sang tab **Audio**, chọn giọng Azure theo vùng cho từng người nói, chỉnh khoảng nghỉ và tốc độ, rồi bấm **Tạo audio**. Pipeline Python đọc từng câu bằng TTS, lấy thời điểm từng từ từ sự kiện word boundary, ghép thành một file, chuẩn hóa −16 LUFS, xuất WAV + M4A và một `transcript.json` có timestamp từng từ + metadata (thời lượng, wpm, LUFS, cảnh báo). Admin nghe ngay trên trang, xem báo cáo, tạo lại nếu không ưng, rồi **Duyệt audio** — cổng cho tab Chú thích (E01-US03). Lệnh CLI `lesson audio <slug>` cho cùng kết quả. Sau story này bạn có audio thật cho 3 bài trong `content/lessons/` (khi đã có khóa Azure).

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `pipeline/src/noidi_pipeline/lesson/cli.py` | Lệnh `new/options/brief/save/script/check/approve`, chế độ `--json`, `_emit`, `_unlocked` | Thêm `voices`, `audio`, `voice-preview`, `audio-approve` cùng kiểu |
| `pipeline/src/noidi_pipeline/lesson/approval.py` | `content_hash`, `approval_state`, `approve`, `gate_or_exit` (thoát mã 3) | `lesson audio` gọi `gate_or_exit` đầu tiên; thêm cổng audio `audio_gate_or_exit` cho bước sau |
| `pipeline/src/noidi_pipeline/lesson/runs.py` | Khóa `lock.json` + heartbeat + `runs.jsonl`, `kind` cố định `"script"` | Tổng quát `kind: "script" \| "audio"`; một khóa chung mỗi bài |
| `pipeline/src/noidi_pipeline/lesson/generator.py`, `providers.py` | Adapter LLM `PROVIDERS`, `hasKey`, chọn bằng env/cờ | Mẫu cho adapter TTS `TTS_PROVIDERS` |
| `pipeline/src/noidi_pipeline/lesson/data/thresholds.yaml` | `turn_pause_ms: 400`, khung `wpm` theo CEFR | Mặc định khoảng nghỉ + khung cảnh báo wpm |
| `pipeline/src/noidi_pipeline/env.py` | Đọc `.env.local` không ghi đè | Đọc `AZURE_SPEECH_KEY/REGION` |
| `supabase/seed/tts/*` | TTS Windows + ffmpeg cho bài seed, logic ghép + ghi thời gian | Tham khảo cách ghép; không sửa |
| `src/features/admin/pipeline/{run,runs,types}.ts` | Gọi CLI, tạo khóa web, đọc lịch sử; `RunLock.kind: "script"` | Mở rộng cho `audio`, `startAudioRun` |
| `src/app/admin/lessons/actions.ts` | `startScript`, `approveScript`… (`requireAdmin` + cờ) | Thêm `startAudio`, `previewVoice`, `approveAudio` |
| `src/app/admin/lessons/[slug]/script/page.tsx` + `features/admin/components/*` | Tab Kịch bản: panel chạy, poller, lịch sử, duyệt | Tab Audio dùng lại `RunPoller`, `RunHistory`, `StateNotice`, kiểu `ApprovePanel` |
| `src/features/admin/components/lesson-steps.tsx` | Audio đang là "Sắp có" | Audio thành link; khóa khi kịch bản chưa duyệt |
| `src/features/admin/data.ts`, `content-dir.ts`, `script-state.ts` | Đọc file bài, trạng thái kịch bản | Thêm đọc `audio/transcript.json` + trạng thái audio |
| `packages/lesson-schema/lesson.schema.json` | `Segment.words[{t,s,e}]`, `durationMs`, `wpm` | `transcript.json` dùng cùng hình dạng word để E01-US04 đóng gói thẳng |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Nhà cung cấp TTS | **Azure Speech** (gói F0 miễn phí 0,5 triệu ký tự/tháng, word boundary, đủ en-US/GB/AU/IN/SG), sau adapter `TTS_PROVIDERS` | Bạn |
| 2 | Đã có khóa Azure? | Chưa, bạn sẽ tạo. Code + test bằng nhà cung cấp giả `fake`; chạy thật do bạn làm khi có khóa | Bạn |
| 3 | Lưu audio trong git | `content/lessons/<slug>/audio/`: commit `audio.m4a` + `transcript.json`; `audio.wav` gitignore | Bạn |
| 4 | Cổng duyệt | Có bước **Duyệt audio** (checklist nghe 3 mục; còn cảnh báo → bắt buộc ghi lý do). Tạo lại → về nháp. Thêm `audio_gate_or_exit` cho lệnh sau audio | Bạn |
| 5 | Điều khiển tốc độ | Ô tốc độ % chỉnh tay, mặc định 0, khoảng −20…+20 bước 5 (SSML `prosody rate`); báo wpm thực tế + cảnh báo lệch khung CEFR | Bạn |
| 6 | Danh sách giọng | Danh mục chọn sẵn `data/voices.yaml`: 2–4 giọng neural mỗi vùng (nam + nữ) | Bạn |
| 7 | Giọng mặc định | Giọng đầu tiên của vùng `accent` trong brief; hai người nói cùng vùng → giọng khác nhau. Lựa chọn lần trước lưu trong `transcript.json` và được nạp lại | Suy ra |
| 8 | Nghỉ giữa các câu cùng người nói | Khoảng nghỉ cấu hình được áp khi **đổi người nói** (mặc định 400 ms, 100–2000). Câu liên tiếp cùng người nói: `sentence_pause_ms: 250` trong `thresholds.yaml` | Suy ra từ AC "giữa lượt nói" |
| 9 | Câu mẫu khi nghe thử | Câu đầu tiên của người nói đó trong kịch bản; cache theo (giọng, tốc độ, câu) ở `.pipeline/previews/` | Suy ra |
| 10 | Cắt khoảng lặng thừa | Dựa vào word boundary, không phân tích sóng: mỗi câu giữ từ `s` từ đầu − 50 ms đến `e` từ cuối + 150 ms, dịch timestamp tương ứng | Suy ra (02-content-plan bước 6) |
| 11 | Cách tính wpm | Số từ / (tổng thời lượng − tổng khoảng nghỉ chèn vào) × 60000, khớp mô hình ước lượng ở `checks.py` | Suy ra |
| 12 | Kịch bản sửa sau khi đã có audio | `transcript.json` lưu `scriptSha256`; lệch → trạng thái "Audio cũ so với kịch bản", không duyệt được, phải tạo lại | Suy ra |
| 13 | Phục vụ file audio cho trình duyệt | Route handler admin `GET /admin/lessons/[slug]/audio/file/[name]` (`requireAdmin`, danh sách tên cho phép, hỗ trợ `Range`) | Suy ra |
| 14 | Nhà cung cấp giả trong UI | `fake` chỉ xuất hiện khi `NOIDI_TTS_FAKE=1` (test/e2e); thiếu biến → ẩn và CLI từ chối | Suy ra |

## 4. Phạm vi

**Trong phạm vi:**

- Pipeline: adapter TTS (Azure + fake), danh mục giọng, `lesson voices | audio | voice-preview | audio-approve` (có `--json`), ghép câu + cộng dồn timestamp, cắt lặng, chuẩn hóa loudnorm 2 lượt, xuất WAV/M4A, báo cáo (thời lượng, wpm, LUFS, cảnh báo), khóa + lịch sử dùng chung kind `audio`, cổng audio.
- Admin: tab **Audio** (`/admin/lessons/[slug]/audio`) — chọn nhà cung cấp, giọng từng người nói + nghe thử, khoảng nghỉ, tốc độ; tạo/tạo lại có xác nhận; chạy nền + polling; trình phát `<audio>` đơn giản; báo cáo; duyệt audio; lịch sử lượt chạy audio. Thanh bước: Audio thành tab thật.
- Route handler phát file audio cho admin. CI cài ffmpeg cho job pipeline.
- `.env.example`: `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`, `NOIDI_TTS_PROVIDER`, `NOIDI_TTS_FAKE`. Cập nhật `docs/context/architecture.md`.

**Ngoài phạm vi:**

- Trình phát người học, cắt từng câu, chữ chạy (E03-US04, E03-US03).
- IPA, bản dịch, từ vựng (E01-US03); đóng gói `lesson.json`, tải lên Storage (E01-US04).
- Audio thu thật, WhisperX (E01-US06). Sửa timestamp bằng tay. SSML nâng cao (nhấn âm, ngắt giữa câu).
- Chạy thật với Azure trong CI hoặc trong phiên agent (chưa có khóa).

**Anti-goal:** audio nghe được nhưng timestamp lệch (do quên cộng khoảng nghỉ, độ trễ mã hóa AAC hay đoạn cắt lặng) khiến chữ chạy và cắt câu ở E03 sai.

## 5. Giải pháp

Mở rộng CLI Python như E01-US09: lệnh `lesson audio <slug>` gọi `gate_or_exit`, nhận cấu hình (nhà cung cấp, giọng theo người nói, khoảng nghỉ, tốc độ) qua cờ, chạy trong khóa chung (`kind: "audio"`). Adapter `TtsProvider.synthesize(text, voice, rate_pct) -> Clip(pcm 24 kHz mono 16-bit, words[{t, offsetMs, durationMs}])`; Azure dùng SDK `azure-cognitiveservices-speech` (import lười, chỉ khi tạo) với SSML `<voice><prosody rate>` và sự kiện `synthesis_word_boundary` (bỏ boundary loại dấu câu). Từ của boundary được khớp tuần tự với token của câu kịch bản; không khớp → lỗi rõ ràng.

Ghép bằng Python thuần (`wave`, mảng PCM): cắt lặng theo boundary, chèn im lặng, cộng dồn `startMs`. Sau đó ffmpeg `loudnorm` 2 lượt (I=−16, TP=−1.5, LRA=11, `linear=true`, giữ 24 kHz) → `audio.wav`; mã hóa AAC 64 kbps mono → `audio.m4a`; đo lại LUFS bằng `ebur128`. Tất cả ghi vào thư mục tạm, chỉ thay thư mục `audio/` khi thành công (giữ bản cũ khi lỗi). Có audio cũ mà không `--force` → từ chối.

Phía web: route `/admin/lessons/[slug]/audio` (server component) đọc `transcript.json` + khóa/lịch sử; panel client chọn giọng; server action spawn CLI tách rời như `startScript`; nghe thử là server action đồng bộ gọi `voice-preview` (timeout 30 s). File phát qua route handler admin.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| edge-tts (không cần khóa) | API không chính thức, rủi ro điều khoản thương mại — bạn chọn Azure |
| Google Cloud TTS | Không có word boundary sẵn, thiếu giọng Singapore |
| Căn thời gian bằng WhisperX sau TTS | Thừa: TTS đã có boundary; chậm, thêm phụ thuộc nặng |
| Ghép + chuẩn hóa từng câu bằng ffmpeg | Nhiều lượt gọi, khó kiểm soát độ trễ; ghép PCM bằng Python chính xác tới mẫu |
| Tự căn tốc độ theo khung CEFR | Bạn chọn ô % chỉnh tay (không tốn thêm lượt gọi) |
| Lấy danh sách giọng trực tiếp từ Azure | Cần khóa chỉ để xem, khó test — bạn chọn danh mục |
| Phục vụ audio từ `public/` | Lộ file chưa duyệt cho mọi người, lẫn nội dung vào build |

## 6. Thiết kế mức khái niệm

- **Dữ liệu (file, không DB):**
  - `content/lessons/<slug>/audio/audio.m4a` (commit), `audio.wav` (gitignore), `transcript.json` (commit): `{provider, voices{A: voiceId}, ratePct, turnPauseMs, sentencePauseMs, scriptSha256, sampleRate, durationMs, speechMs, wordCount, wpm, lufs, truePeak, warnings[{code, message}], lines[{id, speaker, startMs, endMs, text, words[{t, s, e}]}], status: "draft"|"approved", approval?{by, at, sha256, acceptedWarnings?}, createdAt}`. Thời gian nguyên ms.
  - `.pipeline/lock.json`, `runs.jsonl`: thêm `kind: "audio"`, trường `provider`, `voices`, `ratePct`, `turnPauseMs`; entry audio có `durationMs`, `wpm`, `warnings`, `characters`.
  - `.pipeline/previews/<hash>.wav` (không commit).
  - `pipeline/.../data/voices.yaml`: `{azure: {en-US: [{id, label, gender}], …}}`; `thresholds.yaml` thêm `sentence_pause_ms`, `lufs_target: -16`, `lufs_tolerance: 1`.
- **CLI (pipeline):**
  - `lesson voices --json` → `{defaultProvider, providers[{name, label, hasKey}], voices{provider:{accent:[…]}}, defaults{turnPauseMs, ratePct}}`.
  - `lesson audio <slug> [--provider] [--voice A=<id> …] [--pause-ms 400] [--rate 0] [--force] [--run-id] [--json]` → báo cáo; thoát 3 khi kịch bản chưa duyệt.
  - `lesson voice-preview <slug> --speaker A --voice <id> [--rate] --json` → `{ok, file}`.
  - `lesson audio-approve <slug> --by <tên> [--accept-warnings <lý do>] --json`; `audio_gate_or_exit` cho bước sau.
- **Server (Next.js):** `startAudio`, `previewVoice`, `approveAudio` (`requireAdmin` → cờ → slug → CLI); `readAudioState`; route handler `GET /admin/lessons/[slug]/audio/file/[name]` chỉ nhận `audio.m4a`, `audio.wav`, `preview-<hash>.wav`.
- **UI:** tab **Audio**, các trạng thái: khóa (kịch bản chưa duyệt / đã sửa sau duyệt → link sang tab Kịch bản) · chưa có audio (form) · đang tạo (nhà cung cấp, giọng, thời gian chạy; polling) · lỗi (thông báo tiếng Việt + Thử lại) · có audio (trình phát, báo cáo: thời lượng, wpm so với khung, LUFS, cảnh báo `warn`; form tạo lại có xác nhận "Audio hiện tại sẽ bị thay") · audio cũ so với kịch bản (cảnh báo, không duyệt) · đã duyệt. Form: chọn nhà cung cấp; mỗi người nói một hàng (tên, vùng, select giọng, nút ▶ Nghe thử); khoảng nghỉ ms; tốc độ %. Cờ đóng: xem được trình phát + báo cáo, ẩn nút chạy. Lịch sử 10 lượt audio.
- **Dịch vụ ngoài, biến môi trường:** Azure Speech — `AZURE_SPEECH_KEY` (bí mật), `AZURE_SPEECH_REGION` (ví dụ `southeastasia`) — **bạn chưa có**. `NOIDI_TTS_PROVIDER` (mặc định `azure`), `NOIDI_TTS_FAKE` (chỉ `1` mới bật). ffmpeg/ffprobe trên PATH (máy bạn đã có; CI cài bằng apt). Thư viện mới: `azure-cognitiveservices-speech` (pipeline).

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Mỗi người nói một giọng; có Mỹ, Anh, Úc, Ấn Độ, Singapore | `voices.yaml` ≥ 2 giọng mỗi vùng; `--voice` theo người nói; thiếu/thừa/sai vùng → lỗi | pytest danh mục đủ 5 vùng; pytest giọng sai/thiếu người nói; e2e chọn giọng khác nhau cho A, B |
| Timestamp từ word boundary; ghép câu, cộng dồn đúng | Adapter trả boundary; ghép cộng offset + khoảng nghỉ − đoạn cắt | pytest với `fake` (boundary biết trước) kiểm từng `s/e` cộng dồn; pytest tích hợp ffmpeg: fake sinh tiếng bíp tại từng từ → giải mã `audio.m4a`, dò khởi âm, lệch < 100 ms |
| Khoảng nghỉ cấu hình được (mặc định 400) | `--pause-ms` (100–2000), mặc định từ `thresholds.yaml` | pytest khoảng cách giữa lượt = giá trị cấu hình; e2e đổi giá trị |
| −16 LUFS; WAV gốc + M4A | loudnorm 2 lượt; đo lại `ebur128`; lệch > 1 LU → cảnh báo | pytest tích hợp: LUFS đo được trong −16 ± 1; có đủ 2 file, đúng định dạng (ffprobe) |
| wpm vào metadata; cảnh báo lệch khung | Tính theo quyết định 11; so `thresholds.yaml` | pytest wpm + cảnh báo trong/ngoài khung |
| Adapter đổi được; gói miễn phí | `TTS_PROVIDERS` + `--provider`/`NOIDI_TTS_PROVIDER`; Azure F0 | pytest đăng ký/chọn nhà cung cấp, thiếu khóa → lỗi tiếng Việt; Azure thử tay khi bạn có khóa |
| Cùng cơ chế chạy nền, lịch sử, cổng local, cổng duyệt | Khóa chung `kind: audio`; cờ `NOIDI_ADMIN_PIPELINE`; `gate_or_exit` + duyệt audio | pytest gate mã 3, khóa bận; vitest action (không admin/cờ đóng/slug sai); e2e (fake): tạo → chờ → nghe → duyệt; e2e kịch bản chưa duyệt → tab khóa |
| CLI cho cùng kết quả | Web chỉ gọi CLI | pytest CLI `--json`; e2e dùng đúng CLI |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Lệch thời gian tích lũy: độ trễ AAC (priming), làm tròn ms mỗi câu, cắt lặng | Cộng dồn từ số mẫu (sample), làm tròn một lần; độ lệch m4a < 100 ms ở từ cuối bài | pytest tích hợp dò khởi âm trên bài 20+ câu |
| Từ của boundary không khớp token kịch bản (số "3", "e-mail", dấu nháy `'`, dấu câu) | Khớp theo chuẩn hóa; không khớp → lỗi nói rõ câu nào, không ghi file | pytest các ca biên |
| Lỗi giữa chừng (mất mạng, hết hạn mức Azure, ffmpeg thiếu) | Audio cũ còn nguyên; lượt ghi `failed` + thông báo tiếng Việt + `retryable`; khóa được gỡ | pytest provider ném lỗi ở câu thứ 3 |
| Route phát file: `name` là `../script.json`, slug lạ, chưa đăng nhập admin | 404/403; chỉ tên trong danh sách cho phép; slug kiểm regex | vitest route handler |
| Client tự gọi server action bằng phiên người học, hoặc cờ tắt | `requireAdmin` + cờ chặn trước mọi lệnh; tham số giọng/khoảng nghỉ kiểm phía CLI (không tin form) | vitest action |
| Thiếu biến môi trường: `NOIDI_ADMIN_PIPELINE` trống, `NOIDI_TTS_FAKE` trống, thiếu `AZURE_SPEECH_KEY` | Cổng đóng: không nút chạy; `fake` ẩn và bị CLI từ chối; Azure báo "Chưa có khóa" thay vì lỗi SDK | pytest + vitest |
| Kịch bản sửa sau khi tạo audio | Trạng thái "audio cũ", không duyệt được, cổng audio chặn | pytest `audio_gate_or_exit` |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Chưa có khóa Azure → chưa thử thật được trong story | Fake provider đủ để test toàn luồng; cooking ghi bước bạn tự chạy thật 1 bài; adapter Azure nhỏ, cô lập |
| Wheel `azure-cognitiveservices-speech` không cài được trên CI Linux/Python 3.12 | Import lười; test không import SDK; kiểm `uv lock` + CI ở cooking |
| Azure trả boundary của số/viết tắt khác văn bản | Khớp có chuẩn hóa + lỗi rõ; ghi ca biên vào test |
| ffmpeg không có trên PATH của `npm run dev` | CLI kiểm `ffmpeg` đầu lệnh, báo lỗi tiếng Việt |
| Repo phình do M4A | ~1 MB/bài, chấp nhận (quyết định 3) |
| Story 8 điểm, cooking dài | Cooking chia 2 khối: pipeline (5) và tab admin (3); Codex làm tuần tự |

## 10. Chia bước lớn

1. Pipeline: `voices.yaml`, adapter TTS (fake, Azure), ghép + cắt lặng + timestamp, ffmpeg loudnorm/M4A, báo cáo, `transcript.json`; lệnh `voices`, `audio`, `voice-preview`, `audio-approve`; khóa `kind: audio`; pytest (cả tích hợp ffmpeg).
2. Admin: types/runs mở rộng, server actions, route handler file, trang tab Audio + thanh bước; vitest.
3. E2E Playwright với `NOIDI_TTS_FAKE=1`; CI cài ffmpeg; `.env.example`, `architecture.md`, `.gitignore`.
4. Bạn chạy thật một bài với Azure khi có khóa.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính (người học: không đổi)
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — Azure chưa có, dùng fake để test
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (7 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
