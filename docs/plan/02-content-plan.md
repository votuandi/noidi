# Kế hoạch tài nguyên bài học

> Nguồn: tài liệu "Kế hoạch xây dựng Luyện nghe + Shadowing" (Claude Docs), chuyển sang markdown ngày 2026-11-01.
> Từ nay **bản trong repo là bản chuẩn**; sửa kế hoạch bằng PR.

Mục tiêu: 15 bài trước tuần 6, 30 bài trước tuần 14, sau đó 2–3 bài mỗi tuần. Khoảng 80% bài sản xuất bằng TTS từ kịch bản được duyệt (khoảng 45 phút mỗi bài), 20% là thu âm người thật để có giọng không bản ngữ và lời nói tự nhiên.

## 1. Đặc tả một gói bài học

Mỗi bài là một thư mục gồm file media và một file `lesson.json` theo schema cố định.

| Thành phần | Nội dung | Định dạng | Cách tạo |
| --- | --- | --- | --- |
| Metadata | Tiêu đề, chủ đề, tình huống, CEFR, giọng, thời lượng, tốc độ (từ/phút), nguồn, giấy phép | JSON | Brief + đo tự động |
| Audio | Một file cho cả bài, đã chuẩn hóa âm lượng | WAV gốc; M4A (AAC) để phát | TTS hoặc thu âm |
| Video (tùy chọn) | Cùng dòng thời gian với audio | MP4 (H.264) | Thu hình hoặc dựng tự động |
| Transcript | Câu → từ, mỗi từ có thời điểm bắt đầu/kết thúc, người nói | JSON | Từ TTS hoặc căn thời gian |
| Chú thích | IPA, trọng âm, nối âm, dạng yếu (weak form), bản dịch tiếng Việt từng câu | JSON | Tự động + duyệt |
| Từ vựng trước khi nghe | 6–10 mục: từ/cụm, IPA, nghĩa tiếng Việt, câu ví dụ trong bài, đoạn audio của từ | JSON | LLM + duyệt |
| Điểm phát âm trọng tâm | 1–2 điểm, ví dụ âm cuối /s/, nối âm phụ âm–nguyên âm | JSON | LLM theo brief |
| Bài test | 3–5 trắc nghiệm, 6–10 chỗ điền từ, 3–5 câu chép chính tả, đề tóm tắt + ý chính + bài mẫu | JSON | LLM + luật kiểm tra + duyệt |
| Câu shadowing trọng tâm | 5–8 câu chứa điểm phát âm trọng tâm | Tham chiếu id câu | LLM gợi ý + duyệt |

Độ dài và tốc độ theo trình độ (hướng dẫn ban đầu):

| Trình độ | Thời lượng | Tốc độ nói | Độ dài câu |
| --- | --- | --- | --- |
| A2 | 45–90 giây | 110–130 từ/phút | Tối đa khoảng 12 từ |
| B1 | 60–120 giây | 130–150 từ/phút | Tối đa khoảng 18 từ |
| B2 | 90–180 giây | 150–170 từ/phút | Tự nhiên, có ngập ngừng, nói chen |

## 2. Ma trận 30 bài đầu tiên

Tập trung vào đúng tình huống bạn gặp ở công ty, để mỗi bài học xong dùng được ngay hôm sau.

| Nhóm chủ đề | Số bài | Ví dụ tình huống |
| --- | --- | --- |
| Họp và công việc hằng ngày | 12 | Báo cáo trong daily standup; xin dời deadline; hỏi lại khi chưa nghe rõ; tóm tắt quyết định cuối buổi họp |
| Trình bày và khách hàng | 6 | Demo tính năng; trả lời câu hỏi sau thuyết trình; gọi điện xác nhận yêu cầu |
| Small talk và quan hệ đồng nghiệp | 6 | Chào đầu buổi họp online; nói về cuối tuần; giới thiệu bản thân với team mới |
| Tin công nghệ, kinh doanh | 6 | Bản tin ngắn về AI, sản phẩm, thị trường — dạng độc thoại |

Phân bổ trình độ: 8 bài A2, 14 bài B1, 8 bài B2. Phân bổ giọng: 10 Mỹ, 6 Anh, 5 Ấn Độ, 4 Singapore, 2 Úc, 3 giọng châu Âu thu âm người thật.

