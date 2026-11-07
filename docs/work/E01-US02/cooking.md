---
id: E01-US02
status: implemented
implementer: codex
updated: 2026-11-06
pr: https://github.com/votuandi/noidi/pull/15
---

# Cooking · E01-US02 · Tạo audio và timestamp từng từ (tab Audio)

> Người implement: chỉ đọc file này và các file nó nêu. Làm lần lượt từng bước, đánh dấu `[x]` khi bước đạt kiểm tra. Lệch nhỏ so với spec → tự quyết và ghi `Ruling: <quyết định> — <lý do> — <cái giá nếu sai>` trong báo cáo. Dừng và báo ở mục **Chặn** chỉ khi: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán. Không commit.

## 1. Phạm vi

**Làm:** adapter TTS (Azure + giả lập), danh mục giọng, ghép câu + cộng dồn timestamp từ word boundary, chuẩn hóa −16 LUFS bằng ffmpeg, xuất `audio.wav` + `audio.m4a` + `transcript.json`; lệnh `lesson voices | audio | voice-preview | audio-approve`; khóa/lịch sử chung `kind: "audio"`; cổng audio; tab admin **Audio** (chọn giọng, nghe thử, khoảng nghỉ, tốc độ, chạy nền, trình phát, báo cáo, duyệt, lịch sử); route phát file; thêm `en-SG` vào form brief; CI cài ffmpeg; e2e với nhà cung cấp giả.

**Không làm:** trình phát người học, cắt câu, chữ chạy; IPA/dịch/từ vựng; đóng gói `lesson.json`, Storage, DB; audio thu thật; sửa timestamp bằng tay; gọi Azure thật trong test.

## 2. Chuẩn bị (điều phối viên làm trước)

| Loại | Tên | Phiên bản / giá trị mẫu | Ghi chú |
| --- | --- | --- | --- |
| pip | `azure-cognitiveservices-speech` | `1.53.0` | **Đã cài** (`pipeline/pyproject.toml`, `uv.lock`) |
| công cụ | ffmpeg/ffprobe | 7.1 trên PATH | Có sẵn trên máy; CI cài bằng apt (bước 12) |
| env | `AZURE_SPEECH_KEY` | `xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx` | bí mật, chỉ máy local |
| env | `AZURE_SPEECH_REGION` | `southeastasia` | vùng của tài nguyên Speech |
| env | `NOIDI_TTS_PROVIDER` | `azure` | mặc định `azure` |
| env | `NOIDI_TTS_FAKE` | trống | chỉ đúng `1` mới bật nhà cung cấp giả |

### Đã chuẩn bị và sự thật đã kiểm

| Đường dẫn | Nội dung |
| --- | --- |
| `pipeline/pyproject.toml`, `pipeline/uv.lock` | Thêm `azure-cognitiveservices-speech==1.53.0` — không sửa |

Sự thật đã kiểm (nguồn `pipeline/.venv/Lib/site-packages/azure/cognitiveservices/speech/`):

- `speech.py:2133` `SpeechSynthesisWordBoundaryEventArgs`: `audio_offset` là **tick 100 ns** (`:2180`), `duration` là `timedelta` (`:2188`), `text` (`:2212`), `boundary_type` (`:2222`), `text_offset`, `word_length`.
- `enums.py:1452` `SpeechSynthesisBoundaryType`: `Word = 0`, `Punctuation = 1`, (`Sentence`). Chỉ lấy `Word`.
- `enums.py:1124` `SpeechSynthesisOutputFormat.Raw24Khz16BitMonoPcm` (PCM thô, không header).
- `speech.py:2892` `SpeechSynthesizer(speech_config, audio_config=AudioOutputConfig(use_default_speaker=True))` — **phải truyền `audio_config=None`** để không phát ra loa; âm thanh lấy từ `result.audio_data` (`:2073`). Sự kiện đăng ký qua `synthesizer.synthesis_word_boundary.connect(cb)` (`:3250`); `speak_ssml_async(ssml).get()` (`:2979`).
- Kết quả: `result.reason` so với `ResultReason.SynthesizingAudioCompleted` (`enums.py:817`) / `ResultReason.Canceled`; `result.cancellation_details` (`:2050`) có `reason`, `error_code` (`CancellationErrorCode`: `AuthenticationFailure=1, BadRequest=2, TooManyRequests=3, Forbidden=4, ConnectionFailure=5, ServiceTimeout=6, ServiceError=7, ServiceUnavailable=8`), `error_details`.
- `SpeechConfig(subscription=key, region=region)`; `config.set_speech_synthesis_output_format(...)` (`speech.py:360`).
- ffmpeg 7.1 trên máy: `loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json` lượt 1 in khối JSON cuối stderr với khóa `input_i, input_tp, input_lra, input_thresh, target_offset`. Lượt 2 `loudnorm=...:measured_I=..:measured_TP=..:measured_LRA=..:measured_thresh=..:offset=..:linear=true,aresample=24000` cho −15.9 LUFS trên tín hiệu thử.
- Mã hóa `-c:a aac -b:a 64k -ac 1` ra `.m4a`; giải mã lại bằng ffmpeg thì khởi âm tại 1000.1 ms (tín hiệu gốc 1000 ms) — ffmpeg tự bù độ trễ AAC nhờ edit list, **không** cần dịch timestamp.
- `ffmpeg -nostats -i f -af ebur128=peak=true -f null -` in tóm tắt cuối stderr có dòng `    I:         -15.9 LUFS` và `    Peak:      -11.3 dBFS` (lấy dòng **cuối cùng** khớp).
- Chưa kiểm với khóa thật: tên giọng trong danh mục, việc Azure trả `text` của boundary đúng như văn bản gốc. Bạn kiểm tay ở mục 9.

## 3. Bản đồ thay đổi

| Đường dẫn | Hành động | Mục đích | Bước |
| --- | --- | --- | --- |
| `pipeline/src/noidi_pipeline/lesson/data/voices.yaml` | tạo | Danh mục giọng | 1 |
| `pipeline/src/noidi_pipeline/lesson/data/thresholds.yaml` | sửa | Hằng số audio | 1 |
| `pipeline/src/noidi_pipeline/lesson/tts.py` | tạo | Kiểu, lỗi, đăng ký nhà cung cấp, giọng mặc định | 1 |
| `pipeline/src/noidi_pipeline/lesson/tts_fake.py` | tạo | Nhà cung cấp giả có boundary biết trước | 2 |
| `pipeline/src/noidi_pipeline/lesson/tts_azure.py` | tạo | Adapter Azure | 2 |
| `pipeline/src/noidi_pipeline/lesson/audio.py` | tạo | Khớp từ, ghép, cảnh báo, trạng thái, cổng, duyệt | 3 |
| `pipeline/src/noidi_pipeline/lesson/ffmpeg.py` | tạo | loudnorm, m4a, đo LUFS | 4 |
| `pipeline/src/noidi_pipeline/lesson/audio_workflow.py` | tạo | Một lượt tạo audio trọn vẹn, thay thư mục an toàn | 5 |
| `pipeline/src/noidi_pipeline/lesson/runs.py` | sửa | Tổng quát `kind` | 6 |
| `pipeline/src/noidi_pipeline/lesson/cli.py` | sửa | 4 lệnh mới | 7 |
| `pipeline/tests/test_lesson_tts.py`, `test_lesson_audio.py`, `test_lesson_audio_ffmpeg.py`, `test_lesson_audio_cli.py`; sửa `test_lesson_runs.py` | tạo/sửa | pytest | 1–7 |
| `src/features/admin/pipeline/types.ts`, `runs.ts`, `run.ts` | sửa | Kiểu khóa/lịch sử theo kind, `startAudioRun`, `getVoiceOptions` | 8 |
| `src/features/admin/audio-state.ts` (+ `.test.ts`) | tạo | Đọc transcript, trạng thái audio | 8 |
| `src/features/admin/audio-files.ts` (+ `.test.ts`) | tạo | Ánh xạ tên file an toàn, parse Range | 9 |
| `src/app/admin/lessons/[slug]/audio/file/[name]/route.ts` | tạo | Phát file cho admin | 9 |
| `src/app/admin/lessons/actions.ts` (+ `actions.test.ts`) | sửa | `startAudio`, `previewVoice`, `approveAudio` | 10 |
| `src/features/admin/content-dir.ts`, `data.ts` | sửa | Trạng thái audio, `getAudioTab` | 10 |
| `src/content/admin.ts` | sửa | Chữ tab Audio, `en-SG` | 11 |
| `src/features/admin/components/lesson-steps.tsx`, `lesson-header.tsx`, `script-badge.tsx`, `run-history.tsx`, `script-run-panel.tsx` | sửa | Tab Audio thật, badge, lịch sử audio | 11 |
| `src/features/admin/components/audio-run-panel.tsx`, `audio-report.tsx`, `audio-approve-panel.tsx` | tạo | UI tab Audio | 11 |
| `src/app/admin/lessons/[slug]/audio/page.tsx` | tạo | Trang tab Audio | 11 |
| `src/app/admin/lessons/[slug]/script/page.tsx` | sửa | Lọc lịch sử script, khóa kind audio | 11 |
| `tests/e2e/e01-us02-audio.spec.ts` | tạo | e2e | 12 |
| `.github/workflows/ci.yml`, `.gitignore`, `.env.example`, `docs/context/architecture.md` | sửa | ffmpeg CI, bỏ WAV, biến mới, tài liệu | 12 |

