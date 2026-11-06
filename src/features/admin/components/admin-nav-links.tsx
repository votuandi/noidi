"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { adminCopy } from "@/content/admin";
import { adminNav, isActiveNavItem } from "../nav";

export function AdminNavLinks() {
  const pathname = usePathname();
  return (
    <nav aria-label={adminCopy.admin} className="mt-2">
      <ul className="flex flex-col gap-1">
        {adminNav.map(({ href, label, icon: Icon }) => {
          const active = isActiveNavItem(pathname, href);
          return (
            <li key={href}>
              <Link href={href} aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-base text-ink hover:bg-mist ${active ? "bg-mist font-semibold" : ""}`}>
                <Icon aria-hidden className={`size-5 ${active ? "text-azure" : "text-ink-soft"}`} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
