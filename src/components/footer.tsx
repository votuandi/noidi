import { Logo } from "@/components/logo";
import { navLinks, site } from "@/content/landing";
import { privacyCopy } from "@/content/privacy";

export function Footer() {
  return (
    <footer className="py-10">
      <div className="shell flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
        <Logo />
        <nav aria-label="Liên kết cuối trang">
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold">
            {navLinks.map((link) => (
              <li key={link.href}>
                <a href={`/${link.href}`} className="hover:text-azure">
                  {link.label}
                </a>
              </li>
            ))}
            <li>
              <a href="/privacy" className="hover:text-azure">
                {privacyCopy.linkLabel}
              </a>
            </li>
          </ul>
        </nav>
        <p className="text-sm text-ink-soft">© 2026 {site.name}</p>
      </div>
    </footer>
  );
}