## 4. Dữ liệu (file, không DB)

`content/lessons/<slug>/audio/` (commit `audio.m4a`, `transcript.json`; `audio.wav` gitignore). `transcript.json` (mọi thời gian nguyên ms, JSON `indent=2`, `ensure_ascii=False`, xuống dòng `\n`):

```json
{
  "provider": "azure", "voices": {"A": "en-IN-NeerjaNeural", "B": "en-US-AndrewNeural"},
  "ratePct": 0, "turnPauseMs": 400, "sentencePauseMs": 250, "sampleRate": 24000,
  "cefr": "B1", "wpmRange": [130, 150], "scriptSha256": "<content_hash(script)>",
  "durationMs": 71840, "speechMs": 66240, "wordCount": 158, "wpm": 143,
  "lufs": -16.1, "truePeak": -2.3, "characters": 812,
  "warnings": [{"code": "wpm", "message": "..."}],
  "lines": [{"id": "s1", "speaker": "A", "startMs": 0, "endMs": 3420, "text": "Hi Minh.", "words": [{"t": "Hi", "s": 50, "e": 260}]}],
  "createdAt": "2026-11-06T10:00:00Z", "status": "draft"
}
```

Sau duyệt thêm `"status": "approved", "approval": {"by", "at", "sha256": content_hash(transcript), "acceptedWarnings"?}`. `content_hash` là hàm sẵn có ở `approval.py` (bỏ `status`, `approval`).

`.pipeline/lock.json` cho audio: `{runId, kind: "audio", source, provider, voices, ratePct, turnPauseMs, force, startedAt, heartbeatAt}`. Dòng `runs.jsonl` audio: `{runId, kind: "audio", source, provider, voices, ratePct, turnPauseMs, force, startedAt, finishedAt, result, durationMs, wpm, warnings, characters, message, retryable}` (`warnings` là số đếm; các số là `null` khi lỗi). Dòng script giữ nguyên. Nghe thử: `.pipeline/previews/<16 hex>.wav`.

## 5. API / hợp đồng

CLI (`uv --directory pipeline run lesson …`, mọi lệnh nhận `--root`). JSON = đúng một object một dòng ở stdout, như `_emit`.

| Lệnh | Kết quả | Lỗi |
| --- | --- | --- |
| `voices --json` | `{ok:true, defaultProvider, providers:[{name,label,hasKey}], voices:{<accent>:[{id,label,gender}]}, defaults:{turnPauseMs:400, ratePct:0, pauseRange:[100,2000], rates:[-20,-15,-10,-5,0,5,10,15,20]}}` | — |
| `audio <slug> [--provider] [--voice A=<id>]… [--pause-ms 400] [--rate 0] [--force] [--run-id]` | in báo cáo, ghi file, mã 0 | mã 3: kịch bản chưa duyệt (`gate_or_exit`); mã 2: lỗi khác (stderr tiếng Việt); luôn ghi 1 dòng `runs.jsonl` khi đã vào khóa |
| `voice-preview <slug> --speaker A --voice <id> [--rate 0] [--provider] --json` | `{ok:true, file:"preview-<16hex>.wav"}` | `{ok:false,error}` (cả lỗi cổng) |
| `audio-approve <slug> --by <tên> [--accept-warnings <lý do>] --json` | `{ok:true, state:"approved"}` | `{ok:false,error}` |

HTTP: `GET /admin/lessons/[slug]/audio/file/[name]` — chỉ admin (khác → 404), `name` ∈ `audio.m4a` (`audio/mp4`), `audio.wav` (`audio/wav`), `preview-<16hex>.wav` (`audio/wav`); `Range: bytes=…` → 206 + `Content-Range`; Range sai → 416; luôn `Accept-Ranges: bytes`, `Cache-Control: private, no-store`.

Server action (bước 10): `startAudio(prev, form)`, `approveAudio(prev, form)` theo `ActionState`; `previewVoice(input: {slug, speaker, voice, provider, ratePct}) → Promise<{ok:true; url:string} | {ok:false; error:string}>`.

## 6. UI spec

### Tab Audio — route `/admin/lessons/[slug]/audio` (layout `src/app/admin/layout.tsx`, khung `LessonHeader`)

Wireframe 375 px (1280 px: cùng một cột, `max-w` theo `AdminPage`; hàng người nói thành lưới `sm:grid-cols-[1fr_auto]`, ô khoảng nghỉ/tốc độ `sm:grid-cols-2`):

```
[Brief][Kịch bản ✓][Audio][Chú thích Sắp có]…
┌ Tạo audio ───────────────────────┐
│ Nhà cung cấp TTS [Azure Speech ▾]│
│ Priya · en-IN · Ấn Độ            │
│ Giọng [Neerja (nữ) ▾] [▶ Nghe thử]│
│ <audio controls> (sau nghe thử)  │
│ Alex · en-US · Mỹ                │
│ Giọng [Andrew (nam) ▾] [▶ Nghe thử]│
│ Nghỉ giữa lượt nói (ms) [400]    │
│ Tốc độ đọc [0% (mặc định) ▾]     │
│ [ Tạo audio ]                    │
└──────────────────────────────────┘
Nghe audio      <audio controls w-full>
Báo cáo audio   Thời lượng 71,8 giây · Tốc độ thực tế 143 từ/phút (khung B1: 130–150)
                Độ lớn âm −16,1 LUFS · Đỉnh âm −2,3 dBTP · Giọng …
                ⚠ Cảnh báo: …
[Badge Audio · nháp] Kiểm tra khi nghe ☐☐☐ [Lý do] [Duyệt audio]
Lời thoại và thời điểm   0:00,0  Priya  Hi Minh. …
Lịch sử lượt chạy
```

| Mục | Giá trị |
| --- | --- |
| Lưới | Khối con của `LessonHeader` cách nhau như trang Kịch bản (`AdminPage` đã có `gap`); trong form `flex flex-col gap-4`; mỗi người nói một `fieldset` `rounded-2xl border border-ink/10 p-5`, `legend` `px-1 text-sm font-semibold text-ink` |
| Ô nhập/select | Dùng lại lớp `input` của `script-run-panel.tsx`: `mt-1.5 min-h-11 w-full rounded-xl border border-ink/20 bg-white px-4 text-base text-ink` |
| Nút | "Tạo audio"/"Tạo lại audio": `Button tone="blue" type="submit"`; "Nghe thử": `Button tone="outlineInk"` có icon `Play` (lucide, `size-4`, `aria-hidden`), `aria-label` = `previewLabel(tên)`; "Duyệt audio": `Button tone="orange"` |
| Hộp xác nhận | Chép cấu trúc `<dialog>` của `ScriptRunPanel` (`rounded-3xl bg-white p-6 backdrop:bg-ink/40`, nút Hủy `autoFocus`) |
| Báo cáo | `section` + `h2` `font-display text-2xl font-bold`; `dl` lưới `grid gap-4 sm:grid-cols-2`, `dt` `text-sm text-ink-soft`, `dd` `font-display text-2xl font-bold text-ink`; giá trị ngoài khung thêm chữ " — ngoài khung" màu `text-warn`; cảnh báo: `ul` mỗi mục `flex gap-2 text-base`, icon `TriangleAlert` `size-5 text-warn` + chữ `warning` + message; không cảnh báo: `CircleCheck text-good` + `passed` |
| Trình phát | `<audio controls preload="metadata" className="w-full">`, `src` = `/admin/lessons/<slug>/audio/file/audio.m4a?v=<encodeURIComponent(createdAt)>` |
| Lời thoại | `ol` `flex flex-col gap-2`; mỗi dòng `grid grid-cols-[auto_1fr] gap-x-3 text-base`; thời điểm `font-mono text-sm text-ink-soft tabular-nums` dạng `0:03,2`; tên người nói `font-semibold`; câu `lang="en"` |
| Badge | `AudioBadge` mới trong `script-badge.tsx` dùng lại `Badge` nội bộ: `missing` (xám), `draft` (như draft), `approved` (như approved), `modified` và `stale` (như modified), `invalid` (như invalid) |
| Trạng thái | khóa · chưa có · đang tạo (`RunningAudio`, như `RunningScript`, kèm `RunPoller`) · đang chạy kịch bản (`StateNotice` + `RunPoller`) · lỗi lượt gần nhất (`StateNotice tone="error"` + "Thử lại" khi `retryable`/`interrupted`, gửi lại cùng tham số + `force` khi đã có audio) · có audio · audio cũ · lỗi đọc file · đã duyệt; nút đang gửi: `disabled` + chữ `…ing`; cờ tắt: không form, không nút duyệt, chỉ trình phát/báo cáo + `StateNotice` `localHint` |
| Responsive | 375: mọi thứ một cột, nút rộng tự nhiên; 768+: hàng select giọng + nút Nghe thử cùng dòng; không cuộn ngang |
| Chuyển động | Không thêm; spinner dùng `animate-spin motion-reduce:animate-none` như `RunningScript` |
| A11y | Mỗi select có `label`; checkbox có `label` bao; `RunningAudio` `role="status"`; lỗi `role="alert"` (qua `StateNotice`); vùng chạm ≥ 44 px (`min-h-11`); câu tiếng Anh `lang="en"` |

