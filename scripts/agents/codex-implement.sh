#!/usr/bin/env bash
# Giao pha implement của /run-story cho Codex (gọi từ Claude Code).
#
#   scripts/agents/codex-implement.sh <ID>                 # làm các bước chưa xong trong cooking.md
#   scripts/agents/codex-implement.sh <ID> --fix <logfile> # sửa lỗi từ log lệnh xác minh
#   scripts/agents/codex-implement.sh <ID> --review        # sửa phát hiện trong review.md (người sửa: implementer)
#
# Mã thoát: 0 xong · 2 sai tham số · 3 không có codex · khác: lỗi của codex.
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
- Spec sai hoặc bất khả thi: dừng ở bước đó, ghi vào mục "Chặn" của báo cáo, không tự thiết kế lại.
Khi kết thúc, ghi (ghi đè) $WORK/implement-report.md gồm các mục:
## Các bước đã xong (số bước + file đã đổi)
## Lệnh xác minh (npm run lint, npx tsc --noEmit, npm test --if-present, npm run build: đạt/lỗi, trích lỗi ngắn)
## Chặn (để trống nếu không có)
## Ghi chú cho reviewer (chỗ khó, giả định đã dùng)
EOF

case "$MODE" in
  "")
    PROMPT="$BASE" ;;
  --fix)
    LOG="${3:-}"
    [[ -f "$LOG" ]] || { echo "--fix cần đường dẫn log lỗi" >&2; exit 2; }
    PROMPT="$BASE

CHẾ ĐỘ SỬA LỖI: các bước đã làm, nhưng lệnh xác minh báo lỗi dưới đây. Sửa đúng nguyên nhân, không mở rộng phạm vi, rồi chạy lại lệnh xác minh và cập nhật báo cáo.
--- LOG ---
$(tail -n 200 "$LOG")" ;;
  --review)
    [[ -f "$WORK/review.md" ]] || { echo "Thiếu $WORK/review.md" >&2; exit 2; }
    PROMPT="$BASE

CHẾ ĐỘ SỬA THEO REVIEW: đọc thêm $WORK/review.md. Sửa mọi phát hiện mức blocker và major có cột \"Người sửa\" là implementer. Không sửa phát hiện khác. Thêm vào báo cáo mục ## Đã sửa theo review (số phát hiện → thay đổi)." ;;
  *)
    echo "Tham số không hợp lệ: $MODE" >&2; exit 2 ;;
esac

mkdir -p "$WORK"
echo "Codex đang implement $ID (chế độ: ${MODE:-mặc định}). Log: $WORK/codex.log"
codex exec --full-auto -o "$WORK/codex-last-message.md" "$PROMPT" 2>&1 | tee "$WORK/codex.log" | tail -n 40
echo "Xong. Báo cáo: $WORK/implement-report.md"
