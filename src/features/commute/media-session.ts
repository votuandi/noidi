export type MediaSessionHandlers = {
  onPlay: () => void;
  onPause: () => void;
  onPreviousTrack: () => void;
  onNextTrack: () => void;
  onSeekBackward: (offsetSeconds: number) => void;
  onSeekForward: (offsetSeconds: number) => void;
  onSeekTo?: (seekTimeSeconds: number) => void;
};

export type MediaSessionMetadataInput = {
  title: string;
  artist?: string;
  album?: string;
  handlers?: MediaSessionHandlers;
};

export type MediaSessionPositionInput = {
  playbackState: "none" | "paused" | "playing";
  durationSeconds?: number;
  positionSeconds?: number;
  playbackRate?: number;
};

export type MediaSessionSyncInput = MediaSessionMetadataInput & MediaSessionPositionInput;

const DEFAULT_SEEK_OFFSET_SECONDS = 10;

const SUPPORTED_ACTIONS: readonly MediaSessionAction[] = [
  "play",
  "pause",
  "previoustrack",
  "nexttrack",
  "seekbackward",
  "seekforward",
  "seekto",
];

function getMediaSession(): MediaSession | null {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
    return null;
  }
  return navigator.mediaSession ?? null;
}

function safeSetHandler(
  ms: MediaSession,
  action: MediaSessionAction,
  handler: MediaSessionActionHandler | null,
): void {
  try {
    ms.setActionHandler(action, handler);
  } catch {
    // Một số trình duyệt không hỗ trợ đủ các action Media Session.
  }
}

export function syncMediaSessionMetadataAndHandlers(
  input: MediaSessionMetadataInput,
): void {
  const ms = getMediaSession();
  if (!ms) return;

  try {
    if (typeof MediaMetadata === "function") {
      ms.metadata = new MediaMetadata({
        title: input.title,
        artist: input.artist ?? "NóiĐi",
        album: input.album ?? "Nghe khi di chuyển",
      });
    }
  } catch {
    // Bỏ qua nếu trình duyệt không hỗ trợ MediaMetadata.
  }

  if (input.handlers) {
    const h = input.handlers;
    safeSetHandler(ms, "play", () => h.onPlay());
    safeSetHandler(ms, "pause", () => h.onPause());
    safeSetHandler(ms, "previoustrack", () => h.onPreviousTrack());
    safeSetHandler(ms, "nexttrack", () => h.onNextTrack());
    safeSetHandler(ms, "seekbackward", (details) =>
      h.onSeekBackward(details?.seekOffset ?? DEFAULT_SEEK_OFFSET_SECONDS),
    );
    safeSetHandler(ms, "seekforward", (details) =>
      h.onSeekForward(details?.seekOffset ?? DEFAULT_SEEK_OFFSET_SECONDS),
    );
    safeSetHandler(
      ms,
      "seekto",
      h.onSeekTo
        ? (details) => {
            if (typeof details?.seekTime === "number" && Number.isFinite(details.seekTime)) {
              h.onSeekTo?.(details.seekTime);
            }
          }
        : null,
    );
  }
}

export function syncMediaSessionPosition(input: MediaSessionPositionInput): void {
  const ms = getMediaSession();
  if (!ms) return;

  try {
    ms.playbackState = input.playbackState;
  } catch {
    // Bỏ qua nếu trình duyệt chặn gán playbackState.
  }

  if (
    typeof ms.setPositionState === "function" &&
    typeof input.durationSeconds === "number" &&
    Number.isFinite(input.durationSeconds) &&
    input.durationSeconds > 0
  ) {
    const rawPos =
      typeof input.positionSeconds === "number" && Number.isFinite(input.positionSeconds)
        ? input.positionSeconds
        : 0;
    const clampedPos = Math.min(Math.max(0, rawPos), input.durationSeconds);
    const rate =
      typeof input.playbackRate === "number" &&
      Number.isFinite(input.playbackRate) &&
      input.playbackRate > 0
        ? input.playbackRate
        : 1;

    try {
      ms.setPositionState({
        duration: input.durationSeconds,
        position: clampedPos,
        playbackRate: rate,
      });
    } catch {
      // Bỏ qua lỗi setPositionState trên Safari/iOS cũ.
    }
  }
}

export function syncMediaSession(input: MediaSessionSyncInput): void {
  syncMediaSessionMetadataAndHandlers(input);
  syncMediaSessionPosition(input);
}

export function clearMediaSession(): void {
  const ms = getMediaSession();
  if (!ms) return;

  try {
    ms.playbackState = "none";
  } catch {
    // Bỏ qua.
  }

  try {
    ms.metadata = null;
  } catch {
    // Bỏ qua.
  }

  for (const action of SUPPORTED_ACTIONS) {
    safeSetHandler(ms, action, null);
  }
}
