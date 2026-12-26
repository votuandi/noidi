import { it, expect } from "vitest";
import { ActivePlaybackTracker, creditPlayback } from "./activity";
it("giữ phần lẻ, bỏ pause và khoảng treo", () => {
  const t = new ActivePlaybackTracker();
  t.onPlayingTick(0);
  expect(t.flush(1500)).toBe(1);
  t.onPlayingTick(3500);
  t.onPlayingTick(9500);
  expect(t.flush(10000)).toBe(1);
  expect(t.flush()).toBe(0);
});
it("gửi mỗi 15 giây", () => {
  const t = new ActivePlaybackTracker();
  expect([0, 5000, 10000, 15000, 16000].map((n) => t.onPlayingTick(n))).toEqual(
    [0, 0, 0, 15, 0],
  );
  expect(t.flush()).toBe(1);
});

const midnightMs = Date.parse("2026-12-26T00:00:00+07:00");
const clock = { midnightMs, nowMs: midnightMs + 15_000, lastActivityMs: null };

it("gửi lại gói sau 10 giây không cộng thêm", () => {
  const first = creditPlayback(15, clock, clock.nowMs);
  expect(first.todaySeconds).toBe(15);
  expect(
    creditPlayback(
      15,
      { ...clock, nowMs: clock.nowMs + 10_000, lastActivityMs: first.endMs },
      first.endMs,
    ).todaySeconds,
  ).toBe(0);
});
it("hai tab phát giây 0–15 và 5–20 chỉ tính 20 giây", () => {
  const first = creditPlayback(15, clock);
  const next = creditPlayback(15, {
    ...clock,
    nowMs: midnightMs + 20_000,
    lastActivityMs: first.endMs,
  });
  expect(first.todaySeconds + next.todaySeconds).toBe(20);
});
it("năm gói 120 giây gửi sát nhau chỉ tính 120 giây", () => {
  let lastActivityMs: number | null = null;
  let total = 0;
  for (let i = 0; i < 5; i++) {
    const result = creditPlayback(120, {
      ...clock,
      nowMs: midnightMs + 180_000 + i * 10,
      lastActivityMs,
    });
    lastActivityMs = result.endMs;
    total += result.todaySeconds;
  }
  expect(total).toBe(120);
});
it("gói tới trễ 10 giây chia theo lúc kết thúc phát", () => {
  expect(creditPlayback(15, clock, midnightMs + 5000)).toMatchObject({
    prevDaySeconds: 10,
    todaySeconds: 5,
  });
});
it("giới hạn mốc kết thúc trong phút gần nhất", () => {
  expect(creditPlayback(15, clock, clock.nowMs + 1000).endMs).toBe(clock.nowMs);
  expect(creditPlayback(15, clock, clock.nowMs - 90_000).endMs).toBe(
    clock.nowMs - 60_000,
  );
  expect(creditPlayback(15, clock, midnightMs - 1000)).toMatchObject({
    prevDaySeconds: 15,
    todaySeconds: 0,
  });
});
