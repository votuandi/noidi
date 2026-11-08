---
id: E01-US03
status: approved
updated: 2026-11-08
---

# Plan · E01-US03 · Chú thích ngôn ngữ và từ vựng (tab Chú thích)

## 1. Hiểu story

Người sản xuất nội dung có bài đã duyệt audio muốn bấm một nút để pipeline tự gắn cho từng từ IPA (CMUdict, từ ngoài từ điển nhờ LLM đoán), trọng âm, cờ nối âm và dạng yếu, dịch từng câu sang tiếng Việt và lập 6–10 mục từ vựng có IPA, nghĩa theo ngữ cảnh, câu chứa từ và khoảng thời gian trong audio. Họ chỉ duyệt và sửa trên tab **Chú thích**, nghe thử bằng phụ đề song ngữ của người học, rồi bấm Duyệt để mở cổng cho bước Bài test (E01-US04). Sau story: `lesson annotate` (CLI) và tab web cho ra `content/lessons/<slug>/annotations.json` đã duyệt — đủ trường `vi`, `ipa`, `weak`, `linkNext`, `vocab` mà `lesson.schema.json` cần.

## 2. Hiện trạng code liên quan

| Đường dẫn | Hiện có gì | Liên quan thế nào |
| --- | --- | --- |
| `pipeline/src/noidi_pipeline/lesson/cli.py` | Lệnh `script`, `audio`, `approve`, `audio-approve`, `transcript-save`… | Thêm `annotate`, `annotate-save`, `annotate-approve` |
| `lesson/audio.py` | `read_transcript`, `audio_state`, `audio_gate_or_exit` (thoát mã 3) | `annotate` gọi `audio_gate_or_exit` đầu tiên |
| `lesson/approval.py` | `content_hash`, `approval_state`, `approve` (bỏ `status`/`approval` khi băm) | Dùng lại cho duyệt chú thích |
| `lesson/runs.py` | `pipeline_run(kind=script\|audio)`, heartbeat, `runs.jsonl`, `entry_from_lock` | Thêm `kind="annotate"` |
| `lesson/generator.py`, `providers.py` | Adapter Claude/OpenAI/Gemini, `complete(system, user)` gắn cứng schema kịch bản | Tách schema đầu ra thành tham số để dùng cho chú thích |
| `lesson/data/script.schema.json` | `vocab: [{term, lineId}]` 6–10 mục | Nguồn danh sách từ vựng |
| `content/lessons/<slug>/audio/transcript.json` | `lines[{id, speaker, text, startMs, endMs, words[{t,s,e}]}]` | Đầu vào chú thích; id câu = id dòng kịch bản = `segmentId` |
| `packages/lesson-schema/lesson.schema.json` | `Word{t,s,e,ipa,weak?,linkNext?}`, `Segment.vi`, `VocabItem{term,ipa,vi,segmentId,startMs,endMs}` | Đích dữ liệu; **không đổi schema** |
| `src/features/admin/pipeline/{run,runs,types}.ts` | `runPipeline`, `startPipelineRun` (spawn tách rời + khóa), `readRunState(kind)` | Thêm `startAnnotateRun`, kiểu `AnnotateLock/RunEntry` |
| `src/app/admin/lessons/actions.ts` | `gate()` (cờ `NOIDI_ADMIN_PIPELINE` + slug), `requireAdmin` | Thêm `startAnnotate`, `saveAnnotations`, `approveAnnotations` |
| `src/app/admin/lessons/[slug]/audio/page.tsx` + `components/*` | Mẫu tab: StateNotice, RunPanel, RunPoller, RunHistory, ApprovePanel | Tab Chú thích dựng theo đúng mẫu |
| `components/lesson-steps.tsx` | `captions` đang là "Sắp có" | Mở tab `/admin/lessons/[slug]/captions` |
| `src/features/admin/preview.ts`, `data.ts` (`getPreviewLesson`) | Preview local dựng segment với `vi: null`, cờ false, `annotated: false` | Trộn chú thích khi hợp lệ |
| `src/features/player/` | `PlayerWord{stress,weak,linkNext}`, `Captions` hiện đậm/mờ/‿ và dòng `vi` ở chế độ `bi`; `usePlayer` phát một khoảng | Xem song ngữ, nút nghe từ vựng |
| `tests/e2e/e01-us02-audio.spec.ts` | E2E tab Audio với `NOIDI_TTS_FAKE=1` | Mẫu cho e2e tab Chú thích |

## 3. Câu hỏi và quyết định

