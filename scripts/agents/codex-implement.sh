#!/usr/bin/env bash
# Giao pha implement của /run-story cho Codex (gọi từ Claude Code).
#
#   scripts/agents/codex-implement.sh <ID>                 # làm các bước chưa xong trong cooking.md
#   scripts/agents/codex-implement.sh <ID> --fix <logfile> # sửa lỗi từ log lệnh xác minh
#   scripts/agents/codex-implement.sh <ID> --review        # sửa phát hiện trong review.md (người sửa: implementer)
#
# --fix và --review tiếp tục phiên Codex trước (lưu ở $WORK/codex-session) nên không phải đọc lại từ đầu.
# Lần chạy mặc định mở phiên mới (khởi động lạnh có chủ đích); mọi id phiên được nối vào $WORK/codex-sessions.log.
# Báo cáo mỗi lần chạy được nối vào cuối implement-report.md, không đè lên Kiểm tra UI hay link PR.
#
# Mã thoát: 0 xong · 2 sai tham số · 3 không có codex · 4 codex lỗi hoặc không báo cáo (xem $WORK/codex.log).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

[[ $# -ge 1 ]] || { echo "Cách dùng: $0 <ID> [--fix <logfile> | --review]" >&2; exit 2; }
ID="$(node scripts/agents/story.mjs resolve "$1" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).id))')"
WORK="docs/work/$ID"
MODE="${2:-}"

if ! command -v codex >/dev/null 2>&1; then
  echo "NO_CODEX: không tìm thấy lệnh codex. Điều phối viên tự implement (xem docs/agents/run-story/03-implement.md)." >&2
  exit 3
fi
[[ -f "$WORK/cooking.md" ]] || { echo "Thiếu $WORK/cooking.md" >&2; exit 2; }

read -r -d '' BASE <<EOF || true
Bạn là implementer cho story $ID trong repo này. Tuân thủ AGENTS.md.
Đầu vào DUY NHẤT: $WORK/cooking.md và các file nó nêu. Không đọc docs/plan, không khám phá repo ngoài các file đó.
Quy tắc:
- Làm lần lượt các bước chưa đánh dấu [x] trong mục "Các bước thực hiện". Sau mỗi bước chạy lệnh "Kiểm tra xong bước"; đạt thì đổi "- [ ] Xong" thành "- [x] Xong".
- Không thêm tính năng, thư viện, file ngoài "Bản đồ thay đổi". Không sửa file trong mục "Không được làm".
- Không cài gói (đã cài sẵn). Không commit, không push, không đổi nhánh.
- Next.js 16.4 khác kiến thức cũ: tra node_modules/next/dist/docs/ khi dùng API Next.js.
- Sandbox không có mạng và npm/npx báo EPERM. Xác minh bằng: node scripts/agents/verify.mjs [lint types test schema seed skills pipeline build] (bước db cần Docker, không chạy trong sandbox). Git chỉ dùng để đọc, dạng: git -c safe.directory=* status.
- Skill: chỉ mở skill mà cooking.md nêu tên (.agents/skills/<tên>/SKILL.md và đúng file rules/<quy tắc>.md được nêu), không tự khám phá skill khác. Chế độ --fix: dùng skill systematic-debugging. Chế độ --review: dùng skill receiving-code-review.
- Lệch nhỏ so với spec (chỉ có một cách hợp lý): tự quyết, ghi dòng "Ruling: <quyết định> — <lý do> — <cái giá nếu sai>" trong mục Ghi chú cho reviewer, rồi làm tiếp.
- Dừng ở bước đó và ghi mục "Chặn" (không tự thiết kế lại) CHỈ KHI: đụng bảo mật/phân quyền, phải đổi schema DB hoặc hợp đồng API, cần thư viện mới, thao tác phá hủy dữ liệu, hoặc spec sai đến mức mọi cách làm đều là đoán.
- Bước cần Docker hoặc mạng: viết code, ghi "chưa xác minh được" trong báo cáo, không đánh [x].
Không tự ghi implement-report.md. Tin nhắn cuối cùng của bạn CHÍNH LÀ báo cáo, gồm các mục:
### Các bước đã xong (số bước + file đã đổi)
### Lệnh xác minh (lint, types, test, schema, seed, skills, pipeline, build: đạt/lỗi, trích lỗi ngắn)
### Chặn (để trống nếu không có)
### Ghi chú cho reviewer (chỗ khó, giả định đã dùng, các dòng Ruling:)
EOF

case "$MODE" in
  "")
    PROMPT="$BASE" ;;
  --fix)
    LOG="${3:-}"
    [[ -f "$LOG" ]] || { echo "--fix cần đường dẫn log lỗi" >&2; exit 2; }
    PROMPT="CHẾ ĐỘ SỬA LỖI: các bước đã làm, nhưng lệnh xác minh báo lỗi, log ở $LOG. Đọc log, sửa đúng nguyên nhân, không mở rộng phạm vi, rồi chạy lại lệnh xác minh và báo cáo theo mẫu." ;;
  --review)
    [[ -f "$WORK/review.md" ]] || { echo "Thiếu $WORK/review.md" >&2; exit 2; }
    PROMPT="CHẾ ĐỘ SỬA THEO REVIEW: đọc $WORK/review.md. Sửa mọi phát hiện mức blocker và major có cột \"Người sửa\" là implementer. Không sửa phát hiện khác. Báo cáo theo mẫu, thêm mục ### Đã sửa theo review (số phát hiện → thay đổi)." ;;
  *)
    echo "Tham số không hợp lệ: $MODE" >&2; exit 2 ;;
