import { it, expect } from "vitest";
import { ActivePlaybackTracker } from "./activity";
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

it("năm gói liên tiếp không cộng lặp dung sai", async () => {
  const { creditPlayback } = await import("./activity");
  let elapsed: number | null = null;
  let total = 0;
  for (let i = 0; i < 5; i++) {
    const result = creditPlayback(120, elapsed, 3600);
    total += result.todaySeconds;
    elapsed = -result.advance;
  }
  expect(total).toBe(125);
});
