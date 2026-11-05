import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetAnalyticsForTest, identifyUser, initAnalytics, isAnalyticsEnabled, resetUser, subscribeAnalytics, track } from "./track";

const props = { lesson_slug: "dev-sample", lesson_version: 1 };
const userId = "f47ac10b-58cc-4372-a567-0e02b2c3d479";
beforeEach(__resetAnalyticsForTest);
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

describe("analytics client", () => {
  it("is a no-op before initialization", () => {
    expect(isAnalyticsEnabled()).toBe(false);
    expect(() => { track("lesson_started", props); identifyUser(userId); resetUser(); }).not.toThrow();
  });

  it("notifies subscribers after delayed initialization and supports unsubscribe", async () => {
    const listener = vi.fn(() => isAnalyticsEnabled());
    const unsubscribe = subscribeAnalytics(listener);
    expect(listener).not.toHaveBeenCalled();
    expect(isAnalyticsEnabled()).toBe(false);

    await Promise.resolve();
    const client = { capture: vi.fn(), identify: vi.fn(), reset: vi.fn() };
    initAnalytics(client);
    expect(listener).toHaveBeenCalledOnce();
    expect(listener).toHaveReturnedWith(true);

    unsubscribe();
    initAnalytics(client);
    expect(listener).toHaveBeenCalledOnce();
  });

  it("clears subscriptions when resetting analytics for tests", () => {
    const listener = vi.fn();
    subscribeAnalytics(listener);
    __resetAnalyticsForTest();
    expect(isAnalyticsEnabled()).toBe(false);
    initAnalytics({ capture: vi.fn(), identify: vi.fn(), reset: vi.fn() });
    expect(listener).not.toHaveBeenCalled();
  });

  it("sanitizes events, validates identity and resets", () => {
    const client = { capture: vi.fn(), identify: vi.fn(), reset: vi.fn() };
    initAnalytics(client);
    expect(isAnalyticsEnabled()).toBe(true);
    track("lesson_started", { ...props, transcript: "private" } as never);
    expect(client.capture).toHaveBeenCalledExactlyOnceWith("lesson_started", props);
    for (const id of ["", "name@example.com", `${userId}x`]) identifyUser(id);
    expect(client.identify).not.toHaveBeenCalled();
    identifyUser(userId);
    expect(client.identify).toHaveBeenCalledExactlyOnceWith(userId);
    resetUser();
    expect(client.reset).toHaveBeenCalledOnce();
  });

  it("rejects invalid events and only warns outside production", () => {
    const capture = vi.fn();
    initAnalytics({ capture, identify: vi.fn(), reset: vi.fn() });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("NODE_ENV", "development");
    track("lesson_started", {} as never);
    expect(warn).toHaveBeenCalledOnce();
    vi.stubEnv("NODE_ENV", "production");
    track("lesson_started", {} as never);
    expect(warn).toHaveBeenCalledOnce();
    expect(capture).not.toHaveBeenCalled();
  });

  it("contains all synchronous SDK errors", () => {
    const fail = () => { throw new Error("SDK failure"); };
    initAnalytics({ capture: fail, identify: fail, reset: fail });
    expect(() => track("lesson_started", props)).not.toThrow();
    expect(() => identifyUser(userId)).not.toThrow();
    expect(() => resetUser()).not.toThrow();
  });
});
