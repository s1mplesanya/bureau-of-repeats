"use client";

import { useEffect, useRef, useState } from "react";
import type { Category } from "@/lib/data";
import { dictionaries, repoLabel, type Locale } from "@/messages/dictionaries";
import { ORBIT_FOCUS_EVENT } from "./orbital-stage";

function formatNumber(locale: Locale, value: number, decimals: number) {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

function easeOutExpo(t: number) {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

export function AnimatedNumber({
  value,
  locale,
  decimals = 0,
  prefix = "",
  suffix = "",
  className = "",
  animateOnMount = true,
}: {
  value: number | null;
  locale: Locale;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
  animateOnMount?: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [display, setDisplay] = useState<number | null>(value);
  const [pulsing, setPulsing] = useState(false);
  const currentRef = useRef<number>(value ?? 0);
  const hasMountedRun = useRef(false);

  useEffect(() => {
    if (value === null) {
      const id = window.requestAnimationFrame(() => setDisplay(null));
      return () => window.cancelAnimationFrame(id);
    }

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      currentRef.current = value;
      const id = window.requestAnimationFrame(() => setDisplay(value));
      return () => window.cancelAnimationFrame(id);
    }

    let rafId = 0;
    let pulseTimer: ReturnType<typeof setTimeout> | undefined;
    let observer: IntersectionObserver | undefined;

    const runAnimation = (from: number, to: number, duration: number, withPulse: boolean) => {
      const start = performance.now();
      let started = false;
      const step = (now: number) => {
        if (!started) {
          started = true;
          if (withPulse) {
            setPulsing(true);
            pulseTimer = setTimeout(() => setPulsing(false), 380);
          }
        }
        const progress = Math.min(1, (now - start) / duration);
        const eased = easeOutExpo(progress);
        const next = from + (to - from) * eased;
        const rounded = decimals > 0 ? Number(next.toFixed(decimals)) : Math.round(next);
        currentRef.current = rounded;
        setDisplay(rounded);
        if (progress < 1) {
          rafId = window.requestAnimationFrame(step);
        } else {
          currentRef.current = to;
          setDisplay(to);
        }
      };
      rafId = window.requestAnimationFrame(step);
    };

    if (!hasMountedRun.current) {
      hasMountedRun.current = true;
      if (!animateOnMount) {
        currentRef.current = value;
        return;
      }
      const el = ref.current;
      const triggerMount = () => runAnimation(0, value, 720, false);
      if (el && el.getBoundingClientRect().top > window.innerHeight * 0.96) {
        observer = new IntersectionObserver(
          (entries) => {
            if (entries.some((e) => e.isIntersecting)) {
              observer?.disconnect();
              triggerMount();
            }
          },
          { threshold: 0.15 },
        );
        observer.observe(el);
      } else {
        triggerMount();
      }
    } else if (currentRef.current !== value) {
      runAnimation(currentRef.current, value, 520, true);
    }

    return () => {
      observer?.disconnect();
      window.cancelAnimationFrame(rafId);
      if (pulseTimer) clearTimeout(pulseTimer);
    };
  }, [value, decimals, animateOnMount]);

  const formatted = display === null ? "—" : `${prefix}${formatNumber(locale, display, decimals)}${suffix}`;

  return (
    <span ref={ref} className={`anim-num ${pulsing ? "is-pulsing" : ""} ${className}`.trim()}>
      {formatted}
    </span>
  );
}

export function AnimatedMetric({
  metric,
  locale,
  className = "",
}: {
  metric: string;
  locale: Locale;
  className?: string;
}) {
  const parsed = /^([^\d.-]*)(\d+(?:\.\d+)?)(.*)$/.exec(metric.trim());
  if (!parsed) return <span className={className}>{metric}</span>;
  const [, prefix, numStr, suffix] = parsed;
  const decimals = numStr.includes(".") ? numStr.split(".")[1].length : 0;
  return (
    <AnimatedNumber
      value={Number(numStr)}
      locale={locale}
      decimals={decimals}
      prefix={prefix}
      suffix={suffix}
      className={className}
    />
  );
}

export function HeroLiveCounter({
  locale,
  total,
  counts,
}: {
  locale: Locale;
  total: number | null;
  counts: Record<Category, number | null>;
}) {
  const d = dictionaries[locale];
  const [focused, setFocused] = useState<Category | null>(null);

  useEffect(() => {
    function onFocus(e: Event) {
      const custom = e as CustomEvent<Category | null>;
      setFocused(custom.detail ?? null);
    }
    window.addEventListener(ORBIT_FOCUS_EVENT, onFocus);
    return () => window.removeEventListener(ORBIT_FOCUS_EVENT, onFocus);
  }, []);

  const activeValue = focused ? counts[focused] : total;
  const activeLabel = focused
    ? `${d.categories[focused]} · ${d.today.toLowerCase()}`
    : repoLabel(locale, total ?? undefined);

  return (
    <h1 className="obs-hero-title">
      <span className={activeValue === null ? "counter" : `counter counter-ink ${focused ? `counter-tone-${focused}` : ""}`}>
        <AnimatedNumber value={activeValue} locale={locale} />
      </span>
      <span key={focused ?? "all"} className="counter-label counter-label-enter">
        {activeLabel}
      </span>
    </h1>
  );
}
