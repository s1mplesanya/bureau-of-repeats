import { JetBrains_Mono, Onest, Spectral, Unbounded } from "next/font/google";
import Link from "next/link";
import Script from "next/script";
import type { ReactNode } from "react";
import { localized } from "@/lib/site";
import { dictionaries, type Locale } from "@/messages/dictionaries";

const onest = Onest({
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

const spectral = Spectral({
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-serif",
  display: "swap",
});

const unbounded = Unbounded({
  subsets: ["latin", "cyrillic"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-display",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-mono",
  display: "swap",
});

export function BrandMark() {
  return (
    <svg className="brand-icon" viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="8.8" stroke="currentColor" strokeOpacity="0.3" strokeWidth="1.5" />
      <ellipse cx="12" cy="12" rx="9.2" ry="4.3" transform="rotate(-32 12 12)" stroke="var(--signal)" strokeWidth="1.75" />
      <circle cx="12" cy="12" r="1.65" fill="currentColor" />
      <circle cx="19" cy="7.6" r="1.95" fill="var(--signal)" />
    </svg>
  );
}

export function Html({ locale, children, publicSite = true }: { locale: Locale; children: ReactNode; publicSite?: boolean }) {
  const id = process.env.UMAMI_WEBSITE_ID;
  const fontClasses = `${onest.variable} ${unbounded.variable} ${spectral.variable} ${jetbrainsMono.variable}`;
  return (
    <html lang={locale} className={fontClasses}>
      <body>
        {children}
        {publicSite && process.env.VERCEL_ENV === "production" && id && (
          <Script src="https://cloud.umami.is/script.js" data-website-id={id} strategy="afterInteractive" />
        )}
      </body>
    </html>
  );
}

export function Footer({ locale }: { locale: Locale; home?: boolean }) {
  const d = dictionaries[locale];
  const alternate = locale === "ru" ? "en" : "ru";
  return (
    <footer className="footer">
      <div className="wrap footer-inner">
        <div className="footer-brand">
          <strong>{d.name}</strong>
          <span>{d.slogan}</span>
        </div>
        <div className="footer-links">
          <Link href={localized(locale, "/projects")}>{d.projects}</Link>
          <Link href={localized(locale, "/stats")}>{d.stats}</Link>
          <Link href={localized(locale, "/methodology")}>{d.methodology}</Link>
          <Link lang={alternate} hrefLang={alternate} href={localized(alternate, "")}>
            {alternate === "en" ? "English" : "Русский"}
          </Link>
        </div>
      </div>
    </footer>
  );
}
