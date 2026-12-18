# Eval Report — HOLDOUT (2026-12-13T18:09:51.327Z)

- **Dataset split:** `holdout` (100 reviewed / 100 total in split)
- **Prompt version:** `cls-v1.1.0` | **Prefilter:** `prefilter-v1`

## Summary Comparison

| Config | Precision | Recall | F1 | Accuracy | Prefilter Drop | p50 / p95 ms | $/1k repos | 95% Gate Threshold |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| `rule-v1` | 100.0% | 10.8% | 19.5% | 34.0% | 0.0% (FN=0) | 0 / 0 | $0.0000 | >= 0.5 (cov 10.8%, queue 92.0%) |
| `prefilter+rule-v1` | 100.0% | 10.8% | 19.5% | 34.0% | 20.0% (FN=1) | 0 / 0 | $0.0000 | >= 0.5 (cov 10.8%, queue 72.0%) |
| `raw:openai:gpt-6-luna@low` | 97.1% | 91.9% | 94.4% | 92.0% | 0.0% (FN=0) | 1988 / 4950 | $0.1457 | >= 0.5 (cov 91.9%, queue 0.0%) |
| `openai:gpt-6-luna@none` | 97.0% | 86.5% | 91.4% | 88.0% | 20.0% (FN=1) | 1526 / 2055 | $0.1076 | >= 0.5 (cov 86.5%, queue 0.0%) |
| `openai:gpt-6-luna@low` | 97.1% | 91.9% | 94.4% | 92.0% | 20.0% (FN=1) | 1955 / 4950 | $0.1297 | >= 0.5 (cov 91.9%, queue 0.0%) |
| `openai:gpt-5.4-nano@low` | 96.6% | 77.0% | 85.7% | 81.0% | 20.0% (FN=1) | 1757 / 3564 | $0.4358 | >= 0.5 (cov 77.0%, queue 8.0%) |
| `cascade:openai:gpt-6-luna@low->openai:gpt-6.1-terra@low` | 96.0% | 97.3% | 96.7% | 95.0% | 20.0% (FN=1) | 1993 / 8667 | $0.4786 | >= 0.5 (cov 97.3%, queue 0.0%) |

## Config: `rule-v1`

- **Strict verified+category:** TP=8, FP=0, FN=66, TN=26, wrong_category=0
- **Cost:** total $0.00000 | $0.0000 / 1 000 repos | est. monthly: $0.00 (100/day), $0.00 (200/day)
- **Prefilter:** dropped 0/100 (0.0%), false rejections=0, LLM calls=0, escalated=0

### Per-Category Metrics

| Category | Support | Precision | Recall | F1 |
|---|---:|---:|---:|---:|
| habit | 33 | 100.0% | 15.2% | 26.3% |
| expense | 20 | 100.0% | 15.0% | 26.1% |
| todo | 21 | — | 0.0% | — |

### Confusion Matrix (rows = ground truth, cols = predicted)

| Actual \ Pred | habit | expense | todo | rejected |
|---|---:|---:|---:|---:|
| habit | 5 | 0 | 0 | 28 |
| expense | 0 | 3 | 0 | 17 |
| todo | 0 | 0 | 0 | 21 |
| rejected | 0 | 0 | 0 | 26 |

### Confidence Threshold Sweep

| Threshold | Auto-Verified | Auto-Ver Precision | Verified Coverage | Human Review Queue | >= 95% Gate |
|---:|---:|---:|---:|---:|---|
| 0.50 | 8 | 100.0% | 10.8% | 92 (92.0%) | PASS |
| 0.60 | 8 | 100.0% | 10.8% | 92 (92.0%) | PASS |
| 0.70 | 8 | 100.0% | 10.8% | 92 (92.0%) | PASS |
| 0.75 | 8 | 100.0% | 10.8% | 92 (92.0%) | PASS |
| 0.80 | 8 | 100.0% | 10.8% | 92 (92.0%) | PASS |
| 0.85 | 8 | 100.0% | 10.8% | 92 (92.0%) | PASS |
| 0.90 | 8 | 100.0% | 10.8% | 92 (92.0%) | PASS |
| 0.95 | 8 | 100.0% | 10.8% | 92 (92.0%) | PASS |

### Top Errors (10 of 66)

- **false_negative** `samm-dwich/Dante`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `cm7mpkny75-boop/Last`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `Prateek7071/Habit-intel`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `Nigesh07/Smart_Habit_Tracker`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `JawaClone/habit-tracker`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `theodev22/habit-tracker-app`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `weboraweb7-hub/Habit`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `cph1368/habit-tracker`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `Zephyr2134/simple-habit-tracker`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `kunalsharma5278/Habit-Tracker`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)

