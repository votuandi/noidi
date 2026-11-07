## E00-US05 · Spike: kiểm chứng máy chấm phát âm với giọng của bạn

Story: [E00-US05](https://github.com/votuandi/noidi/blob/story/e00-us05-spike-kiem-chung-may-cham-phat-am-voi/docs/plan/stories/E00-US05.md) · [Plan](https://github.com/votuandi/noidi/blob/story/e00-us05-spike-kiem-chung-may-cham-phat-am-voi/docs/work/E00-US05/plan.md) · [Cooking](https://github.com/votuandi/noidi/blob/story/e00-us05-spike-kiem-chung-may-cham-phat-am-voi/docs/work/E00-US05/cooking.md) · [ADR 0002](https://github.com/votuandi/noidi/blob/story/e00-us05-spike-kiem-chung-may-cham-phat-am-voi/docs/adr/0002-may-cham-phat-am.md)

### Tóm tắt

Công cụ đo `spikes/pronunciation/` là project uv riêng, có CLI `spike` so Azure Pronunciation Assessment với máy chấm wav2vec2 + CMUdict chạy local, trả về cùng một định dạng kết quả theo từ. Ngưỡng đánh dấu được chốt trong `config.yaml` trước khi có dữ liệu. ADR 0002 **tạm chấp nhận** Azure. Theo quyết định của người vận hành, bước ghi 40 bản bằng giọng thật được dời sang AC mới của E06-US01, làm khi có trang dev ghi âm.

### Tiêu chí chấp nhận

- [x] Bảng so sánh: độ trễ, chi phí 15 phút/ngày, hạn mức miễn phí có trong ADR 0002; `spike report` sinh bảng đầy đủ. Tỷ lệ phát hiện lỗi cố tình **chưa đo**, đã dời sang E06-US01.
- [ ] Ngưỡng ≥ 80% phát hiện, p95 ≤ 3 s — chưa kiểm được khi chưa có bản ghi. Ngưỡng đã chốt; độ trễ đo thử Azure 1,5–1,7 s, wav2vec2 0,8–0,9 s.
- [x] ADR ghi lựa chọn, lý do, phương án dự phòng (SpeechSuper/Speechace, rồi wav2vec2 local) và điều kiện chuyển sang "chấp nhận".
- [x] Kỳ vọng "chạy lại script trên 1 bản ghi, thấy kết quả theo từ": `spike run --provider azure|oss --file <bản ghi> --sentence sNN`.

### Cách kiểm thử

```bash
cd spikes/pronunciation
uv sync                               # torch CPU ~1 GB; model wav2vec2 tải lần đầu ~1,2 GB
.venv/bin/python -m pytest -q          # 28 test, offline
.venv/bin/spike run --provider azure --file <wav/m4a> --text "<câu>"   # cần AZURE_SPEECH_KEY/REGION trong .env.local
.venv/bin/spike run --provider oss --file <wav/m4a> --sentence s01
```

`node scripts/agents/verify.mjs`: tất cả bước đều ĐẠT.

### Giao diện

Không có.

### Thay đổi dữ liệu / môi trường

- Migration: không
- Biến môi trường mới: không (dùng `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION` đã có)
- `.gitignore`: bỏ qua `spikes/pronunciation/recordings/`. `eslint.config.mjs`: bỏ qua `spikes/**`.

### Rủi ro và việc còn lại

- Chưa có tỷ lệ phát hiện lỗi trên giọng người Việt, nên quyết định Azure có thể đổi sau khi kiểm chứng ở E06-US01.
- Bảng đổi âm vị model ↔ CMUdict chưa được thử trên giọng thật.
- Giá máy chủ của phương án wav2vec2 (~$22/tháng) là ước tính.

### Trước khi merge

- [ ] Review đạt (PR đã bỏ nháp) — không merge PR nháp
- [ ] CI xanh (`web`, `pipeline`, `db`) — không merge khi CI đỏ

### Review

**approved** sau 2 vòng (story-reviewer: opus vòng 1, sonnet vòng 2). Vòng 1: 3 major, 3 minor, 3 nit — đã sửa ở `b1010df` (khoảng lặng phân đoạn Azure 3000 ms, ADR bổ sung chuyện lưu dữ liệu và rủi ro trọng âm, sửa ghép từ Azure và từ oov). Một minor được phản biện (giữ ngưỡng đã chốt, ghi giới hạn vào ADR). Chi tiết: `docs/work/E00-US05/review.md`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
