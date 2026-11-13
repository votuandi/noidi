import { listeningCopy as copy } from "@/content/listening";
export function SoonStep({ step }: { step: "test" | "summary" }) { return <section className="rounded-3xl bg-mist p-5 sm:p-8"><h2 tabIndex={-1} className="font-display text-2xl font-bold text-ink">{copy.steps[step]}</h2><p className="text-ink-soft">{copy.soonBody[step]}</p></section>; }
