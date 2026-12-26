## Báo cáo triển khai · E01-US06 · 2026-12-26

### Các bước đã xong

- [x] **Bước 1**: Cấu hình `.gitignore` (`content/lessons/*/consent/`), `.env.example` (`NOIDI_ASR_FAKE`, `NOIDI_WHISPERX_MODEL`, `NOIDI_WHISPERX_DEVICE`), `pipeline/pyproject.toml` (optional extra `whisperx`), thêm `ffmpeg.denoise_and_normalize` + `ffmpeg.probe_duration_ms`, tạo `consent.py` và `asr.py` (`FakeAligner`, `WhisperXAligner` lazy-import, `resolve_asr_provider` fail-closed).
- [x] **Bước 2**: Tạo `import_workflow.py`, mở rộng `runs.py` (`kind="import"`, `succeed_import`), thêm lệnh CLI `lesson import` và `lesson consent-check` trong `cli.py`.
- [x] **Bước 3**: Cập nhật tương thích downstream (`audio.py`, `transcript_edit.py`, `annotations.py`, `annotate_workflow.py`, `tests_workflow.py`, `package.py`, `cli.py`) cho bài `original-recorded` (có hoặc không có `script.json`, chặn đóng gói khi thiếu/sai sha256 consent, đặt `source="original-recorded"` và `license="consent"`), viết `pipeline/tests/test_import.py`.
- [x] **Bước 4**: Cập nhật lớp dữ liệu & tiện ích TypeScript (`pipeline/types.ts`, `pipeline/runs.ts`, `consent.ts`, `audio-state.ts`, `content-dir.ts`, `player/controls.ts`, `player/transcript-edit.ts`, `admin/preview.ts`, `admin/data.ts`).
- [x] **Bước 5**: Tạo Route Handler `POST /api/admin/lessons/import` và `POST /api/admin/lessons/[slug]/consent` kèm unit test bảo mật/chức năng (`route.test.ts` cho cả 2 route) và bổ sung test `redistributeWords` + `speaker` trong `transcript-edit.test.ts`.
- [x] **Bước 6**: Dựng UI Admin cho `/admin/lessons/new` (`NewLessonTabs`, `RealAudioImportForm`), `/admin/lessons/[slug]/audio` (`RecordedTranscriptEditor`, `ConsentUploadCard`, trạng thái chạy `import`), `/admin/lessons/[slug]/publish` (kiểm tra file đồng ý và chặn Đưa lên khi thiếu) cùng chuỗi tiếng Việt trong `src/content/admin.ts` và `src/content/player.ts`.
- [x] **Bước 7**: Đọc cột `source` trong `src/features/library/data.ts`, cập nhật `filters.ts`, thêm huy hiệu **"Giọng thật"** kèm icon `Mic` trong `LessonCard`, viết `lesson-card.test.tsx`.
- [x] **Bước 8**: Xác minh toàn bộ bộ kiểm tra tự động (`node scripts/agents/verify.mjs`).

### Lệnh xác minh

```text
$ node scripts/agents/verify.mjs
ĐẠT  lint
ĐẠT  types
ĐẠT  test
ĐẠT  schema
ĐẠT  seed
ĐẠT  skills
ĐẠT  pipeline
ĐẠT  build
```

- `package.json` không thêm dependency mới nào.

### Ruling

- **Ruling 1**: Sửa thu hẹp kiểu union `ImportLock`/`ImportRunEntry` trong `src/app/admin/lessons/[slug]/script/page.tsx` và `src/features/admin/components/run-history.tsx` — *Lý do*: khi thêm `ImportLock` vào `RunLock` và `ImportRunEntry` vào `RunEntry` theo Bước 4, 2 file này giả định `kind !== "audio"` luôn có `model`/`effort`/`inputTokens`, gây lỗi TypeScript — *Cái giá nếu sai*: rất thấp, chỉ hiển thị thêm nhánh `kind === "import"` rõ ràng trong `RunHistory` và báo bận khi `import` đang chạy ở tab Kịch bản.
- **Ruling 2**: Chuyển import trong `src/app/api/admin/lessons/import/route.ts`, `src/app/api/admin/lessons/[slug]/consent/route.ts` và `src/features/library/components/lesson-card.tsx` sang đường dẫn tương đối thay vì alias `@/` — *Lý do*: cấu hình Vitest hiện tại không resolve `@/` khi import trực tiếp module trong unit test (đồng nhất với `src/app/api/admin/summary-grade/route.ts` và `src/features/library/filters.ts`) — *Cái giá nếu sai*: không có, cả Next.js build lẫn Vitest đều hoạt động đồng nhất.

