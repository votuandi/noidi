import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { adminNav, isActiveNavItem } from "./nav";

it("matches only the route itself and its descendants", () => {
  expect(isActiveNavItem("/admin/lessons/abc", "/admin/lessons")).toBe(true);
  expect(isActiveNavItem("/admin/lessonsx", "/admin/lessons")).toBe(false);
  expect(isActiveNavItem("/admin/dashboard", "/admin/dashboard")).toBe(true);
});
it.each(adminNav)("has a page for $href", ({ href }) => {
  expect(existsSync(`src/app${href}/page.tsx`)).toBe(true);
});