## Config: `prefilter+rule-v1`

- **Strict verified+category:** TP=8, FP=0, FN=66, TN=26, wrong_category=0
- **Cost:** total $0.00000 | $0.0000 / 1 000 repos | est. monthly: $0.00 (100/day), $0.00 (200/day)
- **Prefilter:** dropped 20/100 (20.0%), false rejections=1, LLM calls=0, escalated=0

### Per-Category Metrics

| Category | Support | Precision | Recall | F1 |
|---|---:|---:|---:|---:|
| habit | 33 | 100.0% | 15.2% | 26.3% |
| expense | 20 | 100.0% | 15.0% | 26.1% |
| todo | 21 | — | 0.0% | — |

### Confusion Matrix (rows = ground truth, cols = predicted)

| Actual \ Pred | habit | expense | todo | rejected |
|---|---:|---:|---:|---:|
| habit | 5 | 0 | 0 | 28 |
| expense | 0 | 3 | 0 | 17 |
| todo | 0 | 0 | 0 | 21 |
| rejected | 0 | 0 | 0 | 26 |

### Confidence Threshold Sweep

| Threshold | Auto-Verified | Auto-Ver Precision | Verified Coverage | Human Review Queue | >= 95% Gate |
|---:|---:|---:|---:|---:|---|
| 0.50 | 8 | 100.0% | 10.8% | 72 (72.0%) | PASS |
| 0.60 | 8 | 100.0% | 10.8% | 72 (72.0%) | PASS |
| 0.70 | 8 | 100.0% | 10.8% | 72 (72.0%) | PASS |
| 0.75 | 8 | 100.0% | 10.8% | 72 (72.0%) | PASS |
| 0.80 | 8 | 100.0% | 10.8% | 72 (72.0%) | PASS |
| 0.85 | 8 | 100.0% | 10.8% | 72 (72.0%) | PASS |
| 0.90 | 8 | 100.0% | 10.8% | 72 (72.0%) | PASS |
| 0.95 | 8 | 100.0% | 10.8% | 72 (72.0%) | PASS |

### Top Errors (10 of 66)

- **false_negative** `samm-dwich/Dante`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `cm7mpkny75-boop/Last`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `Prateek7071/Habit-intel`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `Nigesh07/Smart_Habit_Tracker`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `JawaClone/habit-tracker`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `theodev22/habit-tracker-app`: gt=`habit` vs pred=`rejected` (conf=1, stage=prefilter) — Repository is unavailable (deleted, private, or blocked).
- **false_negative** `weboraweb7-hub/Habit`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `cph1368/habit-tracker`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `Zephyr2134/simple-habit-tracker`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `kunalsharma5278/Habit-Tracker`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)

## Config: `raw:openai:gpt-6-luna@low`

- **Strict verified+category:** TP=68, FP=2, FN=6, TN=24, wrong_category=0
- **Cost:** total $0.01457 | $0.1457 / 1 000 repos | est. monthly: $0.44 (100/day), $0.87 (200/day)
- **Prefilter:** dropped 0/100 (0.0%), false rejections=0, LLM calls=100, escalated=0

### Per-Category Metrics

| Category | Support | Precision | Recall | F1 |
|---|---:|---:|---:|---:|
| habit | 33 | 93.9% | 93.9% | 93.9% |
| expense | 20 | 100.0% | 90.0% | 94.7% |
| todo | 21 | 100.0% | 90.5% | 95.0% |

### Confusion Matrix (rows = ground truth, cols = predicted)

| Actual \ Pred | habit | expense | todo | rejected |
|---|---:|---:|---:|---:|
| habit | 31 | 0 | 0 | 2 |
| expense | 0 | 18 | 0 | 2 |
| todo | 0 | 0 | 19 | 2 |
| rejected | 2 | 0 | 0 | 24 |

### Confidence Threshold Sweep

| Threshold | Auto-Verified | Auto-Ver Precision | Verified Coverage | Human Review Queue | >= 95% Gate |
|---:|---:|---:|---:|---:|---|
| 0.50 | 70 | 97.1% | 91.9% | 0 (0.0%) | PASS |
| 0.60 | 70 | 97.1% | 91.9% | 0 (0.0%) | PASS |
| 0.70 | 54 | 98.2% | 71.6% | 17 (17.0%) | PASS |
| 0.75 | 52 | 98.1% | 68.9% | 20 (20.0%) | PASS |
| 0.80 | 50 | 98.0% | 66.2% | 25 (25.0%) | PASS |
| 0.85 | 47 | 97.9% | 62.2% | 28 (28.0%) | PASS |
| 0.90 | 43 | 97.7% | 56.8% | 32 (32.0%) | PASS |
| 0.95 | 33 | 97.0% | 43.2% | 44 (44.0%) | PASS |

