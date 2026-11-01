import { ChevronLeft, Mic, Play, Volume2 } from "lucide-react";
import type { ReactNode } from "react";

const bars = [30, 55, 80, 45, 100, 65, 35, 90, 60, 75, 40, 95, 50, 70, 30, 85, 55, 40, 75, 35];

function Shell({ title, progress, children }: { title: string; progress: string; children: ReactNode }) {
  return (
    <div className="flex h-full flex-col px-4 pt-11 pb-5 text-ink">
      <div className="flex items-center gap-2">
        <ChevronLeft className="size-4 shrink-0" aria-hidden="true" />
        <span className="truncate text-[13px] font-semibold">{title}</span>
      </div>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-mist">
        <div className={`h-full rounded-full bg-tangerine ${progress}`} />
      </div>
      {children}
    </div>
  );
}

function Line({ who, en, vi, mine = false }: { who: string; en: string; vi: string; mine?: boolean }) {
  return (
    <div className={mine ? "ml-5" : "mr-5"}>
      <p className="mb-1 text-[10px] font-semibold text-ink-soft">{who}</p>
      <div className={`rounded-2xl px-3 py-2 ${mine ? "rounded-br-sm bg-azure text-white" : "rounded-bl-sm bg-mist"}`}>
        <p className="text-[13px] leading-snug font-semibold">{en}</p>
        <p className={`mt-0.5 text-[11px] leading-snug ${mine ? "text-white/90" : "text-ink-soft"}`}>{vi}</p>
      </div>
    </div>
  );
}

export function ListenScreen() {
  return (
    <Shell title="Gọi món ở nhà hàng" progress="w-1/4">
      <div className="mt-5 flex flex-1 flex-col gap-3">
        <Line who="Phục vụ" en="Are you ready to order?" vi="Anh chị gọi món được chưa ạ?" />
        <Line who="Bạn" en="I'd like a thin crust pizza, please." vi="Cho tôi một pizza đế mỏng nhé." mine />
        <Line who="Phục vụ" en="Anything to drink?" vi="Anh chị dùng đồ uống gì không?" />
      </div>
      <div className="flex items-center gap-3 rounded-2xl bg-mist p-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-azure text-white">
          <Play className="size-4 fill-current" aria-hidden="true" />
        </span>
        <div className="flex h-6 flex-1 items-center gap-0.5">
          {bars.map((height, i) => (
            <span
              key={i}
              className={`w-full rounded-full ${i < 9 ? "bg-azure" : "bg-azure/25"}`}
              style={{ height: `${height}%` }}
            />
          ))}
        </div>
      </div>
    </Shell>
  );
}

export function SpeakScreen() {
  return (
    <Shell title="Gọi món ở nhà hàng" progress="w-1/2">
      <div className="mt-5 flex flex-1 flex-col">
        <div className="mr-5 rounded-2xl rounded-bl-sm bg-mist px-3 py-2.5 text-[13px] leading-snug font-semibold">
          Are you ready to order?
        </div>
        <p className="mt-6 text-center text-[11px] font-semibold text-ink-soft">Đến lượt bạn nói</p>
        <p className="mt-2 text-center font-display text-[19px] leading-snug font-bold">
          I&apos;d like a <span className="rounded bg-sun/60 px-1">thin</span> crust pizza, please.
        </p>
        <p className="mt-1.5 text-center text-xs text-ink-soft">Cho tôi một pizza đế mỏng nhé.</p>
        <p className="mx-auto mt-3 rounded-full bg-sun/30 px-3 py-1 text-[11px] font-semibold">
          Chú ý âm /θ/ trong “thin”
        </p>
        <div className="mt-auto flex h-16 items-center justify-center gap-[3px]">
          {bars.map((height, i) => (
            <span
              key={i}
              className="animate-wave w-1 rounded-full bg-azure"
              style={{ height: `${height}%`, animationDelay: `${i * 70}ms` }}
            />
          ))}
        </div>
        <div className="mt-4 grid justify-center">
          <span className="relative grid size-16 place-items-center rounded-full bg-tangerine text-ink">
            <span className="animate-ring absolute inset-0 rounded-full bg-tangerine" />
            <Mic className="relative size-7" aria-hidden="true" />
          </span>
        </div>
      </div>
    </Shell>
  );
}

export function FixScreen() {
  return (
    <Shell title="Sửa phát âm" progress="w-3/4">
      <div className="mt-5 flex flex-1 flex-col">
        <div className="rounded-2xl bg-mist p-4 text-center">
          <p className="font-display text-3xl font-extrabold">
            <span className="text-tangerine">th</span>in
          </p>
          <p className="mt-1 text-sm text-ink-soft">/θɪn/</p>
          <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-azure">
            <Volume2 className="size-3.5" aria-hidden="true" />
            Nghe mẫu
          </p>
        </div>
        <div className="mt-4 rounded-2xl border-2 border-sun bg-sun/15 p-3">
          <p className="text-xs font-bold">Bạn đang đọc thành /tɪn/</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-soft">
            Đặt đầu lưỡi giữa hai hàm răng rồi thổi hơi nhẹ, không bật lưỡi như âm “t”.
          </p>
        </div>
        <div className="mt-auto">
          <div className="flex items-end justify-between">
            <span className="text-xs font-semibold text-ink-soft">Lần 3</span>
            <span className="font-display text-3xl leading-none font-extrabold text-azure">
              96<span className="text-sm">/100</span>
            </span>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-mist">
            <div className="h-full w-[96%] rounded-full bg-azure" />
          </div>
          <div className="mt-4 rounded-full bg-tangerine py-2.5 text-center text-[13px] font-bold">Tiếp tục</div>
        </div>
      </div>
    </Shell>
  );
}

export function RememberScreen() {
  const spacing = [
    { label: "1 ngày", done: true },
    { label: "3 ngày", done: true },
    { label: "7 ngày", done: false },
    { label: "21 ngày", done: false },
  ];

  return (
    <Shell title="Ôn tập hôm nay" progress="w-full">
      <div className="mt-5 flex flex-1 flex-col">
        <div className="rotate-[-2deg] rounded-3xl bg-azure p-5 text-center text-white">
          <p className="text-[11px] font-semibold text-white/90">Nói bằng tiếng Anh</p>
          <p className="mt-3 font-display text-2xl leading-tight font-bold">“pizza đế mỏng”</p>
          <p className="mt-3 rounded-full bg-white/15 py-1.5 text-sm font-semibold">thin crust pizza</p>
        </div>
        <p className="mt-6 text-xs font-bold">Sẽ ôn lại sau</p>
        <ol className="mt-2.5 grid grid-cols-4 gap-1.5">
          {spacing.map((item) => (
            <li
              key={item.label}
              className={`rounded-xl py-2 text-center text-[10px] font-semibold ${item.done ? "bg-sun" : "bg-mist text-ink-soft"}`}
            >
              {item.label}
            </li>
          ))}
        </ol>
        <div className="mt-auto grid grid-cols-3 gap-1.5 text-center text-xs font-bold">
          <span className="rounded-full bg-mist py-2.5">Khó</span>
          <span className="rounded-full bg-sun py-2.5">Ổn</span>
          <span className="rounded-full bg-tangerine py-2.5">Dễ</span>
        </div>
      </div>
    </Shell>
  );
}
