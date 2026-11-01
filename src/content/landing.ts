export const site = {
  name: "NóiĐi",
  description:
    "Luyện nói 8 ngoại ngữ với gia sư AI, được sửa phát âm đến từng âm. Mỗi ngày 10 phút, bắt đầu miễn phí.",
  appStoreUrl: "#",
  googlePlayUrl: "#",
};

export const navLinks = [
  { label: "Cách học", href: "#cach-hoc" },
  { label: "Tính năng", href: "#tinh-nang" },
  { label: "Ngôn ngữ", href: "#ngon-ngu" },
  { label: "Bảng giá", href: "#bang-gia" },
  { label: "Hỏi đáp", href: "#hoi-dap" },
];

export const languages = [
  { code: "EN", name: "Tiếng Anh", lang: "en", hello: "Hello!", phrase: "Nice to meet you!", reading: "/naɪs tə miːt juː/" },
  { code: "JA", name: "Tiếng Nhật", lang: "ja", hello: "こんにちは", phrase: "はじめまして！", reading: "hajimemashite" },
  { code: "KO", name: "Tiếng Hàn", lang: "ko", hello: "안녕하세요", phrase: "만나서 반가워요!", reading: "mannaseo bangawoyo" },
  { code: "ZH", name: "Tiếng Trung", lang: "zh", hello: "你好", phrase: "很高兴认识你！", reading: "hěn gāoxìng rènshi nǐ" },
  { code: "FR", name: "Tiếng Pháp", lang: "fr", hello: "Bonjour", phrase: "Enchanté !", reading: "/ɑ̃.ʃɑ̃.te/" },
  { code: "DE", name: "Tiếng Đức", lang: "de", hello: "Hallo", phrase: "Freut mich!", reading: "/fʁɔʏt mɪç/" },
  { code: "ES", name: "Tiếng Tây Ban Nha", lang: "es", hello: "¡Hola!", phrase: "¡Mucho gusto!", reading: "/ˈmu.tʃo ˈɡus.to/" },
  { code: "TH", name: "Tiếng Thái", lang: "th", hello: "สวัสดี", phrase: "ยินดีที่ได้รู้จัก", reading: "yin-dii thîi dâi rúu-jàk" },
];

export const steps = [
  {
    id: "listen",
    title: "Nghe người thật nói",
    body: "Mỗi bài là một tình huống bạn sẽ gặp thật: gọi món, phỏng vấn, hỏi đường. Nghe đúng tốc độ tự nhiên, bấm vào câu nào là hiện nghĩa câu đó.",
    accent: "bg-azure text-white",
  },
  {
    id: "speak",
    title: "Mở miệng ngay từ phút đầu",
    body: "Không chờ thuộc hết từ vựng. Gia sư AI hỏi, bạn trả lời thành tiếng, cuộc hội thoại đi tiếp theo đúng những gì bạn vừa nói.",
    accent: "bg-tangerine text-ink",
  },
  {
    id: "fix",
    title: "Sửa đúng âm bạn sai",
    body: "Không chỉ báo đúng hay sai. App chỉ ra âm nào lệch, đặt lưỡi ra sao, rồi cho bạn thử lại đến khi nghe ổn.",
    accent: "bg-sun text-ink",
  },
  {
    id: "remember",
    title: "Nhớ lâu mà không phải nhồi",
    body: "Những câu bạn từng vấp sẽ quay lại đúng lúc sắp quên. Ôn ít, nhớ chắc, và câu nói bật ra được khi cần.",
    accent: "bg-ink text-white",
  },
];

export const stats = [
  { value: 8, suffix: "", label: "ngôn ngữ phổ biến" },
  { value: 1200, suffix: "+", label: "tình huống hội thoại" },
  { value: 10, suffix: " phút", label: "mỗi ngày là đủ" },
  { value: 850000, suffix: "+", label: "người đang học" },
];

export const scenarios = ["Phỏng vấn", "Sân bay", "Họp online", "Gọi món", "Hẹn hò", "Khám bệnh"];

