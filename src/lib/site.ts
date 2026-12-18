import type { Metadata } from "next";
import { dictionaries, type Locale } from "@/messages/dictionaries";
import { localized, sections, type Section } from "./routes";

export { localized, sections, type Section };
export function siteUrl() {
  return process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
}
export function pageMeta(locale: Locale, section: Section): Metadata {
  const d = dictionaries[locale];
  const labels = { "": d.name, "/projects": d.projects, "/stats": d.stats, "/methodology": d.methodology };
  const title = section ? `${labels[section]} · ${d.name}` : d.name;
  const url = localized(locale, section);
  const images = [{ url: `/api/card/${locale}`, width: 1200, height: 630, alt: d.name }];
  return {
    metadataBase: new URL(siteUrl()), title, description: d.description,
    icons: "/bureau.svg",
    alternates: { canonical: url, languages: { en: localized("en", section), ru: localized("ru", section), "x-default": localized("en", section) } },
    openGraph: { title, description: d.description, url, siteName: d.name, locale: locale === "ru" ? "ru_RU" : "en_US", images },
    twitter: { card: "summary_large_image", title, description: d.description, images },
  };
}