## 3. Nguồn nội dung

| Nguồn | Dùng cho | Giấy phép | Lưu ý |
| --- | --- | --- | --- |
| Kịch bản tự viết bằng LLM + TTS nhiều giọng | Phần lớn bài, nhất là tình huống công sở | Của bạn; kiểm tra điều khoản thương mại của nhà cung cấp TTS | Chọn nhà cung cấp có giọng Ấn Độ, Singapore (ví dụ Azure có nhiều giọng tiếng Anh theo vùng — kiểm tra danh sách hiện hành) |
| Tình huống thật ở công ty, viết lại thành kịch bản | Bài sát thực tế nhất | Của bạn | Bỏ hết tên người, tên dự án, thông tin nội bộ |
| Thu âm đồng nghiệp hoặc bạn bè nói tiếng Anh | Giọng châu Âu, giọng tự nhiên có ngập ngừng | Cần văn bản đồng ý cho phép dùng thương mại | Mỗi người đọc 2–3 kịch bản; thu bằng micro tử tế, phòng yên tĩnh |
| Thuê người lồng tiếng tự do | Bổ sung giọng khi cần | Hợp đồng ghi rõ quyền dùng thương mại | Dùng khi đã qua beta |
| Nội dung public domain | Bản tin, bài đọc tham khảo | Kiểm tra từng bài | Ví dụ phần lớn nội dung do VOA tự sản xuất; ít tình huống công sở |
| Video/podcast có giấy phép CC BY | Nội dung thời sự | Chỉ CC BY hoặc CC BY-SA, ghi công tác giả | Loại bỏ mọi giấy phép có NC (phi thương mại) hoặc ND (không phái sinh) |

Không dùng: video YouTube tải về, podcast thương mại, bài nghe từ sách giáo trình, dù chỉ để thử.

## 4. Pipeline sản xuất

Pipeline là một bộ lệnh dòng lệnh (CLI) Python chạy trên máy bạn, nội dung lưu trong git để có lịch sử phiên bản. Từ S0 bạn làm các bước này trong Admin CMS: trang `/admin/lessons/[slug]` có một tab cho mỗi bước (Brief · Kịch bản · Audio · Chú thích · Bài test · Đưa lên), mỗi tab gọi đúng lệnh CLI tương ứng khi app chạy ở máy local. CLI vẫn dùng được song song.

1. **Brief:** tạo `brief.yaml` gồm chủ đề, tình huống, trình độ, giọng, số người nói, điểm phát âm trọng tâm.
2. **Sinh kịch bản:** LLM viết kịch bản theo template prompt cho từng trình độ; xuất JSON gồm lời thoại theo người nói, từ vựng mục tiêu, 3–5 ý chính.
3. **Kiểm tra tự động:** số từ, độ dài câu, tỷ lệ từ hiếm (dựa trên bảng tần suất từ), tốc độ dự kiến so với bảng ở mục 1.
4. **Duyệt kịch bản:** một người có tiếng Anh tốt duyệt độ tự nhiên — giáo viên tự do hoặc đồng nghiệp — khoảng 10 kịch bản mỗi giờ. Bạn không nên là người duyệt duy nhất về độ tự nhiên.
5. **Tạo audio:** TTS từng câu theo giọng của người nói, dùng SSML để chỉnh tốc độ, ngắt nghỉ; lấy timestamp từng từ từ sự kiện word boundary của TTS nên không cần căn thời gian riêng. Với audio thu thật: khử ồn, chuyển thành chữ và căn thời gian bằng WhisperX, rồi sửa transcript bằng tay.
6. **Hậu kỳ:** chuẩn hóa âm lượng (khoảng −16 LUFS), cắt khoảng lặng thừa, xuất M4A.
7. **Chú thích:** IPA từ từ điển phát âm CMUdict, thêm g2p cho từ ngoài từ điển; trọng âm; nối âm theo luật phụ âm cuối + nguyên âm đầu; dạng yếu của từ chức năng; dịch tiếng Việt từng câu bằng LLM.
8. **Sinh bài test:** LLM sinh theo schema, sau đó luật kiểm tra tự động (mục 5 bên dưới).
9. **Đóng gói và kiểm tra schema:** tạo `lesson.json`, kiểm tra bằng JSON Schema; lỗi thì dừng.
10. **Tải lên:** tab Đưa lên (hoặc CLI) đẩy media lên storage và dữ liệu vào DB với trạng thái `draft`.
11. **Duyệt cuối trong trang quản trị:** nghe thử, xem chữ chạy, làm thử bài test, rồi bấm xuất bản.

