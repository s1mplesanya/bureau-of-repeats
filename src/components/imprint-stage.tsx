"use client";

import { useEffect, useRef, useState } from "react";
import { categories, type Counts } from "@/lib/imprint";
import { dictionaries, numberText, type Locale } from "@/messages/dictionaries";

const dayMs = 86_400_000;

export function ImprintStage({ day, counts, register, locale }: {
  day: string;
  counts: Counts | null;
  register: string;
  locale: Locale;
}) {
  const d = dictionaries[locale];
  const total = counts ? counts.habit + counts.expense + counts.todo : 0;
  const firstYear = Number(day.slice(0, 4));
  const start = Date.UTC(firstYear, 0, 1);
  const [offset, setOffset] = useState(0);
  const [finished, setFinished] = useState(false);
  const [playing, setPlaying] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => { if (timer.current !== null) clearInterval(timer.current); }, []);

  function play() {
    if (timer.current !== null) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setOffset(total);
      setFinished(true);
      return;
    }
    setFinished(false);
    setPlaying(true);
    setOffset(0);
    let frame = 0;
    timer.current = setInterval(() => {
      frame++;
      setOffset(Math.floor(total * Math.min(frame, 11) / 11));
      if (frame === 12) {
        if (timer.current !== null) clearInterval(timer.current);
        timer.current = null;
        setPlaying(false);
        setFinished(true);
      }
    }, 250);
  }

  function formatDate(offset: number) {
    const date = new Date(start + offset * dayMs);
    return new Intl.DateTimeFormat(locale, {
      month: "long", day: "numeric", timeZone: "UTC",
      ...(date.getUTCFullYear() !== firstYear && { year: "numeric" }),
    }).format(date);
  }

  const month = new Date(start + offset * dayMs).getUTCMonth();
  const season = ["winter", "spring", "summer", "autumn"][Math.floor(((month + 1) % 12) / 3)];

  return <section className="imprint-stage calendar-stage" aria-label={d.calendar}>
    {total > 0 ? <>
      <div className="leave-scene" data-season={season} data-playing={playing}>
        <div className="leave-window" aria-hidden="true"><i/><b/></div>
        <div className="leave-desk" aria-hidden="true"/>
        <div className="leave-book">
          <div className="leave-leaf" key={offset} aria-hidden="true"/>
          <div className="leave-date" aria-hidden="true">{formatDate(offset)}</div>
          {finished && <strong className="leave-stamp" aria-hidden="true">{d.leaveStamp}</strong>}
        </div>
      </div>
      <div className="leave-controls">
        <div role="status">
          {finished ? <><strong>{d.calendarEnd(formatDate(total))} {d.leaveStamp}.</strong><p>{d.leavePunchline}</p></>
            : <p>{d.leavePrompt}</p>}
        </div>
        <button type="button" className="imprint-toggle" aria-disabled={playing} onClick={play}>
          {finished ? d.leaveReplay : playing ? d.leavePlaying : d.leavePlay}
        </button>
      </div>
      <noscript>
        <style>{".leave-scene,.leave-controls{display:none}"}</style>
        <div className="calendar-paper"><p>{d.calendarRule}</p><h2>{d.calendarEnd(formatDate(total))}</h2>
          <strong>{d.leaveStamp}</strong><p>{d.leavePunchline}</p></div>
      </noscript>
    </> : <div className="calendar-paper"><h2>{counts ? d.calendarEmpty : d.unknownPeriod}</h2></div>}
    <div className="imprint-legend">
      {categories.map(category => {
        const label = <><span className="entry-category"><i className={category}/>{d.categories[category]}</span>
          <strong>{counts ? numberText(locale,counts[category]) : "—"}</strong></>;
        return counts
          ? <a key={category} href={register+`&category=${category}`} data-umami-event="imprint_category"
              data-umami-event-category={category} data-umami-event-language={locale}>{label}</a>
          : <div key={category}>{label}</div>;
      })}
    </div>
  </section>;
}
