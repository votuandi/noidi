import type { RetentionDays } from "../lib/privacy/retention";

/** Mọi chuỗi về quyền riêng tư: trang /privacy, thẻ Dữ liệu ở /settings, hộp chọn lần đầu ghi âm. */
export const privacyCopy = {
  linkLabel: "Chính sách riêng tư",
  readPolicy: "Đọc chính sách riêng tư",

  page: {
    metaTitle: "Chính sách riêng tư · NóiĐi",
    metaDescription: "NóiĐi thu thập dữ liệu gì, lưu bản ghi giọng nói bao lâu, gửi cho ai và cách bạn xóa.",
    logoLabel: "NóiĐi, về trang chủ",
    login: "Đăng nhập",
    back: "Về trang chủ",
    title: "Chính sách riêng tư",
    updated: "Cập nhật: 26/12/2026",
    intro:
      "Trang này nói rõ NóiĐi giữ dữ liệu gì của bạn, gửi phần nào cho bên khác để chấm điểm, và cách bạn xem, tải về hoặc xóa.",
    manage: "Quản lý dữ liệu",
    sections: [
      {
        title: "1. Dữ liệu chúng tôi thu thập",
        paragraphs: [],
        items: [
          "Tài khoản: địa chỉ email và phiên đăng nhập.",
          "Kết quả học: tiến độ bài, lượt nghe, bài kiểm tra, bài tóm tắt, điểm phát âm, sổ từ và số phút học mỗi ngày.",
          "Bản ghi giọng nói: chỉ khi bạn bấm ghi âm trong phần shadowing, và chỉ được lưu theo thời hạn bạn chọn.",
        ],
      },
      {
        title: "2. Bản ghi giọng nói",
        paragraphs: [
          "Bạn chọn thời hạn lưu: 7, 30 (mặc định), 90 ngày, hoặc không lưu. Khi hết hạn, bản ghi được xóa tự động trong lần dọn hằng ngày kế tiếp; điểm số vẫn được giữ.",
          "Bản ghi nằm trong kho riêng tư và chỉ mở được bằng đường dẫn tạm thời. Quản trị viên chỉ nghe được bản ghi của lượt chấm mà bạn đã gửi báo chấm sai.",
        ],
        items: [],
      },
      {
        title: "3. Nhà cung cấp xử lý dữ liệu",
        paragraphs: ["Chúng tôi không gửi email hay tên của bạn cho các dịch vụ chấm điểm dưới đây."],
        items: [
          "Azure Speech Services (Microsoft): nhận đoạn ghi âm và câu mẫu để chấm phát âm.",
          "Anthropic, OpenAI hoặc Google Gemini: nhận nội dung bài tóm tắt bạn viết để chấm. Với OpenAI, chúng tôi tắt lưu trữ phản hồi (store: false). Đừng ghi thông tin cá nhân vào bài tóm tắt.",
          "Free Dictionary và OpenAI: nhận từ bạn tra và câu trong bài học khi từ đó chưa có sẵn nghĩa.",
          "PostHog (máy chủ EU) và Sentry: nhận số liệu sử dụng và báo lỗi ẩn danh, không kèm email, bản ghi hay nội dung bạn viết.",
        ],
      },
      {
        title: "4. Quyền của bạn",
        paragraphs: [
          "Theo Luật Bảo vệ dữ liệu cá nhân (91/2025/QH15) và Nghị định 356/2025/NĐ-CP, văn bản thay thế Nghị định 13/2023/NĐ-CP từ ngày 01/01/2026, bạn có quyền được biết, đồng ý hoặc rút lại đồng ý, xem, chỉnh sửa, xóa dữ liệu và yêu cầu cung cấp dữ liệu của mình.",
          "Bạn tự thực hiện được trong Cài đặt, mục Dữ liệu & quyền riêng tư:",
        ],
        items: [
          "Đổi thời hạn lưu bản ghi, hoặc chọn không lưu.",
          "Xóa toàn bộ bản ghi mà vẫn giữ điểm số.",
          "Tải về dữ liệu của bạn dạng .zip.",
          "Xóa vĩnh viễn tài khoản cùng mọi dữ liệu học và bản ghi.",
        ],
      },
    ],
  },

  retention: {
    legend: "Thời hạn lưu bản ghi",
    options: [
      { days: 30, label: "30 ngày (mặc định)" },
      { days: 7, label: "7 ngày" },
      { days: 90, label: "90 ngày" },
      { days: 0, label: "Không lưu", consentLabel: "Không lưu — chỉ giữ điểm số" },
    ] satisfies { days: RetentionDays; label: string; consentLabel?: string }[],
  },

  settings: {
    heading: "Dữ liệu & quyền riêng tư",
    retentionHint:
      "Thời hạn mới áp dụng cho cả bản ghi đang có. Riêng “Không lưu” chỉ áp dụng cho lượt ghi mới; muốn xóa bản ghi cũ, dùng nút bên dưới.",
    save: "Lưu thời hạn",
    saving: "Đang lưu…",
    saved: "Đã lưu thời hạn.",
    saveError: "Chưa lưu được thời hạn. Hãy thử lại.",

    recordingsTitle: "Bản ghi hiện có",
    recordingsCount: (count: number) => `${count} bản ghi đang được lưu.`,
    recordingsEmpty: "Hiện chưa có bản ghi nào được lưu.",
    deleteAll: "Xóa toàn bộ bản ghi",
    deleteAllConfirm: "Xóa mọi bản ghi giọng nói? Điểm số vẫn được giữ, nhưng bản ghi không khôi phục được.",
    deleteAllYes: "Xóa bản ghi",
    deleting: "Đang xóa…",
    deletedAll: "Đã xóa toàn bộ bản ghi.",
    deleteAllError: "Chưa xóa được hết bản ghi. Hãy thử lại.",
    cancel: "Hủy",

    exportTitle: "Tải về dữ liệu của bạn",
    exportHint: "File .zip gồm data.json (toàn bộ kết quả học) và tối đa 50 bản ghi gần nhất (50 MB).",
    export: "Tải dữ liệu (.zip)",

    dangerTitle: "Vùng nguy hiểm",
    dangerHint: "Xóa tài khoản sẽ xóa vĩnh viễn tiến độ, điểm số, sổ từ và mọi bản ghi. Không thể hoàn tác.",
    deleteAccount: "Xóa tài khoản",
    confirmLabel: "Nhập XÓA TÀI KHOẢN để xác nhận",
    confirmYes: "Xóa vĩnh viễn",
    deleteAccountError: "Chưa xóa được tài khoản. Hãy thử lại.",
  },

  consent: {
    heading: "Lưu bản ghi để so sánh tiến bộ",
    description:
      "NóiĐi có thể giữ bản ghi để bạn nghe lại lần đầu và lần tốt nhất. Chọn thời hạn trước khi ghi âm; đổi lại lúc nào cũng được trong Cài đặt.",
    nudge: "Hãy xác nhận lựa chọn này trước khi bắt đầu luyện.",
    confirm: "Xác nhận lựa chọn",
    saved: "Đã lưu lựa chọn quyền riêng tư bản ghi.",
    saveError: "Chưa lưu được lựa chọn. Hãy thử lại.",
  },
};
