"use client";

import { motion, useScroll } from "motion/react";
import { Smartphone } from "lucide-react";
import { useRef } from "react";
import { ButtonLink } from "@/components/button-link";
import { useShift } from "@/components/reveal";
import { site } from "@/content/landing";

export function FinalCta() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "center center"] });
  const scale = useShift(scrollYProgress, 0.86, 1);
  const sun = useShift(scrollYProgress, 90, 0);
  const azure = useShift(scrollYProgress, -70, 0);

  return (
    <section id="tai-app" ref={ref} className="px-4 pb-6 sm:px-6">
      <motion.div
        style={{ scale }}
        className="relative mx-auto max-w-[96rem] overflow-hidden rounded-[2.5rem] bg-tangerine px-6 py-20 text-center text-ink sm:py-28 lg:rounded-[4rem] lg:py-36"
      >
        <motion.span
          style={{ y: sun }}
          aria-hidden="true"
          className="absolute -top-24 -left-24 size-72 rounded-full bg-sun lg:size-112"
        />
        <motion.span
          style={{ y: azure }}
          aria-hidden="true"
          className="absolute -right-20 -bottom-28 size-64 rounded-full bg-azure lg:size-96"
        />
        <div className="relative mx-auto max-w-3xl">
          <h2 className="font-display text-5xl leading-[1.12] font-extrabold tracking-tight text-balance sm:text-7xl">
            Đến lượt bạn rồi. Nói đi!
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed font-medium text-pretty sm:text-xl">
            Tải app, chọn một ngôn ngữ và nói câu đầu tiên trong chưa đầy một phút.
          </p>
          <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
            <ButtonLink href={site.appStoreUrl} tone="ink">
              <Smartphone className="size-5" aria-hidden="true" />
              Tải trên App Store
            </ButtonLink>
            <ButtonLink href={site.googlePlayUrl} tone="ink">
              <Smartphone className="size-5" aria-hidden="true" />
              Tải trên Google Play
            </ButtonLink>
          </div>
        </div>
      </motion.div>
    </section>
  );
}
