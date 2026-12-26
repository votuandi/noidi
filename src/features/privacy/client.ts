import type { RetentionDays } from "../../lib/privacy/retention";

/** Gọi API quyền riêng tư từ trình duyệt; lỗi mạng hay HTTP đều trả false. */
export async function postPrivacy(path: string, body: unknown = {}): Promise<boolean> {
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export const saveRetentionDays = (retentionDays: RetentionDays) =>
  postPrivacy("/api/settings/recording-retention", { retentionDays });