Chữ (thêm `adminCopy.audioTab` trong `src/content/admin.ts`, chép chính xác):

- `locked`: "Duyệt kịch bản trước khi tạo audio." · `openScript`: "Mở tab Kịch bản"
- `missing`: "Chưa có audio. Chọn giọng cho từng người nói rồi bấm Tạo audio."
- `create`: "Tạo audio" (tiêu đề khối form) · `provider`: "Nhà cung cấp TTS" · `voice`: "Giọng" · `speaker(name, accentLabel)`: `${name} · ${accentLabel}` (accentLabel lấy từ `briefForm.accents`, thiếu thì mã vùng)
- `preview`: "Nghe thử" · `previewing`: "Đang tạo…" · `previewLabel(name)`: `Nghe thử giọng của ${name}`
- `pause`: "Nghỉ giữa lượt nói (ms)" · `rate`: "Tốc độ đọc" · `rateOption(n)`: `0% (mặc định)` khi 0, ngược lại `+5%`, `-10%`…
- `generate`: "Tạo audio" · `regenerate`: "Tạo lại audio" · `confirmTitle`: "Tạo lại audio?" · `confirmBody`: "Audio hiện tại sẽ bị thay và cần duyệt lại." · `confirm`: "Tạo lại" · `cancel`: "Hủy"
- `running`: "Đang tạo audio…" · `otherRun`: "Bài đang sinh kịch bản; chờ xong rồi tạo audio." · `scriptBusy` (dùng ở trang Kịch bản khi khóa là audio): "Bài đang tạo audio; chờ xong rồi sinh kịch bản."
- `noKeys`: "Chưa có khóa Azure Speech. Thêm AZURE_SPEECH_KEY và AZURE_SPEECH_REGION vào .env.local rồi khởi động lại npm run dev."
- `noVoices(accent)`: `Chưa có giọng cho vùng ${accent}. Sửa giọng của người nói trong brief.`
- `player`: "Nghe audio" · `report`: "Báo cáo audio" · `duration`: "Thời lượng" · `wpm`: "Tốc độ thực tế" · `wpmRange(cefr, lo, hi)`: ` (khung ${cefr}: ${lo}–${hi})` · `loudness`: "Độ lớn âm" · `peak`: "Đỉnh âm" · `voices`: "Giọng" · `outside`: " — ngoài khung" · `warning`: "Cảnh báo: " · `passed`: "Không có cảnh báo."
- `transcript`: "Lời thoại và thời điểm"
- `stale`: "Kịch bản đã đổi sau khi tạo audio. Tạo lại audio trước khi duyệt." · `invalid`: "Không đọc được audio/transcript.json. Tạo lại audio."
- `checklist`: "Kiểm tra khi nghe" · `checks`: ["Nghe hết bài: không đọc sai, không vấp", "Giọng đúng người nói", "Tốc độ và khoảng nghỉ nghe tự nhiên"] · `reason`: "Lý do chấp nhận cảnh báo" · `approve`: "Duyệt audio" · `approving`: "Đang duyệt…" · `needChecks`: "Đánh dấu đủ 3 mục kiểm tra nghe trước khi duyệt."
- `approvedBy(by, at)`: `Audio đã duyệt bởi ${by} lúc ${at}.` · `modified`: "Audio đã sửa sau khi duyệt; duyệt lại." · `cliHint(slug)`: `lesson audio-approve ${slug} --by <tên>`
- `audioBadges`: `{missing: "Chưa có audio", draft: "Audio · nháp", approved: "Audio đã duyệt", modified: "Audio sửa sau duyệt", stale: "Audio cũ so với kịch bản", invalid: "Lỗi đọc audio"}`
- Lịch sử audio (trong `RunHistory`): `${label} · ${A}: ${voiceA}, ${B}: ${voiceB} · nghỉ ${n} ms · tốc độ ${rateOption}` + nếu có số liệu ` · ${giây},${phần mười} giây · ${wpm} từ/phút · ${warnings} cảnh báo`. Nhãn nhà cung cấp: `azure` → "Azure Speech", `fake` → "Giả lập (test)".
- `briefForm.accents` thêm `"en-SG": "en-SG · Singapore"`.

Định dạng số: dấu thập phân là dấu phẩy (`toFixed(1).replace(".", ",")`), dấu trừ hiển thị `−` (U+2212). Hàm `formatClock(ms)` → `m:ss,d` (ví dụ 3240 → `0:03,2`).

## 7. Các bước thực hiện

### Bước 1 — Danh mục giọng, hằng số, đăng ký nhà cung cấp