## 5. Thiết kế bài test

Bài test phải đo **khả năng nghe**, không đo khả năng đọc hay đoán nghĩa.

| Loại | Số lượng | Luật thiết kế |
| --- | --- | --- |
| Trắc nghiệm | 3–5 câu | 1 câu ý chính, 2–3 câu chi tiết, 1 câu suy luận (B1 trở lên); 4 phương án; phương án nhiễu dùng từ có âm gần giống hoặc có xuất hiện trong bài; mỗi câu gắn mốc thời gian chứa đáp án để phát lại |
| Điền từ | 6–10 chỗ trống | Chọn chỗ khó nghe: âm cuối -s/-ed, từ chức năng đọc yếu (to, for, can, of), cụm nối âm, số và tên riêng; mỗi chỗ trống có danh sách đáp án chấp nhận được |
| Chép chính tả | 3–5 câu | Câu 8–15 từ chứa điểm phát âm trọng tâm; được nghe tối đa 3 lần mỗi câu |
| Tóm tắt | 1 đề | 3–5 ý chính có trọng số; bài mẫu 40–60 từ; A2 được viết bằng tiếng Việt, B1 trở lên viết bằng tiếng Anh |

Luật kiểm tra tự động: đáp án điền từ phải có trong transcript đúng vị trí; đáp án trắc nghiệm phải được chứng minh bằng một câu trong transcript; không có hai phương án trùng nghĩa; ý chính của đề tóm tắt phải phủ toàn bài.

## 6. Video

Video giúp nhìn khẩu hình khi shadowing, nhưng tốn công nhất. Trong MVP chỉ làm cho 5–6 bài:

- **Thu hình người thật** cho các bài thu âm đồng nghiệp: quay chính diện, thấy rõ miệng, cùng lúc với audio.
- **Video dựng tự động** từ timestamp (nền + chữ chạy + tên người nói) bằng Remotion hoặc ffmpeg, cho bài TTS cần hiển thị trên mạng xã hội.
- **Avatar AI** chỉ thử nghiệm 1–2 bài; kiểm tra quyền thương mại, chi phí và độ khớp khẩu hình trước khi dùng rộng.

## 7. Kiểm duyệt trước khi xuất bản

- [ ] Nghe hết bài: không đọc sai, không vấp, giọng đúng người nói
- [ ] Chữ chạy khớp tiếng, không lệch quá 100 ms ở 3 vị trí bất kỳ
- [ ] Bản dịch tiếng Việt đúng nghĩa trong ngữ cảnh công việc
- [ ] Làm thử toàn bộ bài test, mọi đáp án đều đúng và nghe ra được
- [ ] Nguồn và giấy phép đã điền
- [ ] Không có thông tin nội bộ công ty

## 8. Ví dụ rút gọn `lesson.json`

```json
{
  "id": "standup-delay-b1",
  "title": "Báo trễ tiến độ trong daily standup",
  "topic": "meetings", "cefr": "B1", "accent": "en-IN",
  "durationMs": 74200, "wpm": 138,
  "source": "original-tts", "license": "owned",
  "media": { "audio": "audio.m4a", "video": null },
  "focus": ["final-s", "linking-cv"],
  "segments": [
    { "id": "s1", "speaker": "A", "startMs": 0, "endMs": 3120,
      "text": "Yesterday I finished the login flow.",
      "vi": "Hôm qua tôi đã làm xong luồng đăng nhập.",
      "words": [{ "t": "Yesterday", "s": 0, "e": 610, "ipa": "ˈjestərdeɪ" }],
      "shadow": true }
  ],
  "vocab": [{ "term": "push back", "vi": "lùi lại (hạn)", "segmentId": "s4" }],
  "tests": { "mcq": [], "gaps": [], "dictation": [], "summary": {} }
}
```
