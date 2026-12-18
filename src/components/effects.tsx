"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { localized } from "@/lib/site";
import { dictionaries, type Locale } from "@/messages/dictionaries";

export function PaperReport({
  children,
  locale,
  topLeft,
  topRight,
}: {
  children: ReactNode;
  locale: Locale;
  topLeft?: string;
  topRight?: string;
}) {
  const [stamp, setStamp] = useState<{ x: number; y: number; text: string; rotation: number; id: number }>();
  const stage = useRef<HTMLDivElement>(null);
  const serial = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const d = dictionaries[locale];
  const words = d.stamps;

  function place(x: number, y: number) {
    const index = serial.current++;
    clearTimeout(timer.current);
    setStamp({ x, y, text: words[index % words.length], rotation: Math.random() * 12 - 6, id: index });
    timer.current = setTimeout(() => setStamp(undefined), 1400);
  }

  function onBackground(event: MouseEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest("a,button,input,label")) return;
    const rect = stage.current?.getBoundingClientRect();
    if (!rect) return;
    const x = Math.max(96, Math.min(rect.width - 96, event.clientX - rect.left));
    const y = Math.max(36, Math.min(rect.height - 36, event.clientY - rect.top));
    place(x, y);
  }

  return (
    <div className="dispatch-hud" ref={stage} onClick={onBackground}>
      <span className="hud-corner hud-tl" aria-hidden="true" />
      <span className="hud-corner hud-tr" aria-hidden="true" />
      <span className="hud-corner hud-bl" aria-hidden="true" />
      <span className="hud-corner hud-br" aria-hidden="true" />

      <div className="dispatch-hud-top">
        <span className="overline">{topLeft}</span>
        <div className="dispatch-hud-top-right">
          {topRight && <span className="overline">{topRight}</span>}
          <button
            className="stamp-button"
            type="button"
            onClick={() => {
              const rect = stage.current?.getBoundingClientRect();
              if (rect) place(rect.width * 0.5, rect.height * 0.54);
            }}
          >
            {d.stamp}
          </button>
        </div>
      </div>

      {children}

      <div className="stamp-status" role="status">
        {stamp && (
          <span
            key={stamp.id}
            className="stamp"
            style={{ left: stamp.x, top: stamp.y, rotate: `${stamp.rotation}deg` }}
          >
            {stamp.text}
          </span>
        )}
      </div>
    </div>
  );
}

declare global {
  interface Window { umami?: { track: (name: string, data: { language: Locale }) => void } }
}

export function ShareActions({ locale, day, available, period = "day" }: { locale: Locale; day: string; available: boolean; period?: "day" | "week" }) {
  const d = dictionaries[locale];
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function share() {
    window.umami?.track("share_click", { language: locale });
    const url = new URL(localized(locale, ""), window.location.origin).href;
    if (navigator.share) {
      try { await navigator.share({ title: d.name, url }); return; }
      catch (error) { if (error instanceof DOMException && error.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); setMessage(d.copied); }
    catch { setMessage(d.copyFailed); }
  }

  async function download() {
    setBusy(true);
    setMessage(d.preparing);
    try {
      const response = await fetch(`/api/card/${locale}?date=${day}&period=${period}`);
      if (!response.ok) throw new Error("Card unavailable");
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `bureau-${locale}-${period}-${day}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      window.umami?.track("card_download", { language: locale });
      setMessage("");
    } catch { setMessage(d.downloadFailed); }
    finally { setBusy(false); }
  }

  return (
    <div className="share-row">
      <button className="button primary" onClick={share}>{d.share}</button>
      <button className="button" onClick={download} disabled={!available || busy}>{d.download}</button>
      {message && <span role="status">{message}</span>}
    </div>
  );
}
