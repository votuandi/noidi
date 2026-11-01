import type { ReactNode } from "react";

export function Phone({ label, className = "", children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div
      role="img"
      aria-label={label}
      className={`relative aspect-9/19 rounded-[2.75rem] bg-ink p-2.5 shadow-[0_32px_64px_-20px_rgba(10,34,89,0.55)] ${className}`}
    >
      <div className="relative h-full overflow-hidden rounded-[2.1rem] bg-white">
        <div className="absolute top-2.5 left-1/2 z-10 h-5 w-20 -translate-x-1/2 rounded-full bg-ink" />
        {children}
      </div>
    </div>
  );
}
