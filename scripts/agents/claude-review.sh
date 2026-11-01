#!/usr/bin/env bash
# Giao pha review của /run-story cho Claude Code chạy headless (gọi từ Codex).
#
#   scripts/agents/claude-review.sh <ID> [vòng]
#
# Claude chỉ đọc code, chạy lệnh kiểm tra và ghi docs/work/<ID>/review.md. Không sửa code.
# Mã thoát: 0 xong · 2 sai tham số · 3 không có claude.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

[[ $# -ge 1 ]] || { echo "Cách dùng: $0 <ID> [vòng]" >&2; exit 2; }
ID="$(node scripts/agents/story.mjs resolve "$1" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).id))')"
ROUND="${2:-1}"
WORK="docs/work/$ID"

if ! command -v claude >/dev/null 2>&1; then
  echo "NO_CLAUDE: không tìm thấy lệnh claude. Tự review theo docs/agents/checklists/review.md và ghi rõ 'tự review'." >&2
  exit 3
fi

PROMPT="Đóng vai reviewer theo hướng dẫn trong .claude/agents/story-reviewer.md cho story $ID, vòng $ROUND.
Làm đúng mục 'Đầu vào' và 'Đầu ra' của docs/agents/run-story/05-review.md.
Ghi kết quả vào $WORK/review.md theo mẫu docs/agents/templates/review.md (frontmatter round: $ROUND).
Vòng > 1: chỉ review phần thay đổi kể từ vòng trước và kiểm tra lại các phát hiện cũ.
Không sửa bất kỳ file nào khác ngoài $WORK/review.md. Trả lời cuối: verdict và số phát hiện theo mức."

claude -p "$PROMPT" \
  --allowedTools "Read,Grep,Glob,Write($WORK/review.md),Edit($WORK/review.md),Bash(git diff:*),Bash(git log:*),Bash(git status:*),Bash(npm run lint:*),Bash(npx tsc:*),Bash(npm test:*),Bash(npm run build:*),Bash(node scripts/agents/story.mjs:*)"
