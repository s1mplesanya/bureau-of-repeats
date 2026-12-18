import type { Locale } from "../messages/dictionaries";

export const sections = ["", "/projects", "/stats", "/methodology"] as const;
export type Section = (typeof sections)[number];

export function localized(locale: Locale, path: Section) {
  return (locale === "ru" ? "/ru" + path : path) || "/";
}
