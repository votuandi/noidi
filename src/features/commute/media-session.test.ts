import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearMediaSession,
  syncMediaSession,
  syncMediaSessionMetadataAndHandlers,
  syncMediaSessionPosition,
} from "./media-session";

class FakeMediaMetadata {
  title: string;
  artist: string;
  album: string;
  constructor(init: { title?: string; artist?: string; album?: string } = {}) {
    this.title = init.title ?? "";
    this.artist = init.artist ?? "";
    this.album = init.album ?? "";
  }
}

describe("media-session", () => {
  const originalNavigator = globalThis.navigator;
  const originalMediaMetadata = globalThis.MediaMetadata;

  beforeEach(() => {
    vi.stubGlobal("MediaMetadata", FakeMediaMetadata);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    Object.defineProperty(globalThis, "navigator", {
      value: originalNavigator,
      configurable: true,
    });
    if (originalMediaMetadata) {
      Object.defineProperty(globalThis, "MediaMetadata", {
        value: originalMediaMetadata,
        configurable: true,
      });
    }
  });

  it("sets metadata, playbackState, positionState and action handlers including seekto", () => {
    const handlersMap = new Map<string, MediaSessionActionHandler | null>();
    const setPositionState = vi.fn();
    const mediaSession = {
      metadata: null as unknown,
      playbackState: "none",
      setPositionState,
      setActionHandler: vi.fn((action: string, handler: MediaSessionActionHandler | null) => {
        handlersMap.set(action, handler);
      }),
    };

    Object.defineProperty(globalThis, "navigator", {
      value: { mediaSession },
      configurable: true,
    });

    const onPlay = vi.fn();
    const onPause = vi.fn();
    const onPreviousTrack = vi.fn();
    const onNextTrack = vi.fn();
    const onSeekBackward = vi.fn();
    const onSeekForward = vi.fn();
    const onSeekTo = vi.fn();

    syncMediaSession({
      title: "Họp standup buổi sáng",
      artist: "NóiĐi",
      album: "Bài vừa học",
      playbackState: "playing",
      durationSeconds: 90,
      positionSeconds: 12,
      playbackRate: 1,
      handlers: {
        onPlay,
        onPause,
        onPreviousTrack,
        onNextTrack,
        onSeekBackward,
        onSeekForward,
        onSeekTo,
      },
    });

    expect(mediaSession.metadata).toBeInstanceOf(FakeMediaMetadata);
    expect((mediaSession.metadata as FakeMediaMetadata).title).toBe("Họp standup buổi sáng");
    expect(mediaSession.playbackState).toBe("playing");
    expect(setPositionState).toHaveBeenCalledWith({
      duration: 90,
      position: 12,
      playbackRate: 1,
    });

    handlersMap.get("play")?.({ action: "play" });
    handlersMap.get("pause")?.({ action: "pause" });
    handlersMap.get("previoustrack")?.({ action: "previoustrack" });
    handlersMap.get("nexttrack")?.({ action: "nexttrack" });
    handlersMap.get("seekbackward")?.({ action: "seekbackward", seekOffset: 15 });
    handlersMap.get("seekforward")?.({ action: "seekforward" });
    handlersMap.get("seekto")?.({ action: "seekto", seekTime: 42 });

    expect(onPlay).toHaveBeenCalledTimes(1);
    expect(onPause).toHaveBeenCalledTimes(1);
    expect(onPreviousTrack).toHaveBeenCalledTimes(1);
    expect(onNextTrack).toHaveBeenCalledTimes(1);
    expect(onSeekBackward).toHaveBeenCalledWith(15);
    expect(onSeekForward).toHaveBeenCalledWith(10);
    expect(onSeekTo).toHaveBeenCalledWith(42);

    clearMediaSession();
    expect(mediaSession.playbackState).toBe("none");
    expect(mediaSession.metadata).toBeNull();
    expect(handlersMap.get("play")).toBeNull();
    expect(handlersMap.get("nexttrack")).toBeNull();
    expect(handlersMap.get("seekto")).toBeNull();
  });

  it("allows updating position state without resetting metadata or handlers", () => {
    const setPositionState = vi.fn();
    const setActionHandler = vi.fn();
    const mediaSession = {
      metadata: null as unknown,
      playbackState: "none",
      setPositionState,
      setActionHandler,
    };

    Object.defineProperty(globalThis, "navigator", {
      value: { mediaSession },
      configurable: true,
    });

    syncMediaSessionMetadataAndHandlers({ title: "Bài 1" });
    expect((mediaSession.metadata as FakeMediaMetadata).title).toBe("Bài 1");
    expect(setPositionState).not.toHaveBeenCalled();

    syncMediaSessionPosition({
      playbackState: "playing",
      durationSeconds: 60,
      positionSeconds: 15,
      playbackRate: 1.15,
    });
    expect(mediaSession.playbackState).toBe("playing");
    expect(setPositionState).toHaveBeenCalledWith({
      duration: 60,
      position: 15,
      playbackRate: 1.15,
    });
    expect(setActionHandler).not.toHaveBeenCalled();
  });

  it("does not throw when navigator.mediaSession is absent or throws errors", () => {
    Object.defineProperty(globalThis, "navigator", {
      value: {},
      configurable: true,
    });
    expect(() =>
      syncMediaSession({ title: "No MS", playbackState: "paused" }),
    ).not.toThrow();
    expect(() => clearMediaSession()).not.toThrow();

    const throwingSession = {
      set metadata(_v: unknown) {
        throw new Error("unsupported");
      },
      set playbackState(_v: string) {
        throw new Error("unsupported");
      },
      setPositionState: vi.fn(() => {
        throw new Error("safari quirk");
      }),
      setActionHandler: vi.fn(() => {
        throw new Error("unsupported action");
      }),
    };

    Object.defineProperty(globalThis, "navigator", {
      value: { mediaSession: throwingSession },
      configurable: true,
    });

    expect(() =>
      syncMediaSession({
        title: "Throw test",
        playbackState: "playing",
        durationSeconds: 60,
        positionSeconds: 10,
        handlers: {
          onPlay: vi.fn(),
          onPause: vi.fn(),
          onPreviousTrack: vi.fn(),
          onNextTrack: vi.fn(),
          onSeekBackward: vi.fn(),
          onSeekForward: vi.fn(),
          onSeekTo: vi.fn(),
        },
      }),
    ).not.toThrow();
    expect(() => clearMediaSession()).not.toThrow();
  });
});
