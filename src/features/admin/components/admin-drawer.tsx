"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/logo";
import { adminCopy } from "@/content/admin";

export function AdminDrawer({ children }: { children: ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const reducedMotion = useReducedMotion();

  // Bấm một link trong ngăn kéo: dialog đóng ngay (focus tạm về ☰), sang trang mới thì đưa focus vào nội dung.
  const navigatedFromDrawer = useRef(false);
  useEffect(() => {
    dialogRef.current?.close();
    if (!navigatedFromDrawer.current) return;
    navigatedFromDrawer.current = false;
    document.getElementById("admin-main")?.focus();
  }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeOnDesktop = () => { if (desktop.matches) dialogRef.current?.close(); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => {
      document.documentElement.style.overflow = previous;
      desktop.removeEventListener("change", closeOnDesktop);
    };
  }, [open]);

  function show() {
    dialogRef.current?.showModal();
    setOpen(true);
  }

  return (
    <>
      <header className="sticky top-0 z-10 flex h-16 items-center gap-2 border-b border-ink/10 bg-white px-5 sm:px-8 lg:hidden">
        <button type="button" onClick={show} aria-label={adminCopy.openMenu} aria-haspopup="dialog" aria-expanded={open}
          className="inline-flex size-11 items-center justify-center rounded-full text-ink hover:bg-mist">
          <Menu aria-hidden className="size-5" />
        </button>
        <Logo href="/admin/dashboard" label={adminCopy.logoLabel} className="min-h-11" />
      </header>
      <dialog ref={dialogRef} aria-label={adminCopy.menuLabel}
        className="m-0 h-dvh max-h-dvh w-72 max-w-full bg-white p-0 backdrop:bg-ink/40"
        onClose={() => setOpen(false)}
        onClick={(event) => {
          const link = event.target instanceof Element ? event.target.closest("a") : null;
          if (link) navigatedFromDrawer.current = link.pathname !== pathname;
          if (event.target === event.currentTarget || link) event.currentTarget.close();
        }}>
        <motion.div className="flex h-full flex-col p-5" initial={false}
          animate={{ x: open || reducedMotion ? 0 : -16, opacity: open ? 1 : 0 }}
          transition={{ duration: open ? 0.2 : 0, ease: [0.22, 1, 0.36, 1] }}>
          <button type="button" autoFocus onClick={() => dialogRef.current?.close()} aria-label={adminCopy.closeMenu}
            className="inline-flex size-11 shrink-0 items-center justify-center self-end rounded-full text-ink hover:bg-mist">
            <X aria-hidden className="size-5" />
          </button>
          {children}
        </motion.div>
      </dialog>
    </>
  );
}