- [x] Xong
- **File:** `data/voices.yaml` (tạo), `data/thresholds.yaml` (sửa), `lesson/tts.py` (tạo); test `pipeline/tests/test_lesson_tts.py`.
- **voices.yaml** (khóa `azure`, mỗi mục `{id, label, gender: female|male}`, giọng đầu tiên của vùng là mặc định): `en-US`: AvaNeural "Ava (nữ)", AndrewNeural "Andrew (nam)", JennyNeural "Jenny (nữ)", GuyNeural "Guy (nam)"; `en-GB`: SoniaNeural, RyanNeural; `en-AU`: NatashaNeural, WilliamNeural; `en-IN`: NeerjaNeural, PrabhatNeural; `en-SG`: LunaNeural, WayneNeural. `id` đầy đủ dạng `en-IN-NeerjaNeural`.
- **thresholds.yaml** thêm: `sentence_pause_ms: 250`, `turn_pause_range_ms: [100, 2000]`, `tts_rates: [-20, -15, -10, -5, 0, 5, 10, 15, 20]`, `trim_lead_ms: 50`, `trim_tail_ms: 150`, `lufs_target: -16`, `lufs_tolerance: 1`, `true_peak_max: -1`.
- **Tạo ra (`tts.py`):**
  - `@dataclass(frozen=True) class Boundary: text: str; start: int; end: int` (đơn vị **mẫu** ở `sample_rate`).
  - `@dataclass(frozen=True) class Clip: pcm: bytes; sample_rate: int; words: list[Boundary]` (PCM s16le mono).
  - `class TtsError(Exception): __init__(self, message: str, retryable: bool)` — thông báo tiếng Việt an toàn để hiện.
  - `class TtsProvider(Protocol): name: str; def synthesize(self, text: str, voice: str, rate_pct: int) -> Clip: ...`
  - `TTS_PROVIDERS = {"azure": TtsInfo(label="Azure Speech", key_envs=("AZURE_SPEECH_KEY", "AZURE_SPEECH_REGION")), "fake": TtsInfo(label="Giả lập (test)", key_envs=())}`.
  - `fake_enabled() -> bool` — đúng khi `os.environ.get("NOIDI_TTS_FAKE") == "1"` (mọi giá trị khác → tắt).
  - `available_providers() -> list[str]` — `azure` luôn có; `fake` chỉ khi `fake_enabled()`.
  - `has_key(name) -> bool` — mọi biến trong `key_envs` khác rỗng.
  - `resolve_tts_provider(name: str | None) -> str` — `name or NOIDI_TTS_PROVIDER or "azure"`, hạ chữ thường; không thuộc `available_providers()` → `TtsError("Nhà cung cấp TTS không hợp lệ: <tên>.", False)`; thiếu khóa → `TtsError("Thiếu AZURE_SPEECH_KEY hoặc AZURE_SPEECH_REGION. Thêm vào .env.local ở gốc repo.", False)`.
  - `make_tts(name: str) -> TtsProvider` — `fake` → `FakeTts()`; `azure` → import `tts_azure` lười rồi `AzureTts(key, region)`.
  - `voice_catalog() -> dict[str, list[dict]]` — `load_yaml_data("voices.yaml")["azure"]` (cả `fake` dùng danh mục này).
  - `voices_payload() -> dict` — đúng hình dạng `voices --json` ở mục 5; `defaultProvider` = `NOIDI_TTS_PROVIDER` nếu thuộc danh sách, ngược lại `"azure"`.
  - `pick_voices(speakers: list[dict], requested: dict[str, str], previous: dict[str, str] | None) -> dict[str, str]` — với mỗi người nói: ưu tiên `requested`, rồi `previous`, rồi giọng đầu tiên của vùng chưa người nói nào dùng (hết thì giọng đầu). Lỗi `TtsError(..., False)`: mã người nói trong `requested` không có trong kịch bản → `"Không có người nói <X> trong kịch bản."`; giọng không thuộc danh mục vùng `accent` của người nói → `"Giọng <id> không thuộc vùng <accent> của <tên>."`; vùng không có giọng → `"Chưa có giọng cho vùng <accent>."`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs pipeline` → đạt; test mới: danh mục có đủ 5 vùng, ≥ 2 giọng/vùng, có cả nam và nữ; `fake` ẩn khi `NOIDI_TTS_FAKE` trống hoặc `"true"`; thiếu khóa → thông báo đúng; `pick_voices` hai người cùng `en-US` nhận hai giọng khác nhau; giọng sai vùng/mã người nói lạ → lỗi.
- **AC:** 1, 6.

### Bước 2 — Nhà cung cấp giả và Azure

- [x] Xong
- **File:** `lesson/tts_fake.py`, `lesson/tts_azure.py` (tạo); test trong `test_lesson_tts.py`.
- **Dùng:** `Boundary`, `Clip`, `TtsError` (bước 1).
- **`FakeTts`** (`name = "fake"`, `sample_rate = 24000`): tách từ bằng `checks.WORD` trên `text.replace("’", "'")`; im lặng đầu 120 ms; mỗi từ là sóng sin 440 Hz biên độ 8000, dài `round((80 + 25 * len(từ)) * 100 / (100 + rate_pct))` ms; giữa hai từ 70 ms im lặng; im lặng cuối 200 ms. Boundary `start/end` = mẫu đầu/cuối của đoạn sóng. Ghi nhận `self.calls: list[tuple[text, voice, rate_pct]]`. Tham số khởi tạo `fail_on: int | None = None` → lần gọi thứ `fail_on` (bắt đầu từ 1) ném `TtsError("Lỗi giả lập.", True)`. Dùng `array("h")` + `math.sin`, không thư viện mới.
- **`AzureTts(key, region, sdk=None, sleep=time.sleep)`** (`name = "azure"`, 24000 Hz): `sdk` mặc định `import azure.cognitiveservices.speech as speechsdk` trong `__init__`. Tạo `SpeechConfig(subscription=key, region=region)`, đặt `Raw24Khz16BitMonoPcm`, `SpeechSynthesizer(speech_config=config, audio_config=None)` một lần; nối `synthesis_word_boundary` vào hàm ghi danh sách boundary của lượt hiện tại (xóa trước mỗi lượt), chỉ nhận `boundary_type == SpeechSynthesisBoundaryType.Word`, `text = html.unescape(evt.text)`, `start = round(evt.audio_offset * 24000 / 10_000_000)`, `end = start + round(evt.duration.total_seconds() * 24000)`.
  - SSML: `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="{voice[:5]}"><voice name="{voice}">{body}</voice></speak>`, `body` = `xml.sax.saxutils.escape(text)`, bọc `<prosody rate="{rate_pct:+d}%">…</prosody>` khi `rate_pct != 0`.
  - Lỗi (`reason == Canceled`) theo `error_code`: `AuthenticationFailure`/`Forbidden` → `"Khóa Azure không hợp lệ hoặc sai vùng (AZURE_SPEECH_REGION)."`, không thử lại; `BadRequest` → `"Azure từ chối câu: <error_details tối đa 200 ký tự>"`, không thử lại; `TooManyRequests`/`ServiceUnavailable`/`ServiceTimeout`/`ConnectionFailure` → thử lại tối đa 2 lần (chờ 2 s rồi 5 s qua `sleep`), hết lượt → `TooManyRequests`: `"Azure đang giới hạn lượt gọi (gói miễn phí); thử lại sau ít phút."`, còn lại `"Không kết nối được Azure Speech; kiểm tra mạng rồi thử lại."`, `retryable=True`; mã khác → `"Azure Speech báo lỗi: <error_details tối đa 200 ký tự>"`, `retryable=True`. Thông báo không chứa khóa.
- **Kiểm tra xong bước:** `verify.mjs pipeline` → đạt; test: `FakeTts` boundary đúng thứ tự, số từ, `rate_pct=20` làm từ ngắn đi; `AzureTts` với `sdk` giả (đối tượng `SimpleNamespace` có `SpeechConfig`, `SpeechSynthesizer`, enum giả) kiểm SSML escape `&`/`<`, prosody chỉ khi khác 0, đổi tick → mẫu, bỏ boundary `Punctuation`, mỗi nhánh lỗi + số lần thử lại (`sleep` giả ghi `[2, 5]`). Test không import SDK thật.
- **AC:** 2, 6.

### Bước 3 — Khớp từ, ghép, cảnh báo, trạng thái, duyệt (logic thuần)

- [x] Xong
- **File:** `lesson/audio.py` (tạo); test `pipeline/tests/test_lesson_audio.py`.
- **Dùng:** `Clip`, `Boundary`, `TtsError`; `content_hash`, `gate_or_exit` (`approval.py`); `checks.WORD`; `load_yaml_data`.
- **Tạo ra:**
  - `class AudioError(Exception)` (thông báo tiếng Việt).
  - `align_words(line_id: str, text: str, words: list[Boundary]) -> list[tuple[str, int, int]]` — thuật toán bắt buộc: `norm = text.replace("’", "'")`, `low = norm.lower()`, `cursor = 0`; với mỗi boundary: `needle` = `text` của boundary (thay `’`→`'`, bỏ ký tự không phải chữ/số ở hai đầu, hạ thường); rỗng → bỏ qua; `idx = low.find(needle, cursor)`; `idx < 0` hoặc `WORD.search(norm[cursor:idx])` → `AudioError(f"Câu {line_id}: không khớp từ “{boundary.text}” với kịch bản.")`; ghi `(text[idx:idx+len(needle)], start, end)`, `cursor = idx + len(needle)`. Cuối: còn `WORD` trong `norm[cursor:]` → `AudioError(f"Câu {line_id}: TTS bỏ sót “{từ}”.")`. Không boundary nào → `AudioError(f"Câu {line_id}: TTS không trả thời điểm từ.")`.
  - `assemble(lines: list[dict], clips: list[Clip], aligned: list[list[tuple]], *, turn_pause_ms: int, sentence_pause_ms: int, trim_lead_ms: int, trim_tail_ms: int) -> tuple[bytes, list[dict], int]` trả `(pcm, transcript_lines, inserted_pause_samples)`. Mọi phép tính bằng **mẫu**; đổi ra ms đúng một lần ở cuối bằng `round(sample * 1000 / sr)` trên vị trí tuyệt đối. Mỗi câu: `cut_start = max(0, first.start - lead)`, `cut_end = min(len_samples, last.end + tail)`; trước câu thứ 2 trở đi chèn im lặng `turn_pause` nếu đổi người nói, ngược lại `sentence_pause`; `startMs/endMs` của câu = vị trí tuyệt đối của `cut_start/cut_end`; từ `{t, s, e}` = vị trí tuyệt đối. Mọi clip phải cùng `sample_rate`, khác → `AudioError`.
  - `audio_warnings(*, cefr, duration_ms, wpm, lufs, true_peak, thresholds) -> list[dict]` — mã và chữ: `wpm`: `f"Tốc độ thực tế {wpm} từ/phút ngoài khoảng {lo}–{hi} của {cefr}."`; `duration`: `f"Thời lượng {s:.1f} giây ngoài khoảng {lo}–{hi} giây của {cefr}."`; `lufs` (lệch > `lufs_tolerance`): `f"Độ lớn âm {lufs:.1f} LUFS lệch quá {tol} LU so với {target} LUFS."`; `peak` (> `true_peak_max`): `f"Đỉnh âm {tp:.1f} dBTP vượt {max} dBTP."`.
  - `speech_wpm(word_count, duration_ms, inserted_pause_ms) -> int` = `round(word_count * 60000 / (duration_ms - inserted_pause_ms))`.
  - `read_transcript(folder: Path) -> dict | None` (không có → `None`; JSON hỏng → `AudioError("Không đọc được audio/transcript.json.")`).
  - `audio_state(folder: Path, script: dict) -> Literal["missing","invalid","stale","draft","approved","modified"]` — `invalid` khi JSON hỏng/thiếu `lines`,`scriptSha256` hoặc thiếu `audio.m4a`; `stale` khi `scriptSha256 != content_hash(script)`; rồi như `approval_state` của `approval.py` nhưng với transcript.
  - `approve_audio(folder, script, by, accepted_warnings, now) -> dict` — lỗi: `missing` → `"Chưa có audio — chạy lesson audio trước."`; `invalid` → chữ `invalid` ở trên; `stale` → `"Kịch bản đã đổi sau khi tạo audio — tạo lại audio."`; `by` rỗng → `"Tên người duyệt không được để trống."`; có cảnh báo mà lý do rỗng → `f"Còn {n} cảnh báo; ghi lý do chấp nhận (--accept-warnings)."`. Đã `approved` → trả nguyên. Ghi bằng `write_json_atomic`.
  - `audio_gate_or_exit(folder: Path) -> dict` — gọi `gate_or_exit`, rồi trạng thái khác `approved` → in `"Audio chưa được duyệt — chạy lesson audio-approve"` (stale: chữ stale) ra stderr, `typer.Exit(3)`. Bước sau (E01-US03) dùng.
