---
id: E06-US01
status: approved
updated: 2026-12-19
---

# Plan · E06-US01 · Chấm điểm câu qua lớp adapter

## 1. Hiểu story

Xây dựng lớp adapter chấm phát âm thống nhất (`assess(audio, referenceText, locale)`) cùng nhà cung cấp mặc định là **Azure Pronunciation Assessment** (theo ADR 0002), để toàn bộ tính năng shadowing/phản hồi về sau có thể đổi nhà cung cấp mà không sửa giao diện. Cấp token ngắn hạn (tối đa 10 phút) qua `/api/speech-token` (khóa API không bao giờ xuống trình duyệt), thực thi giới hạn số giây audio đã chấm mỗi người mỗi ngày ở phía server (client không tự vượt được; vượt giới hạn thì tạm dừng chấm nhưng vẫn nghe và ghi âm được), và chuẩn hóa mọi kết quả về một định dạng chung kèm âm vị IPA. Ở phía Admin, bổ sung phần **Chấm phát âm** trong `/admin/settings/ai` (nhà cung cấp đang dùng, giới hạn giây/người/ngày) và thêm 3 chỉ số trên `/admin/dashboard` (giây đã chấm hôm nay, số người chạm giới hạn, độ trễ p95 7 ngày). Cuối cùng, xây dựng trang dev `/dev/scoring` (chỉ bật ở môi trường thử/local) để ghi âm WAV 16 kHz mono, chấm thử từng câu (có nút "Chấm lại" dùng lại bản ghi khi lỗi/timeout 8 s) và hỗ trợ ghi đủ 40 bản `sNN-correct|error.wav` vào `spikes/pronunciation/recordings/raw/` phục vụ kiểm chứng giọng thật cho ADR 0002.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `db/migrations/20261107150000_baseline.sql` | Bảng `public.speech_attempt` (có `overall`, `accuracy`, `fluency`, `completeness`, `prosody`, `words`, `raw`, `audio_path`) và `public.phoneme_stat` | Giữ nguyên cấu trúc; dùng làm đích lưu cho `/api/speech-attempt` (tùy chọn lưu kết quả chấm) |
| `db/migrations/20261218213000_ai_settings.sql` | Bảng `public.ai_setting` (singleton `id = 1`), `public.ai_setting_event`, `public.summary_grade_log` với RLS chỉ admin | Mở rộng `ai_setting` thêm cấu hình chấm phát âm (`speech_provider`, `speech_daily_limit_seconds`), mở rộng `ai_setting_event.kind`, và thêm bảng `public.speech_usage_log` đếm giây chấm & độ trễ ở server |
| `src/features/admin/ai-settings.ts` & `src/app/admin/settings/ai/` | Trang `/admin/settings/ai` có khối Sinh nội dung, Chấm tóm tắt, Lịch sử đổi model | Thêm khối **Chấm phát âm** (nhà cung cấp đang dùng + giới hạn giây/người/ngày) và server action `saveSpeechSettingsAction` |
| `src/app/admin/dashboard/page.tsx` & `src/features/admin/data.ts` | Dashboard admin có khối Hệ thống, Người học (`admin_listen_pass_count`), Sản xuất, Giám sát | Thêm khối/ô **Chấm phát âm**: giây đã chấm hôm nay (tổng), số người chạm giới hạn, độ trễ p95 7 ngày |
| `src/app/dev/telemetry/page.tsx` & `src/lib/analytics/env.ts` | Mẫu trang dev dùng cổng `isDevToolsEnabled(env.appEnv)` (fail-closed ở production) | Tái sử dụng cùng cổng chặn cho `/dev/scoring` và `/api/dev/spike-recording` |
| `src/app/api/summary-grade/route.ts` | Mẫu kiểm Origin, phiên `getCurrentUser()`, timezone `profile`, giới hạn theo ngày ở server, `readLimited` | Tái sử dụng cùng mẫu bảo mật cho `/api/speech-token` và `/api/speech-assess` |
| `spikes/pronunciation/data/sentences.json` & `azure_provider.py` | 20 câu mẫu kiểm chứng (`s01`–`s20`), cấu hình Azure Pronunciation Assessment (`HundredMark`, `Phoneme`, `IPA`, `EnableMiscue`, `EnableProsodyAssessment`) | Trang dev `/dev/scoring` đọc 20 câu này để ghi 40 file `sNN-correct|error.wav`; adapter Azure TS ánh xạ chuẩn hóa tương đồng `models.py` |

