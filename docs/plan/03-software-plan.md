# Kế hoạch phát triển phần mềm

> Nguồn: tài liệu "Kế hoạch xây dựng Luyện nghe + Shadowing" (Claude Docs), chuyển sang markdown ngày 2026-11-01.
> Từ nay **bản trong repo là bản chuẩn**; sửa kế hoạch bằng PR.

Kiến trúc được chọn để một người vận hành được: không có server riêng, pipeline nội dung chạy trên máy bạn, ứng dụng là Next.js trên Vercel dùng PostgreSQL làm DB (đăng nhập tự viết trong app, file ở kho object S3-compatible; local là thư mục). Quyết định: [ADR 0003](../adr/0003-postgres-tu-quan-ly.md). Chỉ có hai lời gọi AI lúc học: chấm phát âm và chấm tóm tắt.

Admin CMS (`/admin`) là giao diện chính để sản xuất và quản lý nội dung. Khi app chạy ở máy local, các nút trong admin gọi CLI pipeline Python (cờ môi trường bật); trên staging và production, admin chỉ xem, sửa, duyệt, xuất bản và cấu hình, còn bước sinh nội dung làm ở máy local rồi đưa gói lên.

## 1. Kiến trúc

```mermaid
flowchart LR
  subgraph Cloud["Dịch vụ trên mạng"]
    B["Trình duyệt (PWA)<br/>trình phát, ghi âm, chữ chạy"]
    S["Chấm phát âm<br/>(ví dụ Azure Speech, sau adapter)"]
    N["Next.js trên Vercel<br/>token, chấm tóm tắt, Admin CMS"]
    DB["PostgreSQL<br/>dữ liệu, phiên đăng nhập (RLS)"]
    OS["Kho object S3-compatible<br/>media bài, bản ghi giọng"]
    M["SMTP<br/>thư đăng nhập"]
    AI["Dịch vụ AI<br/>LLM, TTS"]
  end
  subgraph Local["Máy của bạn"]
    R["Repo nội dung (git)<br/>brief, kịch bản, gói bài"]
    C["CLI pipeline (Python)<br/>audio, chú thích, bài test"]
    NL["Next.js chạy local<br/>Admin CMS: nút chạy pipeline"]
  end
  B <-- "audio / điểm" --> S
  B <-- "token / tóm tắt" --> N
  N <-- "SQL (RLS qua withUser)" --> DB
  N <--> OS
  N -- "mã/link đăng nhập" --> M
  B -- "/media (URL công khai hoặc ký)" --> N
  N -- "chấm tóm tắt" --> AI
  R <-- "gói bài" --> C
  NL -- "gọi CLI" --> C
  NL <--> DB
  NL -- "đưa gói bài lên" --> OS
  C -- "kịch bản, TTS" --> AI
```

Trình duyệt không nói chuyện thẳng với DB: mọi đọc/ghi đi qua server component, server action hoặc route handler của Next.js. Truy vấn thay mặt người dùng chạy trong `withUser()` (role `noidi_app`, RLS bật) nên RLS vẫn là lớp phòng thủ thứ hai; việc hệ thống (đăng nhập, phiên, script) dùng quyền owner qua `system()`. Next.js cũng giữ phần cần khóa bí mật: cấp token chấm phát âm và gọi LLM chấm tóm tắt.

## 2. Stack

| Lớp | Lựa chọn | Lý do |
| --- | --- | --- |
| Giao diện | Next.js (App Router), TypeScript, Tailwind, shadcn/ui, PWA | Một codebase cho desktop và điện thoại; cài lên màn hình chính được |
| Trạng thái | TanStack Query cho dữ liệu server; Zustand cho trạng thái trình phát | Trình phát cần trạng thái cục bộ phức tạp, tách khỏi dữ liệu server |
| Audio | HTMLAudioElement để phát; AudioWorklet thu PCM xuất WAV 16 kHz mono; Media Session API cho màn hình khóa | Đúng định dạng máy chấm cần, đồng nhất giữa Chrome và Safari |
| Backend | Route Handlers của Next.js trên Vercel | Không phải vận hành server |
| DB | PostgreSQL 17 (`pg` từ server), Row Level Security với role `noidi_app`, migration SQL + pgTAP | Không khóa vào nền tảng; RLS bảo vệ dữ liệu từng người ([ADR 0003](../adr/0003-postgres-tu-quan-ly.md)) |
| Đăng nhập | Tự viết trong `src/lib/auth/`: link + mã 6 số qua email (SMTP), Google OAuth PKCE, phiên DB trong cookie httpOnly | Phạm vi nhỏ, giữ được luồng link chỉ tiêu bằng POST |
| Lưu trữ file | Lớp `src/lib/storage/`: kho `lessons` công khai (`/media/lessons/…`), `recordings` riêng tư (URL ký ≤ 1 giờ); local là thư mục, triển khai là S3-compatible | Đổi nơi lưu không đụng code tính năng |
| Chấm phát âm | Azure Speech SDK trong trình duyệt, token ngắn hạn cấp từ API | Độ trễ thấp; có điểm chi tiết đến âm vị; đặt sau adapter để đổi được |
| Chấm tóm tắt | LLM gọi từ server, đầu ra JSON theo rubric | Không lộ khóa API; kiểm soát được prompt |
| Pipeline nội dung | Python 3.12, Typer (CLI), SDK TTS, WhisperX, g2p/CMUdict, ffmpeg, jsonschema | Thư viện xử lý âm thanh và ngôn ngữ tốt nhất nằm ở Python |
| Schema dùng chung | JSON Schema cho gói bài học, sinh kiểu cho TypeScript và Python | Pipeline và ứng dụng không bao giờ lệch nhau |
| Đo lường, lỗi | PostHog cho sự kiện; Sentry cho lỗi | Gói miễn phí đủ cho giai đoạn đầu |
| Kiểm thử | Vitest; Playwright với micro giả lập bằng file audio (cờ fake audio capture của Chrome) | Kiểm thử luồng ghi âm tự động được |

