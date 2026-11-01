"use client";

import { AnimatePresence, motion } from "motion/react";
import { Check } from "lucide-react";
import { useState } from "react";
import { ButtonLink } from "@/components/button-link";
import { Reveal, SectionHeading, Stagger, StaggerItem } from "@/components/reveal";
import { plans } from "@/content/landing";

const format = new Intl.NumberFormat("vi-VN");

export function Pricing() {
  const [yearly, setYearly] = useState(true);

  return (
    <section id="bang-gia" className="rounded-[2.5rem] bg-mist py-20 lg:rounded-[4rem] lg:py-28">
      <div className="shell">
        <SectionHeading
          center
          title="Rẻ hơn một buổi học thêm"
          body="Bắt đầu miễn phí, nâng cấp khi bạn thấy mình thật sự nói được. Hủy lúc nào cũng được."
        />

        <Reveal delay={0.1} className="mt-8 flex flex-wrap items-center justify-center gap-x-3 gap-y-3 font-semibold whitespace-nowrap">
          <span className={yearly ? "text-ink-soft" : ""}>Theo tháng</span>
          <button
            type="button"
            role="switch"
            aria-checked={yearly}
            aria-label="Thanh toán theo năm"
            onClick={() => setYearly(!yearly)}
            className={`flex h-8 w-14 rounded-full p-1 transition-colors ${yearly ? "justify-end bg-azure" : "justify-start bg-ink/25"}`}
          >
            <motion.span layout className="size-6 rounded-full bg-white" transition={{ type: "spring", stiffness: 500, damping: 32 }} />
          </button>
          <span className={yearly ? "" : "text-ink-soft"}>Theo năm</span>
          <span className="rounded-full bg-sun px-3 py-1 text-sm font-bold">Tiết kiệm đến 31%</span>
        </Reveal>

        <Stagger className="mt-12 grid gap-6 lg:grid-cols-3 lg:items-center">
          {plans.map((plan) => {
            const price = yearly ? plan.yearly : plan.monthly;
            const note = plan.monthly === 0 ? "Miễn phí trọn đời" : yearly ? `Thanh toán ${format.format(plan.yearly * 12)}đ mỗi năm` : "Thanh toán hằng tháng";

            return (
              <StaggerItem
                key={plan.name}
                className={`rounded-[2.25rem] p-8 ${plan.featured ? "bg-azure py-11 text-white shadow-[0_32px_64px_-24px_rgba(24,87,240,0.7)]" : "bg-white"}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-display text-2xl font-bold">{plan.name}</h3>
                  {plan.featured && (
                    <span className="rounded-full bg-sun px-3 py-1 text-xs font-bold text-ink">Phổ biến nhất</span>
                  )}
                </div>
                <p className={`mt-2 min-h-12 ${plan.featured ? "text-white/90" : "text-ink-soft"}`}>{plan.note}</p>

                <div className="mt-5 flex h-14 items-baseline gap-1 overflow-hidden">
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span
                      key={price}
                      className="font-display text-5xl font-extrabold tracking-tight tabular-nums"
                      initial={{ y: 28, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      exit={{ y: -28, opacity: 0 }}
                      transition={{ duration: 0.25 }}
                    >
                      {format.format(price)}đ
                    </motion.span>
                  </AnimatePresence>
                  <span className={plan.featured ? "text-white/90" : "text-ink-soft"}>/tháng</span>
                </div>
                <p className={`mt-1 text-sm ${plan.featured ? "text-white/90" : "text-ink-soft"}`}>{note}</p>

                <ButtonLink href="#tai-app" tone={plan.featured ? "yellow" : "mist"} className="mt-7 w-full">
                  {plan.cta}
                </ButtonLink>

                <ul className="mt-7 space-y-3">
                  {plan.perks.map((perk) => (
                    <li key={perk} className="flex gap-3">
                      <Check className={`mt-0.5 size-5 shrink-0 ${plan.featured ? "text-sun" : "text-azure"}`} aria-hidden="true" />
                      {perk}
                    </li>
                  ))}
                </ul>
              </StaggerItem>
            );
          })}
        </Stagger>
      </div>
    </section>
  );
}
