---
id: E01-US03
verdict: approved
round: 2
reviewer: claude
updated: 2026-11-08
---

# Review · E01-US03 · vòng 2

## Tóm tắt

Pipeline chú thích, ba lệnh CLI, cổng `NOIDI_ADMIN_PIPELINE`/`NOIDI_LLM_FAKE`, hash transcript khớp Python↔TS và tab Chú thích đều đạt; an toàn đầu vào của `annotate-save` chặt (độ dài, ký tự điều khiển, id câu, ≤ 10 vocab, `requireAdmin` + `gate` trước). Vấn đề lớn nhất: khi số câu hoặc số từ trong transcript đổi (sửa kịch bản → duyệt lại → tạo lại audio), chú thích bị coi là `invalid` thay vì `stale`, nên lần "Tạo lại" sau đó **bỏ hết chỗ sửa tay** dù hộp xác nhận ghi "Chỗ đã sửa tay được giữ nguyên" — trái AC6 và dòng RV1 của plan. Phần còn lại là các phát hiện minor/nit.

## AC

| AC | Kết quả | Bằng chứng |
| --- | --- | --- |
| 1 IPA (CMUdict + đoán cho từ lạ) và trọng âm chính | đạt | `phonetics.py:34-75`; `test_lesson_phonetics.py::test_pronunciation` (yesterday, mandatory, take, a, sign-up), `test_lookup_sources`; IPA LLM nguồn `llm` `annotate_workflow.py:37-44` |
| 2 Nối âm, dạng yếu | đạt | `phonetics.py:100-121`; `test_linking` (talk about / talk, about), `test_weak_forms` (to → tə/tu, for? cuối câu, have không yếu) |
| 3 Bản dịch mỗi câu | đạt | `annotate_workflow.py:25-29,40` (thiếu/thừa/trùng id → `GenerationError`); `test_generation_and_fake`; e2e thấy "Bản dịch s1" |
| 4 6–10 từ vựng đủ trường + thời gian | đạt | `annotations.py:27-46` (`locate_vocab`, `vocab_fields`), issue `vocab-count`/`vocab-not-found` `annotations.py:135-141`; `test_hash_and_vocab` (sign-up form → 100–290 ms) |
| 5 Liệt kê từ cần sửa tay | đạt | `annotation_issues` `ipa-guess`/`ipa-missing`; khối "Cần sửa tay" `annotation-editor.tsx:89-95`; e2e "LLM đoán" + "Đã kiểm" |
| 6 Chạy lại không ghi đè sửa tay trừ khi xác nhận | đạt (vòng 2: nhánh transcript đổi đã sửa) | Nhánh thường đạt: `test_manual_regeneration_and_approval`, e2e giữ bản dịch sau Tạo lại. Nhánh transcript đổi số câu/số từ mất hết sửa tay — xem phát hiện #1 |
| 7 CLI `lesson annotate` + cùng cơ chế chạy nền và cổng | đạt | `cli.py` `annotate`/`annotate-save`/`annotate-approve`; `startAnnotateRun` qua `startPipelineRun` `runs.ts:99-102`; `test_gate` (mã 3, không lock), `test_locked`, `actions.test.ts` "chú thích kiểm admin và cờ local…", `runs.test.ts` "lọc annotate…" |
| Kỳ vọng "Xem song ngữ" | đạt | `annotation-editor.tsx:123-124` dùng `LessonPlayer` + `Captions`; e2e `span[lang="vi"]` chứa bản đã sửa |

## Lệnh xác minh

Do điều phối viên chạy trước vòng review (không chạy lại build nặng):

| Lệnh | Kết quả |
| --- | --- |
| lint | đạt |
| types | đạt |
| test | đạt (Vitest + pytest) |
| build | đạt |
| e2e `e01-us03-annotate.spec.ts` + hồi quy | đạt trên build production |

Reviewer chạy thêm một probe Python (scratchpad, không sửa repo) xác nhận phát hiện #1 và #2.

## Phát hiện

