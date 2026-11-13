import type { ReactNode } from "react";
import { buttonBase, buttonTones, type ButtonTone } from "./button-tones";

export function Button({ tone = "orange", type = "button", onClick, disabled, className = "", "aria-label": ariaLabel, "aria-describedby": ariaDescribedBy, children }: {
  tone?: ButtonTone;
  type?: "button" | "submit";
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
  children: ReactNode;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      className={`${buttonBase} ${buttonTones[tone]} disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 ${className}`}
    >
      {children}
    </button>
  );
}
