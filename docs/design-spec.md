# Design Spec — «ORBITAL ARCHIVE» (Kinetic Editorial × 3D Spatial AI Observatory)

## 1. Creative Direction & References
Inspired by studio creative installations (**Chipsa**: interactive 3D industrial reactor, cursor-focused microscopy space, cinematic factory scrollytelling) and **Awwwards SOTD** dark data-art observatories:
- **Concept:** Every hour, developers and AI coding agents launch hundreds of duplicate habit trackers, expense trackers, and to-do lists onto GitHub. **Bureau of Repeats** operates as an **Orbital AI Sorting Reactor** — capturing raw repository signals, deflecting empty stubs at Stage 1 (`$0`), firing a structured JSON Schema classification beam at Stage 2 (`gpt-6-luna`), and locking verified specimens into three concentric orbital rings.
- **Anti-Cliché Guardrails:** Zero purple/pink "AI SaaS" gradients, zero generic 3-icon feature boxes, zero sparkle emojis, zero native OS `<select>` controls on public pages.

## 2. Color & Light System (Obsidian + Warm Signal + Cold Telemetry)
- `--bg`: `#06070A` (Deep Orbital Obsidian — 65%+ viewport area)
- `--surface`: `rgba(14, 17, 24, 0.74)` (Frosted Telemetry Glass, `backdrop-filter: blur(18px)`)
- `--surface-solid`: `#0E1118`
- `--surface-2`: `rgba(22, 27, 38, 0.82)`
- `--border`: `rgba(255, 255, 255, 0.08)` (1px structural hairline)
- `--border-strong`: `rgba(255, 255, 255, 0.16)`
- `--ink`: `#F2F4F8` (Primary Tungsten White, contrast > 15:1)
- `--muted`: `#8A94A8` (Secondary Slate, contrast ≥ 5.2:1)
- `--signal`: `#FF5338` (Bureau Vermilion — primary brand & stamp accent)
- **Category Spectrum (distinct, non-cliché):**
  - `--habit`: `#FF6B4A` (Solar Coral — Habit Trackers, Inner Ring)
  - `--expense`: `#4FD1EB` (Cryo Cyan — Expense Trackers, Middle Ring)
  - `--todo`: `#E9B949` (Archive Amber — To-Do Lists, Outer Ring)
  - `--live`: `#34D399` (Operational Emerald)

## 3. Cyrillic-Ready Typography (`next/font/google`)
- **Architectural Display (`--font-display`):** `Unbounded` (`latin`, `cyrillic`, weights 500–800) — bold kinetic headlines, big counters, chapter indices.
- **Editorial Voice (`--font-serif`):** `Spectral` italic (`latin`, `cyrillic`) — dry Bureau wit and punchlines.
- **Interface & Copy (`--font-sans`):** `Onest` (`latin`, `cyrillic`, weights 400–700) — effortless reading in tables, cards, and `/admin`.
- **Telemetry & Coordinates (`--font-mono`):** `JetBrains Mono` (`latin`, `cyrillic`, `tabular-nums`) — HUD altitude, confidence scores, timestamps, counts.

## 4. 3D Spatial Engine & Scroll Camera Choreography (`<OrbitalStage />`)
Hardware-accelerated HiDPI 3D perspective canvas fixed behind the viewport, driven by smooth `lerp`-interpolated scroll progress + cursor parallax:
1. **CH.01 · ORBITAL OVERVIEW (Scroll 0–28%):** Wide angled view of the 3-ring reactor (`z = -520`). Real verified repositories orbit as depth-shaded nodes. Moving the cursor aims an **AI Microscope Reticle** locking onto individual `owner/repo` nodes in 3D space.
2. **CH.02 · AI SORTING GATE (Scroll 28–58%):** Camera dives forward (`z = -520 → -145`) directly through the 3D Classification Gate frame. Raw candidate particles stream along the Z-tunnel: prefiltered stubs deflect in vermilion arcs, verified apps pulse emerald into orbit.
3. **CH.03 · SPECIMEN MATRIX (Scroll 58–82%):** Camera banks laterally (`x = +135, pitch = 0.55`) as the interactive Specimen Feed & Live Category Reactor Filter take focus. Filtering a category highlights its 3D ring in real time.
4. **CH.04 · ZENITH DISPATCH (Scroll 82–100%):** Camera ascends to a top-down radar mandala (`pitch = 1.18`) framing the interactive Weekly Dispatch stamp card.
- **Accessibility:** Honors `prefers-reduced-motion: reduce` (renders a calm static 3D architectural frame, disables scroll scrubbing and tilt motion).

## 5. Interactive Category Dock & Custom Register Command Bar (`/projects`)
Replaces duplicate flat pills + native OS `<select>` controls with:
1. **4-Card Sculptural Category Dock:** `All`, `Habit trackers`, `Expense trackers`, `To-do lists` — each with custom geometric SVG emblem, glowing rim accent, live 7-day specimen counter, proportional micro-bar, and 3D spotlight hover.
2. **Unified Glass Command Bar:** Live Search input (`/` shortcut, instant clear) + **Custom Keyboard-Accessible Date Popover** showing all 7 UTC days with per-day verified repository counts (zero native OS `<select>`).
