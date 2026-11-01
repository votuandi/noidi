import type { ReactNode } from "react";

const tones = {
  orange: "bg-tangerine text-ink hover:bg-sun",
  yellow: "bg-sun text-ink hover:bg-white",
  blue: "bg-azure text-white hover:bg-azure-deep",
  outline: "border-2 border-white/60 text-white hover:bg-white hover:text-azure",
  ink: "bg-ink text-white hover:bg-azure-deep",
  mist: "bg-mist text-ink hover:bg-sun",
};

type Props = {
  href: string;
  tone?: keyof typeof tones;
  className?: string;
  children: ReactNode;
};

export function ButtonLink({ href, tone = "orange", className = "", children }: Props) {
  return (
    <a
      href={href}
      className={`inline-flex min-h-13 items-center justify-center gap-2 rounded-full px-7 font-semibold transition-all duration-200 hover:-translate-y-0.5 ${tones[tone]} ${className}`}
    >
      {children}
    </a>
  );
}
