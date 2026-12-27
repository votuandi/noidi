import type { ListeningErrorGroup } from "../features/tests/results";

export const appNavCopy = {
  ariaLabel: "Điều hướng chính",
  today: "Hôm nay",
  library: "Thư viện",
  vocab: "Sổ từ",
  progress: "Tiến độ",
  commute: "Nghe di chuyển",
  commuteShort: "Nghe",
} as const;

export const listeningErrorGroupLabels: Record<ListeningErrorGroup, string> = {
  "final-sound": "Âm cuối",
  "weak-form": "Dạng yếu",
  linking: "Nối âm",
  "number-name": "Số & tên riêng",
  "word-miss": "Bỏ sót từ",
};

export const progressCopy = {
  metadataTitle: "Tiến độ – NóiĐi",
  pageTitle: "Tiến độ học",
  pageSubtitle:
    "Theo dõi thời gian luyện, điểm nghe, điểm phát âm và các âm cần ưu tiên sửa.",
  overview: {
    sectionLabel: "Tổng quan tuần này",
    minutesThisWeek: "Phút học tuần này",
    minutesGoal: (done: number, goal: number) => `${done} / ${goal} phút`,
    streak: "Chuỗi ngày",
    streakUnit: "ngày",
    lessonsDone: "Bài đã xong",
    lessonsThisWeek: (count: number) => `${count} bài tuần này`,
    lessonsTotal: (count: number) => `Tổng ${count} bài`,
    sentencesShadowed: "Câu đã shadow",
    sentencesUnit: "câu tuần này",
  },
  empty: {
    title: "Chưa có dữ liệu học",
    description:
      "Hoàn thành lượt nghe, bài kiểm tra hoặc luyện shadow một vài câu để xem biểu đồ tiến bộ và các âm cần sửa tại đây.",
    cta: "Mở thư viện bài học",
  },
  error: {
    title: "Không tải được dữ liệu tiến độ",
    description: "Hệ thống đang gặp sự cố tạm thời. Bạn hãy thử tải lại trang.",
    retry: "Tải lại",
  },
  weakPhonemes: {
    title: "3 âm yếu nhất",
    subtitle: "Chỉ xếp hạng những âm bạn đã luyện ít nhất 10 lần.",
    emptyTitle: "Chưa đủ dữ liệu xếp hạng âm yếu",
    emptyDescription:
      "Hãy shadow thêm vài câu để hệ thống đủ mẫu nhận diện chính xác âm cần ưu tiên sửa.",
    nearThreshold: (phoneme: string, attempts: number, min: number) =>
      `Gần đạt ngưỡng nhất: /${phoneme}/ (${attempts}/${min} lần).`,
    attemptsLabel: (count: number) => `${count} lần`,
    scoreLabel: (score: number) => `${score}đ`,
    delta4wLabel: "4 tuần",
    noDeltaLabel: "Mới theo dõi",
    practiceButton: "Luyện âm này",
    practicingButton: "Đang mở",
  },
  practicePanel: {
    titlePrefix: "Luyện âm",
    closeAria: "Đóng bảng luyện âm",
    noRuleNotice:
      "Chưa có bài hướng dẫn khẩu hình riêng cho âm này. Bạn có thể luyện lại trực tiếp các câu bên dưới.",
    sentencesTitle: "Các câu có âm này trong bài đã học",
    sentencesEmpty:
      "Chưa tìm thấy câu gần đây chứa âm này trong các bài đã công bố.",
    lastScoreLabel: (score: number) => `Điểm gần nhất: ${score}đ`,
    openLessonCta: "Mở bài để luyện",
  },
  listeningErrors: {
    title: "3 nhóm lỗi nghe hay gặp nhất",
    subtitle: "Tổng hợp từ kết quả kiểm tra nghe gần đây của bạn.",
    emptyTitle: "Chưa ghi nhận lỗi nghe nổi bật",
    emptyDescription:
      "Làm phần bài kiểm tra nghe ở cuối mỗi bài học để theo dõi nhóm lỗi cần khắc phục.",
    errorsCount: (count: number) => `${count} lỗi`,
    accuracyLabel: (rate: number) => `Đúng ${rate}%`,
    practiceLessonCta: "Luyện bài gợi ý",
    openLibraryCta: "Chọn bài trong thư viện",
  },
  charts: {
    sectionTitle: "Biểu đồ theo tuần",
    sectionSubtitle: "Theo dõi xu hướng trong 8 tuần gần nhất (Thứ Hai – Chủ Nhật).",
    minutesTitle: "Phút học mỗi tuần",
    minutesUnit: "phút",
    listeningTitle: "Điểm nghe trung bình",
    pronunciationTitle: "Điểm phát âm trung bình",
    scoreUnit: "đ",
    errorGroupsTitle: "Tỷ lệ đúng theo nhóm lỗi nghe",
    percentUnit: "%",
    noDataShort: "Chưa có dữ liệu",
    latestWeekLabel: (label: string) => `Tuần ${label}`,
    errorGroupSelectorLabel: "Chọn nhóm lỗi nghe để xem biểu đồ",
  },
} as const;