export const testimonials = [
  {
    quote: "Học tiếng Anh 12 năm mà gặp khách vẫn im. Sau ba tháng nói với app mỗi tối, mình dám tự thuyết trình trong buổi họp với đối tác.",
    name: "Minh Anh",
    role: "Kế toán, học tiếng Anh",
    tone: "bg-azure text-white",
    tail: "rounded-bl-md",
    badge: "bg-sun text-ink",
    offset: "lg:mt-16",
  },
  {
    quote: "Điều mình thích nhất là được sửa từng âm. Trước giờ không ai chỉ cho mình rằng mình đọc sai trường âm tiếng Nhật.",
    name: "Quốc Bảo",
    role: "Kỹ sư phần mềm, học tiếng Nhật",
    tone: "bg-sun text-ink",
    tail: "rounded-br-md",
    badge: "bg-ink text-white",
    offset: "",
  },
  {
    quote: "Nói sai với AI không hề ngại. Mình luyện đi luyện lại đến khi quen rồi mới dám bắt chuyện với bạn người Hàn.",
    name: "Thu Hà",
    role: "Sinh viên, học tiếng Hàn",
    tone: "bg-tangerine text-ink",
    tail: "rounded-bl-md",
    badge: "bg-white text-ink",
    offset: "lg:mt-24",
  },
];

export const plans = [
  {
    name: "Miễn phí",
    note: "Để làm quen với việc mở miệng mỗi ngày.",
    monthly: 0,
    yearly: 0,
    cta: "Bắt đầu miễn phí",
    featured: false,
    perks: ["1 ngôn ngữ", "Bài học nền tảng mỗi ngày", "5 lượt nói với gia sư AI mỗi ngày"],
  },
  {
    name: "Plus",
    note: "Cho người muốn nói được thật sự, và nhanh.",
    monthly: 129000,
    yearly: 89000,
    cta: "Chọn gói Plus",
    featured: true,
    perks: ["Cả 8 ngôn ngữ", "Hội thoại AI không giới hạn", "Chấm phát âm đến từng âm", "Tải bài học để học offline"],
  },
  {
    name: "Gia đình",
    note: "Cả nhà cùng học, mỗi người một lộ trình.",
    monthly: 199000,
    yearly: 149000,
    cta: "Chọn gói Gia đình",
    featured: false,
    perks: ["Mọi quyền lợi của gói Plus", "Tối đa 6 thành viên", "Báo cáo tiến độ cho cả nhà"],
  },
];

export const faqs = [
  {
    q: "Mình mất gốc thì có học được không?",
    a: "Được. Bạn làm một bài kiểm tra ngắn khi bắt đầu, sau đó app xếp lộ trình đúng trình độ, kể cả khi bạn chưa biết bảng chữ cái.",
  },
  {
    q: "Mỗi ngày cần học bao lâu?",
    a: "Khoảng 10 phút là đủ cho một bài trọn vẹn: nghe, nói, sửa và ôn. Học đều mỗi ngày hiệu quả hơn một buổi dài vào cuối tuần.",
  },
  {
    q: "Gia sư AI có thay được giáo viên thật không?",
    a: "Không hoàn toàn, và cũng không cần. Gia sư AI cho bạn lượng thời gian nói rất lớn mà không ngại sai. Khi đã quen miệng, học với giáo viên hay nói chuyện với người bản xứ sẽ dễ hơn nhiều.",
  },
  {
    q: "Không có mạng thì có học được không?",
    a: "Gói Plus và Gia đình cho phép tải bài học để nghe và ôn offline. Phần hội thoại và chấm phát âm với AI vẫn cần kết nối mạng.",
  },
  {
    q: "Mình có thể học nhiều ngôn ngữ cùng lúc không?",
    a: "Gói Miễn phí học 1 ngôn ngữ. Từ gói Plus trở lên, bạn học cả 8 ngôn ngữ và đổi qua lại bất cứ lúc nào.",
  },
  {
    q: "Hủy gói trả phí như thế nào?",
    a: "Bạn hủy ngay trong phần cài đặt tài khoản. Gói vẫn dùng được đến hết kỳ đã thanh toán, sau đó tài khoản tự chuyển về gói Miễn phí.",
  },
];