### Chặn

(Không có)

### Ghi chú cho reviewer

- `pipeline/uv.lock` được `uv` tự cập nhật đồng bộ với phần `[project.optional-dependencies] whisperx` mới trong `pipeline/pyproject.toml` (không cài thêm gói vào `dependencies` mặc định).
- Các file chưa theo dõi có sẵn trước khi chạy (`docs/work/E03-US06/*.log`, `docs/work/E05-US04/*.log`, thay đổi sẵn của `.claude/settings.json`) không bị chỉnh sửa.
- Chức năng WhisperX thật được lazy-import để CI không cần cài PyTorch; máy local có thể bật bằng `uv --directory pipeline sync --extra whisperx`, còn test/e2e offline dùng `NOIDI_ASR_FAKE=1` (fail-closed mặc định).


## Kiểm tra UI

- **Môi trường kiểm tra:** `http://127.0.0.1:3106` (`NOIDI_ADMIN_PIPELINE=1`, `NOIDI_ASR_FAKE=1`), DB Postgres local + Mailpit (`http://127.0.0.1:55080`), đăng nhập admin `ui-verify-e01-us06@example.com`. *(Ghi chú: MCP `noidi_playwright` báo thiếu `/opt/google/chrome/chrome`, nên chạy kiểm tra thực tế bằng Playwright Chromium cục bộ từ `node_modules/playwright`.)*
- **Ảnh chụp màn hình:** `docs/work/E01-US06/screens/{new-recorded,audio-recorded,publish-recorded,library}-{375,768,1280}.png` (đã gitignore).
- **Lỗi console / hydration / mạng (4xx/5xx):** Không có (0 lỗi trên cả 4 màn hình × 3 kích thước).

| Màn hình | 375 × 812 | 768 × 1024 | 1280 × 800 | Ghi chú kiểm tra |
| --- | --- | --- | --- | --- |
| `/admin/lessons/new` (tab **Từ bản thu thật**) | ĐẠT | ĐẠT | ĐẠT | Không tràn ngang (`scrollWidth === clientWidth`); vùng chạm ≥ 44 px; 100% input có `<label htmlFor>`; `role="tablist"`/`aria-selected="true"` đúng; câu chữ tiếng Việt khớp UI spec. Điền form + tải WAV/PDF + chọn `Giả lập` → bấm **Căn thời gian** chuyển sang tab Audio thành công. |
| `/admin/lessons/ui-test-recorded-e01-us06/audio` | ĐẠT | ĐẠT | ĐẠT | Không tràn ngang; vùng chạm ≥ 44 px; `FakeAligner` chạy xong hiển thị thẻ cảnh báo `"Còn 2 từ độ tin cậy thấp (< 70%) cần kiểm tra"` + nút `"Tới từ cần kiểm tra tiếp theo"`; 2 từ (`everyone`, `review`) tô vàng (`bg-warn/20 border-warn`) kèm icon `TriangleAlert` và `aria-label` ghi rõ `52% — cần kiểm tra`. Bấm chọn từ tô vàng, sửa `"Chữ của câu"` và bấm `"Lưu bản sửa"` thành công. Thẻ `"File đồng ý của người nói"` hiển thị đúng `consent.pdf (Người nói: Lan)`. |
| `/admin/lessons/ui-test-recorded-e01-us06/publish` | ĐẠT | ĐẠT | ĐẠT | Không tràn ngang; vùng chạm ≥ 44 px; hiển thị dòng kiểm tra `"Có file đồng ý của người nói"` (đạt, icon xanh); nút `"Đưa lên bản nháp"` bị vô hiệu hóa khi các bước khác chưa xong. |
| `/library` | ĐẠT | ĐẠT | ĐẠT | Không tràn ngang; 2 bài TTS mẫu không hiện nhãn `"Giọng thật"` đúng spec (trạng thái hiện nhãn `"Giọng thật"` cho `original-recorded` đã phủ ở `lesson-card.test.tsx`). Ghi chú nhỏ sẵn có ngoài phạm vi story: link logo `NóiĐi` trên header cao 36 px (< 44 px). |

- **Dọn dẹp:** Đã xóa thư mục bài thử `content/lessons/ui-test-recorded-e01-us06`.
