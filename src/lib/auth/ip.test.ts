import { describe, expect, it } from "vitest";
import { extractClientIp } from "./ip";

describe("extractClientIp", () => {
  it("ưu tiên x-real-ip hơn x-forwarded-for", () => {
    const h = new Headers({
      "x-real-ip": " 203.0.113.10 ",
      "x-forwarded-for": "198.51.100.1, 10.0.0.1",
    });
    expect(extractClientIp(h)).toBe("203.0.113.10");
  });

  it("lấy phần tử đầu tiên của x-forwarded-for khi thiếu x-real-ip", () => {
    const h = new Headers({ "x-forwarded-for": " 2001:db8::1 , 10.0.0.1 " });
    expect(extractClientIp(h)).toBe("2001:db8::1");
  });

  it("trả null khi thiếu header, chuỗi rỗng, quá dài hoặc có ký tự không hợp lệ", () => {
    expect(extractClientIp(new Headers())).toBeNull();
    expect(extractClientIp(new Headers({ "x-real-ip": "   " }))).toBeNull();
    expect(extractClientIp(new Headers({ "x-real-ip": "a".repeat(129) }))).toBeNull();
    expect(extractClientIp(new Headers({ "x-real-ip": "203.0.113.10 evil" }))).toBeNull();
    expect(extractClientIp(new Headers({ "x-forwarded-for": "203.0.113.10;drop" }))).toBeNull();
  });
});
