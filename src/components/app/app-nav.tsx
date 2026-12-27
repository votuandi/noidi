"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { appNavCopy } from "@/content/progress";

const NAV_ITEMS = [
  { href: "/today", label: appNavCopy.today, shortLabel: appNavCopy.today },
  { href: "/library", label: appNavCopy.library, shortLabel: appNavCopy.library },
  { href: "/vocab", label: appNavCopy.vocab, shortLabel: appNavCopy.vocab },
  { href: "/progress", label: appNavCopy.progress, shortLabel: appNavCopy.progress },
  { href: "/commute", label: appNavCopy.commute, shortLabel: appNavCopy.commuteShort },
] as const;

export function AppNav() {
  const pathname = usePathname();

  return (
    <nav aria-label={appNavCopy.ariaLabel} className="flex min-w-0 items-center gap-0.5 overflow-x-auto sm:gap-2">
      {NAV_ITEMS.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={
              active
                ? "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full bg-mist px-2 text-xs font-semibold text-azure transition-colors sm:px-3.5 sm:text-sm"
                : "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full px-2 text-xs font-semibold text-ink-soft transition-colors hover:bg-mist/60 hover:text-ink sm:px-3.5 sm:text-sm"
            }
          >
            <span className="sm:hidden">{item.shortLabel}</span>
            <span className="hidden sm:inline">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