### Top Errors (8 of 8)

- **false_negative** `theodev22/habit-tracker-app`: gt=`habit` vs pred=`rejected` (conf=0.99, stage=llm) — Repository size is 0 KB and files_count is 0.
- **false_positive** `HugoPerron/rivalUp`: gt=`rejected` vs pred=`habit` (conf=0.99, stage=llm) — README describes a gamified 1v1 habit competition with streaks, daily habit logging, and scoring.
- **false_positive** `JesusPachdez/habit-tracker`: gt=`rejected` vs pred=`habit` (conf=0.64, stage=llm) — Repository name and description identify it as a habit-tracker app.
- **false_negative** `weboraweb7-hub/Habit`: gt=`habit` vs pred=`rejected` (conf=0.78, stage=llm) — The file list contains only index.html, style.css, and privacy/terms pages; no separate application logic or tracker-specific source files are listed.
- **false_negative** `saadmidda007-design/Web-development-lab-project`: gt=`expense` vs pred=`rejected` (conf=0.78, stage=llm) — The repository contains only index.html, index.css, and README.md and is 3 KB in size.
- **false_negative** `tenu3/ExpenseFlow`: gt=`expense` vs pred=`rejected` (conf=0.78, stage=llm) — Only generic files are listed: index.html, script.js, and style.css; no tracker-specific source paths or README details are provided.
- **false_negative** `AnishaRana05/todo`: gt=`todo` vs pred=`rejected` (conf=0.91, stage=llm) — Repository size is 0 KB, so no substantive app implementation is evident.
- **false_negative** `steffanxx/TodoApp`: gt=`todo` vs pred=`rejected` (conf=0.66, stage=llm) — The only application source shown is the generic `src/main/java/org/example/Main.java`; no todo-specific implementation is identifiable.

## Config: `openai:gpt-6-luna@none`

- **Strict verified+category:** TP=64, FP=2, FN=10, TN=24, wrong_category=0
- **Cost:** total $0.01076 | $0.1076 / 1 000 repos | est. monthly: $0.32 (100/day), $0.65 (200/day)
- **Prefilter:** dropped 20/100 (20.0%), false rejections=1, LLM calls=80, escalated=0

### Per-Category Metrics

| Category | Support | Precision | Recall | F1 |
|---|---:|---:|---:|---:|
| habit | 33 | 93.3% | 84.9% | 88.9% |
| expense | 20 | 100.0% | 90.0% | 94.7% |
| todo | 21 | 100.0% | 85.7% | 92.3% |

### Confusion Matrix (rows = ground truth, cols = predicted)

| Actual \ Pred | habit | expense | todo | rejected |
|---|---:|---:|---:|---:|
| habit | 28 | 0 | 0 | 5 |
| expense | 0 | 18 | 0 | 2 |
| todo | 0 | 0 | 18 | 3 |
| rejected | 2 | 0 | 0 | 24 |

### Confidence Threshold Sweep

| Threshold | Auto-Verified | Auto-Ver Precision | Verified Coverage | Human Review Queue | >= 95% Gate |
|---:|---:|---:|---:|---:|---|
| 0.50 | 66 | 97.0% | 86.5% | 0 (0.0%) | PASS |
| 0.60 | 66 | 97.0% | 86.5% | 0 (0.0%) | PASS |
| 0.70 | 53 | 98.1% | 70.3% | 15 (15.0%) | PASS |
| 0.75 | 52 | 98.1% | 68.9% | 17 (17.0%) | PASS |
| 0.80 | 46 | 97.8% | 60.8% | 23 (23.0%) | PASS |
| 0.85 | 46 | 97.8% | 60.8% | 23 (23.0%) | PASS |
| 0.90 | 43 | 97.7% | 56.8% | 28 (28.0%) | PASS |
| 0.95 | 34 | 97.1% | 44.6% | 40 (40.0%) | PASS |

### Top Errors (10 of 12)

