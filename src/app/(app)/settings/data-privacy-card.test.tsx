import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { privacyCopy } from "../../../content/privacy";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
import { DataPrivacyCard } from "./data-privacy-card";

const render = (days: 0 | 7 | 30 | 90, count: number) =>
  renderToStaticMarkup(<DataPrivacyCard initialRetentionDays={days} initialRecordingCount={count} />);
const buttonTag = (html: string, label: string) =>
  html.match(/<button[^>]*>[^<]*/g)?.find((tag) => tag.endsWith(`>${label}`));

describe("DataPrivacyCard", () => {
  it.each([0, 7, 30, 90] as const)("có 4 lựa chọn và chọn sẵn %d ngày", (days) => {
    const radios = render(days, 1).match(/<input[^>]*type="radio"[^>]*>/g) ?? [];
    expect(radios).toHaveLength(4);
    const checked = radios.filter((tag) => tag.includes("checked"));
    expect(checked).toHaveLength(1);
    expect(checked[0]).toContain(`value="${days}"`);
  });

  it("có bản ghi: hiện số lượng và cho bấm xóa", () => {
    const html = render(30, 4);
    expect(html).toContain(privacyCopy.settings.recordingsCount(4));
    expect(buttonTag(html, privacyCopy.settings.deleteAll)).not.toContain("disabled=\"\"");
  });

  it("chưa có bản ghi: khóa nút xóa và nói lý do", () => {
    const html = render(30, 0);
    expect(html).toContain(privacyCopy.settings.recordingsEmpty);
    expect(buttonTag(html, privacyCopy.settings.deleteAll)).toContain("disabled=\"\"");
  });

  it("có link tải dữ liệu, chính sách; form xóa tài khoản chưa mở sẵn", () => {
    const html = render(30, 0);
    expect(html).toMatch(/<a href="\/api\/account\/export" download/);
    expect(html).toContain('href="/privacy"');
    expect(html).toContain(privacyCopy.settings.dangerTitle);
    expect(html).not.toContain(privacyCopy.settings.confirmLabel);
  });
});
