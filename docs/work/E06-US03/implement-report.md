
## Báo cáo implement · E06-US03 (2026-12-20)

### Các bước đã xong
- [x] **Bước 1 — Kiểu `MatchedErrorRuleView` và server helper ánh xạ luật**: Mở rộng `src/lib/scoring/types.ts`, tạo `src/lib/scoring/error-rules-server.ts` (`toMatchedErrorRuleView`, `loadApprovedErrorRules`, `matchApprovedErrorRulesForAssessment`, `recordErrorRuleMatches`) và `src/lib/scoring/error-rules-server.test.ts` (7/7 test xanh).
- [x] **Bước 2 — Tích hợp ánh xạ luật vào `POST /api/speech-assess` và browser client**: Cập nhật `src/app/api/speech-assess/route.ts` (validate `purpose` & `level`, gắn `matchedErrorRules`, ghi log ẩn danh khi `purpose=sentence`, bỏ qua khi `purpose=drill` nhưng vẫn giữ quota/in-flight), cập nhật `src/lib/scoring/client.ts` gửi `purpose` & `level` trong `FormData`, bổ sung test trong `route.test.ts` và `client.test.ts` (23/23 test xanh).
- [x] **Bước 3 — Kiểm độ phủ 22 luật seed & script sinh audio cho bộ luật**: Mở rộng `src/lib/scoring/error-rules-seed.test.ts` kiểm độ phủ 100% nhóm âm vị AC1 và cấu trúc nội dung (4/4 test xanh), tạo `db/scripts/seed-error-rules-audio.mjs` và thêm script `"db:seed:error-rules:audio"` trong `package.json`.
- [x] **Bước 4 — Component `ErrorRuleTips`**: Thêm chuỗi tiếng Việt `repeat.errorTips` vào `src/content/shadowing.ts`, tạo `src/features/scoring/components/error-rule-tips.tsx` (thẻ đóng/mở với spring transition, cặp từ tối thiểu nghe 1 luồng & nối tiếp A → B, luyện 3 câu ngắn có ghi âm WAV + chấm điểm `purpose=drill`, nút quay lại câu ban đầu) và `error-rule-tips.test.tsx` (6/6 test xanh).
- [x] **Bước 5 — Gắn `ErrorRuleTips` vào `PronunciationFeedback`, `RepeatSession` và `/dev/scoring`**: Nối `ErrorRuleTips`, `level: levelKey` và `onRetrySentence` vào `pronunciation-feedback.tsx`, `repeat-session.tsx`, `scoring-dev-client.tsx`; bổ sung test trong `pronunciation-feedback.test.tsx` (5/5 test xanh).
- [x] **Bước 6 — Kiểm thử E2E Playwright**: Tạo `tests/e2e/e06-us03-error-tips.spec.ts` kiểm tra luồng `"He works on Tuesday"` → thẻ lỗi `/s/` → luyện câu ngắn → `matches_7d >= 1` → admin sửa giải thích phản ánh ngay và khôi phục DB trong `afterAll`.

### Rulings
- **Ruling 1:** Dùng đúng tên hàm có sẵn `getActiveSpeechThresholds`, `resolveThresholdsForLevel` (`src/lib/scoring/thresholds.ts`) và `createClientScoringAdapter` (`src/lib/scoring/client.ts`) thay cho tên trong mô tả `cooking.md` (`getActiveSpeechColorThresholds`, `resolveThresholdForLevel`, `createBrowserScoringClient`) — lý do: khớp tên export thực tế trong codebase — cái giá nếu sai: 0 (chỉ là tên nội bộ).
- **Ruling 2:** Thêm prop tùy chọn `initialOpenRuleId` và `initialDrillStates` vào `ErrorRuleTipsProps` cùng export `createSingleAudioController`, `formatErrorRuleHeading` — lý do: dự án dùng Vitest môi trường Node (không có `jsdom`/`@testing-library/react`), cho phép test đầy đủ markup trạng thái mở/đóng/kết quả/lỗi và logic audio 1 luồng mà không cần thêm thư viện test — cái giá nếu sai: gần như bằng 0 (prop optional, mặc định không đổi hành vi production).

### Lệnh xác minh
- `node node_modules/vitest/vitest.mjs run src/lib/scoring/error-rules-server.test.ts` → **ĐẠT** (7/7)
- `node node_modules/vitest/vitest.mjs run src/app/api/speech-assess/route.test.ts src/lib/scoring/client.test.ts` → **ĐẠT** (23/23)
- `node node_modules/vitest/vitest.mjs run src/lib/scoring/error-rules-seed.test.ts` → **ĐẠT** (4/4)
- `node node_modules/vitest/vitest.mjs run src/features/scoring/components/error-rule-tips.test.tsx` → **ĐẠT** (6/6)
- `node node_modules/vitest/vitest.mjs run src/features/scoring/components/pronunciation-feedback.test.tsx` → **ĐẠT** (5/5)
- `node scripts/agents/verify.mjs` → **ĐẠT** `lint`, `types`, `test`, `schema`, `seed`, `skills`, `pipeline` (lần chạy `build` đầu gặp security nudge của Next.js 16.4.3 nên retry lại `node scripts/agents/verify.mjs build` → **ĐẠT** `build`).

