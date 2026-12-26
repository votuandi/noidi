import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/button-link";
import { Footer } from "@/components/footer";
import { Logo } from "@/components/logo";
import { privacyCopy } from "@/content/privacy";

const copy = privacyCopy.page;
export const metadata: Metadata = { title: copy.metaTitle, description: copy.metaDescription };

const linkClass = "inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-azure hover:text-azure-deep";

export default function PrivacyPage() {
  return (
    <>
      <header className="shell flex items-center justify-between gap-4 py-5">
        <Logo href="/" label={copy.logoLabel} />
        <Link href="/login" className={linkClass}>{copy.login}</Link>
      </header>
      <main className="shell flex-1 pb-10 sm:pb-16">
        <div className="flex max-w-3xl flex-col gap-6">
          <div>
            <Link href="/" className={linkClass}>
              <ArrowLeft className="size-4" aria-hidden />
              {copy.back}
            </Link>
          </div>
          <div className="flex flex-col gap-3">
            <h1 className="font-display text-4xl leading-[1.12] font-extrabold tracking-tight text-ink sm:text-5xl">{copy.title}</h1>
            <p className="text-sm text-ink-soft">{copy.updated}</p>
            <p className="text-base leading-relaxed text-ink">{copy.intro}</p>
          </div>
          <div className="flex flex-col gap-6 rounded-3xl bg-mist p-6 sm:p-8">
            {copy.sections.map((section) => (
              <section key={section.title} className="flex flex-col gap-3">
                <h2 className="font-display text-2xl font-bold text-ink">{section.title}</h2>
                {section.paragraphs.map((text) => (
                  <p key={text} className="text-base leading-relaxed text-ink">{text}</p>
                ))}
                {section.items.length > 0 ? (
                  <ul className="flex list-disc flex-col gap-2 pl-5 text-base leading-relaxed text-ink">
                    {section.items.map((text) => <li key={text}>{text}</li>)}
                  </ul>
                ) : null}
              </section>
            ))}
          </div>
          <div>
            <ButtonLink href="/settings" tone="blue" className="w-full sm:w-auto">
              {copy.manage}
              <ArrowRight className="size-4" aria-hidden />
            </ButtonLink>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
