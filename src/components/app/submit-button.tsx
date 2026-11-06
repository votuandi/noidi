"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import type { ButtonTone } from "@/components/ui/button-tones";

export function SubmitButton({ tone, pendingLabel, className, children }: { tone?: ButtonTone; pendingLabel: string; className?: string; children: ReactNode }) {
  const { pending } = useFormStatus();
  return <Button type="submit" tone={tone} disabled={pending} className={className}>{pending ? pendingLabel : children}</Button>;
}
