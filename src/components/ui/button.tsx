import type { ReactNode } from "react";
import { buttonBase, buttonTones, type ButtonTone } from "./button-tones";

export function Button({ tone = "orange", type = "button", onClick, disabled, className = "", children }: {
  tone?: ButtonTone;
  type?: "button" | "submit";
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`${buttonBase} ${buttonTones[tone]} disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 ${className}`}
    >
      {children}
    </button>
  );
}
