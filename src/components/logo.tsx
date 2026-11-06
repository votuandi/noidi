import Link from "next/link";
import { site } from "@/content/landing";

export function Logo({ className = "", href = "#top", label = `${site.name}, về đầu trang` }: { className?: string; href?: string; label?: string }) {
  const Wrapper = href.startsWith("/") ? Link : "a";
  return (
    <Wrapper href={href} aria-label={label} className={`inline-flex items-center gap-2 ${className}`}>
      <svg viewBox="0 0 42 42" className="size-9" aria-hidden="true">
        <path
          d="M21 1C9 1 0 8.600 0 19c0 5.700 2.700 10.700 7.200 14L5 42l11.300-5.300c1.500.2 3.100.3 4.700.3 12 0 21-7.600 21-18S33 1 21 1Z"
          fill="var(--color-sun)"
        />
        <rect x="13" y="13" width="4" height="12" rx="2" fill="var(--color-ink)" />
        <rect x="19" y="9" width="4" height="20" rx="2" fill="var(--color-ink)" />
        <rect x="25" y="15" width="4" height="8" rx="2" fill="var(--color-ink)" />
      </svg>
      <span className="font-display text-2xl font-extrabold tracking-tight">{site.name}</span>
    </Wrapper>
  );
}
