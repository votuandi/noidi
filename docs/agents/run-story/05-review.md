# Pha 5 · Review và sửa

Mục tiêu: một vòng review độc lập, sửa hết lỗi mức **blocker** và **major**, PR sẵn sàng để bạn merge. Không tự merge.

## Ai review

- Chạy trong **Claude Code**: giao subagent `story-reviewer` (ngữ cảnh sạch, chỉ đọc). Code do Codex viết → đây là review chéo.
- Chạy trong **Codex**: dừng và nhờ bạn chạy `/run-story <ID> --only review` trong Claude Code, vì `scripts/agents/claude-review.sh <ID>` cần mạng nên không chạy được trong sandbox. Script chỉ dùng được khi chạy ngoài sandbox (terminal thường, hoặc bạn duyệt trong phiên Codex). Codex chỉ tự review theo checklist khi bạn đồng ý, và ghi rõ "tự review" trong `review.md`.

## Đầu vào của người review (chỉ những thứ này)

- AC trong `docs/plan/stories/<ID>.md`.
- `docs/work/<ID>/cooking.md` (spec đã duyệt) và `implement-report.md`.
- Diff **bỏ file sinh tự động** (giới hạn theo file nếu diff lớn: `--stat` trước):

  ```bash
  git diff origin/main...HEAD -- . ':!package-lock.json' ':!db/seed.sql' ':!src/lib/db/types.ts' ':!**/*.generated.ts' ':!**/lesson.json' ':!.claude/skills/**' ':!.agents/skills/**' ':!.agents/plugins/*/skills/**'
  ```

  File sinh tự động được kiểm bằng lệnh `--check` của chúng, không cần đọc.
- [`../checklists/review.md`](../checklists/review.md).
- Được phép chạy: `node scripts/agents/verify.mjs`; Playwright MCP để kiểm tra UI.

## Đầu ra: `docs/work/<ID>/review.md` theo [mẫu](../templates/review.md)

- `verdict: approved | changes-requested`, `round: N`.
- Vòng sau: bảng phát hiện cũ có thêm cột **Trạng thái** (đã sửa / chưa sửa / hoãn / không còn áp dụng).
- Bảng AC: đạt / chưa đạt / không kiểm được + bằng chứng (test nào, ảnh nào, dòng code nào).
- Phát hiện theo mức: **blocker** (sai AC, lỗi bảo mật, mất dữ liệu, build hỏng), **major** (bug có thể gặp, thiếu test cho AC, lệch UI spec rõ), **minor** (đặt tên, trùng lặp nhỏ), **nit**. Mỗi phát hiện: `file:dòng`, vấn đề, đề xuất sửa, người sửa (nhỏ: điều phối viên; lớn: implementer).

## Chọn model cho reviewer

| Vòng | Model | Ghi chú |
| --- | --- | --- |
| 1 | `opus` (mặc định của `story-reviewer`) | Cả diff, tìm lỗi khó |
| 2+ | `sonnet` (truyền `model` khi gọi subagent) | Diff nhỏ của bản sửa; dùng `opus` nếu bản sửa đụng bảo mật/phân quyền hoặc lớn |

## Vòng sửa (tối đa 2)

1. Kiểm PR còn mở: `gh pr view <branch> --json state`. `MERGED` → dừng vòng sửa, báo bạn; bản sửa đi qua PR mới (xem `04-pr.md` bước 2). Đăng review lên PR: `gh pr comment <branch> --body-file docs/work/<ID>/review.md`. Ghi lại SHA hiện tại: `git rev-parse HEAD` (mốc cho vòng sau).
2. Trước khi sửa, kiểm chứng từng phát hiện (skill `receiving-code-review`): đúng thật không, có phá gì khác không; reviewer sai thì ghi lý do phản biện vào `review.md`, không sửa cho vừa lòng. Phát hiện cần quyết định của bạn (đổi thiết kế, đổi AC) → hỏi bạn.
3. Sửa blocker + major (minor sửa nếu rẻ; nit bỏ qua được):
   - Lỗi nhỏ: điều phối viên sửa trực tiếp.
   - Lỗi lớn: Claude Code gọi `scripts/agents/codex-implement.sh <ID> --review` (Codex nhận `review.md`); Codex tự sửa khi là điều phối viên.
4. Chạy lại lệnh xác minh, commit `fix(<ID>): address review round N`, push.
5. Review lại bằng **reviewer mới** (không resume reviewer cũ — resume nạp lại cả transcript): chỉ đưa `git diff <SHA bước 1>..HEAD` (vẫn bỏ file sinh tự động), bảng phát hiện cũ trong `review.md`, và tóm tắt ngắn đã sửa gì — dùng mẫu [`templates/re-review-prompt.md`](../templates/re-review-prompt.md). Hết blocker/major → `verdict: approved`.
6. Sau vòng 2 vẫn còn blocker → dừng, báo bạn kèm lựa chọn.

## Kết thúc

```bash
node scripts/agents/story.mjs mark docs/work/<ID>/review.md verdict approved
node scripts/agents/story.mjs status <ID> done
git add docs/work/<ID> docs/plan/stories/<ID>.md
git commit -m "docs(<ID>): review approved"
git push
gh pr edit <branch> --body-file docs/work/<ID>/pr-body.md   # cập nhật tick AC, kết quả review
gh pr ready <branch>                                        # bỏ nháp: giờ mới merge được
gh pr view <branch> --json state,headRefOid                 # phải OPEN, headRefOid = git rev-parse HEAD
gh pr checks <branch>                                       # CI của đúng head đó
```

Chỉ báo "sẵn sàng merge" khi PR `OPEN` và CI xanh trên đúng `headRefOid`; CI còn chạy thì nói rõ là đang chạy.

Báo bạn: link PR, tóm tắt 3–5 dòng, việc còn lại (minor chưa sửa, rủi ro). Nhắc: story chỉ thật sự `done` trên `main` khi bạn merge PR; merge xong chạy `node scripts/agents/story.mjs cleanup`.
