# Lộ trình, Definition of Done, rủi ro

> Nguồn: tài liệu "Kế hoạch xây dựng Luyện nghe + Shadowing" (Claude Docs), chuyển sang markdown ngày 2026-11-01.
> Từ nay **bản trong repo là bản chuẩn**; sửa kế hoạch bằng PR.
> Sắp xếp lại ngày 2026-11-05: Admin CMS trước, admin và người học đi cặp, thêm S7.

## Lộ trình sprint

8 sprint (S0–S7), tổng 189 điểm, trung bình khoảng 24 điểm mỗi sprint. Sắp xếp lại ngày 2026-11-05 theo hai nguyên tắc:

- **Admin CMS trước, như một MVP.** Hết S0 đã có trang quản trị thật (đăng nhập, dashboard, menu trái, sinh và duyệt kịch bản); mọi tính năng sau gắn thêm vào đó, nên bạn theo dõi dự án lớn dần qua giao diện thay vì qua terminal.
- **Admin và người học đi cặp.** Tính năng có cả hai phía làm trong một story hoặc hai story liền nhau, phía admin trước, để mỗi lần merge bạn thử được một vòng trọn vẹn: làm ở admin → thấy ở trang người học.

Giá phải trả: thêm 5 story admin và phần admin trong các story pipeline (+26 điểm), nên beta lùi 2 tuần, sang 21/02/2027. Muốn giữ ngày 07/02/2027 thì cắt toàn bộ story Should/Could ở S6–S7 (xem thứ tự cắt bên dưới). Sau Sprint 1, lấy tốc độ thực tế để xếp lại.

```mermaid
gantt
  title Lộ trình 8 sprint (bắt đầu 2026-11-02)
  dateFormat YYYY-MM-DD
  axisFormat %d/%m
  section E0 Nền tảng
  S0–S1 :e0, 2026-11-02, 2026-11-29
  section E1 Admin CMS, pipeline
  S0 Admin MVP :e1a, 2026-11-02, 2026-11-15
  S1–S2 các tab pipeline :e1b, 2026-11-16, 2026-12-13
  S6 thu âm thật, video :e1c, 2027-01-25, 2027-02-07
  section E2 Thư viện, lộ trình
  S1 :e2a, 2026-11-16, 2026-11-29
  S7 :e2b, 2027-02-08, 2027-02-21
  section E3 Luyện nghe
  S1–S3 :e3, 2026-11-16, 2026-12-27
  section E4 Kiểm tra nghe
  S3–S4 :e4, 2026-12-14, 2027-01-10
  section E5 Shadowing
  S4–S6 :e5, 2026-12-28, 2027-02-07
  section E6 Chấm, phản hồi
  S4–S5 :e6, 2026-12-28, 2027-01-24
  section E7 Tiến độ, thói quen
  S6–S7 :e7, 2027-01-25, 2027-02-21
  section E8 Triển khai
  S3 staging :e8a, 2026-12-14, 2026-12-27
  S7 production :e8b, 2027-02-08, 2027-02-21
  section Mốc dùng thử
  Admin MVP :milestone, m0, 2026-11-15, 0d
  Học nghe hằng ngày :milestone, m1, 2026-12-13, 0d
  Đủ shadowing :milestone, m2, 2027-02-07, 0d
  Beta 10–20 người :milestone, m3, 2027-02-21, 0d
```

| Sprint | Thời gian | Story (theo thứ tự làm) | Điểm | Bài tích lũy | Demo cuối sprint (bạn tự dùng) |
| --- | --- | --- | --- | --- | --- |
| S0 | 02–15/11 | ~~E00-US01, E00-US03, E00-US04, E01-US01~~ (xong), E00-US02, E01-US08, E01-US09 | 26 | 5 kịch bản | **Admin MVP:** đăng nhập admin, `/admin/dashboard` có menu trái; tạo brief, sinh, sửa và duyệt kịch bản trong `/admin/lessons` |
| S1 | 16–29/11 | E01-US05, E02-US02, E01-US02, E03-US04, E00-US05 | 24 | 5 có audio | Xuất bản/gỡ bài trong admin → thấy ngay ở Thư viện; tạo audio ở tab Audio, nghe bằng trình phát của người học; ADR chọn máy chấm |
| S2 | 30/11–13/12 | E03-US03, E01-US03, E03-US01, E01-US04 | 24 | 10 | **Bắt đầu học nghe mỗi ngày:** chữ chạy, sửa timestamp trong admin; tab Chú thích → bước Từ vựng; pipeline khép kín: bài làm trong admin lên Thư viện |
| S3 | 14–27/12 | E03-US02, E03-US05, E04-US01, E04-US02, E04-US03, E08-US01 | 24 | 15 | Nghe 3 lượt, chạm từ để tra; trắc nghiệm, điền từ, chép chính tả (admin làm thử bằng cùng component); thử trên iPhone qua staging |
| S4 | 28/12–10/01 | E04-US04, E04-US06, E04-US05, E05-US01, E06-US01 | 22 | 19 | Tóm tắt chấm bằng AI, trang Cài đặt AI; màn hình kết quả bài nghe; kiểm tra micro; chấm câu qua adapter có giới hạn |
| S5 | 11–24/01 | E05-US02, E06-US02, E05-US05, E06-US05, E06-US03, E06-US04 | 21 | 23 | Nghe – nhắc lại có chấm theo từ; bảng lỗi tiếng Việt trong admin → mẹo sửa lỗi cho người học; báo chấm sai |
| S6 | 25/01–07/02 | E05-US03, E05-US04, E01-US06, E01-US07, E03-US06, E07-US04 | 22 | 27 | **Shadowing đủ 4 chế độ;** bài thu âm người thật, có video; nghe khi di chuyển; quyền riêng tư bản ghi |
| S7 | 08–21/02 | E07-US01, E07-US05, E07-US02, E07-US03, E02-US01, E02-US03, E08-US02 | 26 | 30 | **Mở beta:** tiến độ và trang Người học trong admin, sổ từ, nhắc học, onboarding, Hôm nay, production |