| # | Câu hỏi | Trả lời / quyết định | Ai quyết |
| --- | --- | --- | --- |
| 1 | IPA cho từ ngoài CMUdict | Thêm gói `cmudict` (dữ liệu). Từ ngoài từ điển: thử tách từ ghép theo `-` và hậu tố `'s`/`'re`…; còn lại nhờ **chính lượt LLM** đoán IPA và luôn đưa vào **Cần sửa tay** | Bạn |
| 2 | Gọi LLM thế nào | Một lượt gọi/lần chạy, chọn nhà cung cấp/model/effort như tab Kịch bản, dùng lại adapter với schema đầu ra mới | Bạn |
| 3 | Có cổng duyệt chú thích | Có: `annotate-approve` + nút Duyệt; sửa sau duyệt → "đã sửa sau duyệt"; thêm `annotate_gate_or_exit` cho bước sau | Bạn |
| 4 | Xem song ngữ ở đâu | Trên tab (player nhúng, nút **Xem song ngữ** bật chế độ Song ngữ và cuộn tới player) + trang `/preview` nguồn local đọc chú thích | Bạn |
| 5 | Nguồn từ vựng | `vocab` của kịch bản đã duyệt; pipeline tính IPA + thời gian, LLM viết nghĩa; admin thêm/bớt/sửa | Bạn |
| 6 | Sửa từng từ | Bảng câu: bản dịch sửa tại chỗ; nút **Sửa từ** mở lưới từng từ (ô IPA + công tắc Dạng yếu / Nối âm) | Bạn |
| 7 | Giọng IPA | IPA Mỹ (CMUdict) cho mọi bài; tab ghi "IPA theo giọng Mỹ" | Bạn |
| 8 | Lưu ở đâu | File mới `content/lessons/<slug>/annotations.json` (commit), ghi nguyên tử, kèm `transcriptSha256` (băm `lines` của transcript: id, text, words t/s/e) | Suy ra từ mẫu `transcript.json` |
| 9 | Transcript đổi sau khi chú thích | Trạng thái **cũ** (stale): không duyệt được, phải chạy lại; chỗ sửa tay vẫn giữ nếu cùng id câu + vị trí từ + chữ `t` | Suy ra (mẫu `scriptSha256`) |
| 10 | Giữ chỗ sửa tay khi chạy lại | Mỗi trường sửa qua `annotate-save` được đánh dấu tay (`viManual`, `manual: ["ipa","weak","linkNext"]`, vocab `manual: true`). Chạy lại giữ nguyên; cờ `--overwrite-manual` ghi đè. Web: ô chọn "Ghi đè cả N chỗ đã sửa tay" + hộp xác nhận | Suy ra từ AC |
| 11 | Trọng âm | CMUdict 1 → `ˈ`, 2 → `ˌ`, đặt trước âm tiết theo luật onset tối đa; từ một âm tiết là từ nội dung cũng có `ˈ` (player tô đậm); từ đọc yếu không có dấu | Suy ra (player dùng `ipa.includes("ˈ")`) |
| 12 | Dạng yếu | Bảng `data/weak_forms.yaml` (to, for, and, can, of, a, an, the, at, from, was, were, are, have, has, had, do, does, some, but, than, them, as, or, your…) kèm IPA dạng yếu; đánh `weak` + dùng IPA yếu, **trừ** khi là từ cuối câu hoặc đứng ngay trước dấu câu | Suy ra (02-content-plan) |
| 13 | Nối âm | `linkNext` khi âm cuối (âm vị cuối) của từ là phụ âm, âm đầu từ kế là nguyên âm, cùng câu, giữa hai từ trong `text` không có dấu câu. Tính lại từ IPA nên áp cả cho IPA sửa tay khi chạy lại | Suy ra |
| 14 | Kiểm tra trước khi duyệt | Chặn duyệt khi: từ thiếu IPA, IPA do LLM đoán chưa xác nhận, câu thiếu `vi`, vocab ngoài 6–10, vocab không tìm thấy trong câu hoặc thiếu thời gian, trạng thái cũ | Suy ra |
| 15 | E2E không gọi LLM thật | Nhà cung cấp LLM giả `fake` chỉ bật khi `NOIDI_LLM_FAKE=1` (giống `NOIDI_TTS_FAKE`), trả kết quả cố định | Suy ra (mẫu E01-US02) |
| 16 | Ai được xác nhận IPA LLM đoán | Admin nhập/giữ IPA trong Cần sửa tay rồi Lưu → trở thành `manual`, hết cần sửa | Suy ra |

## 4. Phạm vi

**Trong phạm vi:**