### Chặn
- Không bị chặn ở bước nào.

### Ghi chú cho reviewer
- Các điểm bảo mật & hợp đồng đã xác minh qua unit test: `loadApprovedErrorRules` luôn có `where status = 'approved'` kể cả với admin; `toMatchedErrorRuleView` lọc mọi `audioPath` độc hại qua `isValidErrorRuleAudioPath`; `recordErrorRuleMatches` gộp trùng `rule_id` và chỉ ghi ẩn danh (không có `user_id`); `purpose=drill` vẫn đi qua kiểm tra quota/in-flight 429 nhưng không khớp luật và không ghi log.
- Ngoài sandbox (Pha 3c), điều phối viên có thể chạy `npm run db:seed:error-rules`, `NOIDI_TTS_FAKE=1 npm run db:seed:error-rules:audio` và `npx playwright test tests/e2e/e06-us03-error-tips.spec.ts` để xác minh E2E trên trình duyệt thật.
- Lưu ý từ Next.js CLI khi chạy `build`: Next.js 16.4.3 hiện thông báo khuyến nghị nâng cấp bảo mật (`next upgrade --agent=security`), chưa đụng tới vì phạm vi story không đổi gói npm.


## Kiểm tra UI (2026-12-20)

Kiểm tra thực tế trên `http://localhost:8050/dev/scoring` (đăng nhập `ui-e06-us03@example.com` qua OTP Mailpit, câu tham chiếu `"He works on Tuesday"`, file `/tmp/e06-us03-sample.wav`) bằng Playwright Chromium (MCP `noidi_playwright` báo thiếu `/opt/google/chrome/chrome` nên chạy qua Playwright Chromium của dự án).

### Kết quả theo viewport
- **375×812** (`docs/work/E06-US03/screens/error-tips-375.png`): **Đạt**
  - Không tràn ngang (`scrollWidth: 375 === innerWidth: 375`).
  - Cặp từ tối thiểu xếp dọc 1 cột, nút `Nghe cả cặp` và `Quay lại câu ban đầu và thử lại` rộng 100%, nút `Nghe mẫu` / `Ghi âm` xuống dòng gọn.
  - 21/21 nút trong khối `ErrorRuleTips` đạt vùng chạm ≥ 44×44 px.
- **768×1024** (`docs/work/E06-US03/screens/error-tips-768.png`): **Đạt**
  - Không tràn ngang (`scrollWidth: 768 === innerWidth: 768`).
  - Cặp từ tối thiểu (`work /wɜːrk/` ↔ `works /wɜːrks/`, `report` ↔ `reports`) xếp ngang hàng cùng nút `Nghe cả cặp` bên phải; nút `Quay lại câu ban đầu và thử lại` co gọn (`sm:w-auto`).
  - 21/21 nút đạt vùng chạm ≥ 44×44 px.
- **1280×800** (`docs/work/E06-US03/screens/error-tips-1280.png`): **Đạt**
  - Không tràn ngang (`scrollWidth: 1280 === innerWidth: 1280`).
  - Bố cục cân đối, phân cấp thị giác rõ ràng giữa thẻ đang mở (`Lỗi: thiếu âm cuối /s/ trong works`) và thẻ đang đóng (`Lỗi: rút gọn cụm phụ âm cuối từ trong works`).
  - 21/21 nút đạt vùng chạm ≥ 44×44 px.

### Kiểm tra chức năng, A11y & nội dung
- **Trạng thái mở/đóng**: Thẻ đóng có `aria-expanded="false"`, bấm mở chuyển `aria-expanded="true"`, có nút đóng `X` và đóng được bằng phím `Escape` (`aria-expanded="false"`).
- **Đầy đủ thành phần theo UI spec**: Giải thích (≤ 2 câu), Cách đặt lưỡi và môi (khung nền xanh nhạt), Nghe cặp từ tối thiểu (có nút nghe từng từ + `Nghe cả cặp`), Luyện 3 câu ngắn (`Đã luyện 0/3 câu`, tô đậm gạch chân từ mục tiêu, nút `Nghe mẫu` + `Ghi âm`), nút `Quay lại câu ban đầu và thử lại`.
- **Chính tả & ngôn ngữ**: Chữ tiếng Việt đúng chính tả, từ và câu tiếng Anh có thuộc tính `lang="en"` (14 phần tử).
- **Console / Page errors**: 0 lỗi console, 0 cảnh báo, 0 `pageerror`.

### Kết luận
**Đạt** — giao diện khớp UI spec trong `docs/work/E06-US03/cooking.md` trên cả 3 viewport 375 / 768 / 1280 px.
