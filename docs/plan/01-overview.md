# Tổng quan: mục tiêu, persona, phạm vi

> Nguồn: tài liệu "Kế hoạch xây dựng Luyện nghe + Shadowing" (Claude Docs), chuyển sang markdown ngày 2026-11-01.
> Từ nay **bản trong repo là bản chuẩn**; sửa kế hoạch bằng PR.

## Tóm tắt

Mục tiêu: sau 16 tuần có một ứng dụng web Luyện nghe + Shadowing mà chính bạn dùng mỗi ngày 15–20 phút, với 30 bài học về tiếng Anh công sở, và mở cho 10–20 người dùng thử. Kế hoạch giả định bạn làm một mình, bán thời gian khoảng 15–20 giờ mỗi tuần, chia sprint 2 tuần, bắt đầu thứ Hai 2/11/2026.

Bốn mốc chính (sắp xếp lại ngày 2026-11-05, xem [05-roadmap.md](05-roadmap.md)):

| Mốc | Thời điểm | Bạn dùng được gì |
| --- | --- | --- |
| Admin MVP | Cuối tuần 2 (15/11/2026) | Trang quản trị: đăng nhập admin, dashboard, menu trái; tạo brief, sinh và duyệt kịch bản trên giao diện |
| Dùng thử phần nghe | Cuối tuần 6 (13/12/2026) | Thư viện 10 bài làm trọn trong admin, trình phát, phụ đề chữ chạy, học từ trước khi nghe; nghe 3 lượt và bài test thêm ở tuần 8 |
| Dùng thử shadowing | Cuối tuần 14 (07/02/2027) | Bài test nghe, 4 chế độ shadowing, chấm phát âm, mẹo sửa lỗi tiếng Việt |
| Beta 10–20 người | Cuối tuần 16 (21/02/2027) | Tiến độ, sổ từ, nhắc học, 30 bài; admin theo dõi người dùng thử |

Nguyên tắc xuyên suốt: có Admin CMS trước, rồi mỗi tính năng làm phía admin và phía người học trong một story hoặc hai story liền nhau, để mỗi lần merge bạn thử được một vòng trọn vẹn trên giao diện; làm phần nghe trước vì không phụ thuộc máy chấm; nội dung được sản xuất song song với code ngay từ tuần 1, trên chính trang quản trị; mỗi sprint kết thúc bằng một thứ bạn tự dùng được.

Backlog gồm 9 epic, 46 user story. Ước lượng là tương đối, cần chỉnh theo tốc độ thực tế sau Sprint 1.

## Persona và bối cảnh

Người dùng đầu tiên là chính bạn: người đi làm trong một tập đoàn toàn cầu, đọc và viết tiếng Anh được nhưng nghe không kịp trong cuộc họp và thiếu tự tin khi phát âm. Đây là lợi thế: bạn vừa là người viết yêu cầu, vừa là người kiểm thử khắt khe nhất.

### Persona chính: "Người đi làm ở môi trường quốc tế"

| Thuộc tính | Mô tả |
| --- | --- |
| Trình độ | Đọc khoảng B1–B2, nghe khoảng A2–B1, nói A2–B1 |
| Tình huống cần nhất | Daily standup, họp dự án với đồng nghiệp nước ngoài, demo, gọi điện với khách hàng, small talk đầu buổi họp |
| Giọng cần quen | Mỹ, Anh và nhiều giọng không bản ngữ: Ấn Độ, Singapore, châu Âu |
| Thời gian học | 15–20 phút mỗi ngày: trên đường đi làm, giờ nghỉ trưa, buổi tối |
| Thiết bị | Điện thoại khi di chuyển (chủ yếu nghe), laptop và tai nghe khi luyện nói |
| Vấn đề nghe | Biết từ khi đọc nhưng không nhận ra khi nghe vì nối âm, nuốt âm, tốc độ và giọng lạ |
| Vấn đề phát âm | Thiếu âm cuối, trọng âm sai, đọc rời từng từ, ngữ điệu phẳng |
| Động lực | Cao lúc đầu, dễ giảm khi bận việc; cần thấy tiến bộ bằng số liệu |

### Hành vi và hệ quả cho sản phẩm

| Hành vi | Hệ quả cho thiết kế |
| --- | --- |
| Học theo phiên ngắn, hay bị ngắt | Một bài trọn trong 10–15 phút; lưu vị trí để quay lại đúng câu đang học |
| Nghe trên điện thoại khi di chuyển, không nói được | Có chế độ chỉ nghe, điều khiển từ màn hình khóa; phần shadowing để dành lúc có tai nghe |
| Đọc hiểu tốt hơn nghe hiểu | Bài test nhắm vào chỗ khó nghe (âm nối, từ chức năng, âm cuối), không chỉ nghĩa từ |
| Ngại nói, sợ sai | Luyện riêng tư với máy; chấm điểm khích lệ; luôn cho thấy tiến bộ trong buổi |
| Không biết mình sai ở đâu | Phản hồi đến từng từ và âm, giải thích bằng tiếng Việt |
| Dễ chọn bài quá khó rồi nản | Gợi ý bài vừa sức mỗi ngày thay vì tự lục kho |
| Học từ rồi quên | Từ gặp trong bài đổ về sổ từ, ôn bằng lặp lại ngắt quãng |
| Bận việc thì bỏ cả tuần | Mục tiêu ngày nhỏ, streak, nhắc học; quay lại không bị "phạt" |

## Phạm vi MVP

MVP gồm vòng học trọn vẹn trên một bài: học từ trước → nghe 3 lượt → làm bài test → shadowing → xem tiến độ. Mọi thứ không phục vụ vòng này để sau.

| Trong MVP | Chưa làm |
| --- | --- |
| Thư viện bài theo chủ đề, trình độ, giọng | Hội thoại với AI |
| Học từ trước khi nghe, nghe 3 lượt, phụ đề 3 chế độ | Người dùng tự tải video YouTube lên để học |
| Trắc nghiệm, điền từ, chép chính tả, tóm tắt chấm bằng AI | Bảng xếp hạng, tính năng cộng đồng |
| 4 chế độ shadowing, chấm phát âm, mẹo sửa lỗi tiếng Việt | So sánh đường ngữ điệu (để giai đoạn sau MVP) |
| Tiến độ, sổ từ ôn ngắt quãng, streak, nhắc học | Thanh toán, gói trả phí |
| Admin CMS (dashboard, menu trái, mỗi tính năng một trang con) và pipeline sản xuất bài chạy từ đó | App iOS/Android gốc (dùng PWA) |
| Video cho một phần bài học | Video cho mọi bài |

Nguyên tắc:

- **Audio là trung tâm.** Mọi bài có audio, transcript có timestamp từng từ; video là lớp hiển thị thêm, dùng chung timestamp.
- **Nội dung là dữ liệu.** Mỗi bài là một gói JSON + file media theo một schema cố định; ứng dụng chỉ đọc gói, không có logic riêng cho từng bài.
- **Chi phí AI chỉ phát sinh khi người học tạo ra dữ liệu.** Audio, từ vựng, bài test được sinh một lần lúc sản xuất; lúc học chỉ gọi AI để chấm phát âm và chấm tóm tắt.
- **Bản quyền rõ ràng từ ngày đầu.** Mỗi bài lưu nguồn và giấy phép; không có giấy phép dùng thương mại thì không xuất bản.
