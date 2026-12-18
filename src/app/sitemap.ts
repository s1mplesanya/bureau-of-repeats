import type { MetadataRoute } from "next";
import { localized, sections, siteUrl } from "@/lib/site";
export default function sitemap(): MetadataRoute.Sitemap {
  return sections.flatMap(section => (["en","ru"] as const).map(locale => ({
    url: new URL(localized(locale,section),siteUrl()).href,
    alternates: { languages: { en: new URL(localized("en",section),siteUrl()).href, ru: new URL(localized("ru",section),siteUrl()).href } },
  })));
}