## 3. Câu hỏi và quyết định

*(Người dùng yêu cầu tự thực hiện theo đề xuất của agent, không cần vòng hỏi đáp.)*

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | Trình duyệt gọi thẳng Azure Speech SDK hay đi qua route server `/api/speech-assess` kèm token ngắn hạn từ `/api/speech-token`? | **Token ngắn hạn từ `/api/speech-token` (HMAC-SHA256 ký bởi `AUTH_SECRET`, TTL tối đa 10 phút, mặc định 10 phút) + gọi `POST /api/speech-assess` thực thi `AzurePronunciationAdapter` (REST API v1 + Azure STS token cache ≤ 9 phút) ở server.** Lý do: (a) Đếm giây chính xác từ header WAV ở server và chặn quota nguyên tử — client không thể gian lận thời lượng hay dùng lại 1 token 10 phút để gọi vượt giới hạn; (b) Không cần thêm gói `microsoft-cognitiveservices-speech-sdk` (~1,5 MB) vào bundle trình duyệt, tránh lỗi CORS/WebSocket; (c) `AZURE_SPEECH_KEY` không bao giờ rời server; (d) Sẵn sàng để E05 tính điểm và lưu `speech_attempt` hoàn toàn phía server. | Đề xuất (đáp ứng chặt chẽ AC chống vượt quota ở server + không thêm thư viện nặng) |
| 2 | Cấu trúc DB để lưu cài đặt chấm phát âm và đếm giây mỗi người mỗi ngày? | Thêm cột `speech_provider` (mặc định `'azure'`, nhận `'azure' | 'fake'`) và `speech_daily_limit_seconds` (mặc định `300`, cho phép `0..3600`) vào `public.ai_setting`; mở rộng `ai_setting_event.kind` thêm `'speech_settings'`. Thêm bảng `public.speech_usage_log` (`id`, `user_id`, `usage_date` theo múi giờ người học, `provider`, `audio_seconds`, `latency_ms`, `status`, `created_at`) bật RLS (chủ nhân chỉ đọc của mình, admin đọc tổng hợp qua hàm SQL `admin_speech_stats()`; ghi chỉ qua `system()` ở server sau khi kiểm phiên — client không tự chèn/xóa được dòng usage). | Đề xuất (chống client xóa/sửa bộ đếm quota; hỗ trợ dashboard admin p95 7 ngày & số người chạm giới hạn) |
| 3 | Nhà cung cấp giả cho kiểm thử tự động / E2E offline? | Thêm `FakePronunciationAdapter` chỉ bật khi biến server `NOIDI_SPEECH_FAKE=1` (mặc định tắt, cùng quy ước với `NOIDI_LLM_FAKE=1` và `NOIDI_TTS_FAKE=1`). Khi `NOIDI_SPEECH_FAKE=1`, admin có thể thấy/chọn `fake` hoặc server dùng `fake` để chạy unit/E2E Playwright toàn bộ luồng ghi → chấm → vượt giới hạn 30 s → tạm dừng chấm → dashboard admin mà không tốn hạn mức Azure. | Đề xuất (đồng nhất quy ước toàn repo, đảm bảo tự động hóa kiểm thử 100%) |
| 4 | Lưu 40 bản ghi `sNN-correct|error.wav` từ trang dev vào `spikes/pronunciation/recordings/raw/` bằng cách nào? | Trang `/dev/scoring` có tab **Bộ 40 bản kiểm chứng (Spike)**: đọc 20 câu từ `spikes/pronunciation/data/sentences.json`, ghi WAV 16 kHz mono 16-bit PCM ngay trên trình duyệt, luôn cho tải file về (`sNN-correct|error.wav`), và khi chạy ở máy local (`isDevToolsEnabled` + `appEnv === "local"` + `NODE_ENV !== "production"`) cho phép bấm **Lưu vào spikes/** gọi `POST /api/dev/spike-recording` (chỉ nhận tên khớp `^s(0[1-9]|1[0-9]|20)-(correct|error)\.wav$`, kiểm path containment, giới hạn ≤ 5 MB). | Đề xuất (giảm tối đa thao tác thủ công khi ghi 40 bản thật, an toàn tuyệt đối vì khóa chặt ở production) |
| 5 | Chuyển đổi âm vị về IPA cho mọi nhà cung cấp? | Azure REST API được yêu cầu trả thẳng `PhonemeAlphabet: "IPA"`, đồng thời qua tầng chuẩn hóa `normalizePhonemeToIpa()` (`src/lib/scoring/phonemes.ts`) có bảng ánh xạ đầy đủ SAPI/ARPAbet → IPA (phòng trường hợp Azure trả ký hiệu SAPI hoặc adapter tương lai trả ARPAbet). | Đề xuất (đáp ứng AC chuyển âm vị về IPA bất kể nhà cung cấp) |

## 4. Phạm vi

**Trong phạm vi:**

- **Migration DB (`db/migrations/<ts>_speech_scoring.sql`):**
  - Mở rộng `public.ai_setting`: thêm `speech_provider` (`'azure' | 'fake'`, default `'azure'`) và `speech_daily_limit_seconds` (`int`, default `300`, check `0..3600`).
  - Mở rộng `public.ai_setting_event.kind`: thêm `'speech_settings'`.
  - Tạo bảng `public.speech_usage_log` (RLS bật, chỉ `select` cho chủ nhân & admin, không `insert/update/delete` cho `noidi_app` — chỉ ghi qua `system()` ở server).
  - Tạo hàm SQL `public.admin_speech_stats(p_tz text default 'Asia/Ho_Chi_Minh')` (security definer, kiểm `is_admin()`, trả `seconds_today`, `users_hit_limit_today`, `p95_latency_ms_7d`, `total_assessments_7d`).
  - Viết pgTAP test `db/tests/16_speech_scoring.test.sql` và chạy `npm run db:types`.
- **Thư viện lõi `src/lib/scoring/`:**
  - `types.ts`: interface `PronunciationAdapter` với `assess(audio, referenceText, locale, options?)`, kiểu `AssessmentResult` (`overall`, `accuracy`, `fluency`, `completeness`, `prosody`, `words[]` gồm `word`, `score`, `errorType: 'none' | 'mispronunciation' | 'omission' | 'insertion'`, `startMs`, `endMs`, `phonemes[]` gồm `phoneme` IPA & `score`, `latencyMs`, `audioSeconds`, `provider`, `raw`), `ScoringError` (`timeout`, `network`, `quota_exceeded`, `unauthorized`, `invalid_audio`, `provider_error`, `unavailable`).
  - `wav.ts`: parse/validate WAV 16 kHz mono 16-bit PCM (tính `durationMs`/`audioSeconds` chuẩn từ header + data chunk ở server, từ chối file hỏng/quá dài > 30 s/quá 2 MB) và bộ mã hóa PCM Float32 → WAV 16 kHz mono 16-bit dùng cho trình duyệt.
  - `phonemes.ts`: ánh xạ ARPAbet / SAPI → IPA chuẩn (`normalizePhonemeToIpa`).
  - `token.ts`: tạo & xác thực speech token ngắn hạn ký HMAC-SHA256 (`AUTH_SECRET`), TTL tối đa 600 giây (10 phút), gắn `userId` + `provider` + `exp` + `jti`.
  - `azure.ts`: `AzurePronunciationAdapter` gọi Azure STS `issueToken` (cache server ≤ 9 phút) + Azure Speech REST API v1 (`Pronunciation-Assessment` base64 JSON, `PhonemeAlphabet: "IPA"`, `EnableProsodyAssessment: true`, `EnableMiscue: true`, `Granularity: "Phoneme"`, `GradingSystem: "HundredMark"`, `Dimension: "Comprehensive"`), timeout 8 000 ms, parse & chuẩn hóa kết quả.
  - `fake.ts`: `FakePronunciationAdapter` (chỉ chạy khi `NOIDI_SPEECH_FAKE=1`), chấm ổn định theo từ/âm vị IPA cho kiểm thử offline.
  - `quota.ts`: `getUserSpeechQuota(userId, timezone)` và `checkAndRecordSpeechUsage(...)` đếm giây theo ngày tại server (theo timezone `profile`, mặc định `Asia/Ho_Chi_Minh`).
  - `client.ts`: `createClientScoringAdapter()` triển khai `PronunciationAdapter` phía trình duyệt (tự gọi `/api/speech-token`, cache token trước khi hết hạn, gọi `/api/speech-assess` với timeout 8 s).
- **API routes:**
  - `POST /api/speech-token`: kiểm Origin + phiên `getCurrentUser()`, đọc cài đặt `speech_provider` & `speech_daily_limit_seconds` từ DB, kiểm quota hôm nay; nếu đã vượt giới hạn → trả `429` kèm `{ code: 'quota_exceeded', usedSeconds, dailyLimitSeconds, remainingSeconds: 0 }`; nếu còn → trả `200` `{ token, expiresAt, ttlSeconds, provider, usedSeconds, dailyLimitSeconds, remainingSeconds }` (`Cache-Control: no-store`).
  - `POST /api/speech-assess`: kiểm Origin + phiên + Bearer speech token (khớp `userId`, chưa hết hạn ≤ 10 phút), nhận `multipart/form-data` (`audio` WAV, `referenceText`, `locale`), parse WAV ở server lấy `audioSeconds` thật, kiểm nguyên tử `usedSeconds + audioSeconds > dailyLimitSeconds` (nếu vượt → `429 quota_exceeded`), gọi adapter server với timeout 8 s, ghi `speech_usage_log` qua `system()` (cả thành công lẫn lỗi/timeout), trả `AssessmentResult` chuẩn hóa (không trả raw key/token).
  - `POST /api/dev/spike-recording`: chỉ mở khi `isDevToolsEnabled(appEnv) && appEnv === "local" && NODE_ENV !== "production"`, kiểm Origin + phiên, lưu WAV hợp lệ vào `spikes/pronunciation/recordings/raw/sNN-correct|error.wav`.
- **Admin UI:**
  - `/admin/settings/ai`: thêm khối **Chấm phát âm** (hiển thị nhà cung cấp đang dùng theo ADR 0002, danh sách nhà cung cấp khả dụng có khóa ở server — không lộ khóa, input giới hạn giây/người/ngày, nút Lưu cài đặt) + lịch sử thay đổi trong `ai_setting_event`.
  - `/admin/dashboard`: thêm mục/3 ô thống kê **Chấm phát âm**: **Giây đã chấm hôm nay**, **Số người chạm giới hạn**, **Độ trễ p95 (7 ngày)**.
- **Trang dev `/dev/scoring`:**
  - Ghi âm WAV 16 kHz mono trên trình duyệt (`AudioWorklet` + fallback `ScriptProcessorNode` khi cần, bật `echoCancellation` & `noiseSuppression`), nghe lại bản ghi vừa thu.
  - Chế độ **Thử chấm một câu**: nhập/chọn câu, bấm Ghi → Dừng → Chấm điểm; hiển thị điểm tổng + 4 điểm thành phần, từng từ với màu/nhãn lỗi (Đúng/Sai/Thiếu/Thừa), thời điểm ms và từng âm vị IPA kèm điểm; hiển thị thanh hạn mức hôm nay; khi lỗi mạng/quá 8 s hiện thông báo thân thiện + nút **Chấm lại** dùng lại đúng bản ghi vừa thu; khi vượt giới hạn ngày hiện thông báo tạm dừng chấm, vẫn cho nghe lại và ghi âm mới.
  - Chế độ **40 bản kiểm chứng (Spike)**: nạp 20 câu từ `spikes/pronunciation/data/sentences.json`, hiện từ lỗi dự định (`note`), ghi từng bản `correct` / `error`, đếm tiến độ `X/40`, lưu thẳng vào `spikes/pronunciation/recordings/raw/` (local) hoặc tải xuống `.wav`.
- **Cấu hình & tài liệu:** cập nhật `.env.example` (`NOIDI_SPEECH_FAKE=0`), cập nhật `docs/context/architecture.md`.

**Ngoài phạm vi:**

- Giao diện shadowing cho người học trong bài học (E05-US02, E05-US03) và thẻ hiển thị lỗi theo từ/âm cho người học + ngưỡng màu CEFR (E06-US02).
- Mẹo sửa lỗi tiếng Việt (E06-US03) và báo chấm sai (E06-US04).
- Tự động chạy bước ghi giọng thật của con người và nhờ người tiếng Anh tốt duyệt `labels.json` (bước này người dùng tự thực hiện bằng trang `/dev/scoring` sau khi PR xong, trước khi chuyển trạng thái ADR 0002).
- Lưu file audio của người học lên kho `recordings` khi chấm thử ở `/dev/scoring` (việc lưu `speech_attempt` + audio bài học gắn vào luồng E05-US02 / E05-US05).

**Anti-goal:** Để lộ `AZURE_SPEECH_KEY` xuống trình duyệt/log/HTML, hoặc cho phép người dùng tự vượt giới hạn số giây chấm mỗi ngày bằng cách gửi thời lượng giả / gọi thẳng `/api/speech-assess` nhiều lần song song, hoặc để trang `/dev/scoring` / `/api/dev/spike-recording` mở được trên môi trường production.

## 5. Giải pháp

Tách rõ hai lớp: (1) **Adapter chấm phát âm thuần giao diện** (`PronunciationAdapter`) đặt trong `src/lib/scoring/` để cả phía server (`AzurePronunciationAdapter`, `FakePronunciationAdapter`) lẫn phía trình duyệt (`createClientScoringAdapter`) đều dùng chung một chữ ký `assess(audio, referenceText, locale)` và một kiểu `AssessmentResult` chuẩn hóa có âm vị IPA; (2) **Lớp kiểm soát token và hạn mức ở server** gồm `/api/speech-token` và `/api/speech-assess`.

Khi người dùng bấm chấm, trình duyệt xin token ngắn hạn (tối đa 10 phút) từ `/api/speech-token`, sau đó gửi bản ghi WAV 16 kHz mono kèm `referenceText`, `locale` và Bearer token tới `/api/speech-assess`. Server xác thực phiên, Origin, chữ ký và hạn token, tự đọc header WAV để tính chính xác `audioSeconds`, dùng khóa theo người dùng (in-flight lock) + truy vấn tổng `speech_usage_log` trong ngày (theo múi giờ `profile`) để kiểm tra `usedSeconds + audioSeconds <= dailyLimitSeconds` trước khi gọi Azure Speech REST API v1 với timeout 8 giây. Mọi lượt chấm (thành công hoặc lỗi) được ghi ẩn danh số liệu vào `speech_usage_log` (không lưu nội dung giọng nói) để phục vụ 3 ô thống kê trên `/admin/dashboard`.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Cài `microsoft-cognitiveservices-speech-sdk` chạy trực tiếp trên trình duyệt với Azure STS token | Gói SDK nặng (~1,5 MB JS), và quan trọng hơn là **không chặn được việc client tự vượt giới hạn giây/ngày**: một token Azure sống 10 phút cho phép client gọi trực tiếp Azure hàng trăm lần không qua server. |
| Tin tưởng trường `durationSeconds` do trình duyệt gửi lên để trừ hạn mức | Client có thể sửa payload gửi `durationSeconds: 0` để vượt giới hạn; bắt buộc tính thời lượng trực tiếp từ byte WAV trên server. |
| Dùng `speech_attempt` để đếm giây chấm mỗi ngày và tính p95 | `speech_attempt` thuộc E05 (gắn `lesson_id` bắt buộc, không lưu `latency_ms` hay `audio_seconds`, và trang dev không có `lesson_id`); tách `speech_usage_log` riêng sạch sẽ, chính xác và có RLS không cho client tự xóa/sửa. |

## 6. Thiết kế mức khái niệm

- **Dữ liệu (`db/migrations/<ts>_speech_scoring.sql`):**
  - `public.ai_setting`: thêm `speech_provider text not null default 'azure' check (speech_provider in ('azure', 'fake'))`, `speech_daily_limit_seconds int not null default 300 check (speech_daily_limit_seconds between 0 and 3600)`.
  - `public.ai_setting_event`: nới `kind check (kind in ('summary_model', 'content_default', 'speech_settings'))`.
  - `public.speech_usage_log`: `id uuid primary key default gen_random_uuid()`, `user_id uuid not null references auth.users(id) on delete cascade`, `usage_date date not null`, `provider text not null check (provider in ('azure', 'fake'))`, `audio_seconds numeric(6,2) not null check (audio_seconds >= 0)`, `latency_ms int check (latency_ms is null or latency_ms >= 0)`, `status text not null check (status in ('ok', 'timeout', 'upstream_error', 'unavailable', 'invalid_audio'))`, `created_at timestamptz not null default now()`. Index `(user_id, usage_date)` và `(created_at desc)`. RLS bật: `noidi_app` chỉ được `select` dòng của chính mình (`user_id = auth.uid()`) hoặc `is_admin()`; không grant `insert`/`update`/`delete` cho `noidi_app`.
  - Hàm `public.admin_speech_stats(p_tz text default 'Asia/Ho_Chi_Minh')` (security definer, kiểm `is_admin()`, trả 1 dòng: `seconds_today numeric`, `users_hit_limit_today int`, `p95_latency_ms_7d int`, `total_assessments_7d int`).
- **API / server:**
  - `POST /api/speech-token`: kiểm Origin + phiên; đọc cài đặt chấm phát âm + quota hôm nay; trả `429` nếu đã chạm/vượt giới hạn, `503` nếu provider chưa có khóa; ngược lại cấp HMAC token TTL ≤ 600 s + thông tin hạn mức.
  - `POST /api/speech-assess`: kiểm Origin + phiên + Bearer speech token; nhận `multipart/form-data` (`audio`, `referenceText`, `locale`); kiểm WAV 16 kHz mono hợp lệ (≤ 2 MB, ≤ 30 s); khóa in-flight theo `user.id` để tránh race vượt quota; kiểm `usedSeconds + audioSeconds <= dailyLimitSeconds` (vượt → `429`); gọi `PronunciationAdapter.assess()` với timeout 8 s; ghi `speech_usage_log` qua `system()`; trả `AssessmentResult` kèm `quota`.
  - `POST /api/dev/spike-recording`: cổng `isDevToolsEnabled(appEnv) && appEnv === "local" && NODE_ENV !== "production"` + Origin + phiên; validate tên file `s01`–`s20` + `correct|error`, validate WAV 16 kHz mono, ghi vào `spikes/pronunciation/recordings/raw/`.
  - Server Action `saveSpeechSettingsAction` trong `src/app/admin/settings/ai/actions.ts`: kiểm `requireAdmin`, validate `speechProvider` có sẵn ở server và `speechDailyLimitSeconds` là số nguyên `0..3600`, cập nhật `ai_setting` và ghi `ai_setting_event` (`kind = 'speech_settings'`).
- **UI:**
  - `/admin/settings/ai`: thêm khối **Chấm phát âm** ngay dưới khối Chấm tóm tắt (dùng chung hệ thẻ `rounded-3xl border border-ink/10 bg-white p-6`, nút `Button`, thông báo `StateNotice`), gồm: nhà cung cấp đang dùng (chỉ hiện nhà cung cấp có khóa ở server; mặc định Azure theo ADR 0002), ô nhập giới hạn giây/người/ngày (mặc định 300 s, cho thử 30 s), nút **Lưu cài đặt chấm phát âm**.
  - `/admin/dashboard`: thêm mục **Chấm phát âm** gồm 3 thẻ số (cùng kiểu lưới `grid gap-4 sm:grid-cols-3` và thẻ `rounded-2xl bg-mist p-5`): **Giây đã chấm hôm nay**, **Số người chạm giới hạn hôm nay**, **Độ trễ p95 (7 ngày)**.
  - `/dev/scoring`: giao diện gọn theo design system NóiĐi (dùng token `ink`, `azure`, `mist`, `good`, `warn`, `bad`, icon `lucide-react`, không chỉ dùng màu): thanh hạn mức hôm nay, 2 tab (**Thử chấm câu** & **40 bản kiểm chứng**), bộ ghi âm WAV 16 kHz mono có nút Ghi/Dừng/Nghe lại/Chấm điểm/Chấm lại, bảng điểm tổng & 4 điểm thành phần, danh sách từ có badge lỗi + thời điểm + danh sách âm vị IPA có điểm.
- **Dịch vụ ngoài, biến môi trường:**
  - Dùng lại `AZURE_SPEECH_KEY` và `AZURE_SPEECH_REGION` (đã có trong `.env.example`, chỉ dùng ở server).
  - Dùng lại `AUTH_SECRET` (ký speech token).
  - Thêm `NOIDI_SPEECH_FAKE=0` vào `.env.example` (chỉ đúng `1` mới bật nhà cung cấp giả `fake`, chỉ server đọc).

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Interface `assess(audio, referenceText, locale)` trả về điểm tổng, chính xác, trôi chảy, đầy đủ, ngữ điệu (nếu có), danh sách từ (điểm, loại lỗi sai/thiếu/thừa, thời điểm) và âm vị với điểm | `PronunciationAdapter` trong `src/lib/scoring/types.ts`, triển khai `AzurePronunciationAdapter`, `FakePronunciationAdapter`, `createClientScoringAdapter()` | Unit test `azure.test.ts`, `fake.test.ts`, `client.test.ts` (mock Azure JSON có đủ Mispronunciation/Omission/Insertion, prosody, offset/duration → `startMs`/`endMs`) |
| Ký hiệu âm vị của nhà cung cấp được chuyển về IPA | Azure yêu cầu `PhonemeAlphabet: "IPA"` + hàm `normalizePhonemeToIpa()` ánh xạ SAPI/ARPAbet → IPA trong `src/lib/scoring/phonemes.ts` | Unit test `phonemes.test.ts` & `azure.test.ts` |
| Token sống tối đa 10 phút; khóa API không bao giờ xuống trình duyệt | `signSpeechToken()` ép `ttlSeconds <= 600` (10 phút); `/api/speech-token` trả HMAC token không chứa `AZURE_SPEECH_KEY`; khóa chỉ đọc ở server | Unit test `token.test.ts`, `speech-token/route.test.ts` (kiểm TTL bị chặn ≤ 600 s, response không chứa giá trị `AZURE_SPEECH_KEY`) |
| Mất mạng hoặc quá 8 giây: báo lỗi thân thiện, nút "Chấm lại" dùng lại bản ghi vừa thu | `AbortSignal.timeout(8000)` ở cả client adapter và Azure adapter; UI `/dev/scoring` giữ `recordedWav` trong state và hiện nút **Chấm lại** gọi lại `assess()` trên đúng blob đó | Unit test `azure.test.ts` (timeout 8 s), `client.test.ts` (network error/timeout) + Playwright UI test trên `/dev/scoring` |
| Đếm số giây audio đã chấm mỗi người mỗi ngày; vượt giới hạn admin thì tạm dừng chấm, vẫn nghe và ghi được; đếm và chặn ở server, client không tự vượt được | `speech_usage_log` + `parseWavInfo()` tính thời lượng từ byte WAV ở server + in-flight lock + kiểm `usedSeconds + audioSeconds > dailyLimitSeconds` ở cả `/api/speech-token` và `/api/speech-assess` | Unit test `wav.test.ts`, `speech-assess/route.test.ts` (vượt giới hạn → 429, không gọi adapter) + pgTAP `16_speech_scoring.test.sql` (user không sửa/xóa được `speech_usage_log`) + Playwright UI test (đặt 30 s, ghi vượt → báo tạm dừng chấm, vẫn nghe/ghi được) |
| Admin `/admin/settings/ai` phần Chấm phát âm + Dashboard admin hiện giây đã chấm hôm nay, số người chạm giới hạn, độ trễ p95 7 ngày | Mở rộng `ai_setting`, `saveSpeechSettingsAction`, UI khối Chấm phát âm, hàm SQL `admin_speech_stats()` và 3 thẻ trên `/admin/dashboard` | Unit test `actions.test.ts`, `ai-settings.test.ts`, pgTAP `16_speech_scoring.test.sql`, Playwright UI test 375/768/1280 px |
| Trang dev ghi được 40 bản `sNN-correct|error.wav` vào `spikes/pronunciation/recordings/raw/` (còn bước ghi giọng thật + người tiếng Anh tốt kiểm `labels.json` + chạy `spike` CLI để chốt ADR 0002 là bước kiểm tay sau PR) | Tab **40 bản kiểm chứng** trên `/dev/scoring` đọc `spikes/pronunciation/data/sentences.json` + route `POST /api/dev/spike-recording` lưu đúng chuẩn WAV 16 kHz mono | Unit test `spike-recording/route.test.ts` (validate tên file, WAV, chặn path traversal, chặn production) + kiểm tay 40 bản thật bởi người vận hành |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Người dùng thường tự gọi thẳng `POST /api/speech-assess` nhiều request song song hoặc dùng lại speech token cũ / tự chèn xóa `speech_usage_log` để vượt giới hạn giây/ngày | In-flight coordinator khóa 1 lượt/người, server tự tính `audioSeconds` từ byte WAV và từ chối `429` khi vượt; RLS chặn hoàn toàn `insert`/`update`/`delete` từ `noidi_app` trên `speech_usage_log` | Unit test `speech-assess/route.test.ts` (race/over-limit → 429) + pgTAP `16_speech_scoring.test.sql` |
| Người dùng thường gọi thẳng Server Action `saveSpeechSettingsAction` hoặc `admin_speech_stats()` | `requireAdmin` và `is_admin()` trong SQL từ chối ngay (redirect/exception); không thay đổi được `ai_setting` | Unit test `actions.test.ts` + pgTAP `16_speech_scoring.test.sql` |
| Thiếu biến môi trường ở production (`NEXT_PUBLIC_APP_ENV` trống hoặc `production`) khi truy cập `/dev/scoring` hoặc `POST /api/dev/spike-recording` | Cổng đóng mặc định (fail-closed): `/dev/scoring` trả `404`, `/api/dev/spike-recording` trả `404` | Unit test `spike-recording/route.test.ts` với `NODE_ENV=production` và `NEXT_PUBLIC_APP_ENV` trống |
| Lỗi từ Azure Speech (401/500/network) có thể chứa chuỗi khóa hoặc header nhạy cảm trong thông báo lỗi / log | Adapter chỉ gửi audio WAV + referenceText + locale (không gửi cookie, URL, user_id hay PII của người học tới Azure); thông báo lỗi được lọc sạch, không bao giờ trả `AZURE_SPEECH_KEY` hoặc raw auth token về client | Unit test `azure.test.ts` (kiểm header gửi đi chỉ có `Authorization`/`Pronunciation-Assessment`/`Content-Type`, kiểm lỗi không lộ key) |
| Audio WAV gửi lên bị làm giả header (khai báo thời lượng 0 s nhưng chứa 1 MB PCM, hoặc gửi file không phải WAV / > 2 MB) | `parseWavInfo()` kiểm chữ ký `RIFF`/`WAVE`, format PCM 16-bit, sampleRate 16000, channels 1, tính thời lượng từ kích thước thực của data chunk (`dataBytes / byteRate`), từ chối file sai định dạng hoặc vượt 30 s / 2 MB với `400`/`413` | Unit test `wav.test.ts` với buffer hỏng, giả header, vượt giới hạn |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Độ trễ gọi Azure REST API qua server proxy trên Vercel có thể cộng thêm 1 hop mạng (~100–250 ms) | WAV 16 kHz mono 5 s chỉ ~160 KB; cache Azure STS token trên server (≤ 9 phút) tránh 1 vòng gọi STS mỗi lần chấm; ghi `latency_ms` thực tế vào `speech_usage_log` để theo dõi p95 7 ngày ngay trên dashboard (ngưỡng mục tiêu p95 ≤ 3 s). |
| Một số trình duyệt (hoặc môi trường Playwright headless) không hỗ trợ `AudioWorklet` đầy đủ | Bộ ghi âm trình duyệt dùng `AudioWorklet` làm mặc định và có đường dự phòng `ScriptProcessorNode` (thu PCM rồi resample tuyến tính về 16 kHz mono 16-bit WAV) để luôn chạy ổn định. |
| Bước kiểm chứng 40 bản giọng thật phụ thuộc vào người vận hành & người tiếng Anh tốt kiểm `labels.json` | Tách rõ phần kỹ thuật (trang dev ghi 40 bản đúng tên & định dạng WAV chuẩn) hoàn thành trong PR này; ADR 0002 giữ trạng thái "tạm chấp nhận" cho tới khi người vận hành chạy xong `spike report` đạt ≥ 80% và p95 ≤ 3 s. |

## 10. Chia bước lớn

1. **Migration DB + pgTAP + types:** mở rộng `ai_setting`, `ai_setting_event`, thêm `speech_usage_log`, hàm `admin_speech_stats()`, test pgTAP `16_speech_scoring.test.sql`, sinh lại `src/lib/db/types.ts`.
2. **Thư viện lõi `src/lib/scoring/`:** `types.ts`, `wav.ts`, `phonemes.ts`, `token.ts`, `azure.ts`, `fake.ts`, `quota.ts`, `index.ts`, `client.ts` kèm unit test đầy đủ.
3. **API routes:** `POST /api/speech-token`, `POST /api/speech-assess`, `POST /api/dev/spike-recording` kèm unit test.
4. **Admin cài đặt & dashboard:** mở rộng `src/features/admin/ai-settings.ts`, `src/app/admin/settings/ai/actions.ts`, `ai-settings-client.tsx` (khối Chấm phát âm), `src/features/admin/data.ts`, `src/app/admin/dashboard/page.tsx` (3 thẻ Chấm phát âm), `src/content/admin.ts` kèm unit test.
5. **Trang dev `/dev/scoring`:** bộ ghi WAV 16 kHz mono (`src/features/scoring/recorder.ts`), UI thử chấm từng câu (điểm, từ, IPA, hạn mức, nút Chấm lại) và tab 40 bản kiểm chứng (đọc `spikes/pronunciation/data/sentences.json`, lưu/tải WAV).
6. **Xác minh & kiểm tra UI:** `npm run check`, `npm run db:check`, kiểm tra UI Playwright (375 / 768 / 1280 px) cho `/admin/settings/ai`, `/admin/dashboard`, `/dev/scoring` với `NOIDI_SPEECH_FAKE=1`, cập nhật `.env.example` và `docs/context/architecture.md`.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có hay chưa
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
