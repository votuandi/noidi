import { describe, expect, it, vi } from "vitest";
import { createActiveTimer, type VisibilitySource } from "./active-timer";

function fixture(initialVisible = true, maxMs?: number) {
  let time = 0;
  let visible = initialVisible;
  let onChange = () => {};
  const unsubscribe = vi.fn();
  const visibility: VisibilitySource = {
    isVisible: () => visible,
    subscribe(callback) { onChange = callback; return unsubscribe; },
  };
  const timer = createActiveTimer({ now: () => time, visibility, maxMs });
  return {
    timer, unsubscribe,
    advance(ms: number) { time += ms; },
    setVisible(value: boolean) { visible = value; onChange(); },
  };
}

describe("active learning timer", () => {
  it("counts only visible time and stops exactly once", () => {
    const f = fixture();
    f.advance(1000);
    expect(f.timer.elapsedMs()).toBe(1000);
    f.setVisible(false);
    f.advance(5000);
    expect(f.timer.elapsedMs()).toBe(1000);
    f.setVisible(true);
    f.advance(500);
    expect(f.timer.stop()).toBe(1500);
    f.advance(1000);
    f.setVisible(false);
    expect(f.timer.stop()).toBe(1500);
    expect(f.timer.elapsedMs()).toBe(1500);
    expect(f.unsubscribe).toHaveBeenCalledOnce();
  });

  it("starts paused when hidden", () => {
    const f = fixture(false);
    f.advance(5000);
    f.setVisible(true);
    f.advance(100);
    expect(f.timer.stop()).toBe(100);
  });

  it("caps duration and returns integer milliseconds without losing fractions", () => {
    const f = fixture(true, 10);
    f.advance(0.6);
    expect(f.timer.elapsedMs()).toBe(0);
    f.advance(0.6);
    expect(f.timer.elapsedMs()).toBe(1);
    f.advance(100);
    expect(f.timer.stop()).toBe(10);
    const defaultCap = fixture();
    defaultCap.advance(20_000_000);
    expect(defaultCap.timer.stop()).toBe(14_400_000);
  });

  it("works without document in Node", () => {
    let time = 0;
    const timer = createActiveTimer({ now: () => time });
    time = 123;
    expect(timer.stop()).toBe(123);
  });
});
