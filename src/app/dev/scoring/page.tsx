import { Suspense } from "react";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getTelemetryEnv, isDevToolsEnabled } from "@/lib/analytics/env";
import { getCurrentUser } from "@/lib/auth/session";
import { getActiveSpeechThresholds } from "@/lib/scoring/thresholds";
import { ScoringDevClient, type SpikeSentence } from "./scoring-dev-client";

export const metadata: Metadata = {
  title: "Thử chấm phát âm (Dev) · NóiĐi",
  robots: { index: false, follow: false },
};

async function loadSpikeSentences(): Promise<SpikeSentence[]> {
  try {
    const filePath = path.resolve(process.cwd(), "spikes/pronunciation/data/sentences.json");
    const raw = JSON.parse(await readFile(filePath, "utf8")) as {
      sentences?: SpikeSentence[];
    };
    return Array.isArray(raw.sentences) ? raw.sentences : [];
  } catch {
    return [];
  }
}

async function DevScoringContent({ canSaveToSpike }: { canSaveToSpike: boolean }) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?next=/dev/scoring");
  }

  const [sentences, speechThresholds] = await Promise.all([
    loadSpikeSentences(),
    getActiveSpeechThresholds(),
  ]);

  return (
    <ScoringDevClient
      sentences={sentences}
      canSaveToSpike={canSaveToSpike}
      speechThresholds={speechThresholds}
    />
  );
}

const loading = (
  <main className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-5 py-10 sm:px-8" aria-hidden>
    <div className="h-24 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />
    <div className="h-64 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />
  </main>
);

export default function DevScoringPage() {
  const env = getTelemetryEnv();
  if (!isDevToolsEnabled(env.appEnv)) {
    notFound();
  }

  const canSaveToSpike = env.appEnv === "local" && process.env.NODE_ENV !== "production";

  return (
    <Suspense fallback={loading}>
      <DevScoringContent canSaveToSpike={canSaveToSpike} />
    </Suspense>
  );
}