esac

SESSION_FILE="$WORK/codex-session"
SESSION=""
[[ -n "$MODE" && -f "$SESSION_FILE" ]] && SESSION="$(<"$SESSION_FILE")"
[[ -z "$MODE" || -n "$SESSION" ]] || PROMPT="$BASE

$PROMPT"

LAST="$WORK/codex-last-message.md"
rm -f "$LAST"
echo "Codex đang implement $ID (chế độ: ${MODE:-mặc định}${SESSION:+, tiếp tục phiên $SESSION}). Log: $WORK/codex.log"

# stdin đóng để codex không chờ đọc thêm khi chạy nền; set +e để giữ mã thoát của codex.
set +e
if [[ -n "$SESSION" ]]; then
  codex exec resume "$SESSION" -c 'sandbox_mode="workspace-write"' -o "$LAST" "$PROMPT" </dev/null 2>&1 | tee "$WORK/codex.log" | tail -n 40
else
  codex exec -s workspace-write -o "$LAST" "$PROMPT" </dev/null 2>&1 | tee "$WORK/codex.log" | tail -n 40
fi
STATUS=${PIPESTATUS[0]}
set -e

if [[ $STATUS -ne 0 || ! -s "$LAST" ]]; then
  echo "CODEX_FAILED: codex thoát mã $STATUS hoặc không có báo cáo. implement-report.md giữ nguyên. Xem $WORK/codex.log." >&2
  exit 4
fi

NEW_SESSION="$(sed -n 's/^session id: //p' "$WORK/codex.log" | head -n 1 | tr -d '\r')"
if [[ -n "$NEW_SESSION" ]]; then
  printf '%s\n' "$NEW_SESSION" > "$SESSION_FILE"
  printf '%s %s %s\n' "$(date '+%Y-%m-%d %H:%M')" "${MODE:-implement}" "$NEW_SESSION" >> "$WORK/codex-sessions.log"
fi

{
  printf '\n## Codex · %s · %s\n\n' "${MODE:-implement}" "$(date '+%Y-%m-%d %H:%M')"
  cat "$LAST"
  printf '\n'
} >> "$WORK/implement-report.md"
echo "Xong. Báo cáo nối vào: $WORK/implement-report.md"
