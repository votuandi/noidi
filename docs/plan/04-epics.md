# Epic và user story

> Nguồn: tài liệu "Kế hoạch xây dựng Luyện nghe + Shadowing" (Claude Docs), chuyển sang markdown ngày 2026-11-01.
> Từ nay **bản trong repo là bản chuẩn**; sửa kế hoạch bằng PR.
> Sắp xếp lại ngày 2026-11-05: Admin CMS làm trước như MVP; mỗi tính năng làm phần admin và phần người học trong cùng story hoặc hai story liền nhau.

## Bản đồ epic

9 epic, 46 user story, xếp vào 8 sprint 2 tuần (S0–S7). Thứ tự làm từng story nằm ở [05-roadmap.md](05-roadmap.md#thu-tu-lam).

| Epic | Mục tiêu | Story | Sprint |
| --- | --- | --- | --- |
| E0 Nền tảng kỹ thuật | Môi trường, đăng nhập và vai trò admin, dữ liệu, đo lường; chốt máy chấm phát âm | E00-US01 → E00-US05 | S0–S1 |
| E1 Admin CMS và pipeline nội dung | Khung admin; từ brief ra bài đã xuất bản, làm từng bước trong `/admin/lessons` | E01-US01 → E01-US09 | S0–S2, S6 |
| E2 Thư viện và lộ trình | Tìm đúng bài vừa sức; mỗi ngày có bài gợi ý | E02-US01 → E02-US03 | S1, S7 |
| E3 Trình phát và luyện nghe | Học từ trước, nghe 3 lượt, phụ đề, tra từ, nghe khi di chuyển | E03-US01 → E03-US06 | S1–S3, S6 |
| E4 Kiểm tra nghe | Trắc nghiệm, điền từ, chép chính tả, tóm tắt chấm bằng AI; Cài đặt AI trong admin | E04-US01 → E04-US06 | S3–S4 |
| E5 Shadowing | 4 chế độ shadowing, ghi âm, so sánh | E05-US01 → E05-US05 | S4–S6 |
| E6 Chấm phát âm và phản hồi | Điểm theo từ và âm, mẹo sửa bằng tiếng Việt; bảng lỗi và báo chấm sai trong admin | E06-US01 → E06-US05 | S4–S5 |
| E7 Tiến độ, sổ từ, thói quen | Thấy tiến bộ, ôn từ, giữ nhịp học, kiểm soát dữ liệu giọng; admin xem người dùng thử | E07-US01 → E07-US05 | S6–S7 |
| E8 Triển khai | Staging HTTPS để thử trên điện thoại thật; production và quay về bản trước khi mở beta | E08-US01 → E08-US02 | S3, S7 |

## Quy ước

**Mỗi user story có:**

- **Mô tả:** Là… tôi muốn… để…
- **Kỳ vọng:** giá trị nhận được, đo bằng gì; và dòng **Bạn tự kiểm tra được** — các bước cụ thể trên giao diện (URL, nút, kết quả nhìn thấy) để bạn tự thử khi story xong.
- **User journey:** các bước người dùng đi qua, tách **Admin** và **Người học** (story nền tảng ghi **Developer**). Phía nào không đổi thì ghi rõ "Không đổi".
- **Tiêu chí chấp nhận** (AC, kiểm thử được), ưu tiên (Must/Should/Could), ước lượng (story point), phụ thuộc.
- Frontmatter có `order`: thứ tự toàn cục, `story.mjs next` dùng sau sprint.

**Đi cặp admin ↔ người học:** tính năng nào có cả hai phía thì làm trong cùng một story, hoặc hai story liền nhau trong thứ tự làm, phía admin trước để có dữ liệu thử. Dòng đầu mỗi story ghi "Đi cặp: …".

**Admin CMS:** `/admin` chuyển sang `/admin/dashboard`; menu bên trái; mỗi tính năng là một trang con. Menu chỉ có mục đã làm xong:

| Mục menu | Trang | Có từ story |
| --- | --- | --- |
| Tổng quan | `/admin/dashboard` | [E01-US08](stories/E01-US08.md); các story sau thêm ô số liệu |
| Bài học | `/admin/lessons`, `/admin/lessons/new`, `/admin/lessons/[slug]` (tab Brief · Kịch bản · Audio · Chú thích · Bài test · Đưa lên), `/admin/lessons/[slug]/preview` | E01-US08 (xem), [E01-US09](stories/E01-US09.md) (brief, kịch bản), [E01-US05](stories/E01-US05.md) (xuất bản), [E01-US02](stories/E01-US02.md), [E01-US03](stories/E01-US03.md), [E01-US04](stories/E01-US04.md) (các tab), [E03-US04](stories/E03-US04.md) (xem trước) |
| Cài đặt AI | `/admin/settings/ai` | [E04-US06](stories/E04-US06.md); thêm phần chấm phát âm ở [E06-US01](stories/E06-US01.md), [E06-US02](stories/E06-US02.md) |
| Lỗi phát âm | `/admin/error-rules` | [E06-US05](stories/E06-US05.md) |
| Báo chấm sai | `/admin/score-reports` | [E06-US04](stories/E06-US04.md) |
| Người học | `/admin/learners` | [E07-US05](stories/E07-US05.md) |
| Xếp trình độ | `/admin/placement` | [E02-US01](stories/E02-US01.md) |

**Quy ước ID:** ID chuẩn là `E<epic 2 số>-US<story 2 số>`, ví dụ `E01-US02`. Tài liệu gốc dùng `US-102` (epic 1, story 02) — hai cách viết là một. Lệnh `/run-story` nhận cả hai. ID không đổi khi story đổi sprint; story mới lấy số tiếp theo trong epic.

## E00 · Nền tảng kỹ thuật <a id="e00"></a>

Kết quả của epic: app đăng nhập được, có vai trò admin, lưu được dữ liệu an toàn, đo được hành vi, và một quyết định có số liệu về máy chấm phát âm. Tổng ước lượng: 18 điểm.

| ID | Story | Ưu tiên | Điểm | Sprint | Phụ thuộc |
| --- | --- | --- | --- | --- | --- |
| [E00-US01](stories/E00-US01.md) | Khởi tạo dự án và triển khai tự động | Must | 3 | S0 | — |
| [E00-US03](stories/E00-US03.md) | Cơ sở dữ liệu, lưu trữ và phân quyền | Must | 5 | S0 | E00-US01 |
| [E00-US04](stories/E00-US04.md) | Đo lường hành vi và theo dõi lỗi | Should | 2 | S0 | E00-US01 |
| [E00-US02](stories/E00-US02.md) | Đăng nhập, hồ sơ học và vai trò admin | Must | 3 | S0 | E00-US03 |
| [E00-US05](stories/E00-US05.md) | Spike: kiểm chứng máy chấm phát âm với giọng của bạn | Must | 5 | S1 | E01-US02 |

## E01 · Admin CMS và pipeline sản xuất nội dung <a id="e01"></a>

Kết quả của epic: một Admin CMS có dashboard và menu trái; trong `/admin/lessons`, đi từ form brief tới bài đã xuất bản qua các tab, mỗi bước bấm một nút, khoảng 45 phút công sức cho một bài TTS. Pipeline Python vẫn là nơi xử lý; admin gọi nó khi chạy ở máy local, CLI vẫn dùng được. Tổng ước lượng: 48 điểm.

| ID | Story | Ưu tiên | Điểm | Sprint | Phụ thuộc |
| --- | --- | --- | --- | --- | --- |
| [E01-US01](stories/E01-US01.md) | Sinh kịch bản từ brief (CLI) | Must | 5 | S0 | — |
| [E01-US08](stories/E01-US08.md) | Khung Admin CMS: dashboard và menu trái | Must | 3 | S0 | E00-US02 |
| [E01-US09](stories/E01-US09.md) | Admin: tạo brief và sinh kịch bản | Must | 5 | S0 | E01-US08, E01-US01 |
| [E01-US05](stories/E01-US05.md) | Admin: danh sách bài, duyệt và xuất bản | Must | 3 | S1 | E01-US08 |
| [E01-US02](stories/E01-US02.md) | Tạo audio và timestamp từng từ (tab Audio) | Must | 8 | S1 | E01-US09 |
| [E01-US03](stories/E01-US03.md) | Chú thích ngôn ngữ và từ vựng (tab Chú thích) | Must | 8 | S2 | E01-US02, E03-US03 |
| [E01-US04](stories/E01-US04.md) | Sinh bài test và đưa bài lên (tab Bài test) | Must | 8 | S2 | E01-US03, E01-US05 |
| [E01-US06](stories/E01-US06.md) | Nhập bài từ audio thu thật | Should | 5 | S6 | E01-US02, E01-US03, E01-US04 |
| [E01-US07](stories/E01-US07.md) | Video cho bài học | Could | 3 | S6 | E01-US06, E03-US02 |

## E02 · Thư viện và lộ trình <a id="e02"></a>

Kết quả của epic: mở app là biết hôm nay học bài nào, và bài đó vừa sức. Tổng ước lượng: 11 điểm.

| ID | Story | Ưu tiên | Điểm | Sprint | Phụ thuộc |
| --- | --- | --- | --- | --- | --- |
| [E02-US02](stories/E02-US02.md) | Thư viện bài và bộ lọc | Must | 3 | S1 | E01-US05, E00-US02 |
| [E02-US01](stories/E02-US01.md) | Onboarding và bài xếp trình độ | Should | 5 | S7 | E00-US02, E04-US03, E06-US01 |
| [E02-US03](stories/E02-US03.md) | Bài gợi ý hôm nay | Should | 3 | S7 | E02-US02, E07-US01, E07-US02 |

## E03 · Trình phát và luyện nghe <a id="e03"></a>

Kết quả của epic: một bài học có thanh bước cố định — Từ vựng → Nghe lượt 1 → Nghe lượt 2 → Nghe lượt 3 → Bài test → Shadowing → Tổng kết — trong đó các bước nghe hoàn chỉnh. Admin xem trước bài bằng chính các component này. Tổng ước lượng: 24 điểm.

| ID | Story | Ưu tiên | Điểm | Sprint | Phụ thuộc |
| --- | --- | --- | --- | --- | --- |
| [E03-US04](stories/E03-US04.md) | Điều khiển phát: tốc độ, từng câu, lặp lại | Must | 5 | S1 | E02-US02, E01-US02 |
| [E03-US03](stories/E03-US03.md) | Phụ đề nhiều chế độ và chữ chạy theo từ | Must | 5 | S2 | E03-US04 |
| [E03-US01](stories/E03-US01.md) | Học từ khó trước khi nghe | Must | 3 | S2 | E01-US03, E03-US04 |
| [E03-US02](stories/E03-US02.md) | Nghe 3 lượt có hướng dẫn | Must | 5 | S3 | E03-US03, E03-US04 |
| [E03-US05](stories/E03-US05.md) | Chạm từ để tra và lưu | Should | 3 | S3 | E03-US03, E01-US03 |
| [E03-US06](stories/E03-US06.md) | Nghe khi di chuyển | Should | 3 | S6 | E03-US04 |

## E04 · Kiểm tra nghe <a id="e04"></a>

Kết quả của epic: sau 3 lượt nghe, người học biết chính xác mình nghe sót ở đâu và vì sao — âm cuối, từ đọc yếu, nối âm hay tốc độ. Admin làm thử mọi bài test bằng chính component của người học và chọn model AI chấm có số liệu. Tổng ước lượng: 27 điểm.

| ID | Story | Ưu tiên | Điểm | Sprint | Phụ thuộc |
| --- | --- | --- | --- | --- | --- |
| [E04-US01](stories/E04-US01.md) | Trắc nghiệm có phát lại đoạn chứa đáp án | Must | 3 | S3 | E01-US04, E03-US04 |
| [E04-US02](stories/E04-US02.md) | Điền từ vào chỗ trống | Must | 5 | S3 | E01-US04, E03-US04 |
| [E04-US03](stories/E04-US03.md) | Chép chính tả từng câu | Must | 5 | S3 | E01-US04, E03-US04 |
| [E04-US04](stories/E04-US04.md) | Tóm tắt bài và chấm bằng AI | Must | 8 | S4 | E01-US04 |
| [E04-US06](stories/E04-US06.md) | Admin: cài đặt AI và bộ kiểm thử chấm tóm tắt | Must | 3 | S4 | E04-US04, E01-US09 |
| [E04-US05](stories/E04-US05.md) | Kết quả bài nghe | Must | 3 | S4 | E04-US01, E04-US02, E04-US03, E04-US04 |

## E05 · Shadowing <a id="e05"></a>

Kết quả của epic: 4 chế độ shadowing từ dễ đến khó chạy trên cùng một bài, luồng rảnh tay (không phải bấm ghi/dừng cho từng câu). Tổng ước lượng: 19 điểm.

| Chế độ | Cách làm | Mặc định cho |
| --- | --- | --- |
| Nghe – nhắc lại | Phát một câu, tự dừng, người học nói lại | Mọi trình độ, bước đầu của mọi bài |
| Shadow có chữ | Nói đồng thời với audio, chữ sáng theo từ | A2 trở lên |
| Shadow không chữ | Nói đồng thời, ẩn transcript | B1 trở lên |
| Shadow cả đoạn | Nói liền một mạch cả bài, so với lần đầu | B1 trở lên, bước cuối |

| ID | Story | Ưu tiên | Điểm | Sprint | Phụ thuộc |
| --- | --- | --- | --- | --- | --- |
| [E05-US01](stories/E05-US01.md) | Kiểm tra micro và tai nghe | Must | 3 | S4 | E00-US01 |
| [E05-US02](stories/E05-US02.md) | Nghe – nhắc lại từng câu | Must | 5 | S5 | E05-US01, E06-US01 |
| [E05-US05](stories/E05-US05.md) | Nghe lại và so sánh bản ghi | Must | 3 | S5 | E06-US01 |
| [E05-US03](stories/E05-US03.md) | Shadow có chữ, đồng thời | Must | 5 | S6 | E05-US02, E03-US03 |
| [E05-US04](stories/E05-US04.md) | Shadow không chữ và shadow cả đoạn | Should | 3 | S6 | E05-US03 |

## E06 · Chấm phát âm và phản hồi <a id="e06"></a>

Kết quả của epic: mỗi lần nói, người học biết sai từ nào, sai âm nào, và sửa thế nào — giải thích bằng tiếng Việt. Admin soạn và duyệt bảng lỗi, xem báo cáo chấm sai. Tổng ước lượng: 18 điểm.

| ID | Story | Ưu tiên | Điểm | Sprint | Phụ thuộc |
| --- | --- | --- | --- | --- | --- |
| [E06-US01](stories/E06-US01.md) | Chấm điểm câu qua lớp adapter | Must | 5 | S4 | E00-US05, E04-US06 |
| [E06-US02](stories/E06-US02.md) | Hiển thị lỗi theo từ và âm | Must | 3 | S5 | E06-US01 |
| [E06-US05](stories/E06-US05.md) | Admin: bảng lỗi phát âm của người Việt | Must | 3 | S5 | E01-US08, E01-US02 |
| [E06-US03](stories/E06-US03.md) | Mẹo sửa lỗi bằng tiếng Việt | Must | 5 | S5 | E06-US02, E06-US05 |
| [E06-US04](stories/E06-US04.md) | Báo chấm sai | Should | 2 | S5 | E06-US01, E01-US08 |

## E07 · Tiến độ, sổ từ, thói quen và quyền riêng tư <a id="e07"></a>

Kết quả của epic: người học thấy mình tiến bộ bằng số liệu, giữ được nhịp học khi bận, và kiểm soát được dữ liệu giọng nói của mình; admin theo dõi được người dùng thử. Tổng ước lượng: 19 điểm.

| ID | Story | Ưu tiên | Điểm | Sprint | Phụ thuộc |
| --- | --- | --- | --- | --- | --- |
| [E07-US04](stories/E07-US04.md) | Quyền riêng tư bản ghi và xóa dữ liệu | Must | 3 | S6 | E00-US03, E00-US02 |
| [E07-US01](stories/E07-US01.md) | Trang tiến độ | Must | 5 | S7 | E04-US05, E06-US01 |
| [E07-US05](stories/E07-US05.md) | Admin: người học và chỉ số beta | Should | 3 | S7 | E07-US01, E01-US08 |
| [E07-US02](stories/E07-US02.md) | Sổ từ và ôn tập ngắt quãng | Should | 5 | S7 | E03-US01, E03-US05 |
| [E07-US03](stories/E07-US03.md) | Mục tiêu ngày, streak và nhắc học | Should | 3 | S7 | E00-US02 |

## E08 · Triển khai <a id="e08"></a>

Kết quả của epic: có bản staging HTTPS nối Postgres + kho file staging để thử trên điện thoại thật trước khi làm shadowing, và production tự triển khai, quay về bản trước được khi mở beta. Tách từ E00-US01 ngày 2026-11-03 vì giai đoạn đầu chỉ chạy local. Tổng ước lượng: 5 điểm.

| ID | Story | Ưu tiên | Điểm | Sprint | Phụ thuộc |
| --- | --- | --- | --- | --- | --- |
| [E08-US01](stories/E08-US01.md) | Môi trường staging: preview mỗi PR trên Vercel, Postgres và kho file staging | Must | 3 | S3 | E00-US01, E00-US03 |
| [E08-US02](stories/E08-US02.md) | Triển khai production và quay về bản trước | Must | 2 | S7 | E08-US01 |
