# Spike chấm phát âm E00-US05

Chạy trong `spikes/pronunciation/`, Python 3.12, uv và ffmpeg có sẵn:

```sh
uv sync
uv run spike labels-init
uv run spike prepare
uv run spike run --provider azure
uv run spike run --provider oss
uv run spike report
```

Ghi 2 bản cho mỗi câu trong `data/sentences.json`: bản đúng và bản cố tình sai theo `planned_errors[].note`. Đặt tên `sNN-correct.<đuôi>` hoặc `sNN-error.<đuôi>` vào `recordings/raw/`; đuôi hỗ trợ wav, m4a, mp3, ogg, webm, aac, flac. `prepare` chuyển thành WAV PCM 16-bit, mono 16 kHz trong `recordings/wav/`, báo tên sai, câu lạ và đủ các bản còn thiếu. Bản ghi được gitignore, không commit audio.

Người kiểm nghe lại bản ghi, sửa `data/labels.json` cho đúng lỗi thực tế rồi đặt `checked: true` cho từng bản đã xác nhận. `labels-init` không ghi đè đáp án cũ; `--force` sẽ thay toàn bộ đáp án bằng mẫu ban đầu. `config.yaml` chứa ngưỡng chốt trước và giả định chi phí; đường quét ngưỡng chỉ để tham khảo.

Chạy lại một bản và xem bảng theo từ (không lưu kết quả):

```sh
uv run spike run --provider azure --file recordings/raw/s01-error.m4a --sentence s01
uv run spike run --provider oss --file recordings/wav/s01-error.wav --text 'Yesterday I fixed the login bug on the staging server.'
```

Chạy lại bản có lưu (ghi đè kết quả cũ):

```sh
uv run spike run --provider azure --only s01-error --force
uv run spike run --provider oss --only s01-error --only s02-correct --force
uv run spike report
```

Kết quả lưu trong `results/<provider>/<id>.json`, báo cáo trong `results/summary.json` và `results/report.md`. Bản ghi thiếu hoặc chấm lỗi bị loại khỏi tỷ lệ và được liệt kê; đáp án chưa checked sẽ có cảnh báo. Với OSS, model nạp một lần, chạy làm nóng trước lượt đo; latency không gồm thời gian nạp model. Model cần có sẵn trong cache HuggingFace: `facebook/wav2vec2-lv-60-espeak-cv-ft`; không dùng tokenizer/phonemizer.

Azure đọc `AZURE_SPEECH_KEY` và `AZURE_SPEECH_REGION` từ môi trường hoặc `.env.local` gốc repo, không ghi đè biến đang có. Chỉ audio và câu tham chiếu được gửi Azure. Đáp án, ghi chú người kiểm không gửi đi. Không ghi khóa vào log/kết quả.

Kiểm tra offline, không nạp model:

```sh
.venv/bin/python -m pytest -q
```

Chạy model thật và Azure cần được xác minh ngoài sandbox trên cùng một WAV mẫu; test đơn vị dùng token dựng tay và fixture Azure TTS, không thay thế kiểm chứng bằng giọng người dùng. Đây là spike: điểm OSS dựa căn chuỗi âm vị, chưa phải phép đo trọng âm độc lập.