Thứ tự cắt giảm nếu chậm: E01-US07 → E05-US04 → E03-US06 → E07-US05 (xem người dùng thử bằng client Postgres như psql/TablePlus) → E02-US01 (dùng trình độ chỉnh tay) → E07-US03 (chỉ email). Cắt hết story Should/Could ở S6–S7 (33 điểm) thì phần Must còn lại (E05-US03, E07-US04, E07-US01, E08-US02 — 15 điểm) gói được trong S6, beta mở ngày 07/02/2027. Không cắt: E00-US05, E01-US04, E01-US08, E04-US03, E06-US01, E06-US03, E07-US04.

### Thứ tự làm <a id="thu-tu-lam"></a>

Cột "Đi cặp" là story phía bên kia của cùng tính năng. `node scripts/agents/story.mjs next` chọn theo sprint rồi tới `order` (cột #), bỏ qua story còn chờ phụ thuộc.

| # | Story | Phía | Đi cặp | Sprint |
| --- | --- | --- | --- | --- |
| 1–4 | E00-US01, E00-US03, E00-US04, E01-US01 (xong) | Nền tảng, CLI | — | S0 |
| 5 | [E00-US02](stories/E00-US02.md) Đăng nhập, hồ sơ, vai trò admin | Cả hai | E01-US08 | S0 |
| 6 | [E01-US08](stories/E01-US08.md) Khung Admin CMS | Admin | E00-US02 | S0 |
| 7 | [E01-US09](stories/E01-US09.md) Admin: brief và kịch bản | Admin | — (dữ liệu chưa tới người học) | S0 |
| 8 | [E01-US05](stories/E01-US05.md) Admin: danh sách bài, xuất bản | Admin | E02-US02 | S1 |
| 9 | [E02-US02](stories/E02-US02.md) Thư viện | Người học | E01-US05 | S1 |
| 10 | [E01-US02](stories/E01-US02.md) Audio (tab Audio) | Admin | E03-US04 | S1 |
| 11 | [E03-US04](stories/E03-US04.md) Trình phát + xem trước trong admin | Cả hai | E01-US02 | S1 |
| 12 | [E00-US05](stories/E00-US05.md) Spike máy chấm | Developer | — | S1 |
| 13 | [E03-US03](stories/E03-US03.md) Phụ đề, chữ chạy + sửa timestamp | Cả hai | — | S2 |
| 14 | [E01-US03](stories/E01-US03.md) Chú thích (tab Chú thích) | Admin | E03-US01 | S2 |
| 15 | [E03-US01](stories/E03-US01.md) Học từ trước khi nghe | Người học | E01-US03 | S2 |
| 16 | [E01-US04](stories/E01-US04.md) Bài test, đưa bài lên (tab Bài test) | Admin | E04-US01 → E04-US03 | S2 |
| 17 | [E03-US02](stories/E03-US02.md) Nghe 3 lượt | Người học | — | S3 |
| 18 | [E03-US05](stories/E03-US05.md) Chạm từ để tra | Người học | E01-US03 | S3 |
| 19–21 | [E04-US01](stories/E04-US01.md), [E04-US02](stories/E04-US02.md), [E04-US03](stories/E04-US03.md) Trắc nghiệm, điền từ, chép chính tả | Cả hai (làm thử trong admin) | E01-US04 | S3 |
| 22 | [E08-US01](stories/E08-US01.md) Staging | Developer | — | S3 |
| 23 | [E04-US04](stories/E04-US04.md) Tóm tắt chấm AI | Người học | E04-US06 | S4 |
| 24 | [E04-US06](stories/E04-US06.md) Admin: Cài đặt AI | Admin | E04-US04 | S4 |
| 25 | [E04-US05](stories/E04-US05.md) Kết quả bài nghe | Cả hai | — | S4 |
| 26 | [E05-US01](stories/E05-US01.md) Kiểm tra micro | Người học | — | S4 |
| 27 | [E06-US01](stories/E06-US01.md) Chấm câu qua adapter | Cả hai | Cài đặt AI | S4 |
| 28 | [E05-US02](stories/E05-US02.md) Nghe – nhắc lại | Người học | E01-US04 (câu shadowing) | S5 |
| 29 | [E06-US02](stories/E06-US02.md) Lỗi theo từ và âm | Cả hai | Cài đặt AI | S5 |
| 30 | [E05-US05](stories/E05-US05.md) So sánh bản ghi | Người học | — | S5 |
| 31 | [E06-US05](stories/E06-US05.md) Admin: bảng lỗi tiếng Việt | Admin | E06-US03 | S5 |
| 32 | [E06-US03](stories/E06-US03.md) Mẹo sửa lỗi tiếng Việt | Người học | E06-US05 | S5 |
| 33 | [E06-US04](stories/E06-US04.md) Báo chấm sai | Cả hai | — | S5 |
| 34 | [E05-US03](stories/E05-US03.md) Shadow có chữ | Người học | — | S6 |
| 35 | [E05-US04](stories/E05-US04.md) Shadow không chữ, cả đoạn | Người học | — | S6 |
| 36 | [E01-US06](stories/E01-US06.md) Nhập bài thu thật | Cả hai | E01-US07 | S6 |
| 37 | [E01-US07](stories/E01-US07.md) Video | Cả hai | E01-US06 | S6 |
| 38 | [E03-US06](stories/E03-US06.md) Nghe khi di chuyển | Người học | — | S6 |
| 39 | [E07-US04](stories/E07-US04.md) Quyền riêng tư | Cả hai | — | S6 |
| 40 | [E07-US01](stories/E07-US01.md) Trang tiến độ | Người học | E07-US05 | S7 |
| 41 | [E07-US05](stories/E07-US05.md) Admin: người học, chỉ số beta | Admin | E07-US01 | S7 |
| 42 | [E07-US02](stories/E07-US02.md) Sổ từ | Người học | — | S7 |
| 43 | [E07-US03](stories/E07-US03.md) Mục tiêu ngày, nhắc học | Cả hai | — | S7 |
| 44 | [E02-US01](stories/E02-US01.md) Onboarding, xếp trình độ | Cả hai | — | S7 |
| 45 | [E02-US03](stories/E02-US03.md) Hôm nay | Người học | — | S7 |
| 46 | [E08-US02](stories/E08-US02.md) Production | Developer | — | S7 |

## Definition of Done, kiểm thử và đo lường

Một story chỉ xong khi bạn đã tự dùng nó trên điện thoại thật, không chỉ khi code merge.

### Definition of Done

- [ ] Mọi AC đạt và được đánh dấu trong issue
- [ ] Bạn đã tự đi hết mục **User journey** của story trên giao diện, cả phía Admin và phía Người học, theo dòng "Bạn tự kiểm tra được" ở mục Kỳ vọng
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
| Admin gọi pipeline Python từ Next.js lỗi vì môi trường máy (uv, đường dẫn, Windows) | Nút chạy trong admin báo lỗi trong khi CLI chạy được | Admin chỉ gọi đúng lệnh CLI và hiện nguyên log; CLI luôn là đường dự phòng; test chạy nút trên Windows ở E01-US09 |
| Phần admin phình to, làm chậm phần người học | Story admin vượt ước lượng 2 sprint liền | Giữ tab admin ở mức xem, sửa, chạy; việc hiếm làm (sửa cấu hình, xem bảng) dùng client Postgres (psql, TablePlus, DBeaver) |
| Bỏ học khi bận việc | Hai tuần liên tiếp dưới 3 ngày học | Hạ mục tiêu xuống 10 phút; dùng chế độ nghe khi di chuyển làm mức tối thiểu |

## Việc cần làm tuần này

Tuần 2 (9–15/11/2026) khép lại S0 bằng Admin MVP: từ cuối tuần, mọi việc sản xuất bài làm trên giao diện.

- [x] Tạo monorepo và CI, chạy toàn bộ ở local (E00-US01); deploy Vercel và Postgres/kho file staging/production chuyển sang E08 (Supabase bỏ ngày 2026-11-07, ADR 0003)
- [x] Viết JSON Schema cho `lesson.json` trong `packages/lesson-schema`
- [x] Viết 3 template prompt kịch bản (A2, B1, B2) và 3 kịch bản mẫu đầu tiên (E01-US01)
- [ ] Làm E00-US02 → E01-US08 → E01-US09 (Admin MVP); dùng chính form brief trong admin để viết 2 brief còn lại: demo tính năng, small talk đầu buổi họp
- [ ] Tìm một người duyệt kịch bản (giáo viên tự do hoặc đồng nghiệp tiếng Anh tốt)
- [ ] Chọn dịch vụ TTS có gói miễn phí và sự kiện word boundary, tạo tài khoản, chọn giọng Mỹ, Anh, Ấn Độ, Singapore (đầu vào cho E01-US02)
- [ ] Ghi tay nhật ký 3 cuộc họp tuần này: câu nào nghe không ra, vì sao — đây là đầu vào cho kịch bản và cho bảng lỗi tiếng Việt