- **Kiểm tra xong bước:** `verify.mjs pipeline` → đạt. Ca bắt buộc: `align_words` với `"I'm ready, aren’t you?"`, `"sign-up"` khi TTS trả 1 boundary `sign-up` **và** khi trả `sign`,`up`; `"3 PRs & 2 bugs"` với boundary `3`,`PRs`,`&`(bỏ qua),`2`,`bugs`; TTS bỏ một từ → lỗi "bỏ sót"; từ lạ → lỗi "không khớp". `assemble`: 3 câu A,A,B với boundary biết trước → từng `s/e` đúng tới 1 ms theo công thức tay; khoảng giữa câu 2–3 (đổi người) = `turn_pause_ms` + phần cắt; tổng mẫu đúng. `audio_state`: đủ 6 trạng thái. `approve_audio`: mọi nhánh lỗi; `audio_gate_or_exit` thoát mã 3 khi `stale`/`draft`.
- **AC:** 2, 3, 5, 7.

### Bước 4 — ffmpeg

- [x] Xong
- **File:** `lesson/ffmpeg.py` (tạo); test `pipeline/tests/test_lesson_audio_ffmpeg.py`.
- **Tạo ra:** `require_ffmpeg() -> None` (`shutil.which` cho `ffmpeg` và `ffprobe`; thiếu → `AudioError("Không tìm thấy ffmpeg trong PATH; cài ffmpeg rồi thử lại.")`); `write_wav(path, pcm, sample_rate)` (module `wave`, mono 16-bit); `normalize(src: Path, dst: Path, sample_rate: int) -> None` (2 lượt như mục 2, `-ac 1 -c:a pcm_s16le`, giữ `sample_rate`); `encode_m4a(src: Path, dst: Path) -> None` (`-c:a aac -b:a 64k -ac 1 -movflags +faststart`); `measure(path: Path) -> tuple[float, float]` (LUFS, true peak dBTP từ `ebur128=peak=true`, dòng `I:`/`Peak:` cuối). Mọi lệnh: `subprocess.run([...], capture_output=True, text=True, encoding="utf-8", errors="replace", check=False)`, thêm `-hide_banner -nostdin -y`; mã khác 0 → `AudioError("ffmpeg lỗi: <4 dòng cuối stderr>")`.
- **Test có ffmpeg:** đánh dấu `pytest.mark.skipif(shutil.which("ffmpeg") is None and os.environ.get("NOIDI_REQUIRE_FFMPEG") != "1", ...)` — CI đặt biến này để **không** được bỏ qua. Ca: tín hiệu từ `FakeTts` → `normalize` → `measure` cho −16 ± 1 LUFS; `encode_m4a` → `ffprobe` thấy `codec_name=aac`, `channels=1`.
- **Kiểm tra xong bước:** `verify.mjs pipeline` → đạt (máy có ffmpeg: test không bị skip).
- **AC:** 4.

### Bước 5 — Một lượt tạo audio

- [x] Xong
- **File:** `lesson/audio_workflow.py` (tạo); test trong `test_lesson_audio.py` + tích hợp trong `test_lesson_audio_ffmpeg.py`.
- **Dùng:** bước 1–4.
- **Tạo ra:** `generate_audio(folder: Path, script: dict, tts: TtsProvider, *, provider: str, voices: dict[str,str], rate_pct: int, turn_pause_ms: int, run_id: str, now: Callable[[], datetime]) -> dict` (trả transcript đã ghi). Trình tự: `require_ffmpeg()` → kiểm `rate_pct ∈ tts_rates`, `turn_pause_ms` trong `turn_pause_range_ms` (sai → `AudioError("Tốc độ đọc phải là một trong -20…20, bước 5.")` / `AudioError("Khoảng nghỉ phải từ 100 đến 2000 ms.")`) → TTS từng câu theo `voices[line.speaker]` → `align_words` → `assemble` → thư mục tạm `folder/.pipeline/tmp-audio-<run_id>/`: `raw.wav`, `audio.wav` (normalize), `audio.m4a`, `measure(audio.m4a)` → transcript (mục 4; `characters` = tổng `len(text)` các câu; `cefr`/`wpmRange` từ `script["cefr"]` + thresholds; `createdAt` ISO `Z`; `status: "draft"`) ghi vào thư mục tạm (bỏ `raw.wav`) → thay thế: nếu có `audio/` thì đổi tên thành `.pipeline/audio-old-<run_id>`, đổi tên thư mục tạm thành `audio/`, xóa bản cũ; lỗi khi đổi tên → khôi phục bản cũ, ném `AudioError("Không thay được thư mục audio (file đang mở?); đóng trình phát rồi thử lại.")`. `finally`: xóa thư mục tạm nếu còn. Lỗi ở bất kỳ bước nào trước khi thay → `audio/` cũ còn nguyên.
- **Kiểm tra xong bước:** `verify.mjs pipeline` → đạt. Ca: `FakeTts(fail_on=3)` → `TtsError`, `audio/` cũ còn nguyên byte-by-byte, không còn `tmp-audio-*`. **Tích hợp độ lệch (ffmpeg):** kịch bản 24 câu (fixture `script-b1-dialogue.json` lặp đủ 24 câu) với `FakeTts` → giải mã `audio.m4a` bằng `ffmpeg -f s16le -ac 1 -ar 24000 -` → chia khung 5 ms, dò khởi âm (|mẫu| > 1000 sau ≥ 40 ms im lặng) → ghép với `words[].s` theo thứ tự → mọi |lệch| < 100 ms (kỳ vọng thực tế < 15 ms) và số khởi âm = số từ; `wpm` = `speech_wpm(...)`; `durationMs` khớp `ffprobe` của `audio.wav` ± 50 ms; khoảng cách `startMs` câu sau − `endMs` câu trước = khoảng nghỉ cấu hình ±1 ms.
- **AC:** 2, 3, 4, 5.

### Bước 6 — Khóa và lịch sử theo `kind`

- [x] Xong
- **File:** `lesson/runs.py` (sửa); `pipeline/tests/test_lesson_runs.py` (thêm ca).
- **Code hiện tại:** `entry_from_lock` gán cứng `"kind": "script"`; `script_run(lesson_dir, *, run_id, source, provider, model, effort, force, now, heartbeat_s)` tạo khóa `kind="script"`.
- **Làm gì:** tách `pipeline_run(lesson_dir, *, kind: Literal["script","audio"], fields: dict, run_id=None, source="cli", now=utcnow, heartbeat_s=10.0)` (contextmanager, thân hiện tại của `script_run`, khóa = `dict(runId, kind, source, **fields, startedAt, heartbeatAt)`); `script_run(...)` giữ chữ ký, gọi `pipeline_run(kind="script", fields={provider, model, effort, force})`. `entry_from_lock` đọc `lock.get("kind", "script")`: script → các trường như cũ; audio → `{runId, kind, source, provider, voices, ratePct, turnPauseMs, force, startedAt, finishedAt, result, durationMs: None, wpm: None, warnings: None, characters: None, message, retryable}`. `RunRecorder.succeed_audio(transcript: dict)` điền `durationMs, wpm, warnings=len(transcript["warnings"]), characters`. Khóa đang có của kind khác vẫn chặn (`LOCKED`).
- **Kiểm tra xong bước:** `verify.mjs pipeline` → đạt; test cũ của `script_run` không đổi; thêm: khóa audio ghi đúng trường; khóa script đang chạy chặn `pipeline_run(kind="audio")`; khóa audio cũ quá hạn → dòng `interrupted` có `kind: "audio"`.
- **AC:** 7.

