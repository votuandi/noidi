"use client";

import { motion, useScroll, type MotionValue } from "motion/react";
import { useRef } from "react";
import { SectionHeading, useShift } from "@/components/reveal";
import { testimonials } from "@/content/landing";

function Card({ item, progress, speed }: { item: (typeof testimonials)[number]; progress: MotionValue<number>; speed: number }) {
  const y = useShift(progress, speed, -speed);

  return (
    <motion.figure
      style={{ y }}
      className={`flex flex-col rounded-[2.25rem] p-7 sm:p-8 ${item.tone} ${item.tail} ${item.offset}`}
    >
      <blockquote className="flex-1 text-lg leading-relaxed font-medium text-pretty">“{item.quote}”</blockquote>
      <figcaption className="mt-6 flex items-center gap-3">
        <span className={`grid size-11 shrink-0 place-items-center rounded-full font-display font-bold ${item.badge}`}>
          {item.name.charAt(0)}
        </span>
        <span className="text-sm">
          <span className="block font-bold">{item.name}</span>
          {item.role}
        </span>
      </figcaption>
    </motion.figure>
  );
}

export function Testimonials() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end start"] });

  return (
    <section className="py-20 lg:py-28">
      <div className="shell">
        <SectionHeading center title="Từ “ngại nói” đến “nói hoài không dứt”" />
        <div ref={ref} className="mt-14 grid gap-6 lg:grid-cols-3 lg:items-start">
          {testimonials.map((item, i) => (
            <Card key={item.name} item={item} progress={scrollYProgress} speed={[36, 0, 56][i]} />
          ))}
        </div>
      </div>
    </section>
  );
}
