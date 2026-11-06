import { execFileSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";
import { expect, type Page } from "@playwright/test";

const mailpit = "http://127.0.0.1:54324";

export function uniqueEmail(tag: string): string {
  return `e2e-${tag}-${Date.now()}@test.local`;
}

export async function latestEmail(to: string, after: Date): Promise<{ html: string; text: string }> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const response = await fetch(`${mailpit}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`);
    if (!response.ok) throw new Error(`Mailpit search: HTTP ${response.status}`);
    const { messages } = await response.json() as { messages?: { ID: string; Created: string }[] };
    const message = messages?.find((candidate) => new Date(candidate.Created).getTime() >= after.getTime());
    if (message) {
      const detail = await fetch(`${mailpit}/api/v1/message/${encodeURIComponent(message.ID)}`);
      if (!detail.ok) throw new Error(`Mailpit message: HTTP ${detail.status}`);
      const { HTML, Text } = await detail.json() as { HTML: string; Text: string };
      return { html: HTML, text: Text };
    }
    await delay(250);
  }
  throw new Error("Không nhận được thư đăng nhập trong 10 giây.");
}

export function loginLink(html: string): string {
  const link = html.match(/href=["']([^"']*\/auth\/confirm\?[^"']*)["']/i)?.[1];
  if (!link) throw new Error("Thư không có link đăng nhập.");
  return link.replace(/&amp;/g, "&");
}

export function loginCode(text: string): string {
  const code = text.match(/\b\d{6}\b/)?.[0];
  if (!code) throw new Error("Thư không có mã 6 số.");
  return code;
}

export async function loginWithCode(page: Page, email: string, path = "/login"): Promise<void> {
  await page.goto(path);
  await page.getByLabel("Email", { exact: true }).fill(email);
  const after = new Date();
  await page.getByRole("button", { name: "Gửi link đăng nhập", exact: true }).click();
  await expect(page.getByText("Đã gửi thư tới", { exact: false })).toBeVisible();
  const message = await latestEmail(email, after);
  await page.getByLabel("Mã 6 số", { exact: true }).fill(loginCode(message.text));
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login(?:\?|$)/);
}

export function runAdminRole(action: "grant" | "revoke", email: string): void {
  execFileSync(process.execPath, ["--env-file-if-exists=.env.local", "supabase/scripts/admin-role.mjs", action, email], { stdio: "pipe", timeout: 15_000 });
}

export async function profileCount(userEmail: string): Promise<number> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("Thiếu cấu hình Supabase cho E2E.");
  const client = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  for (let page = 1; ; page++) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const user = data.users.find((candidate) => candidate.email?.toLowerCase() === userEmail.toLowerCase());
    if (user) {
      const { count, error: profileError } = await client.from("profile").select("user_id", { count: "exact", head: true }).eq("user_id", user.id);
      if (profileError) throw profileError;
      return count ?? 0;
    }
    if (data.users.length < 200) return 0;
  }
}
