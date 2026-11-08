export const playerCopy = {
  captions: { off: "Phụ đề: Tắt", en: "Phụ đề: Tiếng Anh", bi: "Phụ đề: Song ngữ" },
  marks: "Nối âm · trọng âm", legend: "‿ nối âm · chữ đậm: trọng âm · chữ nhạt: đọc yếu", noMarks: "Bài chưa có chú thích",
  captionsOff: "Phụ đề đang tắt · bấm Phụ đề hoặc phím C để bật",
  edit: {
    toggle: "Sửa timestamp", sentence: "Chữ của câu", word: "Chữ của từ", start: "Đầu", end: "Cuối",
    startBack: "Đầu từ lùi 10 ms", startForward: "Đầu từ tiến 10 ms", endBack: "Cuối từ lùi 10 ms", endForward: "Cuối từ tiến 10 ms",
    listenWord: "Nghe từ", listenSentence: "Nghe câu", cancel: "Hủy thay đổi", save: "Lưu", saving: "Đang lưu…",
    choose: "Chọn một từ trong phụ đề để sửa.", changes: (n: number) => n ? `${n} thay đổi chưa lưu` : "Chưa có thay đổi",
    savedDb: (n: number) => `Đã lưu phiên bản ${n}.`, savedLocal: "Đã lưu vào gói bài. Audio cần duyệt lại ở tab Audio.",
    errors: {
    order: "Từ “{t}”: đầu phải trước cuối.", overlap: "Từ “{t}” chồng lên từ trước.", bounds: "Từ “{t}” nằm ngoài thời gian của câu.",
    align: "Câu {n}: chữ của câu phải chứa đủ các từ theo thứ tự, không thêm từ mới.", text: "Câu {n}: chữ của câu dài 1–400 ký tự; mỗi từ dài 1–60 ký tự.",
    shape: "Dữ liệu sửa không hợp lệ.", stale: "Bài vừa có phiên bản mới. Tải lại trang rồi sửa lại.", localOff: "Chỉ lưu được bản đang sản xuất ở máy local (bật NOIDI_ADMIN_PIPELINE=1).", running: "Đang có lượt chạy pipeline; đợi xong rồi lưu."
  } },
  region: "Trình phát bài nghe", play: "Phát", pause: "Dừng", prev: "Câu trước", next: "Câu sau", repeat: "Lặp câu", ab: "A–B", abPickB: "Chọn câu B",
  abActive: (a: number, b: number) => `A–B: câu ${a}–${b}`, abLabel: "Lặp đoạn A–B", speed: "Tốc độ", seek: "Vị trí phát",
  seekText: (c: string, t: string) => `${c} trên ${t}`, sentence: (i: number, n: number) => `Câu ${i}/${n}`,
  loading: "Đang tải audio…", error: "Không tải được audio. Kiểm tra mạng rồi thử lại.", retry: "Thử lại",
  shortcuts: "Phím tắt: Space phát/dừng · ←/→ đổi câu · R lặp câu · S đổi tốc độ · C phụ đề", backToIntro: "Giới thiệu bài", resumed: (i: number) => `Tiếp tục từ câu ${i}`,
  preview: { banner: "Xem như người học · không lưu tiến độ", local: "Bản đang sản xuất", db: (status: string, version: number | null) => `Bản trong DB · ${status} · phiên\u00a0bản\u00a0${version}`, toDb: "Xem bản trong DB", toLocal: "Xem bản đang sản xuất", noAudio: "Bài chưa có audio. Tạo audio ở tab Audio.", openAudio: "Mở tab Audio", button: "Xem như người học" },
};