- **false_negative** `theodev22/habit-tracker-app`: gt=`habit` vs pred=`rejected` (conf=1, stage=prefilter) — Repository is unavailable (deleted, private, or blocked).
- **false_positive** `HugoPerron/rivalUp`: gt=`rejected` vs pred=`habit` (conf=0.99, stage=llm) — README describes a mobile-first habit competition app with streaks, daily habit logging, and scoring.
- **false_positive** `JesusPachdez/habit-tracker`: gt=`rejected` vs pred=`habit` (conf=0.64, stage=llm) — Repository name and description identify it as a habit-tracker app.
- **false_negative** `weboraweb7-hub/Habit`: gt=`habit` vs pred=`rejected` (conf=0.91, stage=llm) — The file list contains only index.html, style.css, and static privacy/terms pages; no application logic or tracker-specific source files are evident.
- **false_negative** `kunalsharma5278/Habit-Tracker`: gt=`habit` vs pred=`rejected` (conf=0.88, stage=llm) — The file list contains only index.html and icon.svg, with no supporting application source files.
- **false_negative** `nazardek16-create/daypoint`: gt=`habit` vs pred=`rejected` (conf=0.68, stage=llm) — The file list contains only index.html, README.md, and manifest.json; no application source files beyond the HTML entrypoint are identified.
- **false_negative** `FelixxApp/Felixx`: gt=`habit` vs pred=`rejected` (conf=0.68, stage=llm) — The file list contains only a PWA shell (`index.html`, `sw.js`, and `manifest.json`) plus README and icons; no tracker implementation source is evident.
- **false_negative** `saadmidda007-design/Web-development-lab-project`: gt=`expense` vs pred=`rejected` (conf=0.96, stage=llm) — The file list contains only index.html, index.css, and README.md; no application logic or other source files are listed.
- **false_negative** `vidhusjack999-cmyk/PiggySweep`: gt=`expense` vs pred=`rejected` (conf=0.99, stage=llm) — README describes a personal-finance PWA, but the listed files contain no app source or entry point; the only HTML file is named `PiggySweep_MarketWatch_UI_Build3_TickerTheme.html`.
- **false_negative** `AnishaRana05/todo`: gt=`todo` vs pred=`rejected` (conf=0.72, stage=llm) — Repository size is 0 KB despite listing todo.py.

## Config: `openai:gpt-6-luna@low`

- **Strict verified+category:** TP=68, FP=2, FN=6, TN=24, wrong_category=0
- **Cost:** total $0.01297 | $0.1297 / 1 000 repos | est. monthly: $0.39 (100/day), $0.78 (200/day)
- **Prefilter:** dropped 20/100 (20.0%), false rejections=1, LLM calls=80, escalated=0

### Per-Category Metrics

| Category | Support | Precision | Recall | F1 |
|---|---:|---:|---:|---:|
| habit | 33 | 93.9% | 93.9% | 93.9% |
| expense | 20 | 100.0% | 90.0% | 94.7% |
| todo | 21 | 100.0% | 90.5% | 95.0% |

### Confusion Matrix (rows = ground truth, cols = predicted)

| Actual \ Pred | habit | expense | todo | rejected |
|---|---:|---:|---:|---:|
| habit | 31 | 0 | 0 | 2 |
| expense | 0 | 18 | 0 | 2 |
| todo | 0 | 0 | 19 | 2 |
| rejected | 2 | 0 | 0 | 24 |

### Confidence Threshold Sweep

| Threshold | Auto-Verified | Auto-Ver Precision | Verified Coverage | Human Review Queue | >= 95% Gate |
|---:|---:|---:|---:|---:|---|
| 0.50 | 70 | 97.1% | 91.9% | 0 (0.0%) | PASS |
| 0.60 | 70 | 97.1% | 91.9% | 0 (0.0%) | PASS |
| 0.70 | 54 | 98.2% | 71.6% | 17 (17.0%) | PASS |
| 0.75 | 52 | 98.1% | 68.9% | 20 (20.0%) | PASS |
| 0.80 | 50 | 98.0% | 66.2% | 25 (25.0%) | PASS |
| 0.85 | 47 | 97.9% | 62.2% | 28 (28.0%) | PASS |
| 0.90 | 43 | 97.7% | 56.8% | 32 (32.0%) | PASS |
| 0.95 | 33 | 97.0% | 43.2% | 44 (44.0%) | PASS |

### Top Errors (8 of 8)

