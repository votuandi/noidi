# Lộ trình, Definition of Done, rủi ro

> Nguồn: tài liệu "Kế hoạch xây dựng Luyện nghe + Shadowing" (Claude Docs), chuyển sang markdown ngày 2026-11-01.
> Từ nay **bản trong repo là bản chuẩn**; sửa kế hoạch bằng PR.

## Lộ trình sprint

7 sprint, tổng 163 điểm, trung bình khoảng 23 điểm mỗi sprint. Với một người bán thời gian đây là kế hoạch tham vọng: sau Sprint 1, lấy tốc độ thực tế để xếp lại, và cắt story Could/Should trước khi lùi mốc.

```mermaid
gantt
  title Lộ trình 7 sprint (bắt đầu 2026-11-02)
  dateFormat YYYY-MM-DD
  axisFormat %d/%m
  section E0 Nền tảng
  S0–S1 :e0, 2026-11-02, 2026-11-29
  section E1 Pipeline nội dung
  S0–S1 :e1a, 2026-11-02, 2026-11-29
  S5 (thu âm thật, video) :e1b, 2027-01-11, 2027-01-24
  section E2 Thư viện, lộ trình
  S1 :e2a, 2026-11-16, 2026-11-29
  S6 :e2b, 2027-01-25, 2027-02-07
  section E3 Luyện nghe
  S2 :e3, 2026-11-30, 2026-12-13
  section E4 Kiểm tra nghe
  S3 :e4, 2026-12-14, 2026-12-27
  section E5 Shadowing
  S4–S5 :e5, 2026-12-28, 2027-01-24
  section E6 Chấm, phản hồi
  S4–S5 :e6, 2026-12-28, 2027-01-24
  section E7 Tiến độ, thói quen
  S6 :e7, 2027-01-25, 2027-02-07
  section E8 Triển khai
  S3 staging :e8a, 2026-12-14, 2026-12-27
  S6 production :e8b, 2027-01-25, 2027-02-07
  section Mốc dùng thử
  Học nghe hằng ngày :milestone, m1, 2026-12-13, 0d
  Đủ shadowing :milestone, m2, 2027-01-24, 0d
  Beta 10–20 người :milestone, m3, 2027-02-07, 0d
```

Phần nghe xong trước vì không phụ thuộc máy chấm; shadowing và chấm phát âm làm cùng nhau trong S4–S5, khi đã có kết quả spike từ S0.

| Sprint | Story | Điểm | Bài tích lũy | Demo cuối sprint (bạn tự dùng) |
| --- | --- | --- | --- | --- |
| S0 | E00-US01, E00-US03, E00-US04, E00-US05, E01-US01, E01-US02 | 25 | 5 | App chạy local, CI xanh; 5 bài mẫu có audio; ADR chọn máy chấm |
| S1 | E00-US02, E01-US03, E01-US04, E01-US05, E02-US02 | 21 | 10 | Đăng nhập, xem thư viện; pipeline ra gói bài đầy đủ, duyệt trên trang quản trị |
| S2 | E03-US01 → E03-US06 | 22 | 15 | **Bắt đầu học thật mỗi ngày:** từ vựng, nghe 3 lượt, phụ đề, nghe khi di chuyển |
| S3 | E04-US01 → E04-US05, E08-US01 | 27 | 19 | Làm bài test đầy đủ, biết mình nghe sót ở đâu |
| S4 | E05-US01, E05-US02, E05-US05, E06-US01, E06-US02 | 19 | 23 | Nghe – nhắc lại có chấm điểm theo từ |
| S5 | E05-US03, E05-US04, E06-US03, E06-US04, E01-US06, E01-US07 | 23 | 27 | **Shadowing đủ 4 chế độ,** mẹo sửa lỗi tiếng Việt; bài thu âm người thật, có video |
| S6 | E02-US01, E02-US03, E07-US01, E07-US02, E07-US03, E07-US04, E08-US02 | 26 | 30 | **Mở beta:** onboarding, Hôm nay, tiến độ, sổ từ, nhắc học, quyền riêng tư |

Thứ tự cắt giảm nếu chậm: E01-US07 → E05-US04 → E03-US06 → E02-US01 (dùng trình độ chỉnh tay) → E07-US03 (chỉ email). Không cắt: E00-US05, E01-US04, E04-US03, E06-US01, E06-US03, E07-US04.

## Definition of Done, kiểm thử và đo lường

Một story chỉ xong khi bạn đã tự dùng nó trên điện thoại thật, không chỉ khi code merge.

### Definition of Done

- [ ] Mọi AC đạt và được đánh dấu trong issue
- [ ] Unit test cho logic (chấm chính tả, chia câu, lặp lại ngắt quãng, tính điểm); test RLS cho bảng mới
- [ ] Luồng chính có test Playwright; luồng ghi âm chạy với micro giả lập bằng file
- [ ] Đã thử trên Chrome desktop, Safari iOS, Chrome Android
- [ ] Sự kiện đo lường của story đã gửi và hiện trong PostHog
- [ ] Không có lỗi mới trong Sentry sau 2 ngày dùng thật
- [ ] Giao diện tiếng Việt, không lỗi chính tả; nút bấm tối thiểu 44 px trên điện thoại
- [ ] Ghi một dòng vào nhật ký thay đổi

