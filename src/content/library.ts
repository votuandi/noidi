export const libraryCopy = {
  title: "Thư viện",
  intro: "Chọn bài theo đúng tình huống bạn sắp gặp ở công ty.",
  filtersLabel: "Bộ lọc",
  groups: { topic: "Chủ đề", cefr: "Trình độ", accent: "Giọng", duration: "Thời lượng" },
  all: "Tất cả",
  durations: { short: "Dưới 1 phút", medium: "1–2 phút", long: "Trên 2 phút" },
  count: (n: number) => `${n} bài`,
  clear: "Xóa lọc",
  noMatchTitle: "Chưa có bài khớp bộ lọc",
  noMatchBody: "Thử bỏ bớt một bộ lọc để thấy thêm bài.",
  noLessonsTitle: "Chưa có bài nào",
  noLessonsBody: "Bài đầu tiên sẽ xuất hiện ở đây ngay khi được xuất bản.",
  loadError: "Không tải được danh sách bài. Thử tải lại trang.",
  reload: "Tải lại",
  loading: "Đang tải bài…",
  states: { new: "Chưa học", inProgress: "Đang học", done: "Đã xong", score: (n: number) => `${n} điểm` },
  wpm: (n: number) => `${n} từ/phút`,
  accentChip: (label: string) => `Giọng ${label}`,
  realVoice: "Giọng thật",
  back: "Thư viện",
  preview: "Nghe thử",
  previewPlay: "Nghe thử 10 giây",
  previewPause: "Dừng nghe thử",
  previewProgress: "Tiến độ nghe thử",
  previewError: "Không phát được bản nghe thử. Thử lại sau.",
  start: "Bắt đầu",
  notFoundTitle: "Không tìm thấy bài",
  notFoundBody: "Bài này không tồn tại hoặc đã được gỡ khỏi Thư viện.",
  backToLibrary: "Về Thư viện",
};
export const TOPIC_LABELS: Record<string, string> = {
  meetings: "Họp", calls: "Gọi điện", presentations: "Thuyết trình",
  clients: "Khách hàng", "small-talk": "Small talk", news: "Tin tức",
};
export const ACCENT_LABELS: Record<string, string> = {
  "en-US": "Mỹ", "en-GB": "Anh", "en-IN": "Ấn Độ", "en-SG": "Singapore", "en-AU": "Úc",
};
export const topicLabel = (slug: string): string => Object.hasOwn(TOPIC_LABELS, slug) ? TOPIC_LABELS[slug] : slug;
export const accentLabel = (code: string): string => Object.hasOwn(ACCENT_LABELS, code) ? ACCENT_LABELS[code] : code;
