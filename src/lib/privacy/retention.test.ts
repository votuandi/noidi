import { describe, expect, it } from "vitest";
import { isDeleteAccountConfirmValid, parseRetentionDays } from "./retention";

describe("parseRetentionDays", () => {
  it.each([0, 7, 30, 90])("nhận %d", (days) => expect(parseRetentionDays(days)).toBe(days));
  it.each([-1, 1, 15, 365, 7.5, NaN, "30", null, undefined, true, [30]])("từ chối %j", (value) =>
    expect(parseRetentionDays(value)).toBeNull());
});

describe("isDeleteAccountConfirmValid", () => {
  it.each(["XÓA TÀI KHOẢN", "xoá tài khoản", "xoa tai khoan", "  Xóa   Tài Khoản ", "XÓA TÀI KHOẢN".normalize("NFD")])(
    "nhận %j", (value) => expect(isDeleteAccountConfirmValid(value)).toBe(true));
  it.each(["", "xóa", "xóa tài khoản ngay", "delete", null, 1, {}])("từ chối %j", (value) =>
    expect(isDeleteAccountConfirmValid(value)).toBe(false));
});
