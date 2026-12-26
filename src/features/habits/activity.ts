export class ActivePlaybackTracker {
  private last: number | null = null;
  private pendingMs = 0;
  onPlayingTick(nowMs: number) {
    this.accumulate(nowMs);
    this.last = nowMs;
    return this.pendingMs >= 15000 ? this.drain() : 0;
  }
  private accumulate(nowMs: number) {
    if (this.last === null) return;
    const delta = nowMs - this.last;
    if (delta > 0 && delta <= 5000) this.pendingMs += delta;
  }
  private drain() {
    const seconds = Math.floor(this.pendingMs / 1000);
    this.pendingMs -= seconds * 1000;
    return seconds;
  }
  flush(nowMs?: number) {
    if (nowMs !== undefined) this.accumulate(nowMs);
    this.last = null;
    return this.drain();
  }
}

export type PlaybackClock = {
  nowMs: number;
  midnightMs: number;
  lastActivityMs: number | null;
};

export function creditPlayback(
  seconds: number,
  { nowMs, midnightMs, lastActivityMs }: PlaybackClock,
  endedAtMs?: number,
) {
  const endMs = endedAtMs
    ? Math.min(nowMs, Math.max(nowMs - 60_000, endedAtMs))
    : nowMs;
  const startMs = endMs - seconds * 1000;
  const effectiveStartMs = Math.max(startMs, lastActivityMs ?? startMs);
  const creditedSeconds = Math.max(
    0,
    Math.floor((endMs - effectiveStartMs) / 1000),
  );
  const todaySeconds = Math.min(
    creditedSeconds,
    Math.max(0, Math.floor((endMs - midnightMs) / 1000)),
  );
  return {
    endMs,
    todaySeconds,
    prevDaySeconds: creditedSeconds - todaySeconds,
  };
}
