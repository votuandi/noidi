import { Suspense } from "react";
import { ButtonLink } from "@/components/button-link";
import { vocabNotebookCopy as copy } from "@/content/vocab";
import { StateNotice } from "@/features/admin/components/state-notice";
import { VocabNotebook } from "@/features/vocab/components/vocab-notebook";
import { getVocabNotebook } from "@/features/vocab/notebook-data";
import { requireUser } from "@/lib/auth/session";

export const metadata = { title: copy.title };
type Props = { searchParams: Promise<{ mode?: string | string[] }> };

function VocabSkeleton() {
  return <div aria-hidden className="h-64 animate-pulse rounded-3xl bg-mist motion-reduce:animate-none" />;
}

async function Content({ searchParams }: Props) {
  const user = await requireUser("/vocab");
  const now = new Date();
  const [result, params] = await Promise.all([getVocabNotebook(user, now), searchParams]);
  const mode = params.mode === "review" ? "review" : "list";
  if (result.kind === "error") return (
    <StateNotice tone="error" action={<ButtonLink href={mode === "review" ? "/vocab?mode=review" : "/vocab"}>{copy.retry}</ButtonLink>}>
      {copy.loadError}
    </StateNotice>
  );
  return <VocabNotebook key={mode} data={result.data} initialMode={mode} initialTime={now.getTime()} />;
}

export default function VocabPage(props: Props) {
  return <Suspense fallback={<VocabSkeleton />}><Content {...props} /></Suspense>;
}