## 3. Mô hình dữ liệu

Nội dung bài học lưu dạng tài liệu JSONB chỉ đọc, có phiên bản; dữ liệu người dùng lưu dạng bảng chuẩn hóa. Cách này giữ app đơn giản vì nội dung không bao giờ bị người dùng sửa.

| Bảng | Trường chính | Ghi chú |
| --- | --- | --- |
| profile | user_id, listen_level, speak_level, goal, daily_minutes, timezone, reminder_time | Tạo khi onboarding |
| lesson | id, slug, title, topic, cefr, accent, duration_ms, wpm, media, source, license, status, version | status: draft → published → archived |
| lesson_content | lesson_id, version, payload (jsonb) | Transcript, chú thích, từ vựng, bài test |
| lesson_progress | user_id, lesson_id, step, position_ms, listen_passes, completed_at | Để quay lại đúng chỗ |
| test_attempt | id, user_id, lesson_id, type, answers (jsonb), score, created_at | type: mcq, gap, dictation |
| summary_attempt | id, user_id, lesson_id, text, lang, score, rubric (jsonb), feedback (jsonb), model | Lưu model để so sánh khi đổi |
| speech_attempt | id, user_id, lesson_id, segment_id, mode, audio_path, overall, accuracy, fluency, completeness, prosody, words (jsonb), raw (jsonb) | Giữ kết quả gốc để tính lại |
| phoneme_stat | user_id, phoneme, attempts, avg_score, updated_at | Nguồn cho trang tiến độ |
| vocab_item | id, user_id, term, lesson_id, segment_id, ease, interval_days, due_at | Sổ từ, lặp lại ngắt quãng |
| daily_activity | user_id, date, minutes, sentences_shadowed, lessons_done | Streak và mục tiêu ngày |
| vn_error_rule | id, match (jsonb), title_vi, explain_vi, tip_vi, drill_segment_ids | Bảng lỗi đặc trưng người Việt |
| score_report | attempt_id, user_id, reason, note | Báo chấm sai |

Các story admin thêm vài bảng nhỏ (vai trò admin, cấu hình AI, lịch sử lượt chạy pipeline, checklist kiểm duyệt); tên và cột chốt ở plan của từng story.

Tài khoản và phiên nằm ở schema `auth` (`auth.users`, `auth.identities`, `auth.sessions`, `auth.email_tokens`), chỉ owner đọc ghi; bảng người dùng tham chiếu `auth.users(id) on delete cascade`. Mỗi bảng mới trong `public`: bật RLS, policy `to noidi_app` dùng `auth.uid()`, GRANT tường minh cho `noidi_app`, test pgTAP trong `db/tests/`.

## 4. Môi trường và quy trình làm việc

- **Môi trường:** local (Postgres + Mailpit qua `compose.yaml`, file ở `.storage/`), preview (mỗi PR một bản trên Vercel, dùng DB Postgres staging + bucket staging), production.
- **Quản lý công việc:** GitHub Projects, mỗi sprint là một milestone, mỗi user story là một issue có AC dạng checklist.
- **Thứ tự story:** Admin CMS trước; tính năng có cả hai phía làm phía admin rồi phía người học, trong một story hoặc hai story liền nhau (`order` trong frontmatter, bảng "Thứ tự làm" ở [05-roadmap.md](05-roadmap.md#thu-tu-lam)).
- **Nhánh và PR:** một nhánh cho mỗi story; CI chạy lint, kiểm tra kiểu, unit test, kiểm tra schema; tự review theo checklist trước khi merge.
- **Ghi quyết định:** mỗi quyết định kỹ thuật lớn (máy chấm, cách lưu nội dung) một trang ADR ngắn trong repo.
- **Nhật ký dùng thử:** mỗi ngày bạn học xong ghi 1–3 dòng về chỗ vướng; cuối sprint biến thành issue. Đây là nguồn backlog quý nhất khi bạn là người dùng đầu tiên.
- **Nhịp sprint:** thứ Hai tuần đầu chọn story; Chủ nhật tuần thứ hai demo cho chính mình (dùng thật một bài), xem số liệu, điều chỉnh.
