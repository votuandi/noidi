"use client";

import { CircleAlert } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { authCopy } from "@/content/auth";
import { sendEmailLink, signInWithGoogle, verifyEmailCode } from "@/lib/auth/actions";
import { initialLoginState, type LoginError, type LoginState } from "@/lib/auth/login-state";

const inputBase = "min-h-13 w-full rounded-2xl border-2 border-ink/15 bg-white px-4 text-ink placeholder:text-ink-soft focus-visible:border-azure";
const textButton = "min-h-11 font-semibold text-azure underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:opacity-50";
type FormAction = (data: FormData) => void;

function LoginAlert({ error, id }: { error: LoginError | null; id?: string }) {
  return error ? <p id={id} role="alert" className="flex items-start gap-2 text-sm text-bad"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />{authCopy.errors[error]}</p> : null;
}

function EmailStep({ next, email, onEmailChange, sendAction, sendState, sendPending, googleAction, googleState, googlePending, initialError }: {
  next: string; email: string; onEmailChange: (value: string) => void;
  sendAction: FormAction; sendState: LoginState; sendPending: boolean;
  googleAction: FormAction; googleState: LoginState; googlePending: boolean;
  initialError: LoginError | null;
}) {
  const busy = sendPending || googlePending;
  return (
    <div className="flex flex-col gap-6">
      <LoginAlert error={initialError} />
      <form action={googleAction} className="space-y-3">
        <input type="hidden" name="next" value={next} />
        <Button type="submit" tone="mist" className="w-full" disabled={busy}>{googlePending ? authCopy.login.googlePending : authCopy.login.google}</Button>
        <LoginAlert error={googleState.error} />
      </form>
      <div className="flex items-center gap-3" aria-hidden><span className="h-px flex-1 bg-ink/10" /><span className="text-sm text-ink-soft">{authCopy.login.or}</span><span className="h-px flex-1 bg-ink/10" /></div>
      <form action={sendAction} className="flex flex-col gap-3">
        <input type="hidden" name="next" value={next} />
        <label htmlFor="login-email" className="text-sm font-semibold text-ink">{authCopy.login.email}</label>
        <input id="login-email" name="email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => onEmailChange(event.target.value)} placeholder={authCopy.login.emailPlaceholder} aria-invalid={sendState.error ? true : undefined} aria-describedby={sendState.error ? "login-email-error" : undefined} className={`${inputBase} text-base`} disabled={busy} />
        <Button type="submit" tone="blue" className="w-full" disabled={busy}>{sendPending ? authCopy.login.sending : authCopy.login.send}</Button>
        <LoginAlert id="login-email-error" error={sendState.error} />
        <p className="text-sm text-ink-soft">{authCopy.login.signup}</p>
      </form>
    </div>
  );
}

function CodeStep({ next, email, sendState, sendAction, sendPending, onChangeEmail }: {
  next: string; email: string; sendState: LoginState; sendAction: FormAction; sendPending: boolean; onChangeEmail: () => void;
}) {
  const [verifyState, verifyAction, verifyPending] = useActionState(verifyEmailCode, initialLoginState);
  const busy = sendPending || verifyPending;
  // A successful resend replaces the old code, so its "wrong code" error no longer applies.
  const [seenSendState, setSeenSendState] = useState(sendState);
  const [hiddenVerifyState, setHiddenVerifyState] = useState<LoginState | null>(null);
  if (seenSendState !== sendState) {
    setSeenSendState(sendState);
    if (sendState.resent && !sendState.error) setHiddenVerifyState(verifyState);
  }
  const verifyError = hiddenVerifyState === verifyState ? null : verifyState.error;
  return (
    <div className="flex flex-col gap-6">
      <p className="rounded-2xl bg-mist p-4 text-base text-ink">{authCopy.login.sentTo} <strong className="break-all">{email}</strong>. {authCopy.login.codeDescription}</p>
      <form action={verifyAction} className="flex flex-col gap-3">
        <input type="hidden" name="next" value={next} />
        <input type="hidden" name="email" value={email} />
        <label htmlFor="login-code" className="text-sm font-semibold text-ink">{authCopy.login.code}</label>
        <input id="login-code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus aria-invalid={verifyError ? true : undefined} aria-describedby={verifyError ? "login-code-error" : undefined} className={`${inputBase} text-center text-2xl font-semibold tracking-widest`} disabled={busy} />
        <Button type="submit" tone="blue" className="w-full" disabled={busy}>{verifyPending ? authCopy.login.verifying : authCopy.login.submit}</Button>
        <LoginAlert id="login-code-error" error={verifyError} />
      </form>
      <form action={sendAction} className="space-y-3">
        <input type="hidden" name="next" value={next} />
        <input type="hidden" name="email" value={email} />
        <div className="flex flex-wrap gap-x-6">
          <button type="submit" className={textButton} disabled={busy}>{sendPending ? authCopy.login.sending : authCopy.login.resend}</button>
          <button type="button" className={textButton} disabled={busy} onClick={onChangeEmail}>{authCopy.login.changeEmail}</button>
        </div>
        <LoginAlert error={sendState.error} />
        {sendState.resent && !sendPending ? <p role="status" className="text-sm text-ink-soft">{authCopy.login.resent}</p> : null}
      </form>
    </div>
  );
}

export function LoginForm({ next, initialError }: { next: string; initialError: LoginError | null }) {
  const [email, setEmail] = useState("");
  const [editingEmail, setEditingEmail] = useState(false);
  const [interacted, setInteracted] = useState(false);
  const [dismissedSendState, setDismissedSendState] = useState<LoginState | null>(null);
  const [dismissedGoogleState, setDismissedGoogleState] = useState<LoginState | null>(null);
  const [sendState, sendAction, sendPending] = useActionState(async (prev: LoginState, data: FormData) => {
    setInteracted(true);
    const result = await sendEmailLink(editingEmail ? { ...prev, step: "email" } : prev, data);
    if (result.step === "code" && !result.error) setEditingEmail(false);
    return result;
  }, initialLoginState);
  const [googleState, googleAction, googlePending] = useActionState(async (prev: LoginState, data: FormData) => {
    setInteracted(true);
    return signInWithGoogle(prev, data);
  }, initialLoginState);
  const reducedMotion = useReducedMotion();
  const step = sendState.step === "code" && !editingEmail ? "code" : "email";

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={step} initial={{ opacity: 0, y: reducedMotion ? 0 : 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reducedMotion ? 0 : 8 }} transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}>
        {step === "code" ? (
          <CodeStep next={next} email={sendState.email} sendState={sendState} sendAction={sendAction} sendPending={sendPending} onChangeEmail={() => {
            setEditingEmail(true);
            setDismissedSendState(sendState);
            setDismissedGoogleState(googleState);
          }} />
        ) : (
          <EmailStep next={next} email={email} onEmailChange={setEmail} sendAction={sendAction} sendState={dismissedSendState === sendState ? initialLoginState : sendState} sendPending={sendPending} googleAction={googleAction} googleState={dismissedGoogleState === googleState ? initialLoginState : googleState} googlePending={googlePending} initialError={interacted ? null : initialError} />
        )}
      </motion.div>
    </AnimatePresence>
  );
}
