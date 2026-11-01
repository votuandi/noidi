# Pha 5 · Review và sửa

Mục tiêu: một vòng review độc lập, sửa hết lỗi mức **blocker** và **major**, PR sẵn sàng để bạn merge. Không tự merge.

## Ai review

- Chạy trong **Claude Code**: giao subagent `story-reviewer` (ngữ cảnh sạch, chỉ đọc). Code do Codex viết → đây là review chéo.
- Chạy trong **Codex**: dừng và nhờ bạn chạy `/run-story <ID> --only review` trong Claude Code, vì `scripts/agents/claude-review.sh <ID>` cần mạng nên không chạy được trong sandbox. Script chỉ dùng được khi chạy ngoài sandbox (terminal thường, hoặc bạn duyệt trong phiên Codex). Codex chỉ tự review theo checklist khi bạn đồng ý, và ghi rõ "tự review" trong `review.md`.

## Đầu vào của người review (chỉ những thứ này)

- AC trong `docs/plan/stories/<ID>.md`.
- `docs/work/<ID>/cooking.md` (spec đã duyệt) và `implement-report.md`.
- `git diff origin/main...HEAD` (giới hạn theo file nếu diff lớn: `git diff --stat` trước).
- [`../checklists/review.md`](../checklists/review.md).
- Được phép chạy: `node scripts/agents/verify.mjs`; Playwright MCP để kiểm tra UI.

## Đầu ra: `docs/work/<ID>/review.md` theo [mẫu](../templates/review.md)

- `verdict: approved | changes-requested`, `round: N`.
- Bảng AC: đạt / chưa đạt / không kiểm được + bằng chứng (test nào, ảnh nào, dòng code nào).
- Phát hiện theo mức: **blocker** (sai AC, lỗi bảo mật, mất dữ liệu, build hỏng), **major** (bug có thể gặp, thiếu test cho AC, lệch UI spec rõ), **minor** (đặt tên, trùng lặp nhỏ), **nit**. Mỗi phát hiện: `file:dòng`, vấn đề, đề xuất sửa, người sửa (nhỏ: điều phối viên; lớn: implementer).

## Vòng sửa (tối đa 2)

1. Đăng review lên PR: `gh pr comment <branch> --body-file docs/work/<ID>/review.md`.
2. Sửa blocker + major (minor sửa nếu rẻ; nit bỏ qua được):
   - Lỗi nhỏ: điều phối viên sửa trực tiếp.
   - Lỗi lớn: Claude Code gọi `scripts/agents/codex-implement.sh <ID> --review` (Codex nhận `review.md`); Codex tự sửa khi là điều phối viên.
3. Chạy lại lệnh xác minh, commit `fix(<ID>): address review round N`, push.
4. Review lại **chỉ phần diff mới** + các phát hiện cũ. Hết blocker/major → `verdict: approved`.
5. Sau vòng 2 vẫn còn blocker → dừng, báo bạn kèm lựa chọn.

## Kết thúc

```bash
node scripts/agents/story.mjs mark docs/work/<ID>/review.md verdict approved
node scripts/agents/story.mjs status <ID> done
git add docs/work/<ID> docs/plan/stories/<ID>.md
git commit -m "docs(<ID>): review approved"
git push
gh pr edit <branch> --body-file docs/work/<ID>/pr-body.md   # cập nhật tick AC, kết quả review
```

Báo bạn: link PR, tóm tắt 3–5 dòng, việc còn lại (minor chưa sửa, rủi ro). Nhắc: story chỉ thật sự `done` trên `main` khi bạn merge PR.
