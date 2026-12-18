import type { CSSProperties } from "react";
import Link from "next/link";
import { bulletin, categories, filters, first, repoLink, type Bulletin, type Entry, type Query, weekSummary } from "@/lib/data";
import { formatPct, holdoutBenchmark } from "@/lib/eval-report";
import { localized, sections, type Section } from "@/lib/site";
import { dictionaries, numberText, type Locale } from "@/messages/dictionaries";

import { PaperReport, ShareActions } from "./effects";
import { MethodologyView } from "./methodology-view";
import { AnimatedMetric, AnimatedNumber, HeroLiveCounter } from "./motion";
import { OrbitalStage, ScrollReveal } from "./orbital-stage";
import { HeroOrbitBar, HomeOrbitFeed, ReactorViewportBar, RegisterControls } from "./register-controls";
import { BrandMark, Footer } from "./shell";

function hoursSince(timestamp: string) { return (Date.now() - Date.parse(timestamp)) / 3600000; }

function dateText(locale: Locale, date: string) {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(date));
}
function timeText(date: string) { return new Date(date).toISOString().slice(11, 16) + " UTC"; }

function qs(query: Query) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    for (const item of Array.isArray(value) ? value : [value]) if (item) params.append(key, item);
  }
  const text = params.toString();
  return text ? "?" + text : "";
}

function Header({ locale, section, query }: { locale: Locale; section: Section; query: Query }) {
  const d = dictionaries[locale];
  const routes = [d.home, d.projects, d.stats, d.methodology];
  const alternate = locale === "ru" ? "en" : "ru";
  return (
    <header className="site-header">
      <div className="wrap header-inner">
        <Link className="brand" href={localized(locale, "")}>
          <BrandMark />
          <span>{d.name}</span>
        </Link>
        <nav aria-label={d.mainNav}>
          {sections.map((path, i) => (
            <Link key={path || "home"} aria-current={section === path ? "page" : undefined} href={localized(locale, path)}>
              {routes[i]}
            </Link>
          ))}
        </nav>
        <Link
          className="language"
          lang={alternate}
          hrefLang={alternate}
          aria-label={alternate === "en" ? "Read in English" : "Читать на русском"}
          href={localized(alternate, section) + qs(query)}
        >
          {alternate.toUpperCase()}
        </Link>
      </div>
    </header>
  );
}

