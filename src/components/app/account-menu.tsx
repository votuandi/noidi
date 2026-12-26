"use client";

import Link from "next/link";
import { Settings, ShieldCheck, TrendingUp } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { authCopy } from "@/content/auth";
import { appNavCopy } from "@/content/progress";

const linkClass = "flex min-h-11 items-center gap-3 rounded-xl px-3 text-base text-ink hover:bg-mist";

export function AccountMenu({ email, isAdmin }: { email: string; isAdmin: boolean }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className="relative" ref={container}>
      <button ref={trigger} type="button" className="size-11 rounded-full bg-azure font-display text-lg font-bold text-white hover:bg-azure-deep" aria-label={`${authCopy.app.accountLabel} ${email}`} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((value) => !value)}>
        {email.charAt(0).toUpperCase()}
      </button>
      <AnimatePresence>
        {open ? (
          <motion.div id={panelId} className="absolute right-0 top-full z-20 mt-2 w-64 rounded-2xl bg-white p-2 shadow-lg ring-1 ring-ink/10" initial={{ opacity: 0, y: reducedMotion ? 0 : -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reducedMotion ? 0 : -4 }} transition={{ duration: 0.2 }}>
            <p className="truncate px-3 py-2 text-sm text-ink-soft">{email}</p>
            <nav aria-label={authCopy.app.account}>
              <ul>
                <li><Link href="/progress" className={linkClass} onClick={() => setOpen(false)}><TrendingUp className="size-5 text-ink-soft" aria-hidden />{appNavCopy.progress}</Link></li>
                <li><Link href="/settings" className={linkClass} onClick={() => setOpen(false)}><Settings className="size-5 text-ink-soft" aria-hidden />{authCopy.app.settings}</Link></li>
                {isAdmin ? <li><Link href="/admin" className={linkClass} onClick={() => setOpen(false)}><ShieldCheck className="size-5 text-ink-soft" aria-hidden />{authCopy.app.admin}</Link></li> : null}
              </ul>
            </nav>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
