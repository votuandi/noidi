"use client";

import { motion } from "motion/react";
import { WifiOff } from "lucide-react";
import type { ReactNode } from "react";
import { Reveal, SectionHeading, Stagger, StaggerItem } from "@/components/reveal";
import { scenarios } from "@/content/landing";

const once = { once: true, margin: "0px 0px -10% 0px" };

function CardTitle({ title, children, soft = "text-ink-soft" }: { title: string; children: ReactNode; soft?: string }) {
  return (
    <>
      <h3 className="font-display text-2xl leading-tight font-bold tracking-tight sm:text-3xl">{title}</h3>
      <p className={`mt-2 max-w-md leading-relaxed text-pretty ${soft}`}>{children}</p>
    </>
  );
}

function ChatCard() {
  const messages = [
    { text: "So, tell me about your last trip!", mine: false },
    { text: "I go to Da Nang with my family.", mine: true },
    { text: "Nice! Nhớ dùng quá khứ nhé: “I went to Da Nang”. Did you like it?", mine: false },
    { text: "I went to Da Nang. Yes, I loved it!", mine: true },
  ];

  return (
    <div className="flex h-full flex-col">
      <CardTitle title="Gia sư AI không bao giờ cau mày" soft="text-white/90">
        Hỏi lại trăm lần cũng được, nói sai cũng chẳng sao. Gia sư sửa ngay trong lúc trò chuyện để mạch nói không bị
        ngắt.
      </CardTitle>
      <div className="mt-8 flex flex-1 flex-col justify-end gap-3">
        {messages.map((message, i) => (
          <Reveal
            key={message.text}
            delay={0.15 + i * 0.18}
            className={`max-w-[85%] rounded-3xl px-4 py-3 leading-snug font-medium ${
              message.mine ? "self-end rounded-br-md bg-sun text-ink" : "self-start rounded-bl-md bg-white text-ink"
            }`}
          >
            {message.text}
          </Reveal>
        ))}
      </div>
    </div>
  );
}

function PronounceCard() {
  const sounds = [
    { sound: "/θ/", score: 62, tone: "bg-tangerine" },
    { sound: "/ɪ/", score: 94, tone: "bg-azure" },
    { sound: "/n/", score: 97, tone: "bg-azure" },
  ];

  return (
    <>
      <CardTitle title="Chấm điểm đến từng âm">
        Biết chính xác mình sai ở âm nào, thay vì một con số chung chung cho cả câu.
      </CardTitle>
      <ul className="mt-6 space-y-3">
        {sounds.map((item, i) => (
          <li key={item.sound} className="flex items-center gap-3">
            <span className="w-9 font-semibold">{item.sound}</span>
            <span className="h-3 flex-1 overflow-hidden rounded-full bg-mist">
              <motion.span
                className={`block h-full origin-left rounded-full ${item.tone}`}
                style={{ width: `${item.score}%` }}
                initial={{ scaleX: 0 }}
                whileInView={{ scaleX: 1 }}
                viewport={once}
                transition={{ duration: 0.9, delay: 0.2 + i * 0.15, ease: "easeOut" }}
              />
            </span>
            <span className="w-7 text-right font-bold tabular-nums">{item.score}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function TimeCard() {
  return (
    <div className="flex h-full items-center justify-between gap-6">
      <div>
        <CardTitle title="10 phút là đủ" soft="text-ink">
          Lúc chờ cà phê, trên xe buýt hay trước khi ngủ. Bài học vừa khít một khoảng trống trong ngày.
        </CardTitle>
      </div>
      <div className="relative shrink-0" aria-hidden="true">
        <svg viewBox="0 0 120 120" className="size-28 -rotate-90 sm:size-36">
          <circle cx="60" cy="60" r="50" fill="none" stroke="var(--color-ink)" strokeOpacity="0.15" strokeWidth="14" />
          <motion.circle
            cx="60"
            cy="60"
            r="50"
            fill="none"
            stroke="var(--color-tangerine)"
            strokeWidth="14"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            whileInView={{ pathLength: 0.17 }}
            viewport={once}
            transition={{ duration: 1.2, ease: "easeOut", delay: 0.3 }}
          />
        </svg>
        <span className="absolute inset-0 grid place-items-center font-display text-2xl font-extrabold sm:text-3xl">
          10’
        </span>
      </div>
    </div>
  );
}

function StreakCard() {
  const days = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

  return (
    <>
      <CardTitle title="Giữ chuỗi ngày học">Mỗi ngày một ô màu, đủ để bạn không muốn bỏ ngày mai.</CardTitle>
      <ol className="mt-6 grid grid-cols-7 gap-1.5">
        {days.map((day, i) => (
          <li key={day} className="text-center text-xs font-semibold text-ink-soft">
            <motion.span
              className={`mb-1.5 block aspect-square rounded-xl ${i < 5 ? "bg-tangerine" : "bg-mist"}`}
              initial={{ scale: 0 }}
              whileInView={{ scale: 1 }}
              viewport={once}
              transition={{ type: "spring", stiffness: 300, damping: 15, delay: 0.2 + i * 0.07 }}
            />
            {day}
          </li>
        ))}
      </ol>
    </>
  );
}

export function Features() {
  return (
    <section id="tinh-nang" className="rounded-[2.5rem] bg-mist py-20 lg:rounded-[4rem] lg:py-28">
      <div className="shell">
        <SectionHeading
          title={
            <>
              Mọi thứ phục vụ một việc: <span className="text-azure">nói được</span>
            </>
          }
          body="Không ngữ pháp khô khan, không điểm số cho vui. Chỉ giữ lại những gì giúp bạn tự tin mở lời."
        />

        <Stagger className="mt-12 grid gap-5 lg:grid-cols-6">
          <StaggerItem className="rounded-4xl bg-azure p-7 text-white sm:p-9 lg:col-span-3 lg:row-span-2">
            <ChatCard />
          </StaggerItem>
          <StaggerItem className="rounded-4xl bg-white p-7 sm:p-9 lg:col-span-3">
            <PronounceCard />
          </StaggerItem>
          <StaggerItem className="rounded-4xl bg-sun p-7 sm:p-9 lg:col-span-3">
            <TimeCard />
          </StaggerItem>
          <StaggerItem className="rounded-4xl bg-white p-7 sm:p-9 lg:col-span-2">
            <StreakCard />
          </StaggerItem>
          <StaggerItem className="rounded-4xl bg-tangerine p-7 sm:p-9 lg:col-span-2">
            <CardTitle title="Tình huống có thật" soft="text-ink">
              Học đúng câu bạn sẽ cần dùng.
            </CardTitle>
            <ul className="mt-6 flex flex-wrap gap-2">
              {scenarios.map((scenario) => (
                <li key={scenario} className="rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold">
                  {scenario}
                </li>
              ))}
            </ul>
          </StaggerItem>
          <StaggerItem className="rounded-4xl bg-ink p-7 text-white sm:p-9 lg:col-span-2">
            <WifiOff className="mb-6 size-9 text-sun" aria-hidden="true" />
            <CardTitle title="Tải về, học offline" soft="text-white/90">
              Lên máy bay hay xuống tầng hầm vẫn nghe và ôn bài được như thường.
            </CardTitle>
          </StaggerItem>
        </Stagger>
      </div>
    </section>
  );
}
