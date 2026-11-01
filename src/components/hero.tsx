"use client";

import { motion, useScroll, useTransform } from "motion/react";
import { ArrowRight } from "lucide-react";
import { useRef } from "react";
import { ButtonLink } from "@/components/button-link";
import { Phone } from "@/components/phone";
import { useShift } from "@/components/reveal";
import { SpeakScreen } from "@/components/screens";
import { languages } from "@/content/landing";

const ease = [0.22, 1, 0.36, 1] as const;

const bubbles = [
  { index: 0, place: "left-0 top-[6%] sm:left-[4%]", tone: "bg-white text-ink rounded-bl-md", speed: -140 },
  { index: 1, place: "right-0 top-[18%] sm:right-[2%]", tone: "bg-tangerine text-ink rounded-br-md", speed: -220 },
  { index: 2, place: "left-0 top-[52%] sm:left-[-2%]", tone: "bg-sun text-ink rounded-bl-md", speed: -90 },
  { index: 4, place: "right-0 top-[68%] sm:right-[0%]", tone: "bg-white text-ink rounded-br-md", speed: -170 },
];

function Bubble({ bubble, progress, order }: { bubble: (typeof bubbles)[number]; progress: ReturnType<typeof useScroll>["scrollYProgress"]; order: number }) {
  const y = useShift(progress, 0, bubble.speed);
  const language = languages[bubble.index];

  return (
    <motion.div style={{ y }} className={`absolute z-20 ${bubble.place}`} aria-hidden="true">
      <motion.div
        initial={{ opacity: 0, scale: 0.4 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 16, delay: 0.7 + order * 0.14 }}
      >
        <span
          lang={language.lang}
          style={{ animationDelay: `${order * 0.7}s` }}
          className={`animate-float block rounded-3xl px-4 py-2.5 text-sm font-bold shadow-lg sm:text-base ${bubble.tone}`}
        >
          {language.hello}
        </span>
      </motion.div>
    </motion.div>
  );
}

export function Hero() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const phoneY = useShift(scrollYProgress, 0, -70);
  const copyY = useShift(scrollYProgress, 0, 90);
  const sunScale = useShift(scrollYProgress, 1, 1.35);
  const copyOpacity = useTransform(scrollYProgress, (value) => Math.max(0, 1 - value / 0.7));

  return (
    <section
      id="top"
      ref={ref}
      className="relative overflow-clip rounded-b-[2.5rem] bg-azure pt-32 pb-20 text-white lg:rounded-b-[4rem] lg:pt-36 lg:pb-28"
    >
      <div className="shell grid items-center gap-14 lg:grid-cols-[1.1fr_1fr]">
        <motion.div style={{ y: copyY, opacity: copyOpacity }}>
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease }}
            className="inline-block rounded-full bg-white/15 px-4 py-2 text-sm font-semibold"
          >
            Luyện nói 8 ngoại ngữ, mỗi ngày 10 phút
          </motion.p>

          <h1 className="mt-6 font-display text-[3.4rem] leading-[1.12] font-extrabold tracking-tight sm:text-7xl xl:text-8xl">
            {["Đừng", "học", "thuộc."].map((word, i) => (
              <motion.span
                key={word}
                className="mr-[0.25em] inline-block"
                initial={{ opacity: 0, y: 40 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, ease, delay: 0.1 + i * 0.1 }}
              >
                {word}
              </motion.span>
            ))}
            <motion.span
              className="mt-3 block w-fit -rotate-2 rounded-[1.75rem] rounded-bl-md bg-sun px-6 py-1 text-ink"
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: "spring", stiffness: 240, damping: 14, delay: 0.5 }}
            >
              Nói đi!
            </motion.span>
          </h1>

          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease, delay: 0.7 }}
          >
            <p className="mt-7 max-w-xl text-lg leading-relaxed text-pretty text-white/90 sm:text-xl">
              Trò chuyện với gia sư AI bất cứ lúc nào, được sửa ngay từng âm sai. Lần tới gặp người nước ngoài, bạn mở
              lời được luôn.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <ButtonLink href="#tai-app">
                Bắt đầu miễn phí
                <ArrowRight className="size-5" aria-hidden="true" />
              </ButtonLink>
              <ButtonLink href="#cach-hoc" tone="outline">
                Xem cách học
              </ButtonLink>
            </div>
            <p className="mt-5 text-sm font-medium text-white/90">Có gói miễn phí trọn đời. Không cần thẻ.</p>
          </motion.div>
        </motion.div>

        <div className="relative mx-auto w-full max-w-md py-4">
          <motion.div
            style={{ scale: sunScale }}
            className="absolute top-1/2 left-1/2 -mt-46 -ml-46 size-92 rounded-full bg-sun sm:-mt-52 sm:-ml-52 sm:size-104"
            aria-hidden="true"
          />
          <div
            className="absolute top-1/2 left-1/2 -mt-60 -ml-60 size-120 rounded-full border-2 border-white/40"
            aria-hidden="true"
          >
            <span className="animate-ring absolute inset-0 rounded-full border-2 border-white" />
            <span
              className="animate-ring absolute inset-0 rounded-full border-2 border-white"
              style={{ animationDelay: "2.2s" }}
            />
          </div>

          <motion.div style={{ y: phoneY }} className="relative z-10 mx-auto w-62 sm:w-68">
            <motion.div
              initial={{ opacity: 0, y: 80, rotate: 4 }}
              animate={{ opacity: 1, y: 0, rotate: 0 }}
              transition={{ duration: 1, ease, delay: 0.3 }}
            >
              <Phone label="Màn hình ứng dụng: bạn đang đọc thành tiếng một câu tiếng Anh trong bài gọi món">
                <SpeakScreen />
              </Phone>
            </motion.div>
          </motion.div>

          {bubbles.map((bubble, order) => (
            <Bubble key={bubble.index} bubble={bubble} progress={scrollYProgress} order={order} />
          ))}
        </div>
      </div>
    </section>
  );
}
