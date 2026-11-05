import { sanitizeEventProps, type EventName, type EventProps } from "./catalog";

export type AnalyticsClient = {
  capture(name: string, props: Record<string, unknown>): unknown;
  identify(id: string): unknown;
  reset(): unknown;
};

let client: AnalyticsClient | undefined;
const listeners = new Set<() => void>();
/** Sự kiện gọi trong lúc PostHog đang tải lười; null = không chờ client nào. */
let pending: Array<[EventName, Record<string, unknown>]> | null = null;
export const PENDING_LIMIT = 20;

/** Gọi khi đã có khóa và đang tải PostHog: track() giữ tối đa PENDING_LIMIT sự kiện, gửi khi initAnalytics chạy. */
export function expectAnalytics(): void {
  if (!client && !pending) pending = [];
}

export function subscribeAnalytics(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function initAnalytics(analyticsClient: AnalyticsClient): void {
  client = analyticsClient;
  const queued = pending ?? [];
  pending = null;
  for (const [name, props] of queued) send(name, props);
  for (const listener of listeners) listener();
}

function send(name: EventName, props: Record<string, unknown>): void {
  try {
    client?.capture(name, props);
  } catch {
    // Đo lường không được làm gián đoạn luồng học.
  }
}

export function isAnalyticsEnabled(): boolean {
  return client !== undefined;
}

export function track<N extends EventName>(name: N, props: EventProps<N>): void {
  if (!client && !pending) return;
  try {
    const clean = sanitizeEventProps(name, props);
    if (!clean) {
      if (process.env.NODE_ENV !== "production") console.warn("NóiĐi: sự kiện đo lường không hợp lệ", name);
      return;
    }
    if (client) send(name, clean);
    else if (pending && pending.length < PENDING_LIMIT) pending.push([name, clean]);
  } catch {
    // Đo lường không được làm gián đoạn luồng học.
  }
}

export function identifyUser(userId: string): void {
  if (typeof userId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) return;
  try {
    client?.identify(userId);
  } catch {
    // Không để lỗi SDK ảnh hưởng đăng nhập.
  }
}

export function resetUser(): void {
  try {
    client?.reset();
  } catch {
    // Không để lỗi SDK ảnh hưởng đăng xuất.
  }
}

export function __resetAnalyticsForTest(): void {
  client = undefined;
  pending = null;
  listeners.clear();
}
