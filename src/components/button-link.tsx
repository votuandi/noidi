import type { ReactNode } from "react";
import { buttonBase, buttonTones, type ButtonTone } from "./ui/button-tones";

type Props = {
  href: string;
  tone?: ButtonTone;
  className?: string;
  children: ReactNode;
};

export function ButtonLink({ href, tone = "orange", className = "", children }: Props) {
  return (
    <a
      href={href}
      className={`${buttonBase} ${buttonTones[tone]} ${className}`}
    >
      {children}
    </a>
  );
}
