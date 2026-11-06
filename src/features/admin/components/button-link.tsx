import Link from "next/link";
import type { ReactNode } from "react";
import { buttonBase, buttonTones, type ButtonTone } from "@/components/ui/button-tones";

export function ButtonLink({ href, tone, children }: { href: string; tone: ButtonTone; children: ReactNode }) {
  return <Link href={href} className={`${buttonBase} ${buttonTones[tone]}`}>{children}</Link>;
}
