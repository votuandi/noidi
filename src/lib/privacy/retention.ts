/** Thời hạn lưu bản ghi (ngày) người học được chọn; 0 = không lưu. Khớp CHECK của profile.recording_retention_days. */
export const VALID_RETENTION_DAYS = [0, 7, 30, 90] as const;
export type RetentionDays = (typeof VALID_RETENTION_DAYS)[number];

export function parseRetentionDays(value: unknown): RetentionDays | null {
  return VALID_RETENTION_DAYS.find((days) => days === value) ?? null;
}

const DELETE_ACCOUNT_CONFIRM = "xoa tai khoan";

/** Người học gõ "XÓA TÀI KHOẢN"; chấp nhận khác hoa/thường, thiếu dấu và thừa khoảng trắng. */
export function isDeleteAccountConfirmValid(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const normalized = value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
  return normalized === DELETE_ACCOUNT_CONFIRM;
}
