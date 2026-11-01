"use client";

import { animate, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { Stagger, StaggerItem } from "@/components/reveal";
import { stats } from "@/content/landing";

const format = new Intl.NumberFormat("vi-VN");

function Counter({ value, suffix }: { value: number; suffix: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!inView || reduce) return;
    const controls = animate(0, value, {
      duration: 1.6,
      ease: "easeOut",
      onUpdate: (latest) => {
        if (ref.current) ref.current.textContent = format.format(Math.round(latest)) + suffix;
      },
    });
    return () => controls.stop();
  }, [inView, reduce, value, suffix]);

  return (
    <span ref={ref} className="tabular-nums">
      {format.format(value) + suffix}
    </span>
  );
}

export function Stats() {
  return (
    <section aria-label="Con số nổi bật" className="py-16 lg:py-24">
      <Stagger className="shell grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4">
        {stats.map((stat, i) => (
          <StaggerItem
            key={stat.label}
            className={`border-l-4 pl-5 ${["border-azure", "border-tangerine", "border-sun", "border-ink"][i]}`}
          >
            <p className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
              <Counter value={stat.value} suffix={stat.suffix} />
            </p>
            <p className="mt-1 font-medium text-ink-soft">{stat.label}</p>
          </StaggerItem>
        ))}
      </Stagger>
    </section>
  );
}