- Pipeline: mô-đun chú thích thuần (CMUdict → IPA + trọng âm, tách từ ghép, dạng yếu, nối âm, tìm từ vựng trong câu, trộn chỗ sửa tay), prompt + schema LLM dịch/nghĩa/IPA đoán, lệnh `annotate`, `annotate-save`, `annotate-approve`, `annotate_gate_or_exit`, `kind="annotate"` cho khóa và lịch sử, nhà cung cấp LLM giả.
- Web: tab `/admin/lessons/[slug]/captions` (khóa khi audio chưa duyệt, chạy nền + polling, lịch sử, Cần sửa tay, bảng câu + Sửa từ, từ vựng có nút nghe, Xem song ngữ, Duyệt), mở bước trong `lesson-steps`, preview local đọc chú thích.
- Test: pytest, Vitest, e2e Playwright (`e01-us03-annotate.spec.ts`), cập nhật `architecture.md`, `.env.example` (`NOIDI_LLM_FAKE`).

**Ngoài phạm vi:**

- Đóng gói `lesson.json`, đưa vào DB/kho (E01-US04 trở đi); bước Từ vựng phía người học (E03-US01).
- IPA theo giọng Anh/Ấn/Singapore; trọng âm câu/ngữ điệu; nối âm loại khác (phụ âm–phụ âm, chèn /j/ /w/ /r/).
- Sửa chú thích bản trong DB (`?source=db`); chạy chú thích trên bản deploy.
- Gói g2p nơ-ron (`g2p_en`, nltk).

**Anti-goal:** người sản xuất vẫn phải gõ tay phần lớn IPA/bản dịch, hoặc mất chỗ đã sửa tay khi chạy lại — dù lệnh chạy đúng.

## 5. Giải pháp

Pipeline làm phần tất định bằng code thuần, LLM chỉ làm phần cần ngôn ngữ. `annotate` qua `audio_gate_or_exit`, mở `pipeline_run(kind="annotate")`, đọc transcript + `vocab` của kịch bản, tra CMUdict từng từ (chuẩn hóa chữ thường, bỏ dấu câu, `’`→`'`, thử tách từ ghép), đổi ARPAbet sang IPA (bảng `data/arpabet_ipa.yaml`) kèm dấu trọng âm, áp dạng yếu và nối âm, định vị từng mục từ vựng trong câu `lineId` để lấy `startMs/endMs` và IPA. Sau đó một lượt LLM nhận các câu, từ vựng (kèm câu chứa) và danh sách từ chưa có IPA, trả `translations[{id, vi}]`, `vocab[{term, vi}]`, `ipa[{word, ipa}]` theo JSON Schema; kết quả được kiểm khớp id/term trước khi trộn. Bản cũ (nếu có) được trộn: trường đánh dấu tay giữ nguyên trừ khi `--overwrite-manual`. Ghi `annotations.json` nguyên tử, trạng thái về nháp. LLM lỗi → không ghi gì, lượt chạy `failed` có `retryable`.

`annotate-save` nhận JSON sửa từ web (bản dịch, IPA/cờ từng từ, danh sách vocab), kiểm hợp lệ, đánh dấu tay, tính lại thời gian vocab, ghi file. `annotate-approve` chạy kiểm tra (quyết định 14) rồi `approve()` như audio. Web chỉ gọi CLI qua `runPipeline`/`startPipelineRun`, không tự ghi JSON nội dung.

Phương án đã cân nhắc và loại:

| Phương án | Lý do loại |
| --- | --- |
| Ghi chú thích thẳng vào `transcript.json` | Trộn hai bước duyệt, sửa chú thích làm hỏng duyệt audio; khó biết transcript đổi |
| `g2p_en` cho từ ngoài từ điển | Kéo nltk/numpy, tải corpus qua mạng lần đầu; bạn chọn LLM đoán + sửa tay |
| LLM sinh cả IPA cho mọi từ | Không tất định, khó kiểm, trái AC "từ CMUdict" |
| LLM tự chọn lại từ vựng | Bạn chọn dùng `vocab` của kịch bản đã duyệt |

## 6. Thiết kế mức khái niệm

