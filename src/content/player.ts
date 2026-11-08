export const playerCopy = {
  region: "Trình phát bài nghe", play: "Phát", pause: "Dừng", prev: "Câu trước", next: "Câu sau", repeat: "Lặp câu", ab: "A–B", abPickB: "Chọn câu B",
  abActive: (a: number, b: number) => `A–B: câu ${a}–${b}`, abLabel: "Lặp đoạn A–B", speed: "Tốc độ", seek: "Vị trí phát",
  seekText: (c: string, t: string) => `${c} trên ${t}`, sentence: (i: number, n: number) => `Câu ${i}/${n}`,
  loading: "Đang tải audio…", error: "Không tải được audio. Kiểm tra mạng rồi thử lại.", retry: "Thử lại",
  shortcuts: "Phím tắt: Space phát/dừng · ←/→ đổi câu · R lặp câu · S đổi tốc độ", backToIntro: "Giới thiệu bài", resumed: (i: number) => `Tiếp tục từ câu ${i}`,
  preview: { banner: "Xem như người học · không lưu tiến độ", local: "Bản đang sản xuất", db: (status: string) => `Bản trong DB · ${status}`, toDb: "Xem bản trong DB", toLocal: "Xem bản đang sản xuất", noAudio: "Bài chưa có audio. Tạo audio ở tab Audio.", openAudio: "Mở tab Audio", button: "Xem như người học" },
};
