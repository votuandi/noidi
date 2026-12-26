"use client";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { habitsCopy as c } from "@/content/habits";
import { COMMON_TIMEZONES, DAILY_GOAL_OPTIONS } from "@/features/habits/config";
import { updateHabitSettingsAction, type HabitInput } from "./actions";

const label = "text-sm font-semibold text-ink";
const field =
  "min-h-11 w-full rounded-xl border border-ink/15 bg-white px-3 text-ink";
const api = "/api/push/subscribe";

export async function deviceStatus(manager: PushManager) {
  const existing = await manager.getSubscription();
  const response = await fetch(
    existing ? api + "?endpoint=" + encodeURIComponent(existing.endpoint) : api,
    { cache: "no-store" },
  );
  if (!response.ok) throw new Error();
  const { currentDeviceSubscribed, subscriptionCount, publicKey } =
    await response.json();
  return {
    existing,
    owned: currentDeviceSubscribed ? existing : null,
    subscriptionCount,
    publicKey,
  };
}

export async function enableDevice(manager: PushManager) {
  const { existing, owned, publicKey } = await deviceStatus(manager);
  if (owned) return owned;
  if (!publicKey) return null;
  if (existing && !(await existing.unsubscribe())) throw new Error();
  return manager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: publicKey,
  });
}

function DevicePush({ count }: { count: number }) {
  const [total, setTotal] = useState(count);
  const [subscription, setSubscription] = useState<PushSubscription | null>(
    null,
  );
  const [warning, setWarning] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    async function load() {
      if (!(
        "serviceWorker" in navigator &&
        "PushManager" in window &&
        "Notification" in window
      )) {
        setWarning(c.unavailable);
        return;
      }
      if (Notification.permission === "denied") setWarning(c.denied);
      const reg = await navigator.serviceWorker.getRegistration("/");
      if (!reg) return;
      const status = await deviceStatus(reg.pushManager);
      if (live) {
        setSubscription(status.owned);
        setTotal(status.subscriptionCount);
      }
    }
    load()
      .catch(() => {
        if (live) setError(c.pushError);
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [count]);
  async function toggle() {
    setBusy(true);
    setError("");
    try {
      let sub = subscription;
      if (!sub) {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          if (permission === "denied") setWarning(c.denied);
          else setError(c.denied);
          return;
        }
        await navigator.serviceWorker.register("/sw.js");
        const registration = await navigator.serviceWorker.ready;
        sub = await enableDevice(registration.pushManager);
        if (!sub) {
          setWarning(c.unconfigured);
          return;
        }
      }
      const response = await fetch(api, {
        method: subscription ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          subscription ? { endpoint: sub.endpoint } : sub.toJSON(),
        ),
      });
      if (!response.ok) throw new Error();
      const data = await response.json();
      setTotal(data.subscriptionCount);
      if (subscription) await subscription.unsubscribe();
      setSubscription(subscription ? null : sub);
    } catch {
      setError(Notification.permission === "denied" ? c.denied : c.pushError);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex flex-col gap-3 border-t border-ink/15 pt-5 text-sm text-ink-soft">
      <h3 className={label}>{c.push}</h3>
      <div role="status" aria-live="polite">
        <p>
          {subscription ? c.on : c.off} {c.devices(total)}
        </p>
        {warning && <p className="text-warn">{warning}</p>}
        {error && <p className="text-bad">{error}</p>}
      </div>
      <Button
        tone="outlineInk"
        disabled={busy || (!!warning && !subscription)}
        className="min-h-11 w-full self-start sm:w-auto"
        onClick={toggle}
      >
        {subscription ? c.disable : c.enable}
      </Button>
      {warning === c.unavailable && <p>{c.ios}</p>}
      <p>{c.fallback}</p>
    </div>
  );
}

export function HabitSettingsCard({
  initial,
  subscriptionCount,
}: {
  initial: HabitInput;
  subscriptionCount: number;
}) {
  const [form, setForm] = useState(initial);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(
    null,
  );
  const [isPending, startTransition] = useTransition();
  function update(patch: Partial<HabitInput>) {
    setForm({ ...form, ...patch });
    setResult(null);
  }
  const zones = COMMON_TIMEZONES.some((z) => z.value === form.timezone)
    ? COMMON_TIMEZONES
    : [...COMMON_TIMEZONES, { value: form.timezone, label: form.timezone }];
  function save() {
    setResult(null);
    startTransition(async () => {
      try {
        setResult(await updateHabitSettingsAction(form));
      } catch {
        setResult({ ok: false, message: c.error });
      }
    });
  }
  return (
    <section className="mt-6 flex max-w-xl flex-col gap-5 rounded-3xl bg-mist p-6 sm:p-8">
      <div>
        <h2 className="font-display text-2xl font-bold text-ink">{c.title}</h2>
        <p className="mt-2 text-sm text-ink-soft">{c.intro}</p>
      </div>
      <fieldset disabled={isPending} className="flex min-w-0 flex-col gap-5">
        <div role="group" aria-label={c.goal}>
          <p className={label}>{c.goal}</p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {DAILY_GOAL_OPTIONS.map((n) => (
              <button
                type="button"
                key={n}
                aria-pressed={form.dailyMinutes === n}
                onClick={() => update({ dailyMinutes: n })}
                className={`min-h-11 rounded-full text-sm font-semibold ${form.dailyMinutes === n ? "bg-azure text-white" : "border border-ink/15 bg-white text-ink hover:border-azure"}`}
              >
                {c.minutes(n)}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <label className={label} htmlFor="habit-zone">
            {c.timezone}
          </label>
          <select
            id="habit-zone"
            className={field}
            value={form.timezone}
            onChange={(e) => update({ timezone: e.target.value })}
          >
            {zones.map((z) => (
              <option key={z.value} value={z.value}>
                {z.label}
              </option>
            ))}
          </select>
          <Button
            tone="outlineInk"
            className="min-h-11 w-full self-start sm:w-auto"
            onClick={() =>
              update({
                timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              })
            }
          >
            {c.device}
          </Button>
        </div>
        <div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="habit-toggle" className={label}>
              {c.toggle}
            </label>
            <button
              id="habit-toggle"
              type="button"
              role="switch"
              aria-checked={form.reminderEnabled}
              onClick={() => update({ reminderEnabled: !form.reminderEnabled })}
              className="min-h-11"
            >
              <span
                className={`block w-12 rounded-full p-1 ${form.reminderEnabled ? "bg-azure" : "bg-ink/25"}`}
              >
                <span
                  className={`block size-5 rounded-full bg-white ${form.reminderEnabled ? "translate-x-5" : ""}`}
                />
              </span>
            </button>
          </div>
          <p className="text-sm text-ink-soft">{c.description}</p>
        </div>
        <div className="grid gap-2">
          <label htmlFor="habit-time" className={label}>
            {c.time}
          </label>
          <input
            id="habit-time"
            type="time"
            className={field}
            disabled={!form.reminderEnabled}
            value={form.reminderTime}
            onChange={(e) => update({ reminderTime: e.target.value })}
          />
        </div>
        <Button
          tone="blue"
          className="min-h-11 w-full self-start sm:w-auto"
          disabled={isPending}
          onClick={save}
        >
          {isPending ? c.saving : c.save}
        </Button>
      </fieldset>
      <p
        role="status"
        aria-live="polite"
        className={result?.ok ? "text-good" : "text-bad"}
      >
        {result?.message}
      </p>
      <DevicePush count={subscriptionCount} />
    </section>
  );
}