- **Dữ liệu:** `annotations.json` = `{ transcriptSha256, generator{provider, model, effort, createdAt, inputTokens, outputTokens}, segments[{id, vi, viManual, words[{t, ipa, ipaSource: cmudict|compound|llm|manual|missing, weak, linkNext, manual[]}]}], vocab[{term, ipa, vi, segmentId, startMs, endMs, manual}], status, approval }`. Từ cần sửa tay = `ipaSource ∈ {llm, missing}`. Không có bảng DB, không đổi `lesson.schema.json`. Dữ liệu mới trong `pipeline/.../data/`: `arpabet_ipa.yaml`, `weak_forms.yaml`, `annotate.schema.json` (đầu ra LLM), prompt `prompts/annotate.md`. Phụ thuộc mới: `cmudict` (pipeline).
- **CLI:** `lesson annotate <slug> [--provider --model --effort --overwrite-manual --run-id]` (thoát 3 khi audio chưa duyệt; in số câu, số từ cần sửa tay, token); `lesson annotate-save <slug> --input - --json`; `lesson annotate-approve <slug> --by <email> --json`; `annotate_gate_or_exit(folder)` trả annotations đã duyệt.
- **API / server:** server actions `startAnnotate` (kiểm provider/model/effort như `startScript`, kiểm audio đã duyệt trước khi tạo khóa), `saveAnnotations`, `approveAnnotations` — đều `requireAdmin` + `gate()`; DAL `getCaptionsTab(slug)` đọc annotations + transcript + trạng thái + `readRunState(kind="annotate")`; `getPreviewLesson` local trộn chú thích khi trạng thái là draft/approved/modified (không trộn khi stale/invalid).
- **UI:** tab **Chú thích** — trạng thái: khóa (audio chưa duyệt → nút mở tab Audio), chỉ đọc (cờ tắt), đang chạy (thẻ chạy + polling), lượt khác đang chạy, lỗi đọc file, chưa có chú thích, cũ so với audio, nháp, đã duyệt, đã sửa sau duyệt. Khối: bảng chạy (Tạo chú thích / Tạo lại + ghi đè tay có xác nhận), **Cần sửa tay** (từ, câu chứa, ô IPA, nhãn "LLM đoán"/"Thiếu"), **Câu** (tiếng Anh có dấu đậm/mờ/‿, dòng IPA, ô bản dịch, nút Sửa từ), **Từ vựng** (6–10 dòng: từ/cụm, IPA, nghĩa, chọn câu, nút nghe đoạn, xóa; nút Thêm; bộ đếm), **Xem song ngữ** (player `captionScope="preview"`, `annotated: true`), Duyệt, Lịch sử. Một nút **Lưu** cho mọi sửa đổi. Chi tiết px/màu ở cooking.
- **Dịch vụ ngoài, biến môi trường:** LLM qua khóa sẵn có (`ANTHROPIC_API_KEY`/`OPENAI_API_KEY`/`GEMINI_API_KEY` — bạn đã có ít nhất một khóa từ E01-US09). Mới: `NOIDI_LLM_FAKE` (chỉ đúng `1` mới hiện/cho dùng `fake`, mặc định tắt). Dữ liệu gửi LLM: câu kịch bản, từ vựng — không có dữ liệu người dùng.

## 7. AC → cách đáp ứng → cách kiểm thử

| AC | Cách đáp ứng | Kiểm thử |
| --- | --- | --- |
| Mỗi từ có IPA (CMUdict, thêm g2p cho từ ngoài từ điển) và trọng âm chính | Tra CMUdict + tách từ ghép; còn lại LLM đoán; ARPAbet→IPA có `ˈ`/`ˌ` | pytest: `yesterday`→`ˈjestərˌdeɪ` (theo bảng), `sign-up` tách, từ lạ → `llm`; mọi từ có `ipa` hoặc nằm trong Cần sửa tay |
| Nối âm phụ âm cuối + nguyên âm đầu; dạng yếu từ chức năng | Luật quyết định 12–13 | pytest: "take it" nối, "take, it" không nối, "to" giữa câu yếu, "for?" cuối câu không yếu |
| Mỗi câu có bản dịch tiếng Việt | LLM `translations`; thiếu id → lượt chạy lỗi; chặn duyệt khi `vi` rỗng | pytest với generator giả; e2e thấy bản dịch |
| 6–10 mục từ vựng đủ trường | Từ `script.vocab`, định vị trong câu → `startMs/endMs`, IPA ghép, LLM nghĩa | pytest định vị cụm nhiều từ, không tìm thấy → lỗi kiểm; e2e nút nghe |
| Từ không tra được IPA được liệt kê để sửa tay | `ipaSource ∈ {llm, missing}` → khối Cần sửa tay, nhập IPA → `manual` | pytest; e2e nhập IPA và Lưu |
| Chạy lại không ghi đè chỗ sửa tay trừ khi xác nhận | Trộn theo cờ `manual`; `--overwrite-manual` + hộp xác nhận web | pytest hai nhánh; e2e sửa bản dịch → Tạo lại → còn nguyên |
| CLI `lesson annotate` chạy được; tab dùng cùng cơ chế chạy nền và cổng | `pipeline_run(kind="annotate")`, `startPipelineRun`, `audio_gate_or_exit`, cờ `NOIDI_ADMIN_PIPELINE` | pytest CLI (mã 3 khi audio chưa duyệt, khóa); Vitest actions (cờ tắt, slug sai, chưa duyệt audio); e2e |
| Kỳ vọng: Xem song ngữ khớp phụ đề người học | `LessonPlayer` với segment trộn chú thích, chế độ `bi` | Vitest trộn segment; e2e thấy dòng `lang="vi"` |