### Bước 7 — Lệnh CLI

- [x] Xong
- **File:** `lesson/cli.py` (sửa); test `pipeline/tests/test_lesson_audio_cli.py` (Typer `CliRunner`, `NOIDI_TTS_FAKE=1`, root tạm có brief + script đã duyệt bằng `approve` của `approval.py`).
- **Code hiện tại:** mẫu lệnh `script` (dòng ~197: resolve → `script_run` → `run.fail`/`_fail`), `_emit`, `_lesson_dir`, `_read_script`.
- **Làm gì:**
  - `voices(json_mode)` → `_emit(voices_payload())`; không `--json` thì in mỗi nhà cung cấp một dòng.
  - `audio(slug, root, provider, voice: list[str] (dạng "A=<id>", lặp lại), pause_ms: int | None, rate: int = 0, force: bool, run_id)`: `folder = _lesson_dir`; `script = gate_or_exit(folder)` **trước khi** vào khóa (mã 3, không ghi lịch sử); parse `--voice` (sai dạng → `_fail("--voice phải có dạng A=<giọng>.")`); `resolve_tts_provider` + `pick_voices(script["speakers"], requested, previous=transcript cũ nếu có)` lỗi thì vẫn vào `pipeline_run` để ghi `failed` (như `resolve_error` của `script`); trong khóa: có `audio/transcript.json` mà không `--force` → `run.fail("Đã có audio; dùng --force để tạo lại.", False)`; gọi `generate_audio`; `TtsError` → `run.fail(msg, error.retryable)`; `AudioError` → `run.fail(msg, False)`; thành công → `run.succeed_audio(transcript)`, in `Thời lượng`, `Tốc độ`, `LUFS`, từng cảnh báo. `pause_ms` mặc định `thresholds["turn_pause_ms"]`. `fields` của khóa: `provider, voices, ratePct, turnPauseMs, force`.
  - `voice_preview(slug, speaker, voice, rate=0, provider=None, root, json_mode)`: cổng như trên nhưng ở `--json` trả `{ok:false, error}` thay vì mã 3; câu mẫu = câu đầu tiên của `speaker` trong kịch bản (không có → lỗi `"Không có người nói <X> trong kịch bản."`); kiểm giọng bằng `pick_voices`; file `.pipeline/previews/<sha256(f"{provider}|{voice}|{rate}|{text}")[:16]>.wav`, có rồi thì dùng lại không gọi TTS; trả `{ok:true, file:"preview-<hash>.wav"}`.
  - `audio_approve(slug, by, accept_warnings, root, json_mode)` → `approve_audio`; `{ok:true, state:"approved"}` hoặc `{ok:false, error}`.
- **Kiểm tra xong bước:** `verify.mjs pipeline` → đạt. Ca: kịch bản nháp → `audio` mã 3, không có dòng `runs.jsonl`; `audio` thành công tạo 3 file + 1 dòng `ok` kind audio; chạy lại không `--force` → `failed` + audio cũ giữ nguyên; `--voice A=en-US-AvaNeural` cho người nói en-IN → lỗi sai vùng, dòng `failed`; `NOIDI_TTS_FAKE` trống + `--provider fake` → lỗi; `voice-preview` gọi 2 lần chỉ gọi TTS 1 lần; `audio-approve` có cảnh báo không lý do → `ok:false`; sửa `script.json` sau khi tạo → `audio-approve` báo stale.
- **AC:** 1, 3, 6, 7, CLI.

### Bước 8 — Kiểu, lịch sử, khởi chạy phía web

