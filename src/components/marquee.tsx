"use client";

import { motion, useScroll, useTransform, type MotionValue } from "motion/react";
import { useRef } from "react";
import { useShift } from "@/components/reveal";
import { languages } from "@/content/landing";

const rows = [
  { from: 0, to: -22, dot: "bg-tangerine" },
  { from: -22, to: 0, dot: "bg-azure" },
];

function Row({ progress, row }: { progress: MotionValue<number>; row: (typeof rows)[number] }) {
  const shift = useShift(progress, row.from, row.to);
  const x = useTransform(shift, (value) => `${value}%`);

  return (
    <motion.div style={{ x }} className="flex w-max items-center gap-8 py-2 will-change-transform">
      {[0, 1, 2, 3].flatMap((round) =>
        languages.map((language) => (
          <span key={`${round}-${language.code}`} className="flex items-center gap-8">
            <span lang={language.lang} className="font-display text-3xl font-extrabold whitespace-nowrap sm:text-5xl">
              {language.hello}
            </span>
            <span className={`size-3 rounded-full ${row.dot}`} />
          </span>
        )),
      )}
    </motion.div>
  );
}

export function Marquee() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });

  return (
    <div ref={ref} aria-hidden="true" className="py-14 lg:py-20">
      <div className="-mx-8 -rotate-2 bg-sun py-5 text-ink">
        {rows.map((row) => (
          <Row key={row.from} progress={scrollYProgress} row={row} />
        ))}
      </div>
    </div>
  );
}
