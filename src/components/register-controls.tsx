"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Bulletin, Category, Entry } from "@/lib/data";
import { localized } from "@/lib/routes";
import { dictionaries, numberText, type Locale } from "@/messages/dictionaries";
import { AnimatedNumber } from "./motion";
import { emitOrbitFocus } from "./orbital-stage";

function safeGithubUrl(fullName: string) {
  return "https://github.com/" + fullName.split("/").map(encodeURIComponent).join("/");
}

const CATEGORIES: Category[] = ["habit", "expense", "todo"];

function buildQuery(params: Record<string, string | undefined>) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v) sp.set(k, v);
  }
  const str = sp.toString();
  return str ? `?${str}` : "";
}

function formatDay(locale: Locale, day: string) {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(day));
}

function formatDayLong(locale: Locale, day: string) {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(day));
}

export function CategoryEmblem({ kind }: { kind: Category | "all" }) {
  if (kind === "all") {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <circle cx="12" cy="12" r="9" opacity="0.45" />
        <circle cx="12" cy="12" r="5.5" opacity="0.75" />
        <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (kind === "habit") {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3a9 9 0 1 1-6.36 2.64" />
        <path d="M12 7v5l3.2 2" />
      </svg>
    );
  }
  if (kind === "expense") {
    return (
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3 3.5 7.5 12 12l8.5-4.5L12 3Z" />
        <path d="M3.5 12 12 16.5 20.5 12" />
        <path d="M3.5 16.5 12 21l8.5-4.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3.5" y="4" width="17" height="16" rx="3" opacity="0.45" />
      <path d="m8 12.2 2.6 2.6L16.2 9" />
    </svg>
  );
}

export function RegisterControls({
  locale,
  days,
  selectedCategory,
  selectedDate,
  searchQuery,
}: {
  locale: Locale;
  days: Bulletin["days"];
  selectedCategory?: Category;
  selectedDate?: string;
  searchQuery?: string;
}) {
  const d = dictionaries[locale];
  const basePath = localized(locale, "/projects");
  const [dateOpen, setDateOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    emitOrbitFocus(selectedCategory ?? null);
  }, [selectedCategory]);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setDateOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setDateOpen(false);
      if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  // Compute counts either for the selected UTC date or across all 7 days
  const scopedDays = selectedDate
    ? days.filter((day) => day.day === selectedDate && day.updated_at)
    : days.filter((day) => day.updated_at);

  const hasData = scopedDays.length > 0;
  const counts = {
    habit: scopedDays.reduce((acc, day) => acc + day.habit, 0),
    expense: scopedDays.reduce((acc, day) => acc + day.expense, 0),
    todo: scopedDays.reduce((acc, day) => acc + day.todo, 0),
  };
  const grandTotal = counts.habit + counts.expense + counts.todo;
  const weekTotal = days.filter((day) => day.updated_at).reduce((acc, day) => acc + day.total, 0);

  const cards: Array<{
    key: Category | "all";
    category?: Category;
    title: string;
    hint: string;
    count: number | null;
    share: number;
  }> = [
    {
      key: "all",
      category: undefined,
      title: d.allCategories,
      hint: d.categoryHints.all,
      count: hasData ? grandTotal : null,
      share: 100,
    },
    ...CATEGORIES.map((cat) => ({
      key: cat,
      category: cat,
      title: d.categories[cat],
      hint: d.categoryHints[cat],
      count: hasData ? counts[cat] : null,
      share: grandTotal > 0 ? Math.round((counts[cat] / grandTotal) * 100) : 0,
    })),
  ];

  const activeDayObj = selectedDate ? days.find((day) => day.day === selectedDate) : undefined;

  return (
    <div className="reg-cockpit">
      {/* 1. Sculptural 4-Card Interactive Category Dock */}
      <nav className="cat-dock" aria-label={d.category}>
        {cards.map((card) => {
          const isActive = (selectedCategory ?? "all") === card.key;
          const href =
            basePath +
            buildQuery({
              category: card.category,
              date: selectedDate,
              q: searchQuery,
            });
          return (
            <Link
              key={card.key}
              href={href}
              scroll={false}
              aria-current={isActive ? "page" : undefined}
              className={`cat-dock-card cat-tone-${card.key} ${isActive ? "is-active" : ""}`}
              onMouseEnter={() => emitOrbitFocus(card.category ?? null)}
              onMouseLeave={() => emitOrbitFocus(selectedCategory ?? null)}
            >
              <div className="cat-dock-top">
                <span className={`cat-emblem cat-emblem-${card.key}`}>
                  <CategoryEmblem kind={card.key} />
                </span>
                <span className="cat-share-pill">
                  {card.key === "all"
                    ? selectedDate
                      ? formatDay(locale, selectedDate)
                      : d.window7d
                    : hasData
                      ? `${card.share}%`
                      : "—"}
                </span>
              </div>

              <div className="cat-dock-copy">
                <strong>{card.title}</strong>
                <span>{card.hint}</span>
              </div>

              <div className="cat-dock-foot">
                <span className="cat-dock-num">
                  <AnimatedNumber value={card.count} locale={locale} animateOnMount={false} />
                </span>
                <span className="cat-dock-bar" aria-hidden="true">
                  <i style={{ width: `${card.key === "all" ? (hasData ? 100 : 0) : Math.max(card.count ? 8 : 0, card.share)}%` }} />
                </span>
              </div>
            </Link>
          );
        })}
      </nav>

      {/* 2. Unified Glass Command Bar (Search + Custom UTC Date Picker, zero native <select>) */}
      <div className="cmd-bar">
        <form action={basePath} className="cmd-search-form">
          {selectedCategory && <input type="hidden" name="category" value={selectedCategory} />}
          {selectedDate && <input type="hidden" name="date" value={selectedDate} />}

          <svg className="cmd-search-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.6-3.6" strokeLinecap="round" />
          </svg>

          <input
            ref={searchInputRef}
            name="q"
            type="search"
            maxLength={100}
            defaultValue={searchQuery ?? ""}
            placeholder={d.searchPlaceholder}
            aria-label={d.search}
            className="cmd-search-input"
          />

          {searchQuery ? (
            <Link
              className="cmd-clear-btn"
              scroll={false}
              href={basePath + buildQuery({ category: selectedCategory, date: selectedDate })}
            >
              {d.clearSearch} ×
            </Link>
          ) : (
            <kbd className="cmd-kbd" aria-hidden="true">/</kbd>
          )}

          <button type="submit" className="cmd-submit-btn">
            {d.filter}
          </button>
        </form>

        {/* Custom UTC Date Popover */}
        <div className="cmd-date-wrap" ref={popoverRef}>
          <button
            type="button"
            className={`cmd-date-trigger ${selectedDate ? "has-value" : ""}`}
            aria-haspopup="listbox"
            aria-expanded={dateOpen}
            onClick={() => setDateOpen((v) => !v)}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
              <rect x="3.5" y="4.5" width="17" height="16" rx="2.5" />
              <path d="M8 3v3M16 3v3M3.5 9.5h17" strokeLinecap="round" />
            </svg>
            <span className="cmd-date-label">
              {selectedDate ? `${formatDayLong(locale, selectedDate)} UTC` : d.allDates}
            </span>
            <span className="cmd-date-count">
              {selectedDate
                ? activeDayObj?.updated_at
                  ? numberText(locale, activeDayObj.total)
                  : "—"
                : days.some((x) => x.updated_at)
                  ? numberText(locale, weekTotal)
                  : "—"}
            </span>
            <svg
              className={`cmd-chevron ${dateOpen ? "is-open" : ""}`}
              viewBox="0 0 20 20"
              width="15"
              height="15"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden="true"
            >
              <path d="m5.5 7.5 4.5 4.5 4.5-4.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>

          {dateOpen && (
            <div className="cmd-date-menu" role="listbox" aria-label={d.date}>
              <Link
                role="option"
                aria-selected={!selectedDate}
                scroll={false}
                className={`cmd-date-option ${!selectedDate ? "is-selected" : ""}`}
                href={basePath + buildQuery({ category: selectedCategory, q: searchQuery })}
                onClick={() => setDateOpen(false)}
              >
                <span>{d.allDates}</span>
                <span className="cmd-opt-num">
                  {days.some((x) => x.updated_at) ? numberText(locale, weekTotal) : "—"}
                </span>
              </Link>

              {days.map((day) => {
                const isSelected = selectedDate === day.day;
                const href =
                  basePath +
                  buildQuery({
                    category: selectedCategory,
                    date: day.day,
                    q: searchQuery,
                  });
                return (
                  <Link
                    key={day.day}
                    role="option"
                    aria-selected={isSelected}
                    scroll={false}
                    className={`cmd-date-option ${isSelected ? "is-selected" : ""}`}
                    href={href}
                    onClick={() => setDateOpen(false)}
                  >
                    <span className="cmd-opt-day">
                      <span>{formatDayLong(locale, day.day)}</span>
                      {day.updated_at && day.total > 0 && (
                        <span className="cmd-opt-dots" aria-hidden="true">
                          {day.habit > 0 && <i className="habit" />}
                          {day.expense > 0 && <i className="expense" />}
                          {day.todo > 0 && <i className="todo" />}
                        </span>
                      )}
                    </span>
                    <span className="cmd-opt-num">
                      {day.updated_at ? numberText(locale, day.total) : "—"}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function HeroOrbitBar({
  locale,
  todayTotal,
  counts,
}: {
  locale: Locale;
  todayTotal: number | null;
  counts: Record<Category, number | null>;
}) {
  const d = dictionaries[locale];
  const [active, setActive] = useState<Category | null>(null);

  function select(next: Category | null) {
    setActive(next);
    emitOrbitFocus(next);
  }

  const shortLabels: Record<Category, string> =
    locale === "ru"
      ? { habit: "ПРИВЫЧКИ", expense: "РАСХОДЫ", todo: "СПИСКИ ДЕЛ" }
      : { habit: "HABIT", expense: "EXPENSE", todo: "TO-DO" };

  return (
    <div className="hero-orbits" role="group" aria-label={d.category}>
      <button
        type="button"
        aria-pressed={active === null}
        className={`hero-orbit-chip ${active === null ? "is-active" : ""}`}
        onClick={() => select(null)}
      >
        <span>{d.allOrbits.toUpperCase()}</span>
        <b>{todayTotal === null ? "—" : numberText(locale, todayTotal)}</b>
      </button>
      {CATEGORIES.map((cat) => (
        <button
          key={cat}
          type="button"
          aria-pressed={active === cat}
          className={`hero-orbit-chip hero-orbit-${cat} ${active === cat ? "is-active" : ""}`}
          onClick={() => select(active === cat ? null : cat)}
          onMouseEnter={() => emitOrbitFocus(cat)}
          onMouseLeave={() => emitOrbitFocus(active)}
        >
          <i className={`orbit-dot ${cat}`} aria-hidden="true" />
          <span>{shortLabels[cat]}</span>
          <b>{counts[cat] === null ? "—" : numberText(locale, counts[cat]!)}</b>
        </button>
      ))}
    </div>
  );
}

export function ReactorViewportBar({ locale }: { locale: Locale }) {
  const d = dictionaries[locale];
  const [active, setActive] = useState<Category | null>(null);

  function toggle(next: Category | null) {
    setActive(next);
    emitOrbitFocus(next);
  }

  return (
    <div className="reactor-viewport" role="region" aria-label={d.reactorWindowTag}>
      <span className="rv-corner rv-tl" aria-hidden="true" />
      <span className="rv-corner rv-tr" aria-hidden="true" />
      <span className="rv-corner rv-bl" aria-hidden="true" />
      <span className="rv-corner rv-br" aria-hidden="true" />

      <div className="rv-top">
        <span className="overline rv-tag">
          <i className="rv-live-dot" aria-hidden="true" />
          {d.reactorWindowTag}
        </span>
        <span className="rv-coords">GPT-6-LUNA@LOW · CLS-V1.1.0</span>
      </div>

      <div className="rv-controls">
        <button
          type="button"
          className={`orbit-pill ${active === null ? "is-active" : ""}`}
          onClick={() => toggle(null)}
        >
          <CategoryEmblem kind="all" />
          <span>{d.allOrbits}</span>
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            className={`orbit-pill orbit-pill-${cat} ${active === cat ? "is-active" : ""}`}
            onClick={() => toggle(cat)}
          >
            <i className={`orbit-dot ${cat}`} aria-hidden="true" />
            <span>{d.categories[cat]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function HomeOrbitFeed({
  rows,
  locale,
  demo,
  allHref,
}: {
  rows: Entry[];
  locale: Locale;
  demo?: boolean;
  allHref: string;
}) {
  const d = dictionaries[locale];
  const [orbit, setOrbit] = useState<Category | null>(null);

  function selectOrbit(next: Category | null) {
    setOrbit(next);
    emitOrbitFocus(next);
  }

  const filtered = orbit ? rows.filter((r) => r.category === orbit) : rows;
  const visible = filtered.slice(0, 6);

  return (
    <div className="orbit-feed-shell">
      <div className="orbit-switcher-bar">
        <div className="orbit-pills" role="tablist" aria-label={d.category}>
          <button
            type="button"
            role="tab"
            aria-selected={orbit === null}
            className={`orbit-pill ${orbit === null ? "is-active" : ""}`}
            onClick={() => selectOrbit(null)}
          >
            <CategoryEmblem kind="all" />
            <span>{d.allOrbits}</span>
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={orbit === cat}
              className={`orbit-pill orbit-pill-${cat} ${orbit === cat ? "is-active" : ""}`}
              onClick={() => selectOrbit(cat)}
              onMouseEnter={() => emitOrbitFocus(cat)}
              onMouseLeave={() => emitOrbitFocus(orbit)}
            >
              <i className={`orbit-dot ${cat}`} aria-hidden="true" />
              <span>{d.categories[cat]}</span>
            </button>
          ))}
        </div>

        <Link className="orbit-all-link" href={allHref}>
          {d.homeFeedAll} →
        </Link>
      </div>

      {visible.length === 0 ? (
        <p className="muted orbit-empty">{d.none}</p>
      ) : (
        <div className="specimen-grid">
          {visible.map((row, idx) => {
            const [owner, ...rest] = row.full_name.split("/");
            const repoName = rest.join("/") || owner;
            const summary = (locale === "ru" ? row.summary_ru : row.summary_en) || row.description;
            const dateStr = new Intl.DateTimeFormat(locale, {
              day: "numeric",
              month: "short",
              timeZone: "UTC",
            }).format(new Date(row.created_at));
            const timeStr = new Date(row.created_at).toISOString().slice(11, 16) + " UTC";

            return (
              <article
                key={`${orbit ?? "all"}-${row.github_id}`}
                className={`specimen-card specimen-${row.category} item-arrive`}
                style={{ "--stagger": idx } as CSSProperties}
              >
                <div className="specimen-top">
                  <span className={`entry-category cat-pill-${row.category}`}>
                    <i className={row.category} />
                    {d.categories[row.category]}
                  </span>
                  <time dateTime={row.created_at}>
                    {dateStr} · {timeStr}
                  </time>
                </div>

                <h3 className="specimen-title">
                  {demo ? (
                    <>
                      <span className="specimen-owner">{owner} / </span>
                      {repoName}
                    </>
                  ) : (
                    <a
                      href={safeGithubUrl(row.full_name)}
                      target="_blank"
                      rel="noreferrer"
                      data-umami-event="github_source"
                      data-umami-event-language={locale}
                    >
                      <span className="specimen-owner">{owner} / </span>
                      {repoName} <span className="specimen-arrow" aria-hidden="true">↗</span>
                    </a>
                  )}
                </h3>

                {summary && <p className="specimen-summary">{summary}</p>}

                {row.ai_coach && <small className="coach-tag">{d.aiCoach}</small>}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
