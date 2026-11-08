import { libraryCopy } from "@/content/library";
import { ButtonLink } from "@/features/admin/components/button-link";

export default function LessonNotFound() {
  return <div className="flex max-w-3xl flex-col items-start gap-6">
    <h1 className="font-display text-4xl leading-[1.12] font-extrabold tracking-tight text-ink sm:text-5xl">{libraryCopy.notFoundTitle}</h1>
    <p className="text-lg leading-relaxed text-ink-soft">{libraryCopy.notFoundBody}</p>
    <ButtonLink tone="blue" href="/library">{libraryCopy.backToLibrary}</ButtonLink>
  </div>;
}
