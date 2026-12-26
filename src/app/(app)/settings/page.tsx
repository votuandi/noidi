import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { SubmitButton } from "@/components/app/submit-button";
import { authCopy } from "@/content/auth";
import { signOut } from "@/lib/auth/actions";
import { requireUser } from "@/lib/auth/session";
import { withUser } from "@/lib/db";
import { parseRetentionDays } from "@/lib/privacy/retention";
import { DataPrivacyCard } from "./data-privacy-card";
import { ShadowSettingsCard } from "./shadow-settings-card";

async function SettingsContent() {
  const user = await requireUser("/settings");
  const [profile, recordings] = await Promise.all([
    withUser(user, (db) =>
      db.one<{ shadow_blind_require_pass: boolean; recording_retention_days: number }>(
        "select shadow_blind_require_pass, recording_retention_days from public.profile where user_id = $1",
        [user.id],
      ),
    ),
    withUser(user, (db) =>
      db.one<{ count: number }>(
        `select count(*)::int as count from public.speech_attempt
         where user_id = $1 and audio_path is not null and (audio_expires_at is null or audio_expires_at > now())`,
        [user.id],
      ),
    ),
  ]);
  const initialRequirePass = profile?.shadow_blind_require_pass ?? true;

  return (
    <>
      <section className="mt-8 flex max-w-xl flex-col gap-6 rounded-3xl bg-mist p-6 sm:p-8">
        <h2 className="font-display text-2xl font-bold text-ink">{authCopy.app.account}</h2>
        <dl>
          <dt className="text-sm text-ink-soft">{authCopy.app.email}</dt>
          <dd className="text-base font-semibold break-all text-ink">{user.email}</dd>
        </dl>
        <form action={signOut}>
          <SubmitButton tone="ink" pendingLabel={authCopy.app.signingOut} className="w-full sm:w-auto">
            <LogOut className="size-5" aria-hidden />
            {authCopy.app.signOut}
          </SubmitButton>
        </form>
      </section>
      <ShadowSettingsCard initialRequirePass={initialRequirePass} />
      <DataPrivacyCard
        initialRetentionDays={parseRetentionDays(profile?.recording_retention_days) ?? 30}
        initialRecordingCount={recordings?.count ?? 0}
      />
    </>
  );
}

export default function SettingsPage() {
  return (
    <>
      <h1 className="font-display text-4xl leading-[1.12] font-extrabold tracking-tight text-ink sm:text-5xl">
        {authCopy.app.settings}
      </h1>
      <Suspense
        fallback={
          <div className="mt-8 flex max-w-xl flex-col gap-6" aria-hidden>
            <div className="h-56 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />
            <div className="h-44 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />
          </div>
        }
      >
        <SettingsContent />
      </Suspense>
    </>
  );
}