## 8. Trọng tâm review

| Tình huống | Hành vi mong đợi | Kiểm thử |
| --- | --- | --- |
| Transcript bị sửa (TranscriptEditor) hoặc audio tạo lại sau khi đã chú thích | Trạng thái "cũ", không duyệt; chạy lại giữ chỗ sửa tay của từ còn khớp, bỏ chỗ sửa của từ đã đổi chữ | pytest trộn khi `t` đổi; Vitest trạng thái stale không trộn vào preview |
| LLM trả thiếu/thừa id câu, term lạ, IPA rỗng, JSON hỏng hoặc từ chối | Lượt chạy `failed`, không ghi đè file cũ, thông báo tiếng Việt | pytest với generator giả trả sai |
| Thiếu biến môi trường `NOIDI_ADMIN_PIPELINE` / `NOIDI_LLM_FAKE` | Cổng đóng: không có nút chạy/lưu/duyệt, server action từ chối, `fake` bị CLI từ chối và không hiện trong danh sách | Vitest actions + pytest providers |
| Client gửi thẳng server action với slug/term/IPA tùy ý (chuỗi rất dài, ký tự điều khiển, `segmentId` không tồn tại, >10 vocab) | `requireAdmin` trước; CLI kiểm độ dài (IPA ≤ 80, vi ≤ 500, term ≤ 60), id phải có trong transcript; lỗi → không ghi | pytest `annotate-save` đầu vào xấu; Vitest action không admin |
| Hai lượt cùng lúc (CLI + web) hoặc lưu khi đang chạy | Khóa chung chặn, thông báo "Bài đang chạy một lượt khác" | pytest `ensure_unlocked` trong save/approve |

## 9. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Gói `cmudict` là GPL-3 (dữ liệu CMUdict là BSD) | Chỉ dùng trong CLI pipeline chạy local, không phân phối cùng app; ghi chú trong cooking. Bạn muốn tránh hẳn → nhúng file dữ liệu BSD |
| Dấu trọng âm đặt sai vị trí âm tiết (luật onset gần đúng) | Bảng onset hợp lệ + test các từ mẫu; admin sửa được IPA |
| Tokenize khác nhau giữa transcript `t` và từ khóa CMUdict (`I'm`, `wanna`, `gonna`, số) | Chuẩn hóa thống nhất; `wanna/gonna` có trong CMUdict; số/từ lạ → LLM + Cần sửa tay |
| Lượt LLM tốn token với bài dài | Một lượt/lần chạy, chỉ gửi câu + từ vựng + từ thiếu IPA; ghi token vào lịch sử |
| Tab nhiều ô nhập, nặng ở 375 px | Lưới Sửa từ chỉ mở theo từng câu; cooking ghi bố cục mobile |

## 10. Chia bước lớn

1. Pipeline thuần: ARPAbet→IPA, tra từ, dạng yếu, nối âm, định vị vocab, trộn sửa tay (+ pytest).
2. LLM: tách schema đầu ra khỏi adapter, prompt + schema chú thích, nhà cung cấp `fake` (+ pytest).
3. CLI `annotate`, `annotate-save`, `annotate-approve`, gate, `kind="annotate"` trong runs (+ pytest).
4. Web: kiểu + `startAnnotateRun` + DAL + server actions (+ Vitest).
5. Web: tab Chú thích, mở bước, preview local trộn chú thích (+ Vitest).
6. E2E `e01-us03-annotate.spec.ts`, cập nhật `architecture.md`, `.env.example`.

## 11. Checklist đủ rõ

- [x] Mỗi AC có cách hiểu cụ thể và cách kiểm thử
- [x] Biết mọi bảng/trường dữ liệu, API, file sẽ đụng tới
- [x] UI: biết màn hình, trạng thái, nội dung chữ chính (hoặc story không có UI)
- [x] Biết dịch vụ ngoài, biến môi trường, khóa — đã có hay chưa
- [x] Đã ghi phần ngoài phạm vi và anti-goal
- [x] Đã có trọng tâm review (3–5 tình huống, mỗi tình huống có kiểm thử)
- [x] Không còn câu hỏi mở