| # | Mức | Vị trí | Vấn đề | Đề xuất | Người sửa | Trạng thái (vòng 2+) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | major | `pipeline/src/noidi_pipeline/lesson/annotations.py:102-106,117`; `pipeline/src/noidi_pipeline/lesson/cli.py:488`; `src/features/admin/annotation-state.ts:44` | Số câu/số từ lệch transcript được kiểm **trước** hash nên trả `invalid`, không phải `stale`. Probe: thêm một từ vào s1 → `annotation_state` = `invalid`. Khi đó `annotate` coi như không có bản cũ (`previous=None`) → mọi `viManual`, IPA tay, vocab tay của **mọi câu** (kể cả câu không đổi) bị mất, trong khi dialog nói "Chỗ đã sửa tay được giữ nguyên". Tab hiện "Không đọc được annotations.json" gây hiểu nhầm. Đường xảy ra thực tế: sửa kịch bản → duyệt lại → tạo lại audio (`--force`) → Tạo lại chú thích. `merge` đã hỗ trợ khớp theo id câu + chỉ số + `t`, nên chỉ phần phân loại trạng thái chặn nó. | Python: kiểm cấu trúc nội tại của file (khóa, kiểu, ipa⇔missing, `manual`) trước; rồi nếu `transcriptSha256 != transcript_hash(...)` → `stale`; chỉ khi hash khớp mà số câu/từ lệch mới `invalid`. TS `annotationState` làm tương tự (kiểm hash trước so sánh số lượng). Page: khi `stale` mà số câu/từ lệch, không dựng `annotatedSegments`/editor theo chỉ số (chỉ hiện notice stale). Thêm pytest: transcript thêm một từ ở s1 → state `stale`, `annotate` giữ `vi` tay của s2; Vitest tương ứng. | implementer |  đã sửa: `annotations.py` kiểm cấu trúc trước, hash lệch → `stale`, chỉ `invalid` khi hash khớp mà số câu/từ lệch; `annotation-state.ts` tương tự; trang captions không dựng editor khi `!aligned`; test `test_changed_transcript_structure_is_stale`, Vitest "phân biệt chú thích cũ…" |
| 2 | minor | `src/features/admin/components/annotation-editor.tsx:101`; `pipeline/src/noidi_pipeline/lesson/annotations.py:145-148` | Bản dịch là `<textarea>`; người dùng nhấn Enter (hoặc dán nhiều dòng) → `\n` bị CLI từ chối là "ký tự điều khiển", lỗi không chỉ ra câu nào. | Trong `saveAnnotations` gộp khoảng trắng của `vi:*` (`.replace(/\s+/g, " ")`) trước khi gửi CLI, hoặc chặn Enter ở textarea; giữ nguyên kiểm ở CLI. | điều phối viên |  đã sửa: `actions.ts:198` gộp khoảng trắng |
| 3 | minor | `pipeline/tests/test_lesson_annotations.py`, `pipeline/tests/test_lesson_annotate_cli.py`, `src/features/admin/annotation-state.test.ts` | Trọng tâm review thiếu test: RV2 chưa có test CLI "LLM trả sai → run `failed`, `annotations.json` cũ giữ nguyên" (chỉ test hàm ném lỗi); RV1 chưa có test preview không trộn khi `stale` và chưa có test chạy lại `annotate` khi transcript đổi; nhánh `vocabManual` của `merge` chưa có test. | Thêm 3 test: CLI annotate với `FakeGenerator` trả thiếu id → mã 2, file cũ byte-y-hệt, `runs.jsonl` `result:"failed"`; `merge` giữ vocab cũ khi `vocabManual`; test `getPreviewLesson`/`annotatedSegments` không dùng khi state `stale`. | implementer |  đã sửa một phần: test CLI giữ file cũ + vocab thủ công + linking đã thêm; test preview chỉ kiểm hàm `usableForPreview` (hơi tautology, chấp nhận) |
| 4 | minor | `pipeline/src/noidi_pipeline/lesson/annotations.py:95-121`; `cli.py:549` | `annotation_state` (Python) không kiểm cấu trúc `vocab`, trong khi TS `parseAnnotations` có. File sửa tay hỏng vocab → web báo `invalid` nhưng CLI coi là `draft`; `annotate-approve` gọi `annotation_issues` → `KeyError` không bắt → traceback, web nhận lỗi chung. | Thêm kiểm `vocab` (term/ipa/vi/segmentId là chuỗi; startMs/endMs cùng null hoặc số nguyên ≥ 0) vào `annotation_state` như TS. | điều phối viên |  đã sửa: `annotation_state` kiểm vocab; test vocab hỏng → invalid |
| 5 | minor | `src/features/admin/components/run-history.tsx:11`; `src/features/admin/components/annotation-editor.tsx:104` | Chuỗi giao diện cứng ngoài `adminCopy`: "Ghi đè sửa tay", "Cần sửa tay: n", "Token: vào … · ra …", "Sửa ở mục Cần sửa tay". | Đưa vào `adminCopy.captionsTab`/`adminCopy.pipeline`. | điều phối viên |  đã sửa: chuỗi chuyển vào `adminCopy` |
| 6 | minor | `pipeline/src/noidi_pipeline/lesson/annotations.py:74-81` | `merge` khôi phục IPA tay sau khi `connected_words` đã tính `linkNext`/`weak` theo IPA sinh mới, nên nối âm của từ đứng trước từ có IPA tay có thể sai (dựa trên IPA không còn hiển thị). | Sau `merge` gọi lại `connected_words` cho câu, nhưng giữ nguyên `weak`/`linkNext` của các từ có `manual` chứa khóa đó. | implementer |  đã sửa: `annotate_workflow.py:49-54` tính lại nối âm, khôi phục trường `manual`; `test_linking_follows_manual_ipa` |
| 7 | nit | `src/features/admin/components/annotation-editor.tsx:21-31` | `ForceBilingual` dùng hai lớp `queueMicrotask` để thắng lượt khôi phục tùy chọn của player, trong khi đã truyền `defaultCaptionMode="bi"`. Dựa vào thứ tự effect, dễ vỡ. | Nếu `captionScope="captions"` + `defaultCaptionMode` đủ, bỏ `ForceBilingual`; nếu không, cho `LessonPlayer` nhận prop ép chế độ. | implementer |  không sửa (nit, chấp nhận) |
| 8 | nit | `src/features/admin/components/captions-run-panel.tsx:18` | Nút Thử lại của lượt `overwriteManual` lỗi gửi lại `overwrite=1` mà không qua dialog xác nhận. | Chấp nhận được (đã xác nhận ở lượt đầu); cân nhắc mở dialog `confirmOverwrite`. | điều phối viên |  không sửa (nit, chấp nhận) |
| 9 | nit | `src/features/admin/components/script-badge.tsx:28` | Kiểu dùng `import("../annotation-state").AnnotationState` nội tuyến. | Import type ở đầu file. | điều phối viên |  không sửa (nit, chấp nhận) |
| 10 | nit | `pipeline/src/noidi_pipeline/lesson/providers.py:66-70` | Khi `NOIDI_LLM_FAKE=1`, tab Kịch bản cũng liệt kê "Giả lập (test)"; chọn thì lượt chạy lỗi "chỉ dùng cho chú thích". Chỉ ảnh hưởng môi trường e2e. | Lọc `fake` ở `ScriptRunPanel`, hoặc chấp nhận. | điều phối viên |  không sửa (nit, chấp nhận) |

