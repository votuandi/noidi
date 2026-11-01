#!/usr/bin/env bash
# Giao pha review của /run-story cho Claude Code chạy headless (gọi từ Codex, ngoài sandbox).
#
#   scripts/agents/claude-review.sh <ID> [vòng]
#
# Claude chỉ đọc code, chạy lệnh kiểm tra và ghi docs/work/<ID>/review.md. Không sửa code.
# Tìm claude trong PATH, rồi $CLAUDE_BIN, rồi bản đi kèm extension VS Code.
# Mã thoát: 0 xong · 2 sai tham số · 3 không có claude · 4 claude lỗi hoặc không ghi review.md.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"

[[ $# -ge 1 ]] || { echo "Cách dùng: $0 <ID> [vòng]" >&2; exit 2; }
ID="$(node scripts/agents/story.mjs resolve "$1" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).id))')"
ROUND="${2:-1}"
WORK="docs/work/$ID"

case "$(whoami)" in
  *CodexSandbox*)
    echo "CLAUDE_FAILED: đang ở trong sandbox Codex, không có mạng. Chạy /run-story $ID --only review trong Claude Code." >&2
    exit 4 ;;
esac

CLAUDE="$(command -v claude || true)"
[[ -n "$CLAUDE" ]] || CLAUDE="${CLAUDE_BIN:-}"
if [[ -z "$CLAUDE" ]]; then
  CLAUDE="$(ls -d "$HOME"/.vscode/extensions/anthropic.claude-code-*/resources/native-binary/claude* 2>/dev/null | sort -V | tail -n 1 || true)"
fi
if [[ -z "$CLAUDE" ]]; then
  echo "NO_CLAUDE: không tìm thấy claude. Chạy /run-story $ID --only review trong Claude Code, hoặc đặt CLAUDE_BIN." >&2
  exit 3
fi

PROMPT="Đóng vai reviewer theo hướng dẫn trong .claude/agents/story-reviewer.md cho story $ID, vòng $ROUND.
Làm đúng mục 'Đầu vào' và 'Đầu ra' của docs/agents/run-story/05-review.md.
Ghi kết quả vào $WORK/review.md theo mẫu docs/agents/templates/review.md (frontmatter round: $ROUND).
Vòng > 1: chỉ review phần thay đổi kể từ vòng trước và kiểm tra lại các phát hiện cũ.
Không sửa bất kỳ file nào khác ngoài $WORK/review.md. Trả lời cuối: verdict và số phát hiện theo mức."

BEFORE="$(stat -c %Y "$WORK/review.md" 2>/dev/null || echo 0)"
set +e
"$CLAUDE" -p "$PROMPT" </dev/null \
  --allowedTools "Read,Grep,Glob,Edit($WORK/review.md),Bash(git diff:*),Bash(git log:*),Bash(git status:*),Bash(npm run lint:*),Bash(npx tsc:*),Bash(npm test:*),Bash(npm run build:*),Bash(node scripts/agents/verify.mjs:*),Bash(node scripts/agents/story.mjs:*),mcp__playwright"
STATUS=$?
set -e

AFTER="$(stat -c %Y "$WORK/review.md" 2>/dev/null || echo 0)"
if [[ $STATUS -ne 0 || "$AFTER" == "$BEFORE" ]]; then
  echo "CLAUDE_FAILED: claude thoát mã $STATUS hoặc không ghi $WORK/review.md. Sandbox Codex không có mạng nên phải chạy lệnh này ngoài sandbox." >&2
  exit 4
fi
