import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { adminCopy } from "@/content/admin";

export function AdminPage({ title, breadcrumb, children }: {
  title: string; breadcrumb: { label: string; href?: string }[]; children: ReactNode;
}) {
  return (
    <>
      <nav aria-label={adminCopy.breadcrumb}>
        <ol className="flex flex-wrap items-center gap-1 text-sm text-ink-soft">
          {breadcrumb.map((item, index) => (
            <li key={`${index}-${item.label}`} className="flex items-center gap-1">
              {index > 0 ? <ChevronRight className="size-4" aria-hidden /> : null}
              {item.href ? <Link href={item.href} className="inline-flex min-h-11 items-center underline-offset-4 hover:text-ink hover:underline">{item.label}</Link>
                : <span aria-current="page" className="text-ink">{item.label}</span>}
            </li>
          ))}
        </ol>
      </nav>
      <h1 className="mt-2 font-display text-3xl leading-[1.12] font-extrabold tracking-tight text-ink sm:text-4xl">{title}</h1>
      <div className="mt-8 flex flex-col gap-10">{children}</div>
    </>
  );
}