function Entries({ rows, locale, demo }: { rows: Entry[]; locale: Locale; demo?: boolean }) {
  const d = dictionaries[locale];
  return (
    <div className="register">
      <div className="register-head" aria-hidden="true">
        <span>{d.time}</span>
        <span>{d.repository}</span>
        <span>{d.category}</span>
      </div>
      <ul className="entries register-list">
        {rows.map((row, idx) => {
          const [owner, ...name] = row.full_name.split("/");
          const title = name.length ? <><span>{owner} / </span>{name.join("/")}</> : row.full_name;
          const summary = (locale === "ru" ? row.summary_ru : row.summary_en) || row.description;
          return (
            <li
              key={row.github_id}
              className="item-arrive"
              style={{ "--stagger": Math.min(idx, 10) } as CSSProperties}
            >
              <time dateTime={row.created_at}>
                {dateText(locale, row.created_at)} <span>{timeText(row.created_at)}</span>
              </time>
              <div className="register-name">
                <h3>
                  {demo ? title : (
                    <a
                      href={repoLink(row.full_name)}
                      target="_blank"
                      rel="noreferrer"
                      data-umami-event="github_source"
                      data-umami-event-language={locale}
                    >
                      {title} <span aria-hidden="true">↗</span>
                    </a>
                  )}
                </h3>
                {summary && <p>{summary}</p>}
                {row.ai_coach && <small className="coach-tag">{d.aiCoach}</small>}
              </div>
              <span className={`entry-category cat-pill-${row.category}`}>
                <i className={row.category} />
                {d.categories[row.category]}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Home({ locale, data }: { locale: Locale; data: Bulletin }) {
  const d = dictionaries[locale];
  const [today] = data.days;
  const total = today.updated_at ? today.total : null;

  const start = new Date(today.day);
  const freeDay = new Date(start);
  if (total !== null) freeDay.setUTCDate(freeDay.getUTCDate() + total);
  const freeDate = new Intl.DateTimeFormat(locale, {
    day: "numeric", month: "long", timeZone: "UTC",
    ...(freeDay.getUTCFullYear() !== start.getUTCFullYear() && { year: "numeric" }),
  }).format(freeDay);

  const registerHref = localized(locale, "/projects");
  const latestUpdate = data.pipeline?.last_success_at ?? today.updated_at;
  const isFresh = Boolean(latestUpdate && !data.demo && !data.unavailable && hoursSince(latestUpdate) < 3);
  const delayed = Boolean(latestUpdate && !data.demo && !data.unavailable && hoursSince(latestUpdate) >= 3);
  const week = weekSummary(data.days, today.day);
  const bench = holdoutBenchmark;

  const todayCounts = {
    habit: today.updated_at ? today.habit : null,
    expense: today.updated_at ? today.expense : null,
    todo: today.updated_at ? today.todo : null,
  };
  const coveredDays = data.days.filter((day) => day.updated_at);
  const weekCatCounts = {
    habit: coveredDays.reduce((s, day) => s + day.habit, 0),
    expense: coveredDays.reduce((s, day) => s + day.expense, 0),
    todo: coveredDays.reduce((s, day) => s + day.todo, 0),
  };
  const maxWeekDay = Math.max(1, ...coveredDays.map((day) => day.total));
  const shortDate = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });

  const ctaLabel = week.coverage > 0
    ? d.heroExploreWeek(numberText(locale, week.total))
    : total !== null && total > 0
      ? `${d.seeAll} ${numberText(locale, total)}`
      : d.projects;

  return (
    <div className="wrap home-shell">
      {/* CHAPTER 01 · CINEMA HUD VIEWFINDER HERO (FRAMELESS OPEN 3D SHOW) */}
      <section id="chapter-hero" className="cinema-hero">
        <span className="hud-corner hud-tl" aria-hidden="true" />
        <span className="hud-corner hud-tr" aria-hidden="true" />
        <span className="hud-corner hud-bl" aria-hidden="true" />
        <span className="hud-corner hud-br" aria-hidden="true" />

        <div className="cinema-top">
          <span className="cinema-status">
            <i className={`cinema-dot ${isFresh ? "is-live" : delayed ? "is-delayed" : ""}`} aria-hidden="true" />
            <span>{isFresh ? d.homeLive : d.homeIdle}</span>
            <span className="cinema-sep">·</span>
            <span>{dateText(locale, today.day)} UTC</span>
          </span>
          <Link className="cinema-tech-link" href={localized(locale, "/methodology")}>
            {d.heroTelemetryRight}
          </Link>
        </div>

        {/* Dedicated unobstructed 3D sky zone on mobile so rings never collide with text */}
        <div className="cinema-mobile-sky" aria-hidden="true" />

        <div className="cinema-editorial">
          <p className="overline cinema-kicker">{d.heroKicker}</p>
          <HeroLiveCounter locale={locale} total={total} counts={todayCounts} />

          <p className="cinema-explainer">{d.heroExplainer}</p>

          <p className="daily-line">
            {total === null
              ? d.slogan
              : total === 0
                ? d.quietDay
                : total <= 3
                  ? d.shortDay
                  : <>{d.tryUntil} <span className="daily-date">{freeDate.replace(/\.$/, "")}</span>.</>}
          </p>

          {data.demo && <p className="demo">{d.demo}</p>}
          {total === null ? (
            <p className="daily-note">{data.unavailable ? d.unavailable : d.unknownPeriod}</p>
          ) : delayed ? (
            <p className="daily-note">{d.delayed} · {timeText(latestUpdate!)}</p>
          ) : null}
        </div>

        <div className="cinema-bottom">
          <HeroOrbitBar locale={locale} todayTotal={total} counts={todayCounts} />

          <div className="cinema-cta-group">
            <a className="cinema-scroll-link" href="#chapter-reactor">
              {d.heroScrollGate}
            </a>
            <Link
              className="button primary"
              href={registerHref}
              data-umami-event="open_register"
              data-umami-event-language={locale}
            >
              {ctaLabel}
              <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </div>
      </section>

      {/* CHAPTER 02 · CAMERA FLY-THROUGH INTO THE 2-STAGE AI REACTOR */}
      <section id="chapter-reactor" className="section reactor-section" aria-labelledby="reactor-heading">
        <ScrollReveal className="reactor-header">
          <p className="overline reactor-kicker">{d.reactorOverline}</p>
          <h2 id="reactor-heading">{d.reactorTitle}</h2>
          <p className="reactor-lead">{d.reactorLead}</p>
        </ScrollReveal>

        <ScrollReveal>
          <ReactorViewportBar locale={locale} />
        </ScrollReveal>

        <div className="reactor-grid">
          {d.reactorCards.map((card, idx) => (
            <ScrollReveal key={card.step} delayMs={idx * 90}>
              <article className={`reactor-col reactor-col-${idx}`}>
                <div className="reactor-card-top">
                  <span className="overline">{card.step}</span>
                  <span className="reactor-index">0{idx + 1}</span>
                </div>
                <div className="reactor-metric">
                  <strong><AnimatedMetric metric={card.metric} locale={locale} /></strong>
                  <span>{card.metricLabel}</span>
                </div>
                <h3>{card.title}</h3>
                <p>{card.body}</p>
              </article>
            </ScrollReveal>
          ))}
        </div>

        <ScrollReveal className="reactor-footer">
          <div className="reactor-telemetry-pill">
            <span>{bench.prompt_version} · {bench.prefilter_version}</span>
            <i>·</i>
            <span>{d.homeTeaserCost}: <strong>${bench.production.cost_per_1000.toFixed(2)}</strong></span>
            <i>·</i>
            <span>{d.homeTeaserPrecision}: <strong>{formatPct(bench.productionAt80?.auto_verified_precision ?? bench.production.precision)}</strong></span>
          </div>
          <Link className="ai-teaser-link" href={localized(locale, "/methodology")}>
            {d.homeTeaserLink}
          </Link>
        </ScrollReveal>
      </section>

      {/* CHAPTER 03 · LIVE VERIFIED SPECIMENS & INTERACTIVE ORBIT FILTER */}
      {data.rows.length > 0 && (
        <section id="chapter-specimens" className="section">
          <ScrollReveal>
            <div className="section-title">
              <h2>{d.homeFeedTitle}</h2>
            </div>
            <HomeOrbitFeed
              locale={locale}
              rows={data.rows}
              demo={data.demo}
              allHref={localized(locale, "/projects")}
            />
          </ScrollReveal>
        </section>
      )}

      {/* CHAPTER 04 · ZENITH WEEKLY DISPATCH & ARCHIVE STAMP */}
      <section id="chapter-dispatch" className="section">
        <ScrollReveal>
          <PaperReport
            locale={locale}
            topLeft={`04 · ${dateText(locale, week.from)} – ${dateText(locale, week.to)} UTC`}
            topRight={d.coverage(week.coverage)}
          >
            <div className="dispatch-grid">
              <div className="dispatch-main">
                <h2>{d.report}</h2>
                <strong className="report-total">
                  <AnimatedNumber value={week.coverage ? week.total : null} locale={locale} />
                </strong>
                <p className="report-slogan">{d.slogan}</p>
                {data.demo && <p className="demo">{d.demo}</p>}
                <ShareActions locale={locale} day={today.day} available={week.coverage > 0} period="week" />
              </div>

              <div className="dispatch-telemetry">
                <div className="dispatch-spark-head">
                  <span className="overline">{d.homeTrendTitle}</span>
                  <Link className="obs-panel-link" href={localized(locale, "/stats")}>{d.stats} →</Link>
                </div>

                <div className="dispatch-spark-bars">
                  {[...data.days].reverse().map((day) => (
                    <div className="dispatch-day" key={day.day}>
                      <div className="dispatch-bar">
                        {day.updated_at && day.total > 0 ? (
                          categories.filter((cat) => day[cat] > 0).map((cat) => (
                            <Link
                              key={cat}
                              className={cat}
                              style={{ height: `${Math.max(6, (100 * day[cat]) / maxWeekDay)}%` }}
                              href={localized(locale, "/projects") + qs({ date: day.day, category: cat })}
                              title={`${dateText(locale, day.day)} · ${d.categories[cat]} · ${day[cat]}`}
                              aria-label={`${dateText(locale, day.day)} · ${d.categories[cat]} · ${day[cat]}`}
                            />
                          ))
                        ) : (
                          <span className="chart-zero">{day.updated_at ? "0" : "—"}</span>
                        )}
                      </div>
                      <span>{shortDate.format(new Date(day.day))}</span>
                    </div>
                  ))}
                </div>

                <div className="dispatch-cat-strip">
                  {categories.map((cat) => (
                    <Link
                      key={cat}
                      className="dispatch-cat-item"
                      href={localized(locale, "/projects") + qs({ category: cat })}
                    >
                      <span><i className={`orbit-dot ${cat}`} aria-hidden="true" />{d.categories[cat]}</span>
                      <strong>
                        <AnimatedNumber value={week.coverage ? weekCatCounts[cat] : null} locale={locale} />
                      </strong>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </PaperReport>
        </ScrollReveal>
      </section>
    </div>
  );
}

function Projects({ locale, query, data }: { locale: Locale; query: Query; data: Bulletin }) {
  const d = dictionaries[locale], f = filters(query), path = localized(locale, "/projects");
  const pageHref = (page: number) => path + qs({ date: f.target ?? "", category: f.category ?? "", q: f.search ?? "", page: String(page) });
  return (
    <div className="wrap inner">
      <header className="page-hero">
        <p className="overline">{d.name} · {d.timezone}</p>
        <h1>{d.projects}</h1>
        <p className="muted page-lead">{d.description}</p>
        {data.demo && <p className="demo">{d.demo}</p>}
      </header>

      <RegisterControls
        locale={locale}
        days={data.days}
        selectedCategory={f.category ?? undefined}
        selectedDate={f.target ?? undefined}
        searchQuery={first(query.q) || undefined}
      />

      {data.unavailable || !data.days.some((day) => day.updated_at && (!f.target || f.target === day.day))
        ? <p className="muted">{data.unavailable ? d.unavailable : d.unknownPeriod}</p>
        : <p className="overline results-bar">{d.results}: <AnimatedNumber value={data.matches} locale={locale} animateOnMount={false} /></p>}

      {data.rows.length > 0
        ? <Entries locale={locale} rows={data.rows} demo={data.demo} />
        : !data.unavailable && data.days.some((day) => day.updated_at && (!f.target || day.day === f.target)) && <p className="muted">{d.none}</p>}

      <div className="pagination">
        {f.page > 0 && <Link className="button" href={pageHref(f.page - 1)}>← {d.previous}</Link>}
        {(f.page + 1) * 25 < data.matches && <Link className="button" href={pageHref(f.page + 1)}>{d.next} →</Link>}
      </div>
    </div>
  );
}

function DailyChart({ locale, days }: { locale: Locale; days: Bulletin["days"] }) {
  const d = dictionaries[locale];
  const max = Math.max(1, ...days.filter((day) => day.updated_at).map((day) => day.total));
  const shortDate = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <div className="daily-chart" role="group" aria-label={d.daily}>
      <div className="chart-key">
        {categories.map((cat) => (
          <span className="entry-category" key={cat}><i className={cat} />{d.categories[cat]}</span>
        ))}
      </div>
      <div className="chart-days">
        {[...days].reverse().map((day) => {
          const date = dateText(locale, day.day);
          return (
            <div className="chart-day" key={day.day}>
              <div className="chart-bar">
                {day.updated_at && day.total > 0 ? categories.filter((cat) => day[cat] > 0).map((cat) => {
                  const label = `${date} · ${d.categories[cat]} · ${numberText(locale, day[cat])}`;
                  return (
                    <Link
                      className={cat}
                      key={cat}
                      style={{ height: `${100 * day[cat] / max}%` }}
                      href={localized(locale, "/projects") + qs({ date: day.day, category: cat })}
                      title={label}
                      aria-label={label}
                    />
                  );
                }) : (
                  <span className={day.updated_at ? "chart-zero" : "chart-missing"}>
                    {day.updated_at ? "0" : "—"}
                  </span>
                )}
              </div>
              <span>{shortDate.format(new Date(day.day))}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Stats({ locale, data }: { locale: Locale; data: Bulletin }) {
  const d = dictionaries[locale];
  return (
    <div className="wrap inner">
      <p className="overline">{d.name} · {d.timezone}</p>
      <h1>{d.stats}</h1>
      <p className="muted page-lead">{d.partialWeek}</p>
      {data.demo && <p className="demo">{d.demo}</p>}
      {data.unavailable && <p className="muted">{d.unavailable}</p>}
      <DailyChart locale={locale} days={data.days} />
      <div className="table-scroll" tabIndex={0} role="region" aria-label={d.daily}>
        <table>
          <caption>{d.daily}</caption>
          <thead>
            <tr>
              <th scope="col">{d.date}</th>
              {categories.map((cat) => <th scope="col" key={cat}>{d.categories[cat]}</th>)}
              <th scope="col">{d.total}</th>
            </tr>
          </thead>
          <tbody>
            {data.days.map((day) => (
              <tr key={day.day}>
                <th scope="row">
                  <Link href={localized(locale, "/projects") + qs({ date: day.day })}>{dateText(locale, day.day)}</Link>
                </th>
                {[...categories, "total" as const].map((key) => (
                  <td key={key} className="method-mono">{day.updated_at ? numberText(locale, day[key]) : "—"}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export async function PublicPage({ locale, section, searchParams }: { locale: Locale; section: Section; searchParams: Promise<Query> }) {
  const query = await searchParams;
  const d = dictionaries[locale];
  const data = await bulletin(section === "/projects" ? query : {});
  const activeCat = section === "/projects" ? filters(query).category : null;

  return (
    <>
      <noscript>
        <style>{".scroll-reveal{opacity:1!important;transform:none!important}"}</style>
      </noscript>
      <a className="skip" href="#main">{d.skipToContent}</a>
      <OrbitalStage
        rows={data.rows}
        locale={locale}
        initialCategory={activeCat}
        showHud={section === ""}
        chapters={d.hudChapters}
        lockedLabel={d.hudLocked}
        categoriesMap={d.categories}
      />
      <Header locale={locale} section={section} query={query} />
      <main id="main" className="spatial-main" aria-label={d.name}>
        {section === "/methodology" ? <MethodologyView locale={locale} data={data} />
          : section === "/projects" ? <Projects locale={locale} query={query} data={data} />
          : section === "/stats" ? <Stats locale={locale} data={data} />
          : <Home locale={locale} data={data} />}
      </main>
      <Footer locale={locale} home={section === ""} />
    </>
  );
}
