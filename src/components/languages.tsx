"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Reveal } from "@/components/reveal";
import { languages } from "@/content/landing";

export function Languages() {
  const [active, setActive] = useState(0);
  const language = languages[active];

  return (
    <section id="ngon-ngu" className="rounded-[2.5rem] bg-azure py-20 text-white lg:rounded-[4rem] lg:py-28">
      <div className="shell grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
        <div>
          <Reveal>
            <h2 className="font-display text-4xl leading-[1.12] font-extrabold tracking-tight text-balance sm:text-5xl lg:text-6xl">
              Tám thứ tiếng, <span className="text-sun">một cách học</span>
            </h2>
            <p className="mt-5 text-lg leading-relaxed text-pretty text-white/90">
              Từ con số 0 đến trình độ giao tiếp thành thạo. Bấm thử một ngôn ngữ để nghe lời chào đầu tiên của bạn.
            </p>
          </Reveal>
          <Reveal delay={0.15} className="mt-8 flex flex-wrap gap-2">
            {languages.map((item, i) => (
              <button
                key={item.code}
                type="button"
                aria-pressed={active === i}
                onClick={() => setActive(i)}
                className={`min-h-11 rounded-full px-4 py-2 font-semibold transition-colors ${
                  active === i ? "bg-sun text-ink" : "bg-white/15 text-white hover:bg-white/25"
                }`}
              >
                {item.name}
              </button>
            ))}
          </Reveal>
        </div>

        <Reveal delay={0.2}>
          <div className="relative rounded-[2.5rem] rounded-bl-lg bg-white p-8 text-ink sm:p-12" aria-live="polite">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={language.code}
                initial={{ opacity: 0, y: 20, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.22 }}
              >
                <p className="text-sm font-bold text-azure">{language.name}</p>
                <p
                  lang={language.lang}
                  className="mt-4 min-h-[1.3em] font-display text-4xl leading-tight font-extrabold sm:text-6xl"
                >
                  {language.phrase}
                </p>
                <p className="mt-4 text-lg text-ink-soft">{language.reading}</p>
                <p className="mt-6 inline-block rounded-full bg-mist px-4 py-2 font-medium">Rất vui được gặp bạn!</p>
              </motion.div>
            </AnimatePresence>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