Đã kiểm, không có vấn đề:

- **Client tự vượt rào:** cả 3 action gọi `requireAdmin` rồi `gate` (cờ + slug) trước mọi thứ; `--by` lấy từ phiên (`user.email`), không từ form; provider phải có trong `getPipelineOptions` với `hasKey`; model qua `MODEL_PATTERN`, effort qua `EFFORTS`; web không ghi file. CLI `apply_annotation_edits` kiểm số câu/id/số từ theo thứ tự, kiểu bool, độ dài (vi 500, ipa 80, term 60, nghĩa 120), ký tự điều khiển, `segmentId` có trong transcript, ≤ 10 vocab; mọi lỗi → `AnnotationError`, không ghi. `annotate-save`/`annotate-approve` gọi `_unlocked` trước.
- **Cổng đóng mặc định:** `fake_enabled()` chỉ đúng `"1"`; `.env.example` `NOIDI_LLM_FAKE=0`; `options_payload` ẩn `fake`, `resolve_provider` từ chối; pytest `test_generation_and_fake`, Vitest cờ tắt không gọi pipeline.
- **Hash transcript:** Python `transcript_hash` và TS `transcriptHash` cùng cấu trúc `{id,text,words:[{t,s,e}]}`, `sort_keys`, không khoảng trắng, UTF-8; cùng hằng `f2370731…` trong cả pytest và Vitest. `s`/`e` là số nguyên (đã kiểm ở `transcript_edit`), nên không lệch định dạng số.
- **Đầu ra LLM sai:** kiểm tập id câu (thiếu/thừa/trùng), schema Draft-07, tập term, IPA rỗng sau strip → giữ `missing`, `ipa.word` ngoài unknown bị bỏ; `GenerationError` → `run.fail(..., True)` và không ghi file (ghi chỉ sau khi sinh xong).
- **Hành vi cũ không đổi:** `complete(..., schema=None)` dùng `llm_output_schema()` và thông báo cũ của `_parse_output`; thông báo provider không hợp lệ giống cũ khi cờ tắt; `audio`/`script` không đổi ngoài union kiểu; `runs.ts` sửa `force` của nhánh script chỉ là đổi kiểu truy cập.
- Không đụng `content/lessons/clarify-requirement-b1/**`; `pyproject.toml` chỉ có dòng `cmudict` do điều phối viên chuẩn bị.

Mốc diff của vòng này: `e4b4329..HEAD`. Vòng 2: verify pipeline/test/types/lint đạt; không thấy hồi quy hay test bị nới lỏng; hết blocker/major.

## Kiểm tra UI

Theo mục "Kiểm tra UI" trong `implement-report.md` (build production :8051, Playwright script; ảnh ở `docs/work/E01-US03/screens/`). Reviewer không chạy lại.

| Màn hình | 375 px | 768 px | 1280 px | Ghi chú |
| --- | --- | --- | --- | --- |
| /admin/lessons/[slug]/captions | đạt | đạt | đạt | Lưới Sửa từ 1/2/3 cột, vocab 1/5 cột, vùng chạm ≥ 44 px, nhãn sr-only đúng. Chưa kiểm được: ô "Ghi đè cả n chỗ", khóa/stale/invalid/otherRun |
| /admin/lessons/[slug]/preview | đạt | đạt | đạt | Mặc định "Tiếng Anh" theo tùy chọn người dùng — chấp nhận |
| /admin/lessons/[slug]/audio | đạt | đạt | đạt | Thanh bước có Chú thích |
