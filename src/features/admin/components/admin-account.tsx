import Link from "next/link";
import { BookOpen, LogOut } from "lucide-react";
import { adminCopy } from "@/content/admin";
import { getCurrentUser } from "@/lib/auth/session";
import { signOut } from "@/lib/auth/actions";

const itemClass = "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-base text-ink hover:bg-mist";

export async function AdminAccount() {
  const user = await getCurrentUser();
  if (!user?.isAdmin) return null;
  return (
    <>
      <p className="truncate px-3 py-2 text-sm text-ink-soft">{user.email}</p>
      <Link href="/library" className={itemClass}><BookOpen aria-hidden className="size-5 text-ink-soft" />{adminCopy.learnerSite}</Link>
      <form action={signOut}>
        <button type="submit" className={itemClass}><LogOut aria-hidden className="size-5 text-ink-soft" />{adminCopy.signOut}</button>
      </form>
    </>
  );
}
