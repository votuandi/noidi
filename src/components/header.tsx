"use client";

import { AnimatePresence, motion, useMotionValueEvent, useScroll, useSpring } from "motion/react";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import { ButtonLink } from "@/components/button-link";
import { Logo } from "@/components/logo";
import { navLinks } from "@/content/landing";

export function Header() {
  const { scrollY, scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 24, restDelta: 0.001 });
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useMotionValueEvent(scrollY, "change", (value) => setScrolled(value > 32));

  const solid = scrolled || open;

  return (
    <header className="fixed inset-x-0 top-0 z-50">
      <motion.div style={{ scaleX: progress }} className="h-1 origin-left bg-tangerine" />
      <div className="shell pt-3">
        <div
          className={`rounded-[1.75rem] px-4 transition-all duration-300 sm:px-5 ${
            solid ? "bg-white text-ink shadow-[0_12px_32px_-12px_rgba(10,34,89,0.3)]" : "text-white"
          }`}
        >
          <div className="flex h-16 items-center justify-between gap-4">
            <Logo />
            <nav aria-label="Điều hướng chính" className="hidden items-center gap-1 lg:flex">
              {navLinks.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                    solid ? "hover:bg-mist" : "hover:bg-white/15"
                  }`}
                >
                  {link.label}
                </a>
              ))}
            </nav>
            <div className="flex items-center gap-2">
              <span className="hidden sm:block">
                <ButtonLink href="#tai-app" className="min-h-11! px-5! text-sm">
                  Bắt đầu miễn phí
                </ButtonLink>
              </span>
              <button
                type="button"
                onClick={() => setOpen(!open)}
                aria-expanded={open}
                aria-controls="mobile-menu"
                aria-label={open ? "Đóng menu" : "Mở menu"}
                className="grid size-11 place-items-center rounded-full lg:hidden"
              >
                {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
              </button>
            </div>
          </div>
          <AnimatePresence initial={false}>
            {open && (
              <motion.nav
                id="mobile-menu"
                aria-label="Điều hướng trên di động"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="overflow-hidden lg:hidden"
              >
                <ul className="flex flex-col gap-1 pb-4">
                  {navLinks.map((link) => (
                    <li key={link.href}>
                      <a
                        href={link.href}
                        onClick={() => setOpen(false)}
                        className="block rounded-2xl px-3 py-3 font-semibold hover:bg-mist"
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                  <li className="sm:hidden">
                    <ButtonLink href="#tai-app" className="mt-2 w-full">
                      Bắt đầu miễn phí
                    </ButtonLink>
                  </li>
                </ul>
              </motion.nav>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}
