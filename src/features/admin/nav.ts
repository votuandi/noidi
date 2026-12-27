// Story sau thêm mục: thêm một phần tử vào đây và tạo page.tsx tương ứng.
import { AudioLines, BookText, Compass, Flag, LayoutDashboard, SlidersHorizontal, Users, type LucideIcon } from "lucide-react";
import { adminCopy } from "../../content/admin";

export type AdminNavItem = { label: string; href: `/admin/${string}`; icon: LucideIcon };
export const adminNav: readonly AdminNavItem[] = [
  { label: adminCopy.dashboard, href: "/admin/dashboard", icon: LayoutDashboard },
  { label: adminCopy.lessons, href: "/admin/lessons", icon: BookText },
  { label: adminCopy.placement, href: "/admin/placement", icon: Compass },
  { label: adminCopy.learners, href: "/admin/learners", icon: Users },
  { label: adminCopy.errorRules, href: "/admin/error-rules", icon: AudioLines },
  { label: adminCopy.scoreReports, href: "/admin/score-reports", icon: Flag },
  { label: adminCopy.aiSettings, href: "/admin/settings/ai", icon: SlidersHorizontal },
];

export function isActiveNavItem(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
