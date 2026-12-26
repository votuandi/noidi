import { it, expect } from "vitest";
import {
  ActivePlaybackTracker,
  creditPlayback,
  type PlaybackInterval,
} from "./activity";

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
const baseClock = {
  midnightMs,
  nowMs: midnightMs + 15_000,
  recentIntervals: [] as PlaybackInterval[],
};

it("gửi lại cùng gói sau 10 giây và sau 75 giây đều không cộng thêm", () => {
  const first = creditPlayback(15, baseClock, baseClock.nowMs);
  expect(first.stale).toBe(false);
  expect(first.todaySeconds).toBe(15);

  const retry10s = creditPlayback(
    15,
    { ...baseClock, nowMs: baseClock.nowMs + 10_000, recentIntervals: first.nextIntervals },
    baseClock.nowMs,
  );
  expect(retry10s.stale).toBe(false);
  expect(retry10s.todaySeconds).toBe(0);

  const retry75s = creditPlayback(
    15,
    { ...baseClock, nowMs: baseClock.nowMs + 75_000, recentIntervals: retry10s.nextIntervals },
    baseClock.nowMs,
  );
  expect(retry75s.stale).toBe(false);
  expect(retry75s.todaySeconds).toBe(0);
});

it("hai tab phát giây 0–15 và 5–20 cho đúng tổng 20 giây ở cả hai thứ tự", () => {
  // Thứ tự thuận: [0, 15] trước, [5, 20] sau
  const a1 = creditPlayback(15, { ...baseClock, nowMs: midnightMs + 25_000 }, midnightMs + 15_000);
  const a2 = creditPlayback(
    15,
    { ...baseClock, nowMs: midnightMs + 26_000, recentIntervals: a1.nextIntervals },
    midnightMs + 20_000,
  );
  expect(a1.todaySeconds + a2.todaySeconds).toBe(20);

  // Thứ tự đảo: [5, 20] trước, [0, 15] sau
  const b1 = creditPlayback(15, { ...baseClock, nowMs: midnightMs + 25_000 }, midnightMs + 20_000);
  const b2 = creditPlayback(
    15,
    { ...baseClock, nowMs: midnightMs + 26_000, recentIntervals: b1.nextIntervals },
    midnightMs + 15_000,
  );
  expect(b1.todaySeconds).toBe(15);
  expect(b2.todaySeconds).toBe(5);
  expect(b1.todaySeconds + b2.todaySeconds).toBe(20);
});

it("năm gói 120 giây gửi sát nhau chỉ tính 120 giây", () => {
  let recentIntervals: PlaybackInterval[] = [];
  let total = 0;
  for (let i = 0; i < 5; i++) {
    const end = midnightMs + 180_000;
    const result = creditPlayback(
      120,
      { ...baseClock, nowMs: end + i * 10, recentIntervals },
      end,
    );
    recentIntervals = result.nextIntervals;
    total += result.todaySeconds;
  }
  expect(total).toBe(120);
});

it("gói qua nửa đêm trễ 10 giây và trễ 70 giây vẫn chia đúng theo mốc kết thúc gốc", () => {
  expect(
    creditPlayback(15, { ...baseClock, nowMs: midnightMs + 15_000 }, midnightMs + 5_000),
  ).toMatchObject({
    stale: false,
    prevDaySeconds: 10,
    todaySeconds: 5,
  });

  expect(
    creditPlayback(15, { ...baseClock, nowMs: midnightMs + 75_000 }, midnightMs + 5_000),
  ).toMatchObject({
    stale: false,
    prevDaySeconds: 10,
    todaySeconds: 5,
  });
});

it("từ chối gói quá hạn (> 5 phút) thay vì đẩy mốc sang ngày mới", () => {
  const stale = creditPlayback(
    15,
    { ...baseClock, nowMs: midnightMs + 6 * 60_000 },
    midnightMs + 5_000,
  );
  expect(stale).toMatchObject({
    stale: true,
    prevDaySeconds: 0,
    todaySeconds: 0,
  });
});
