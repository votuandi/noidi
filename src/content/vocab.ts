export const vocabCopy = {
  title: "Từ vựng trước khi nghe", intro: (n: number) => `Khoảng 2–3 phút · ${n} từ`, skip: "Bỏ qua",
  counter: (i: number, n: number) => `Thẻ ${i}/${n}`, soundsLike: "Nghe như", inSentence: "Trong câu",
  playWord: "Nghe từ", playSentence: "Nghe cả câu", stop: "Dừng", known: "Đã biết",
  save: "Lưu vào sổ từ", saved: "Đã lưu vào sổ", saveError: "Chưa lưu được. Thử lại.",
  audioError: "Không phát được audio. Thử lại.", noTiming: "Chưa có thời gian của từ — chạy lại Chú thích.",
  prev: "Trước", next: "Tiếp", start: "Bắt đầu nghe", nav: "Chuyển thẻ",
  previewNote: "Xem trước — đánh dấu không được lưu", review: "Xem lại từ vựng", listenRegion: "Phần nghe",
} as const;
