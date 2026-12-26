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

export const MAX_PLAYBACK_DELAY_MS = 5 * 60 * 1000;
export const RECENT_INTERVAL_WINDOW_MS = 10 * 60 * 1000;
const MAX_STORED_INTERVALS = 32;

export type PlaybackInterval = [number, number];

export type PlaybackClock = {
  nowMs: number;
  midnightMs: number;
  recentIntervals: PlaybackInterval[];
};

export function parsePlaybackIntervals(raw: unknown): PlaybackInterval[] {
  if (!Array.isArray(raw)) return [];
  const parsed: PlaybackInterval[] = [];
  for (const item of raw) {
    if (
      Array.isArray(item) &&
      item.length === 2 &&
      Number.isFinite(item[0]) &&
      Number.isFinite(item[1]) &&
      item[1] > item[0]
    ) {
      parsed.push([Number(item[0]), Number(item[1])]);
    }
  }
  return parsed;
}

function mergeIntervals(intervals: readonly PlaybackInterval[]): PlaybackInterval[] {
  if (intervals.length === 0) return [];
  const sorted = [...intervals].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: PlaybackInterval[] = [sorted[0]];
  for (let i = 1; i < sorted.length; i += 1) {
    const [start, end] = sorted[i];
    const last = merged[merged.length - 1];
    if (start <= last[1]) {
      last[1] = Math.max(last[1], end);
    } else {
      merged.push([start, end]);
    }
  }
  return merged;
}

function subtractIntervals(
  target: PlaybackInterval,
  existing: readonly PlaybackInterval[],
): PlaybackInterval[] {
  const uncovered: PlaybackInterval[] = [];
  let cursor = target[0];
  const targetEnd = target[1];
  for (const [start, end] of existing) {
    if (end <= cursor) continue;
    if (start >= targetEnd) break;
    if (start > cursor) {
      uncovered.push([cursor, Math.min(start, targetEnd)]);
    }
    cursor = Math.max(cursor, end);
    if (cursor >= targetEnd) break;
  }
  if (cursor < targetEnd) {
    uncovered.push([cursor, targetEnd]);
  }
  return uncovered;
}

export function creditPlayback(
  seconds: number,
  { nowMs, midnightMs, recentIntervals }: PlaybackClock,
  endedAtMs: number,
):
  | { stale: true; prevDaySeconds: 0; todaySeconds: 0; nextIntervals: PlaybackInterval[] }
  | {
      stale: false;
      endMs: number;
      prevDaySeconds: number;
      todaySeconds: number;
      nextIntervals: PlaybackInterval[];
    } {
  const cutoff = nowMs - RECENT_INTERVAL_WINDOW_MS;
  const pruned = mergeIntervals(
    recentIntervals.filter(([, end]) => end > cutoff),
  );

  if (endedAtMs < nowMs - MAX_PLAYBACK_DELAY_MS) {
    return { stale: true, prevDaySeconds: 0, todaySeconds: 0, nextIntervals: pruned };
  }

  // Chỉ chặn mốc tương lai về nowMs; tuyệt đối không đẩy mốc quá khứ lên phía trước.
  const endMs = Math.min(nowMs, endedAtMs);
  const startMs = endMs - seconds * 1000;
  const uncovered = subtractIntervals([startMs, endMs], pruned);

  let prevMs = 0;
  let todayMs = 0;
  for (const [s, e] of uncovered) {
    if (s < midnightMs) {
      prevMs += Math.max(0, Math.min(e, midnightMs) - s);
    }
    if (e > midnightMs) {
      todayMs += Math.max(0, e - Math.max(s, midnightMs));
    }
  }

  const nextIntervals = mergeIntervals([...pruned, [startMs, endMs]]).slice(
    -MAX_STORED_INTERVALS,
  );

  return {
    stale: false,
    endMs,
    prevDaySeconds: Math.floor(prevMs / 1000),
    todaySeconds: Math.floor(todayMs / 1000),
    nextIntervals,
  };
}
