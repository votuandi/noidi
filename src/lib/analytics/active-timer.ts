export type VisibilitySource = {
  isVisible(): boolean;
  subscribe(onChange: () => void): () => void;
};

const browserVisibility: VisibilitySource = {
  isVisible: () => typeof document === "undefined" || document.visibilityState === "visible",
  subscribe(onChange) {
    if (typeof document === "undefined") return () => {};
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  },
};

export function createActiveTimer(options: {
  now?: () => number;
  visibility?: VisibilitySource;
  maxMs?: number;
} = {}): { elapsedMs(): number; stop(): number } {
  const now = options.now ?? (() => performance.now());
  const visibility = options.visibility ?? browserVisibility;
  const maxMs = options.maxMs ?? 14_400_000;
  let total = 0;
  let visible = visibility.isVisible();
  let since = now();
  let stopped = false;

  function accrue() {
    const current = now();
    if (visible) total = Math.min(maxMs, total + Math.max(0, current - since));
    since = current;
  }

  const unsubscribe = visibility.subscribe(() => {
    if (stopped) return;
    accrue();
    visible = visibility.isVisible();
  });

  function elapsedMs() {
    if (!stopped) accrue();
    return Math.floor(total);
  }

  return {
    elapsedMs,
    stop() {
      if (!stopped) {
        accrue();
        stopped = true;
        unsubscribe();
      }
      return elapsedMs();
    },
  };
}
