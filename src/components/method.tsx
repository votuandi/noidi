"use client";

import { AnimatePresence, motion, useMotionValueEvent, useScroll, useTransform } from "motion/react";
import { useRef, useState } from "react";
import { Phone } from "@/components/phone";
import { SectionHeading } from "@/components/reveal";
import { FixScreen, ListenScreen, RememberScreen, SpeakScreen } from "@/components/screens";
import { steps } from "@/content/landing";

const screens = [ListenScreen, SpeakScreen, FixScreen, RememberScreen];

export function Method() {
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLOListElement>(null);
  const { scrollYProgress } = useScroll({ target: listRef, offset: ["start 55%", "end 55%"] });
  const rail = useTransform(scrollYProgress, (value) => value);
  const ActiveScreen = screens[active];

  useMotionValueEvent(scrollYProgress, "change", (value) => {
    setActive(Math.min(steps.length - 1, Math.floor(value * steps.length)));
  });

  return (
    <section id="cach-hoc" className="py-16 lg:py-28">
      <div className="shell">
        <SectionHeading
          title={
            <>
              Bốn bước để câu nói <span className="text-azure">thuộc về bạn</span>
            </>
          }
          body="Mỗi bài học khoảng 10 phút và luôn đi theo cùng một vòng: nghe, nói, sửa, nhớ."
        />

        <div className="mt-12 lg:mt-6 lg:grid lg:grid-cols-[1fr_1.1fr] lg:gap-16">
          <div className="hidden lg:block">
            <div className="sticky top-[calc(50vh-18rem)] flex justify-center">
              <div
                aria-hidden="true"
                className={`absolute top-1/2 left-1/2 size-108 -translate-x-1/2 -translate-y-1/2 rounded-full transition-colors duration-500 ${
                  ["bg-mist", "bg-tangerine/25", "bg-sun/40", "bg-mist"][active]
                }`}
              />
              <Phone label={`Màn hình ứng dụng ở bước ${active + 1}: ${steps[active].title}`} className="w-68">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={active}
                    className="h-full"
                    initial={{ opacity: 0, y: 24 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -24 }}
                    transition={{ duration: 0.25 }}
                  >
                    <ActiveScreen />
                  </motion.div>
                </AnimatePresence>
              </Phone>
            </div>
          </div>

          <ol ref={listRef} className="relative">
            <span aria-hidden="true" className="absolute top-0 bottom-0 left-[1.4rem] w-1 rounded-full bg-mist" />
            <motion.span
              aria-hidden="true"
              style={{ scaleY: rail }}
              className="absolute top-0 bottom-0 left-[1.4rem] w-1 origin-top rounded-full bg-tangerine"
            />
            {steps.map((step, i) => {
              const Screen = screens[i];
              return (
                <li
                  key={step.id}
                  data-step={step.id}
                  className="relative flex gap-5 py-8 sm:gap-7 lg:min-h-[75vh] lg:items-center lg:py-0"
                >
                  <span
                    className={`relative z-10 grid size-12 shrink-0 place-items-center rounded-full font-display text-xl font-extrabold ${step.accent}`}
                  >
                    {i + 1}
                  </span>
                  <div
                    className={`min-w-0 flex-1 transition-opacity duration-300 ${active === i ? "lg:opacity-100" : "lg:opacity-40"}`}
                  >
                    <h3 className="font-display text-3xl leading-tight font-bold tracking-tight lg:text-4xl">
                      {step.title}
                    </h3>
                    <p className="mt-3 max-w-md text-lg leading-relaxed text-pretty text-ink-soft">{step.body}</p>
                    <div
                      role="img"
                      aria-label={`Màn hình ứng dụng: ${step.title}`}
                      className="mt-6 h-108 max-w-72 overflow-hidden rounded-4xl border-8 border-ink bg-white lg:hidden"
                    >
                      <Screen />
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
