"use client";

import { AnimatePresence, motion } from "motion/react";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { SectionHeading, Stagger, StaggerItem } from "@/components/reveal";
import { faqs } from "@/content/landing";

export function Faq() {
  const [open, setOpen] = useState<number | null>(0);

  return (
    <section id="hoi-dap" className="py-20 lg:py-28">
      <div className="shell grid gap-10 lg:grid-cols-[1fr_1.4fr] lg:gap-16">
        <SectionHeading title="Bạn đang băn khoăn?" body="Những điều người học hỏi nhiều nhất trước khi bắt đầu." />
        <Stagger className="divide-y-2 divide-mist">
          {faqs.map((faq, i) => {
            const expanded = open === i;
            return (
              <StaggerItem key={faq.q}>
                <h3>
                  <button
                    type="button"
                    id={`faq-q-${i}`}
                    aria-expanded={expanded}
                    aria-controls={`faq-a-${i}`}
                    onClick={() => setOpen(expanded ? null : i)}
                    className="flex w-full items-center justify-between gap-4 py-5 text-left text-lg font-semibold"
                  >
                    {faq.q}
                    <ChevronDown
                      className={`size-6 shrink-0 text-azure transition-transform duration-300 ${expanded ? "rotate-180" : ""}`}
                      aria-hidden="true"
                    />
                  </button>
                </h3>
                <AnimatePresence initial={false}>
                  {expanded && (
                    <motion.div
                      id={`faq-a-${i}`}
                      role="region"
                      aria-labelledby={`faq-q-${i}`}
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.3, ease: "easeInOut" }}
                      className="overflow-hidden"
                    >
                      <p className="max-w-2xl pb-6 leading-relaxed text-pretty text-ink-soft">{faq.a}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </StaggerItem>
            );
          })}
        </Stagger>
      </div>
    </section>
  );
}