- **false_negative** `theodev22/habit-tracker-app`: gt=`habit` vs pred=`rejected` (conf=1, stage=prefilter) — Repository is unavailable (deleted, private, or blocked).
- **false_positive** `HugoPerron/rivalUp`: gt=`rejected` vs pred=`habit` (conf=0.99, stage=llm) — README describes a gamified 1v1 habit competition with streaks, daily habit logging, and scoring.
- **false_positive** `JesusPachdez/habit-tracker`: gt=`rejected` vs pred=`habit` (conf=0.64, stage=llm) — Repository name and description identify it as a habit-tracker app.
- **false_negative** `weboraweb7-hub/Habit`: gt=`habit` vs pred=`rejected` (conf=0.78, stage=llm) — The file list contains only index.html, style.css, and privacy/terms pages; no separate application logic or tracker-specific source files are listed.
- **false_negative** `saadmidda007-design/Web-development-lab-project`: gt=`expense` vs pred=`rejected` (conf=0.78, stage=llm) — The repository contains only index.html, index.css, and README.md and is 3 KB in size.
- **false_negative** `tenu3/ExpenseFlow`: gt=`expense` vs pred=`rejected` (conf=0.78, stage=llm) — Only generic files are listed: index.html, script.js, and style.css; no tracker-specific source paths or README details are provided.
- **false_negative** `AnishaRana05/todo`: gt=`todo` vs pred=`rejected` (conf=0.91, stage=llm) — Repository size is 0 KB, so no substantive app implementation is evident.
- **false_negative** `steffanxx/TodoApp`: gt=`todo` vs pred=`rejected` (conf=0.66, stage=llm) — The only application source shown is the generic `src/main/java/org/example/Main.java`; no todo-specific implementation is identifiable.

## Config: `openai:gpt-5.4-nano@low`

- **Strict verified+category:** TP=57, FP=2, FN=17, TN=24, wrong_category=0
- **Cost:** total $0.04358 | $0.4358 / 1 000 repos | est. monthly: $1.31 (100/day), $2.61 (200/day)
- **Prefilter:** dropped 20/100 (20.0%), false rejections=1, LLM calls=80, escalated=0

### Per-Category Metrics

| Category | Support | Precision | Recall | F1 |
|---|---:|---:|---:|---:|
| habit | 33 | 96.2% | 75.8% | 84.8% |
| expense | 20 | 92.9% | 65.0% | 76.5% |
| todo | 21 | 100.0% | 90.5% | 95.0% |

### Confusion Matrix (rows = ground truth, cols = predicted)

| Actual \ Pred | habit | expense | todo | rejected |
|---|---:|---:|---:|---:|
| habit | 25 | 0 | 0 | 8 |
| expense | 0 | 13 | 0 | 7 |
| todo | 0 | 0 | 19 | 2 |
| rejected | 1 | 1 | 0 | 24 |

### Confidence Threshold Sweep

| Threshold | Auto-Verified | Auto-Ver Precision | Verified Coverage | Human Review Queue | >= 95% Gate |
|---:|---:|---:|---:|---:|---|
| 0.50 | 59 | 96.6% | 77.0% | 8 (8.0%) | PASS |
| 0.60 | 59 | 96.6% | 77.0% | 8 (8.0%) | PASS |
| 0.70 | 53 | 96.2% | 68.9% | 15 (15.0%) | PASS |
| 0.75 | 49 | 95.9% | 63.5% | 19 (19.0%) | PASS |
| 0.80 | 46 | 95.7% | 59.5% | 26 (26.0%) | PASS |
| 0.85 | 45 | 95.6% | 58.1% | 27 (27.0%) | PASS |
| 0.90 | 34 | 94.1% | 43.2% | 39 (39.0%) | no |
| 0.95 | 12 | 91.7% | 14.9% | 64 (64.0%) | no |

### Top Errors (10 of 19)

