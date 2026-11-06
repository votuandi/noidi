import { expect, it } from "vitest";
import { parseMonitoringUrl } from "./monitoring-links";

it.each([undefined, "", "javascript:alert(1)", "http://x.io", "not a url"])("rejects unsafe or missing URL %s", (value) => {
  expect(parseMonitoringUrl(value)).toBeNull();
});
it("keeps an HTTPS URL", () => {
  expect(parseMonitoringUrl("https://eu.posthog.com/project/1")).toBe("https://eu.posthog.com/project/1");
});
