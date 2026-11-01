"use client";

import { motion, useReducedMotion, useTransform, type MotionValue, type Variants } from "motion/react";
import type { ReactNode } from "react";

const ease = [0.22, 1, 0.36, 1] as const;
const viewport = { once: true, margin: "0px 0px -12% 0px" };

const item: Variants = {
  hidden: { opacity: 0, y: 32 },
  shown: { opacity: 1, y: 0, transition: { duration: 0.7, ease } },
};

const list: Variants = {
  hidden: {},
  shown: { transition: { staggerChildren: 0.09 } },
};

type Props = { children: ReactNode; className?: string };

export function Reveal({ children, className, delay = 0 }: Props & { delay?: number }) {
  return (
    <motion.div
      data-reveal
      className={className}
      initial={{ opacity: 0, y: 32 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={viewport}
      transition={{ duration: 0.7, ease, delay }}
    >
      {children}
    </motion.div>
  );
}

export function Stagger({ children, className }: Props) {
  return (
    <motion.div className={className} variants={list} initial="hidden" whileInView="shown" viewport={viewport}>
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className }: Props) {
  return (
    <motion.div data-reveal className={className} variants={item}>
      {children}
    </motion.div>
  );
}

// Dạng hàm giữ phép tính ở JS: dạng mảng của useTransform được Motion đẩy sang ViewTimeline native,
// vốn lệch tiến độ tại scrollY = 0 khiến opacity và scale không về đúng giá trị đầu.
export function useShift(progress: MotionValue<number>, from: number, to: number) {
  const reduce = useReducedMotion();
  return useTransform(progress, (value) => (reduce ? from : from + (to - from) * value));
}

export function SectionHeading({ title, body, center = false }: { title: ReactNode; body?: string; center?: boolean }) {
  return (
    <Reveal className={center ? "mx-auto max-w-3xl text-center" : "max-w-3xl"}>
      <h2 className="font-display text-4xl leading-[1.12] font-extrabold tracking-tight text-balance sm:text-5xl lg:text-6xl">
        {title}
      </h2>
      {body && <p className="mt-5 text-lg leading-relaxed text-pretty text-ink-soft">{body}</p>}
    </Reveal>
  );
}