- **false_negative** `samm-dwich/Dante`: gt=`habit` vs pred=`rejected` (conf=0.18, stage=llm) — Only 1 file present: index.html; no other source files listed.
- **false_negative** `cm7mpkny75-boop/Last`: gt=`habit` vs pred=`rejected` (conf=0.2, stage=llm) — Repo contains only one file: index.html.
- **false_negative** `theodev22/habit-tracker-app`: gt=`habit` vs pred=`rejected` (conf=1, stage=prefilter) — Repository is unavailable (deleted, private, or blocked).
- **false_positive** `HugoPerron/rivalUp`: gt=`rejected` vs pred=`habit` (conf=0.95, stage=llm) — README.md describes a gamified habit competition with streaks, hold-to-log, scoring, chests and lineup seasons.
- **false_negative** `weboraweb7-hub/Habit`: gt=`habit` vs pred=`rejected` (conf=0.93, stage=llm) — Repo contains only index.html, privacy-policy.html, terms.html, and style.css (4 files total; no app logic/source).
- **false_negative** `kunalsharma5278/Habit-Tracker`: gt=`habit` vs pred=`rejected` (conf=0.42, stage=llm) — Repo contains only 2 files: index.html and icon.svg (no source code directory or additional assets).
- **false_negative** `dhanushr0324-create/DailyFlow-`: gt=`habit` vs pred=`rejected` (conf=0.78, stage=llm) — Repo contains only 5 files: index.html, sw.js, manifest.json, and icons; no additional source code directory/files.
- **false_negative** `tyrod043-collab/Daily-desk`: gt=`habit` vs pred=`rejected` (conf=0.2, stage=llm) — Repo contains only 1 file: index.html (no other source files to verify a standalone habit-tracker implementation).
- **false_negative** `FelixxApp/Felixx`: gt=`habit` vs pred=`rejected` (conf=0.22, stage=llm) — Only 6 files are listed (index.html, sw.js, manifest.json, icons, README).
- **false_negative** `maujparast/Money`: gt=`expense` vs pred=`rejected` (conf=0.62, stage=llm) — Repo contains only index.html, sw.js, manifest.json, README.md, icon.png (6 files total) and no other source code listed.

## Config: `cascade:openai:gpt-6-luna@low->openai:gpt-6.1-terra@low`

- **Strict verified+category:** TP=72, FP=3, FN=2, TN=23, wrong_category=0
- **Cost:** total $0.04786 | $0.4786 / 1 000 repos | est. monthly: $1.44 (100/day), $2.87 (200/day)
- **Prefilter:** dropped 20/100 (20.0%), false rejections=1, LLM calls=80, escalated=28

### Per-Category Metrics

| Category | Support | Precision | Recall | F1 |
|---|---:|---:|---:|---:|
| habit | 33 | 91.4% | 97.0% | 94.1% |
| expense | 20 | 100.0% | 100.0% | 100.0% |
| todo | 21 | 100.0% | 95.2% | 97.6% |

### Confusion Matrix (rows = ground truth, cols = predicted)

| Actual \ Pred | habit | expense | todo | rejected |
|---|---:|---:|---:|---:|
| habit | 32 | 0 | 0 | 1 |
| expense | 0 | 20 | 0 | 0 |
| todo | 0 | 0 | 20 | 1 |
| rejected | 3 | 0 | 0 | 23 |

### Confidence Threshold Sweep

| Threshold | Auto-Verified | Auto-Ver Precision | Verified Coverage | Human Review Queue | >= 95% Gate |
|---:|---:|---:|---:|---:|---|
| 0.50 | 75 | 96.0% | 97.3% | 0 (0.0%) | PASS |
| 0.60 | 75 | 96.0% | 97.3% | 0 (0.0%) | PASS |
| 0.70 | 66 | 98.5% | 87.8% | 9 (9.0%) | PASS |
| 0.75 | 64 | 98.4% | 85.1% | 11 (11.0%) | PASS |
| 0.80 | 53 | 98.1% | 70.3% | 22 (22.0%) | PASS |
| 0.85 | 50 | 98.0% | 66.2% | 25 (25.0%) | PASS |
| 0.90 | 43 | 97.7% | 56.8% | 32 (32.0%) | PASS |
| 0.95 | 33 | 97.0% | 43.2% | 44 (44.0%) | PASS |

### Top Errors (5 of 5)

- **false_negative** `theodev22/habit-tracker-app`: gt=`habit` vs pred=`rejected` (conf=1, stage=prefilter) — Repository is unavailable (deleted, private, or blocked).
- **false_positive** `HugoPerron/rivalUp`: gt=`rejected` vs pred=`habit` (conf=0.99, stage=llm) — README describes a gamified 1v1 habit competition with streaks, daily habit logging, and scoring.
- **false_positive** `JesusPachdez/habit-tracker`: gt=`rejected` vs pred=`habit` (conf=0.65, stage=llm_cascade) — Repository name and description identify a habit tracker.
- **false_positive** `weboraweb7-hub/habit-verse`: gt=`rejected` vs pred=`habit` (conf=0.65, stage=llm_cascade) — Repository description identifies it as a habit tracker.
- **false_negative** `AnishaRana05/todo`: gt=`todo` vs pred=`rejected` (conf=0.91, stage=llm) — Repository size is 0 KB, so no substantive app implementation is evident.