- [x] Xong
- **File:** `src/features/admin/pipeline/types.ts`, `runs.ts`, `run.ts` (sửa); `src/features/admin/audio-state.ts` + `.test.ts` (tạo); sửa `runs.test.ts`, `types.test.ts`.
- **Tạo ra:**
  - `types.ts`: `ScriptLock` (= `RunLock` cũ), `AudioLock = { runId; kind: "audio"; source: "web"|"cli"; provider: string; voices: Record<string,string>; ratePct: number; turnPauseMs: number; force: boolean; startedAt; heartbeatAt }`, `RunLock = ScriptLock | AudioLock`; `ScriptRunEntry` (= `RunEntry` cũ), `AudioRunEntry = Omit<AudioLock,"heartbeatAt"> & { finishedAt; result; durationMs: number|null; wpm: number|null; warnings: number|null; characters: number|null; message: string|null; retryable: boolean }`, `RunEntry = ScriptRunEntry | AudioRunEntry`; `VoiceOptions` đúng hình dạng `voices --json` (bỏ `ok`).
  - `runs.ts`: `readRunState(root, slug, kind: RunLock["kind"], now = new Date())` → `{ active: RunLock | null (mọi kind), history: lọc theo kind, dòng không có kind = "script" }`; `entry()` dựng theo `lock.kind ?? "script"`; `isEntry` chấp nhận dòng audio (`provider` string, `voices` object). `startPipelineRun(root, slug, lock: NewScriptLock | NewAudioLock, args: string[])` chứa thân `startScriptRun` hiện tại (spawn `uv [...pipelinePrefix(), ...args, "--run-id", id]`); `startScriptRun` giữ chữ ký, gọi nó. `startAudioRun(root, slug, p: { provider; voices: Record<string,string>; ratePct: number; turnPauseMs: number; force: boolean })` → args `["audio", slug, "--root", root, "--provider", p.provider, ...Object.entries(p.voices).flatMap(([s, v]) => ["--voice", `${s}=${v}`]), "--pause-ms", String(p.turnPauseMs), "--rate", String(p.ratePct), ...(p.force ? ["--force"] : [])]`.
  - `run.ts`: `getVoiceOptions(): Promise<PipelineResult<VoiceOptions>>` (cache 60 s như `getPipelineOptions`); `VOICE_PATTERN = /^[a-z]{2}-[A-Z]{2}-[A-Za-z]+Neural$/`.
  - `audio-state.ts` (thuần, không `server-only`): `type AudioState = "missing"|"invalid"|"stale"|"draft"|"approved"|"modified"`; `type AudioView` (các trường transcript mục 4 + `approval: {by; at; acceptedWarnings?} | null`); `parseAudioTranscript(value: unknown): AudioView | null` (kiểm từng trường như `scriptView` của `content-dir.ts`); `audioState(raw: Record<string, unknown> | null, view: AudioView | null, script: Record<string, unknown> | null, hasM4a: boolean): AudioState` — dùng `scriptContentHash` (bỏ `status`/`approval`, hàm này dùng chung được cho transcript) của `script-state.ts`; `formatClock(ms)`.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs types test` → đạt. Ca: `readRunState` lọc kind, dòng cũ không kind thuộc script, khóa audio quá hạn → entry `interrupted` kind audio; `startAudioRun` truyền đúng mảng args (mock `spawn`); `audioState` đủ 6 trạng thái, hash TS khớp hash Python trên fixture (tạo fixture bằng pipeline ở bước 7 rồi chép vào test, hoặc tính `content_hash` trong test Python và ghi giá trị cứng vào cả hai test).
- **AC:** 7.

### Bước 9 — Route phát file

- [x] Xong
- **File:** `src/features/admin/audio-files.ts` + `.test.ts` (tạo); `src/app/admin/lessons/[slug]/audio/file/[name]/route.ts` (tạo). Đọc trước `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md` (`RouteContext<'/admin/lessons/[slug]/audio/file/[name]'>`).
- **Tạo ra:** `resolveAudioFile(root: string, slug: string, name: string): { file: string; type: "audio/mp4" | "audio/wav" } | null` (slug qua `isValidSlug`; tên theo mục 5; mọi tên khác, kể cả có `/`, `\`, `..`, `%2F` đã giải mã → `null`); `parseRange(header: string | null, size: number): { start: number; end: number } | null | "invalid"` (chỉ một khoảng `bytes=a-b`, `bytes=a-`, `bytes=-n`; ngoài kích thước/nhiều khoảng → `"invalid"`; không header → `null`).
- **Route `GET`:** `const user = await getCurrentUser()`; `adminGateRedirect(user, "/admin") !== null` → `new Response(null, { status: 404 })` (không redirect). `resolveAudioFile(contentRoot(), slug, name)` null → 404; `lstat` không phải file thường (symlink, thư mục, ENOENT) → 404; Range `"invalid"` → 416 với `Content-Range: bytes */<size>`; còn lại stream `createReadStream(file, {start, end})` qua `Readable.toWeb`, header như mục 5. Không cần cờ pipeline.
- **Skill:** `react-best-practices`: `server-auth-actions` (xác thực ngay trong handler, không tin proxy).
- **Kiểm tra xong bước:** `verify.mjs types test lint` → đạt; ca: `../script.json`, `audio.json`, `preview-XYZ.wav`, `preview-<15 hex>.wav`, slug `A..b` → `null`; Range các dạng + `bytes=0-0`, `bytes=5-1`, `bytes=0-1,4-5` → đúng/`invalid`.
- **AC:** 7 (nghe trên trang); Trọng tâm review "route phát file".

### Bước 10 — Server action và dữ liệu trang

- [x] Xong
- **File:** `src/app/admin/lessons/actions.ts` (+ `actions.test.ts`), `src/features/admin/content-dir.ts`, `src/features/admin/data.ts`.
- **Dùng:** `gate`, `text`, `errorState`, `unexpected` có sẵn trong `actions.ts`; `startAudioRun`, `getVoiceOptions`, `VOICE_PATTERN`, `runPipeline`, `contentRoot`.
- **`startAudio(_prev, form)`:** `requireAdmin("/admin/lessons")` → `gate(slug)` → `getVoiceOptions()` (lỗi → `errorState(error)`) → `provider` phải có trong `providers` với `hasKey` (không → `"Nhà cung cấp không hợp lệ hoặc chưa có khóa."`) → `speakerIds = texts(form, "speakerIds")` mỗi id `/^[A-C]$/`, không trùng, 1–3 id; giọng `text(form, \`voice:${id}\`)` khớp `VOICE_PATTERN` và có trong `Object.values(options.voices).flat()` (không → `"Giọng không hợp lệ."`) → `turnPauseMs` số nguyên trong `defaults.pauseRange` (không → `"Khoảng nghỉ phải từ 100 đến 2000 ms."`) → `ratePct` thuộc `defaults.rates` (không → `"Tốc độ đọc không hợp lệ."`) → `startAudioRun(contentRoot(), slug, {..., force: text(form,"force") === "1"})` → `refresh()`.
- **`previewVoice(input)`:** cùng chuỗi kiểm (requireAdmin, cờ, slug, provider, giọng, rate, speaker) → `runPipeline<{file: string}>(["voice-preview", slug, "--speaker", s, "--voice", v, "--rate", String(r), "--provider", p, "--root", contentRoot(), "--json"])` → `file` phải khớp `/^preview-[0-9a-f]{16}\.wav$/` (không → `unexpected().error`) → `{ ok: true, url: \`/admin/lessons/${slug}/audio/file/${file}\` }`.
- **`approveAudio(_prev, form)`:** `requireAdmin` → `gate` → 3 checkbox `check0..2` đều `"1"` (không → `needChecks`) → lý do ≤ 300 → `runPipeline(["audio-approve", slug, "--json", "--by", user.email, ...lý do, "--root", contentRoot()])` → `refresh()`.
- **`content-dir.ts`:** `ProductionLessonSummary` thêm `audio: AudioState`; `detail()` đọc `audio/transcript.json` (`readValue(path.join(dir, "audio"), "transcript.json")`) + `lstat` `audio/audio.m4a` → `audioState(...)`.
- **`data.ts`:** `getAudioTab(slug)` (cùng mẫu `getScriptTab`): `requireAdmin(\`/admin/lessons/${slug}/audio\`)`; trả `{ lesson, active, history: AudioRunEntry[], audio: AudioView | null, audioState, scriptState, voiceOptions: PipelineResult<VoiceOptions> | null (chỉ khi cờ bật), enabled }`; `readRunState(root, slug, "audio")`. `getScriptTab` đổi sang `readRunState(root, slug, "script")`.
- **Skill:** `react-best-practices`: `server-auth-actions`, `async-parallel` (đọc transcript/run state/options bằng `Promise.all`).
- **Kiểm tra xong bước:** `verify.mjs types test` → đạt. `actions.test.ts` thêm (mock như ca `startScript` hiện có): không phải admin → `requireAdmin` chạy trước mọi thứ; cờ tắt → `"Chỉ chạy được ở máy local."`, không gọi `startAudioRun`/`runPipeline`; slug `../x`; giọng ngoài danh mục; `speakerIds` trùng; pause 50; rate 7; preview trả `file` lạ → lỗi; approve thiếu checkbox.
- **AC:** 1, 3, 7.

### Bước 11 — Giao diện tab Audio

- [x] Xong
- **File:** theo bản đồ (bước 11). UI spec ở mục 6.
- **Làm gì:**
  - `lesson-header.tsx`/`lesson-steps.tsx`: `current: "brief" | "script" | "audio"`; `LessonSteps` nhận thêm `audioState`; Audio thành `Link` tới `/admin/lessons/${slug}/audio` (luôn là link, trang tự hiện trạng thái khóa), có `CircleCheck text-good` + `sr-only` " (đã duyệt)" khi `approved`; Chú thích/Bài test/Đưa lên giữ "Sắp có".
  - `script-badge.tsx`: `AudioBadge({ state: AudioState })`.
  - `run-history.tsx`: nhận `RunEntry[]`; nhánh `kind === "audio"` theo chữ ở mục 6; thêm nhãn `azure`, `fake`.
  - `script-run-panel.tsx`: `latest: ScriptRunEntry | null`; `RetryRun` dùng `ScriptRunEntry`.
  - `script/page.tsx`: `data.active?.kind === "audio"` → `StateNotice` `audioTab.scriptBusy` + `RunPoller` thay cho `RunningScript`.
  - `audio-run-panel.tsx` (`"use client"`): `RunningAudio({ run: AudioLock; label: string })` (như `RunningScript`, chữ `running`, dòng phụ `label · nghỉ N ms · tốc độ …` + thời gian chạy); `AudioRunPanel({ slug, options: VoiceOptions, speakers: {id,name,accent}[], current: {provider, voices, ratePct, turnPauseMs} | null, hasAudio: boolean, latest: AudioRunEntry | null })` — giá trị đầu: `current` nếu có, ngược lại `defaultProvider`, giọng đầu tiên chưa dùng của vùng, `defaults`; ẩn form và hiện `noKeys` khi không nhà cung cấp nào `hasKey`; vùng không có giọng → `noVoices` và vô hiệu nút Tạo; form gửi `speakerIds` (hidden, mỗi người một input), `voice:<id>`, `provider`, `turnPauseMs` (`type="number" min=100 max=2000 step=50`), `ratePct` (select), `force`; xác nhận khi `hasAudio` như `ScriptRunPanel`; nút Nghe thử gọi `previewVoice` trong `useTransition`, thành công → `<audio controls autoPlay src={url} className="mt-3 w-full">` dưới hàng đó, lỗi → `StateNotice tone="error"` dưới hàng; `RetryAudio` như `RetryRun` (tham số từ `latest`).
  - `audio-report.tsx` (server): `AudioReport({ audio: AudioView })` + `AudioTranscript({ audio, speakers })`.
  - `audio-approve-panel.tsx` (`"use client"`): `AudioApprovePanel({ slug, state: AudioState, audio: AudioView })` — `approved` → `AudioBadge` + `approvedBy`; `stale` → `StateNotice` `stale`; `draft`/`modified` → `fieldset` "Kiểm tra khi nghe" 3 checkbox `name="check0..2" value="1" required`, textarea lý do khi có cảnh báo (`required maxLength={300}`, như `ApprovePanel`), nút Duyệt audio; `AudioApprovalReadOnly` (cờ tắt): badge + `approvedBy` hoặc gợi ý `cliHint`.
  - `audio/page.tsx`: cùng khung `ScriptPage` (`Suspense` + hàm async con; `metadata = { title: adminCopy.lessonMetadataTitle }`). Thứ tự: kịch bản chưa `approved` và chưa có audio → `StateNotice` `locked` + `ButtonLink tone="outlineInk"` `openScript`, dừng; `active` (audio → `RunningAudio`; script → `otherRun` + `RunPoller`); cờ tắt → `localHint`; `voiceOptions` lỗi → `StateNotice tone="error"`; còn lại `AudioRunPanel` (khi kịch bản `approved`). Sau đó nếu có audio hợp lệ: `LessonSection` `player` (trình phát), `AudioReport`, panel duyệt (cờ bật: `AudioApprovePanel`; tắt: read-only), `LessonSection` `transcript`; `invalid` → `StateNotice tone="error"` `invalid`. Cuối: `RunHistory history={data.history}`.
- **Skill:** `react-best-practices`: `server-serialization` (chỉ truyền `speakers`, `options`, `current` tối thiểu vào client component, không truyền cả transcript), `rerender-functional-setstate`; `composition-patterns`: `architecture-avoid-boolean-props` (trạng thái tab là union `AudioState`, không thêm cờ boolean rời).
- **Kiểm tra xong bước:** `verify.mjs lint types test build` → đạt.
- **AC:** 1, 3, 7; Kỳ vọng "nghe kết quả ngay trên trang, xem báo cáo".

### Bước 12 — e2e, CI, tài liệu

- [x] Xong
- **`tests/e2e/e01-us02-audio.spec.ts`** (mẫu `e01-us09-brief-script.spec.ts`, `test.setTimeout(180_000)`, `loginWithCode` + `runAdminRole`, `finally` xóa thư mục và revoke):
  1. `test.skip(process.env.NOIDI_ADMIN_PIPELINE !== "1" || process.env.NOIDI_TTS_FAKE !== "1")`. Tạo `<root>/e2e-us02-<ts>/` từ `pipeline/tests/fixtures/lesson/brief-b1-dialogue.yaml` + `script-b1-dialogue.json` (đổi `id`), duyệt bằng `execFileSync("uv", ["--directory", "pipeline", "run", "lesson", "approve", slug, "--by", "e2e", "--accept-warnings", "e2e", "--root", root])`.
  2. Mở `/admin/lessons/<slug>/audio`; chọn "Giả lập (test)"; người nói 1 chọn giọng en-IN thứ hai, người nói 2 giữ mặc định; bấm "Nghe thử giọng của Priya" → thấy `audio` dưới hàng; đặt khoảng nghỉ 600; bấm "Tạo audio" → thấy "Đang tạo audio…" rồi (≤ 90 s) thấy "Báo cáo audio" và "Thời lượng".
  3. `page.request.get(<src của audio>)` → 200, `content-type` `audio/mp4`; với `Range: bytes=0-99` → 206, `content-length` 100; `.../file/..%2Fscript.json` → 404; `browser.newContext()` không đăng nhập → 404.
  4. Đánh 3 checkbox, điền lý do nếu thấy ô, bấm "Duyệt audio" → thấy "Audio đã duyệt bởi". Bấm "Tạo lại audio" → hộp "Tạo lại audio?" → Hủy.
  5. Ghi thêm một câu vào `script.json` (sửa text câu đầu, ghi file) → reload → thấy "Kịch bản đã đổi sau khi tạo audio" **hoặc** "Duyệt kịch bản trước khi tạo audio." (kịch bản thành `modified`) — assert một trong hai bằng `getByText(/Kịch bản đã đổi sau khi tạo audio|Duyệt kịch bản trước khi tạo audio/)`.
  - Test thứ hai: cờ `NOIDI_ADMIN_PIPELINE` tắt → trang `/admin/lessons/standup-update-a2/audio` không có nút "Tạo audio" (skip khi cờ bật).
- **`.github/workflows/ci.yml`** job `pipeline`: thêm bước trước `uv sync`: `- run: sudo apt-get update && sudo apt-get install -y --no-install-recommends ffmpeg`; bước Pytest thêm `env: { NOIDI_REQUIRE_FFMPEG: "1" }`.
- **`.gitignore`**: thêm `content/lessons/*/audio/*.wav`.
- **`.env.example`**: sau khối LLM thêm chú thích + `NOIDI_TTS_PROVIDER=azure`, `AZURE_SPEECH_KEY=xxx`, `AZURE_SPEECH_REGION=southeastasia`, `NOIDI_TTS_FAKE=` (chú thích: chỉ `1` mới bật, dùng cho e2e; không đặt tiền tố `NEXT_PUBLIC_`).
- **`docs/context/architecture.md`**: dòng admin pipeline thêm tab Audio + lệnh mới + `audio/` (commit m4a/json, WAV bỏ qua) + cổng `audio_gate_or_exit`; mục "Bí mật và môi trường" thêm 4 biến; dòng pipeline thêm Azure TTS + ffmpeg.
- **Kiểm tra xong bước:** `node scripts/agents/verify.mjs` → đạt. e2e: ghi "chưa xác minh được" (cần Supabase + dev server; điều phối viên chạy ở mục 9).
- **AC:** tất cả (e2e).

## 8. Kiểm thử

| AC / Trọng tâm review | Loại | File | Ca kiểm thử |
| --- | --- | --- | --- |
| 1 Giọng mỗi người nói, 5 vùng | pytest, e2e | `test_lesson_tts.py`, e2e | danh mục 5 vùng; `pick_voices`; e2e chọn giọng khác nhau |
| 2 Timestamp word boundary, cộng dồn | pytest | `test_lesson_audio.py`, `test_lesson_audio_ffmpeg.py` | `assemble` tính tay; dò khởi âm trên m4a < 100 ms |
| 3 Khoảng nghỉ cấu hình | pytest, vitest, e2e | như trên, `actions.test.ts` | khoảng cách câu = cấu hình; pause 50 bị chặn; e2e 600 |
| 4 −16 LUFS, WAV + M4A | pytest (ffmpeg) | `test_lesson_audio_ffmpeg.py` | LUFS −16 ± 1; ffprobe aac mono |
| 5 wpm + cảnh báo | pytest | `test_lesson_audio.py` | `speech_wpm`; cảnh báo trong/ngoài khung |
| 6 Adapter, gói miễn phí | pytest | `test_lesson_tts.py` | chọn nhà cung cấp; Azure với SDK giả; thiếu khóa |
| 7 Chạy nền, lịch sử, cổng local, duyệt | pytest, vitest, e2e | `test_lesson_runs.py`, `test_lesson_audio_cli.py`, `runs.test.ts`, `actions.test.ts`, e2e | kind audio; gate mã 3; cờ tắt; duyệt |
| CLI cùng kết quả | pytest | `test_lesson_audio_cli.py` | lệnh `audio` tạo đủ file |
| TR: lệch tích lũy (AAC, làm tròn, cắt lặng) | pytest (ffmpeg) | `test_lesson_audio_ffmpeg.py` | 24 câu, từ cuối lệch < 100 ms |
| TR: boundary không khớp token | pytest | `test_lesson_audio.py` | `I'm`, `aren’t`, `sign-up`, `3 PRs & 2`, bỏ sót, từ lạ |
| TR: lỗi giữa chừng giữ audio cũ | pytest | `test_lesson_audio.py`, `test_lesson_audio_cli.py` | `fail_on=3`; dòng `failed` + `retryable`; khóa được gỡ |
| TR: route file (traversal, không admin) | vitest, e2e | `audio-files.test.ts`, e2e | tên lạ → null; 404 khi chưa đăng nhập |
| TR: action bị gọi thẳng/cờ tắt | vitest | `actions.test.ts` | requireAdmin trước; cờ tắt không gọi CLI; giá trị form lạ |
| TR: thiếu biến môi trường → cổng đóng | pytest, vitest | `test_lesson_tts.py`, `flag.test.ts` (sẵn có) | `NOIDI_TTS_FAKE` trống/"true" → ẩn + CLI từ chối; thiếu khóa Azure → thông báo |
| TR: kịch bản sửa sau audio | pytest, vitest, e2e | `test_lesson_audio.py`, `audio-state.test.ts`, e2e | `stale`; gate mã 3 |

## 9. Lệnh xác minh cuối

```bash
node scripts/agents/verify.mjs            # trong sandbox: lint, types, test, schema, seed, skills, pipeline, build
```

Ngoài sandbox (điều phối viên): đặt `NOIDI_ADMIN_PIPELINE=1`, `NOIDI_TTS_FAKE=1` trong `.env.local`, `npm run db:start`, `node scripts/agents/verify.mjs e2e` (cả e2e cũ). Kiểm UI bằng `ui-verifier` ở 375/768/1280.

Bạn (khi có khóa Azure): `uv --directory pipeline run lesson audio clarify-requirement-b1` sau khi duyệt kịch bản → nghe `content/lessons/clarify-requirement-b1/audio/audio.m4a`, kiểm vài từ trong `transcript.json` khớp tai nghe; nếu một giọng trong `voices.yaml` báo lỗi, sửa danh mục.

## 10. Không được làm

- Không thêm thư viện npm/pip nào khác (đặc biệt không `pydub`, `numpy`, `soundfile`, `ffmpeg-python`).
- Không gọi Azure thật trong test; không import `azure.cognitiveservices.speech` ở mức module.
- Không sửa `supabase/`, `packages/lesson-schema/`, `pipeline/pyproject.toml`, `pipeline/uv.lock`, `supabase/seed/tts/*`.
- Không để web ghi trực tiếp `transcript.json`/`audio/`; mọi ghi đi qua CLI.
- Không đổi hành vi lệnh `script`/`approve` hiện có, không đổi định dạng dòng `runs.jsonl` của script.
- Không phục vụ audio từ `public/`; không bật `fake` khi `NOIDI_TTS_FAKE` khác đúng `"1"`.

## 11. Câu hỏi còn mở

(không có)
