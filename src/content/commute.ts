import type { CommuteGapMs, CommuteSpeed } from "../features/commute/engine";
import type { CommuteTrackCategory } from "../features/commute/playlist";

export const commuteCopy = {
  pageTitle: "Nghe khi di chuyển – NóiĐi",
  title: "Nghe khi di chuyển",
  intro:
    "Nghe lại bài vừa học và các câu cần luyện shadowing khi đi làm — hỗ trợ khóa màn hình, lặp câu và khoảng lặng nhẩm theo.",
  entryButton: "Nghe khi di chuyển",
  loading: "Đang chuẩn bị danh sách nghe khi di chuyển…",
  loadError: "Không tải được danh sách nghe khi di chuyển. Thử tải lại trang.",
  reload: "Tải lại",
  emptyTitle: "Chưa có bài nghe sẵn sàng",
  emptyBody: "Hãy mở thư viện và chọn một bài nghe đầu tiên để bắt đầu luyện tập.",
  backToLibrary: "Mở thư viện bài học",

  goal: {
    title: "Mục tiêu hôm nay",
    unit: "phút",
    commuteSub: (commuteMinutes: number) =>
      `Trong đó ${commuteMinutes} phút nghe khi di chuyển`,
    progressLabel: (minutes: number, goal: number) =>
      `Tiến độ mục tiêu hôm nay: ${minutes} trên ${goal} phút`,
  },

  categories: {
    recent: "Bài vừa học",
    week: "Bài tuần này",
    low_shadow: "Câu shadowing cần luyện",
    suggested: "Bài gợi ý",
  } satisfies Record<CommuteTrackCategory, string>,

  player: {
    play: "Phát",
    pause: "Tạm dừng",
    prevTrack: "Bài trước",
    nextTrack: "Bài sau",
    seekBack: "Tua lùi 10 giây",
    seekForward: "Tua tới 10 giây",
    seekSlider: "Thanh tiến độ bài nghe",
    gapNotice: "Khoảng lặng để nhẩm theo…",
    audioError: "Không phát được tệp âm thanh của bài này. Hãy thử chuyển sang bài khác.",
    scoreBadge: (score: number) => `${Math.round(score)} điểm`,
  },

  options: {
    heading: "Tùy chọn nhẩm theo",
    repeatTwiceLabel: "Lặp mỗi câu 2 lần",
    repeatTwiceHint: "Nghe mỗi câu hai lượt liên tiếp trước khi chuyển câu.",
    gapLabel: "Khoảng lặng giữa câu",
    speedLabel: "Tốc độ",
    gapOptions: {
      0: "Tắt",
      1500: "1,5s",
      3000: "3s",
      5000: "5s",
    } satisfies Record<CommuteGapMs, string>,
    speedOptions: {
      0.75: "0.75×",
      0.9: "0.9×",
      1: "1×",
      1.15: "1.15×",
    } satisfies Record<CommuteSpeed, string>,
  },

  playlist: {
    heading: "Danh sách phát",
    count: (count: number) => `${count} mục`,
    nowPlaying: "Đang phát",
  },
} as const;
