export const todayCopy = {
  metadataTitle: "Hôm nay – NóiĐi",
  heading: "Hôm nay",
  subtitle: "Mở app là biết ngay việc cần làm hôm nay.",
  summaryAriaLabel: "Tổng quan hôm nay",
  goal: {
    label: "Mục tiêu hôm nay",
    ariaLabel: "Tiến độ phút học hôm nay",
    minutesUnit: "phút",
    reached: "Đã đạt mục tiêu hôm nay!",
    remaining: (minutes: number) => `Còn ${minutes} phút nữa để đạt mục tiêu hôm nay`,
  },
  vocab: {
    label: "Từ cần ôn",
    dueCount: (count: number) => `${count} từ đến hạn`,
    zeroCount: "0 từ",
    allDone: "Bạn đã ôn hết từ hôm nay",
    reviewNow: "Ôn ngay",
    openVocab: "Mở sổ từ",
  },
  primary: {
    sectionLabel: "Bài chính hôm nay",
    badges: {
      in_progress: "Đang học dở",
      matched: "Gợi ý cho bạn",
      fallback: "Gợi ý cho bạn",
      all_completed: "Ôn lại bài cũ",
    },
    cta: {
      continue: "Học tiếp",
      start: "Bắt đầu",
      review: "Ôn lại",
    },
    viewOverview: "Xem giới thiệu bài",
  },
  alternatives: {
    heading: "Hoặc chọn bài khác cùng trình độ",
    inProgressBadge: "Đang học dở",
    cta: {
      continue: "Học tiếp",
      start: "Bắt đầu",
      review: "Ôn lại",
    },
  },
  lowestSentences: {
    heading: "5 câu điểm thấp nhất tuần này",
    subtitle: "Điểm chấm phát âm gần nhất trong 7 ngày qua.",
    cta: "Luyện lại",
    scoreSuffix: "đ",
  },
  empty: {
    title: "Chưa có bài gợi ý",
    body: "Hiện chưa có bài học nào được xuất bản. Bạn có thể mở thư viện để xem lại sau.",
    cta: "Mở thư viện",
  },
  error: {
    title: "Không tải được trang Hôm nay",
    body: "Kết nối dữ liệu tạm thời gián đoạn. Vui lòng thử tải lại.",
    retry: "Tải lại",
  },
} as const;