### Kiểm thử riêng cho phần âm thanh

| Rủi ro | Cách kiểm thử |
| --- | --- |
| Chữ chạy lệch audio | Test tự động đọc `currentTime` ở 10 mốc, so với timestamp; chấp nhận lệch ≤ 100 ms |
| Ghi âm khác nhau giữa trình duyệt | Bộ 5 file WAV mẫu đưa vào qua micro giả lập; kiểm tra file xuất ra đúng 16 kHz mono |
| Máy chấm thay đổi hành vi | Bộ 40 bản ghi từ E00-US05 chạy lại mỗi tháng; cảnh báo khi điểm trung bình lệch quá 5 |
| Chấm tóm tắt không ổn định | Bộ 20 bài tóm tắt mẫu chạy lại khi đổi prompt hoặc model |

### Chỉ số theo dõi

| Chỉ số | Mục tiêu trong 4 tuần dùng thử | Nguồn |
| --- | --- | --- |
| Số ngày học mỗi tuần của bạn | ≥ 5 | `daily_activity` |
| Phút học mỗi ngày | 15–20 | `daily_activity` |
| Tỷ lệ hoàn thành bài đã bắt đầu | ≥ 70% | PostHog |
| Điểm chép chính tả trung bình | Tăng ≥ 15 điểm so với tuần đầu | `test_attempt` |
| Điểm 3 âm yếu nhất | Tăng ≥ 10 điểm | `phoneme_stat` |
| Cảm nhận khi họp (tự đánh giá hằng tuần, 1–5) | Tăng ít nhất 1 mức | Nhật ký dùng thử |
| Beta: giữ chân ngày 7 | ≥ 30% trong 10–20 người dùng thử | PostHog |

## Rủi ro

| Rủi ro | Dấu hiệu sớm | Cách xử lý |
| --- | --- | --- |
| Một người làm cả code lẫn nội dung, quá tải | Tốc độ Sprint 1 dưới 15 điểm | Cắt theo thứ tự ở Lộ trình sprint; thuê giáo viên tự do duyệt kịch bản sớm |
| Bạn không tự đánh giá được độ tự nhiên của kịch bản | Người duyệt sửa nhiều ở 5 bài đầu | Luôn có người duyệt thứ hai cho kịch bản; ưu tiên tình huống thật ở công ty |
| Máy chấm không bắt được lỗi người Việt | E00-US05 không đạt ngưỡng 80% | Thử nhà cung cấp khác trước Sprint 4; lùi shadowing có chấm, giữ shadowing tự so sánh (E05-US05) |
| TTS nghe "quá sạch", khác cuộc họp thật | Bài TTS dễ hơn hẳn cuộc họp thật | Tăng tỷ lệ bài thu âm người thật; thêm yếu tố nói tự nhiên vào kịch bản B1+ |
| Safari iOS xử lý audio khác | Lỗi ghi âm hoặc không phát khi khóa màn hình | Thử trên iPhone thật từ Sprint 0; ưu tiên sửa trước khi làm story mới |
| Chi phí AI tăng khi mở beta | Chi phí chấm mỗi người vượt dự tính | Giới hạn giây chấm mỗi ngày (E06-US01), cắt khoảng lặng, chỉ chấm khi người học nói |
| Lẫn thông tin nội bộ công ty vào bài | Tên dự án, khách hàng xuất hiện trong kịch bản | Checklist kiểm duyệt bắt buộc; viết lại tình huống thay vì chép |
| Bỏ học khi bận việc | Hai tuần liên tiếp dưới 3 ngày học | Hạ mục tiêu xuống 10 phút; dùng chế độ nghe khi di chuyển làm mức tối thiểu |

## Việc cần làm tuần này

Tuần 1 (2–8/11/2026) tập trung vào hai việc có rủi ro cao nhất: có bài mẫu và biết máy chấm có hiểu giọng bạn không.

- [ ] Tạo monorepo và CI, chạy toàn bộ ở local (E00-US01); deploy Vercel và Supabase staging/production chuyển sang E08
- [ ] Viết JSON Schema cho `lesson.json` trong `packages/lesson-schema`
- [ ] Viết 3 template prompt kịch bản (A2, B1, B2) và brief cho 5 bài đầu: standup báo trễ, hỏi lại khi chưa nghe rõ, demo tính năng, small talk đầu buổi họp, tóm tắt quyết định cuối buổi
- [ ] Tìm một người duyệt kịch bản (giáo viên tự do hoặc đồng nghiệp tiếng Anh tốt)
- [ ] Tạo tài khoản dịch vụ TTS, chọn giọng Mỹ, Anh, Ấn Độ, Singapore
- [ ] Ghi tay nhật ký 3 cuộc họp tuần này: câu nào nghe không ra, vì sao — đây là đầu vào cho kịch bản và cho bảng lỗi tiếng Việt
