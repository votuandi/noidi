export const listeningCopy = {
  steps: { vocab: "Từ vựng", "listen-1": "Nghe 1", "listen-2": "Nghe 2", "listen-3": "Nghe 3", test: "Bài test", shadowing: "Shadowing", summary: "Tổng kết" },
  nav: "Các bước của bài", soon: "Sắp có", sr: { done: "đã xong", current: "đang làm", locked: "chưa mở", soon: "sắp có", open: "đã mở" },
  counter: (n: number) => `Lượt ${n}/3`,
  passes: { 1: { title: "Nắm ý chính", guide: "Nghe một mạch, không phụ đề. Đừng cố hiểu từng từ — chỉ cần nắm cuộc trò chuyện nói về chuyện gì." }, 2: { title: "Nghe chi tiết", guide: "Bật phụ đề, dừng lại và lặp những câu chưa nghe ra. Đây là lúc gỡ từng chỗ khó." }, 3: { title: "Kiểm chứng", guide: "Tắt phụ đề và nghe lại liền một mạch. Xem lần này bạn hiểu thêm được bao nhiêu." } },
  done: (n: number) => `Xong lượt ${n}`, doneHint: "Nghe tới cuối bài để hoàn thành lượt này.",
  captionsNote: "Bạn đã bật phụ đề ở lượt này — không sao, app sẽ ghi lại để theo dõi.",
  mainIdea: { heading: "Câu hỏi ý chính", correct: "Đúng rồi!", wrong: "Chưa đúng — lượt 2 nghe kỹ lại nhé.", checkError: "Chưa kiểm tra được. Thử lại.", retry: "Thử lại" },
  rating: { first: "Bạn hiểu khoảng bao nhiêu?", again: "Giờ bạn hiểu khoảng bao nhiêu?", previous: (r: number) => `Sau lượt 1 bạn chọn ${r}%.`, label: (r: number) => `${r}%` },
  next: { 2: "Sang lượt 2", 3: "Sang lượt 3", test: "Sang bài test", saving: "Đang lưu…", saveError: "Chưa lưu được. Thử lại." },
  skip: "Bài dễ? Làm bài test luôn", revisit: "Bạn đã xong lượt này. Nghe lại thoải mái — tiến độ không đổi.", back: "Về lượt đang nghe",
  soonBody: { test: "Bài test sắp có. Tiến độ nghe của bạn đã được lưu.", summary: "Tổng kết sắp có." }, preview: "Xem trước — không ghi tiến độ",
};
