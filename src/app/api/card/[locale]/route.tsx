import { ImageResponse } from "next/og";
import { bulletin, isDay, shiftDay, utcDay, weekSummary } from "@/lib/data";
import { localized, siteUrl } from "@/lib/site";
import { dictionaries, numberText } from "@/messages/dictionaries";

export async function GET(request: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (locale !== "ru" && locale !== "en") return new Response(null, { status: 404 });
  const query = new URL(request.url).searchParams;
  const today = utcDay();
  const date = query.get("date") ?? today;
  const period = query.get("period") ?? "day";
  if (!isDay(date) || !["day", "week"].includes(period)) return new Response(null, { status: 400 });
  if (date < shiftDay(today, -6) || date > today) return new Response(null, { status: 404 });

  const weekly = period === "week";
  const data = await bulletin({ date }, weekly ? date : today);
  const day = data.days.find((item) => item.day === date);
  if (!day) return new Response(null, { status: 404 });

  const d = dictionaries[locale];
  const week = weekSummary(data.days, date);
  const count = weekly ? (week.coverage ? week.total : null) : (day.updated_at ? day.total : null);
  const covered = data.days.filter((x) => x.updated_at);
  const habitCount = weekly ? covered.reduce((s, x) => s + x.habit, 0) : day.habit;
  const expenseCount = weekly ? covered.reduce((s, x) => s + x.expense, 0) : day.expense;
  const todoCount = weekly ? covered.reduce((s, x) => s + x.todo, 0) : day.todo;

  const host = new URL(localized(locale, ""), siteUrl());
  const dateLabel = weekly ? `${week.from} – ${week.to} UTC` : `${date} UTC`;
  const site = `${host.host}${host.pathname === "/" ? "" : host.pathname}`;

  const orbitSvg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="540" viewBox="0 0 540 540" fill="none">
      <circle cx="270" cy="270" r="230" stroke="#E9B949" stroke-opacity="0.28" stroke-width="1.5"/>
      <ellipse cx="270" cy="270" rx="185" ry="118" transform="rotate(-24 270 270)" stroke="#4FD1EB" stroke-opacity="0.45" stroke-width="2"/>
      <ellipse cx="270" cy="270" rx="128" ry="74" transform="rotate(28 270 270)" stroke="#FF6B4A" stroke-opacity="0.65" stroke-width="2.2"/>
      <circle cx="270" cy="270" r="32" fill="#FF5338" fill-opacity="0.22"/>
      <circle cx="270" cy="270" r="8" fill="#F2F4F8"/>
      <circle cx="432" cy="198" r="7" fill="#4FD1EB"/>
      <circle cx="164" cy="222" r="7" fill="#FF6B4A"/>
      <circle cx="348" cy="482" r="6" fill="#E9B949"/>
    </svg>`,
  ).toString("base64");

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "100%",
          background: "#06070A",
          color: "#F2F4F8",
          padding: "52px 64px",
          position: "relative",
          justifyContent: "space-between",
          flexDirection: "column",
          border: "1px solid rgba(255,255,255,0.12)",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          alt=""
          width={540}
          height={540}
          src={`data:image/svg+xml;base64,${orbitSvg}`}
          style={{ position: "absolute", right: 28, top: 45 }}
        />

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
          <div style={{ display: "flex", alignItems: "center", fontSize: 24, color: "#FF5338", letterSpacing: 1 }}>
            {d.name.toUpperCase()}
          </div>
          <div style={{ display: "flex", fontSize: 18, color: "#8B95AA" }}>{dateLabel}</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", maxWidth: 680 }}>
          <div style={{ display: "flex", fontSize: 22, color: "#8B95AA" }}>
            {weekly ? d.report : d.today}
          </div>
          <div style={{ display: "flex", fontSize: 144, fontWeight: 700, lineHeight: 0.95, marginTop: 8 }}>
            {count === null ? "—" : numberText(locale, count)}
          </div>
          <div style={{ display: "flex", fontSize: 24, color: "#CFD7E6", marginTop: 14 }}>
            {weekly ? `${d.unit} · ${d.coverage(week.coverage)}` : d.unit}
          </div>
          <div style={{ display: "flex", fontSize: 21, color: "#8B95AA", fontStyle: "italic", marginTop: 8 }}>
            {d.slogan}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            width: "100%",
            borderTop: "1px solid rgba(255,255,255,0.12)",
            paddingTop: 20,
            fontSize: 18,
            color: "#8B95AA",
          }}
        >
          <div style={{ display: "flex", gap: 28 }}>
            <span style={{ color: "#FF6B4A" }}>● {d.categories.habit}: {count === null ? "—" : numberText(locale, habitCount)}</span>
            <span style={{ color: "#4FD1EB" }}>● {d.categories.expense}: {count === null ? "—" : numberText(locale, expenseCount)}</span>
            <span style={{ color: "#E9B949" }}>● {d.categories.todo}: {count === null ? "—" : numberText(locale, todoCount)}</span>
          </div>
          <div style={{ display: "flex", color: "#F2F4F8" }}>{site}</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, headers: { "Cache-Control": "no-store" } },
  );
}
