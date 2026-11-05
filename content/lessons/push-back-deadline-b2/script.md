# Kịch bản · push-back-deadline-b2 · Xin lùi hạn khi phát hiện rủi ro

Trình độ B2 · hội thoại · Trạng thái: nháp

## Lời thoại

**s1 · A (Sam):** Hi Huong, how are things looking for the sprint check-in? Are we still on track to ship the new payment gateway by Friday? _(trọng tâm: weak-forms)_

**s2 · B (Huong):** Um, to be honest, Sam, I'm gonna need to ask for a short extension on that. We ran into a blocker with the partner's test environment. _(trọng tâm: weak-forms, linking-cv)_

**s3 · A (Sam):** Wait, do you mean their API sandbox is down again, or is it a problem on our side?

**s4 · B (Huong):** It's definitely on their end. Their server keeps throwing gateway errors whenever we process test credit cards. I mean, we've completed all our local logic, but we can't run end-to-end integration testing until their staging environment stabilizes. _(trọng tâm: linking-cv)_

**s5 · A (Sam):** I see. That is frustrating. So, are you saying we can't launch any part of the payment module this week? _(trọng tâm: weak-forms)_

**s6 · B (Huong):** Well, not quite. We can still release the updated checkout user interface and the shopping cart refactoring on Friday as planned. We just wanna hold back the live payment integration itself.

**s7 · A (Sam):** Okay, that makes sense. If we postpone the payment API switchover, when do you think we will be ready to deploy the full feature? _(trọng tâm: linking-cv)_

**s8 · B (Huong):** Assuming their team fixes the sandbox by tomorrow afternoon, I reckon we can complete testing by next Tuesday. So, could we move the deadline to Wednesday morning? _(trọng tâm: linking-cv)_

**s9 · A (Sam):** Wednesday morning works for me. That gives us a comfortable buffer for regression testing. You know, I'll email the client team right after this sync to update them on the revised timeline so they aren't caught off guard. _(trọng tâm: weak-forms)_

**s10 · B (Huong):** Thanks, Sam. I'll drop the detailed incident log into our Slack channel so you have all the technical context for that client email.

## Từ vựng mục tiêu

- sprint check-in — s1
- blocker — s2
- sandbox — s3
- staging environment — s4
- refactoring — s6
- switchover — s7
- regression testing — s9
- incident log — s10

## Ý chính

1. Huong requests a deadline extension due to third-party sandbox environment issues blocking integration testing.
2. The team decides to split the release, shipping the checkout UI refactoring on Friday while pushing the payment integration back.
3. Sam agrees to move the payment integration deadline to Wednesday morning to allow adequate regression testing time.
4. Sam agrees to notify the client about the revised timeline, and Huong promises to share the technical incident log for context.

## Báo cáo kiểm tra

| Số liệu | Giá trị |
| --- | --- |
| Số từ | 270 |
| Tốc độ (từ/phút) | 160 |
| Thời lượng dự kiến (ms) | 104850 |
| Câu dài nhất (từ) | 24 |
| Tỷ lệ từ hiếm | 0.011111111111111112 |
| Từ hiếm | ["partner's", 'stabilizes', 'postpone'] |
| Viết tắt/giảm âm | 10 |
| Từ đệm | 7 |
| Câu hỏi lại | 1 |

Đạt kiểm tra.
