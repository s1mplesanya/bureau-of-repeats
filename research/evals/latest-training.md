# Eval Report — TRAINING (2026-12-13T16:37:35.099Z)

- **Dataset split:** `training` (200 reviewed / 200 total in split)
- **Prompt version:** `cls-v1.1.0` | **Prefilter:** `prefilter-v1`

## Summary Comparison

| Config | Precision | Recall | F1 | Accuracy | Prefilter Drop | p50 / p95 ms | $/1k repos | 95% Gate Threshold |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| `rule-v1` | 96.2% | 16.9% | 28.7% | 38.0% | 0.0% (FN=0) | 0 / 0 | $0.0000 | >= 0.5 (cov 16.9%, queue 87.0%) |
| `prefilter+rule-v1` | 96.2% | 16.9% | 28.7% | 38.0% | 20.0% (FN=0) | 0 / 0 | $0.0000 | >= 0.5 (cov 16.9%, queue 67.0%) |
| `raw:openai:gpt-6-luna@low` | 98.6% | 98.0% | 98.3% | 97.5% | 0.0% (FN=0) | 1835 / 3689 | $0.1522 | >= 0.5 (cov 98.0%, queue 0.0%) |
| `openai:gpt-6-luna@none` | 99.3% | 91.9% | 95.4% | 93.5% | 20.0% (FN=0) | 1484 / 3100 | $0.1117 | >= 0.5 (cov 91.9%, queue 0.0%) |
| `openai:gpt-6-luna@low` | 98.6% | 98.0% | 98.3% | 97.5% | 20.0% (FN=0) | 1775 / 3689 | $0.1346 | >= 0.5 (cov 98.0%, queue 0.0%) |
| `openai:gpt-5.4-nano@low` | 97.1% | 90.5% | 93.7% | 91.0% | 20.0% (FN=0) | 1640 / 2551 | $0.4393 | >= 0.5 (cov 90.5%, queue 3.0%) |
| `cascade:openai:gpt-6-luna@low->openai:gpt-6.1-terra@low` | 98.0% | 98.0% | 98.0% | 97.0% | 20.0% (FN=0) | 1819 / 5911 | $0.4488 | >= 0.5 (cov 98.0%, queue 0.0%) |

## Config: `rule-v1`

- **Strict verified+category:** TP=25, FP=1, FN=123, TN=51, wrong_category=0
- **Cost:** total $0.00000 | $0.0000 / 1 000 repos | est. monthly: $0.00 (100/day), $0.00 (200/day)
- **Prefilter:** dropped 0/200 (0.0%), false rejections=0, LLM calls=0, escalated=0

### Per-Category Metrics

| Category | Support | Precision | Recall | F1 |
|---|---:|---:|---:|---:|
| habit | 40 | 100.0% | 25.0% | 40.0% |
| expense | 52 | 90.9% | 19.2% | 31.8% |
| todo | 56 | 100.0% | 8.9% | 16.4% |

### Confusion Matrix (rows = ground truth, cols = predicted)

| Actual \ Pred | habit | expense | todo | rejected |
|---|---:|---:|---:|---:|
| habit | 10 | 0 | 0 | 30 |
| expense | 0 | 10 | 0 | 42 |
| todo | 0 | 0 | 5 | 51 |
| rejected | 0 | 1 | 0 | 51 |

### Confidence Threshold Sweep

| Threshold | Auto-Verified | Auto-Ver Precision | Verified Coverage | Human Review Queue | >= 95% Gate |
|---:|---:|---:|---:|---:|---|
| 0.50 | 26 | 96.2% | 16.9% | 174 (87.0%) | PASS |
| 0.60 | 26 | 96.2% | 16.9% | 174 (87.0%) | PASS |
| 0.70 | 26 | 96.2% | 16.9% | 174 (87.0%) | PASS |
| 0.75 | 26 | 96.2% | 16.9% | 174 (87.0%) | PASS |
| 0.80 | 26 | 96.2% | 16.9% | 174 (87.0%) | PASS |
| 0.85 | 26 | 96.2% | 16.9% | 174 (87.0%) | PASS |
| 0.90 | 26 | 96.2% | 16.9% | 174 (87.0%) | PASS |
| 0.95 | 26 | 96.2% | 16.9% | 174 (87.0%) | PASS |

### Top Errors (10 of 124)

- **false_negative** `hamidhussain50/habits`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `ahnajib-oss/NJB_HBT_Tracker`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `AnkitPareek-7/evolra`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `Hansipolumari/Gamified-Habit-Tracker`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `PlayboiLelouch/Mezzanotte`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `maujparast/habits`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `RafyTaf/habits`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `jmdourish/daily-balance`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `placedrock/daymark`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `D33Pak-Claude/daily-log`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)

## Config: `prefilter+rule-v1`

- **Strict verified+category:** TP=25, FP=1, FN=123, TN=51, wrong_category=0
- **Cost:** total $0.00000 | $0.0000 / 1 000 repos | est. monthly: $0.00 (100/day), $0.00 (200/day)
- **Prefilter:** dropped 40/200 (20.0%), false rejections=0, LLM calls=0, escalated=0

### Per-Category Metrics

| Category | Support | Precision | Recall | F1 |
|---|---:|---:|---:|---:|
| habit | 40 | 100.0% | 25.0% | 40.0% |
| expense | 52 | 90.9% | 19.2% | 31.8% |
| todo | 56 | 100.0% | 8.9% | 16.4% |

### Confusion Matrix (rows = ground truth, cols = predicted)

| Actual \ Pred | habit | expense | todo | rejected |
|---|---:|---:|---:|---:|
| habit | 10 | 0 | 0 | 30 |
| expense | 0 | 10 | 0 | 42 |
| todo | 0 | 0 | 5 | 51 |
| rejected | 0 | 1 | 0 | 51 |

### Confidence Threshold Sweep

| Threshold | Auto-Verified | Auto-Ver Precision | Verified Coverage | Human Review Queue | >= 95% Gate |
|---:|---:|---:|---:|---:|---|
| 0.50 | 26 | 96.2% | 16.9% | 134 (67.0%) | PASS |
| 0.60 | 26 | 96.2% | 16.9% | 134 (67.0%) | PASS |
| 0.70 | 26 | 96.2% | 16.9% | 134 (67.0%) | PASS |
| 0.75 | 26 | 96.2% | 16.9% | 134 (67.0%) | PASS |
| 0.80 | 26 | 96.2% | 16.9% | 134 (67.0%) | PASS |
| 0.85 | 26 | 96.2% | 16.9% | 134 (67.0%) | PASS |
| 0.90 | 26 | 96.2% | 16.9% | 134 (67.0%) | PASS |
| 0.95 | 26 | 96.2% | 16.9% | 134 (67.0%) | PASS |

### Top Errors (10 of 124)

- **false_negative** `hamidhussain50/habits`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `ahnajib-oss/NJB_HBT_Tracker`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `AnkitPareek-7/evolra`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `Hansipolumari/Gamified-Habit-Tracker`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `PlayboiLelouch/Mezzanotte`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `maujparast/habits`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `RafyTaf/habits`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `jmdourish/daily-balance`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `placedrock/daymark`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)
- **false_negative** `D33Pak-Claude/daily-log`: gt=`habit` vs pred=`rejected` (conf=0, stage=rule) — Abstained (did not meet deterministic rule tracker-v1)

## Config: `raw:openai:gpt-6-luna@low`

- **Strict verified+category:** TP=145, FP=2, FN=3, TN=50, wrong_category=0
- **Cost:** total $0.03045 | $0.1522 / 1 000 repos | est. monthly: $0.46 (100/day), $0.91 (200/day)
- **Prefilter:** dropped 0/200 (0.0%), false rejections=0, LLM calls=200, escalated=0

### Per-Category Metrics

| Category | Support | Precision | Recall | F1 |
|---|---:|---:|---:|---:|
| habit | 40 | 100.0% | 100.0% | 100.0% |
| expense | 52 | 98.1% | 98.1% | 98.1% |
| todo | 56 | 98.2% | 96.4% | 97.3% |

### Confusion Matrix (rows = ground truth, cols = predicted)

| Actual \ Pred | habit | expense | todo | rejected |
|---|---:|---:|---:|---:|
| habit | 40 | 0 | 0 | 0 |
| expense | 0 | 51 | 0 | 1 |
| todo | 0 | 0 | 54 | 2 |
| rejected | 0 | 1 | 1 | 50 |

### Confidence Threshold Sweep

| Threshold | Auto-Verified | Auto-Ver Precision | Verified Coverage | Human Review Queue | >= 95% Gate |
|---:|---:|---:|---:|---:|---|
| 0.50 | 147 | 98.6% | 98.0% | 0 (0.0%) | PASS |
| 0.60 | 147 | 98.6% | 98.0% | 0 (0.0%) | PASS |
| 0.70 | 113 | 100.0% | 76.3% | 35 (17.5%) | PASS |
| 0.75 | 107 | 100.0% | 72.3% | 41 (20.5%) | PASS |
| 0.80 | 98 | 100.0% | 66.2% | 52 (26.0%) | PASS |
| 0.85 | 94 | 100.0% | 63.5% | 56 (28.0%) | PASS |
| 0.90 | 85 | 100.0% | 57.4% | 68 (34.0%) | PASS |
| 0.95 | 76 | 100.0% | 51.3% | 80 (40.0%) | PASS |

### Top Errors (5 of 5)

- **false_positive** `fikadusanyi-ux/expense-tracker`: gt=`rejected` vs pred=`expense` (conf=0.62, stage=llm) — Repository description and README identify it as an expense tracker.
- **false_negative** `janhavibattase02-ops/WebDevPractical`: gt=`expense` vs pred=`rejected` (conf=0.78, stage=llm) — The README only identifies the project as a “Student Expense Tracker” and contains student details.
- **false_negative** `alextsc2014/todo`: gt=`todo` vs pred=`rejected` (conf=0.86, stage=llm) — The repository contains only index.html, mockup.html, and CLAUDE.md; no application source files are listed.
- **false_positive** `Fatima-Ahmad-05/TodoApp`: gt=`rejected` vs pred=`todo` (conf=0.65, stage=llm) — `TodoApp/src/App.jsx` is the application entry component.
- **false_negative** `robertvt22/todoApp-myVersion`: gt=`todo` vs pred=`rejected` (conf=0.68, stage=llm) — File list contains Vite starter files such as `src/counter.js`, `src/assets/vite.svg`, and `src/assets/javascript.svg`.

## Config: `openai:gpt-6-luna@none`

- **Strict verified+category:** TP=136, FP=1, FN=12, TN=51, wrong_category=0
- **Cost:** total $0.02235 | $0.1117 / 1 000 repos | est. monthly: $0.34 (100/day), $0.67 (200/day)
- **Prefilter:** dropped 40/200 (20.0%), false rejections=0, LLM calls=160, escalated=0

### Per-Category Metrics

| Category | Support | Precision | Recall | F1 |
|---|---:|---:|---:|---:|
| habit | 40 | 100.0% | 82.5% | 90.4% |
| expense | 52 | 100.0% | 96.2% | 98.0% |
| todo | 56 | 98.2% | 94.6% | 96.4% |

### Confusion Matrix (rows = ground truth, cols = predicted)

| Actual \ Pred | habit | expense | todo | rejected |
|---|---:|---:|---:|---:|
| habit | 33 | 0 | 0 | 7 |
| expense | 0 | 50 | 0 | 2 |
| todo | 0 | 0 | 53 | 3 |
| rejected | 0 | 0 | 1 | 51 |

### Confidence Threshold Sweep

| Threshold | Auto-Verified | Auto-Ver Precision | Verified Coverage | Human Review Queue | >= 95% Gate |
|---:|---:|---:|---:|---:|---|
| 0.50 | 137 | 99.3% | 91.9% | 0 (0.0%) | PASS |
| 0.60 | 137 | 99.3% | 91.9% | 0 (0.0%) | PASS |
| 0.70 | 115 | 100.0% | 77.7% | 22 (11.0%) | PASS |
| 0.75 | 108 | 100.0% | 73.0% | 30 (15.0%) | PASS |
| 0.80 | 94 | 100.0% | 63.5% | 44 (22.0%) | PASS |
| 0.85 | 93 | 100.0% | 62.8% | 45 (22.5%) | PASS |
| 0.90 | 87 | 100.0% | 58.8% | 55 (27.5%) | PASS |
| 0.95 | 74 | 100.0% | 50.0% | 80 (40.0%) | PASS |

### Top Errors (10 of 13)

- **false_negative** `placedrock/daymark`: gt=`habit` vs pred=`rejected` (conf=0.72, stage=llm) — The file list contains only build/app.js, build/index.html, build/styles.css, and README.md; no source files or implementation details are shown.
- **false_negative** `D33Pak-Claude/daily-log`: gt=`habit` vs pred=`rejected` (conf=0.88, stage=llm) — The file list contains only index.html and README.md; no separate application source files are present.
- **false_negative** `darshak4/habit-tracking-backend`: gt=`habit` vs pred=`rejected` (conf=0.94, stage=llm) — README identifies this as a Node.js/PostgreSQL backend API replacing Supabase, not a standalone end-user tracker app.
- **false_negative** `Romanbali/habit-plus`: gt=`habit` vs pred=`rejected` (conf=0.88, stage=llm) — The file list contains only index.html; no supporting app source, assets, or PWA files are listed.
- **false_negative** `vidhit0001/habit-tracker`: gt=`habit` vs pred=`rejected` (conf=0.91, stage=llm) — The file list contains only index.html and README.md; no separate application source files are present.
- **false_negative** `trackerhabit02/habit_tracker`: gt=`habit` vs pred=`rejected` (conf=0.91, stage=llm) — The file list contains only index.html and README.md; no separate application source files are present.
- **false_negative** `opennsource/habit-tracker`: gt=`habit` vs pred=`rejected` (conf=0.88, stage=llm) — The file list contains only index.html and README.md; no separate application source files are listed.
- **false_negative** `janhavibattase02-ops/WebDevPractical`: gt=`expense` vs pred=`rejected` (conf=0.91, stage=llm) — The file list contains only index.html, style.css, and README.md; no application logic or other source files are listed.
- **false_negative** `kondeti-dharani/Expense-Tracker`: gt=`expense` vs pred=`rejected` (conf=0.96, stage=llm) — The file list contains only index.html and README.md; no separate application source files are listed.
- **false_negative** `alextsc2014/todo`: gt=`todo` vs pred=`rejected` (conf=0.91, stage=llm) — The file list contains only index.html, mockup.html, and CLAUDE.md; no application source files or supporting app structure are present.

## Config: `openai:gpt-6-luna@low`

- **Strict verified+category:** TP=145, FP=2, FN=3, TN=50, wrong_category=0
- **Cost:** total $0.02692 | $0.1346 / 1 000 repos | est. monthly: $0.40 (100/day), $0.81 (200/day)
- **Prefilter:** dropped 40/200 (20.0%), false rejections=0, LLM calls=160, escalated=0

### Per-Category Metrics

| Category | Support | Precision | Recall | F1 |
|---|---:|---:|---:|---:|
| habit | 40 | 100.0% | 100.0% | 100.0% |
| expense | 52 | 98.1% | 98.1% | 98.1% |
| todo | 56 | 98.2% | 96.4% | 97.3% |

### Confusion Matrix (rows = ground truth, cols = predicted)

| Actual \ Pred | habit | expense | todo | rejected |
|---|---:|---:|---:|---:|
| habit | 40 | 0 | 0 | 0 |
| expense | 0 | 51 | 0 | 1 |
| todo | 0 | 0 | 54 | 2 |
| rejected | 0 | 1 | 1 | 50 |

### Confidence Threshold Sweep

| Threshold | Auto-Verified | Auto-Ver Precision | Verified Coverage | Human Review Queue | >= 95% Gate |
|---:|---:|---:|---:|---:|---|
| 0.50 | 147 | 98.6% | 98.0% | 0 (0.0%) | PASS |
| 0.60 | 147 | 98.6% | 98.0% | 0 (0.0%) | PASS |
| 0.70 | 113 | 100.0% | 76.3% | 35 (17.5%) | PASS |
| 0.75 | 107 | 100.0% | 72.3% | 41 (20.5%) | PASS |
| 0.80 | 98 | 100.0% | 66.2% | 52 (26.0%) | PASS |
| 0.85 | 94 | 100.0% | 63.5% | 56 (28.0%) | PASS |
| 0.90 | 85 | 100.0% | 57.4% | 67 (33.5%) | PASS |
| 0.95 | 76 | 100.0% | 51.3% | 79 (39.5%) | PASS |

### Top Errors (5 of 5)

- **false_positive** `fikadusanyi-ux/expense-tracker`: gt=`rejected` vs pred=`expense` (conf=0.62, stage=llm) — Repository description and README identify it as an expense tracker.
- **false_negative** `janhavibattase02-ops/WebDevPractical`: gt=`expense` vs pred=`rejected` (conf=0.78, stage=llm) — The README only identifies the project as a “Student Expense Tracker” and contains student details.
- **false_negative** `alextsc2014/todo`: gt=`todo` vs pred=`rejected` (conf=0.86, stage=llm) — The repository contains only index.html, mockup.html, and CLAUDE.md; no application source files are listed.
- **false_positive** `Fatima-Ahmad-05/TodoApp`: gt=`rejected` vs pred=`todo` (conf=0.65, stage=llm) — `TodoApp/src/App.jsx` is the application entry component.
- **false_negative** `robertvt22/todoApp-myVersion`: gt=`todo` vs pred=`rejected` (conf=0.68, stage=llm) — File list contains Vite starter files such as `src/counter.js`, `src/assets/vite.svg`, and `src/assets/javascript.svg`.

## Config: `openai:gpt-5.4-nano@low`

- **Strict verified+category:** TP=134, FP=4, FN=14, TN=48, wrong_category=0
- **Cost:** total $0.08785 | $0.4393 / 1 000 repos | est. monthly: $1.32 (100/day), $2.64 (200/day)
- **Prefilter:** dropped 40/200 (20.0%), false rejections=0, LLM calls=160, escalated=0

### Per-Category Metrics

| Category | Support | Precision | Recall | F1 |
|---|---:|---:|---:|---:|
| habit | 40 | 100.0% | 85.0% | 91.9% |
| expense | 52 | 94.1% | 92.3% | 93.2% |
| todo | 56 | 98.1% | 92.9% | 95.4% |

### Confusion Matrix (rows = ground truth, cols = predicted)

| Actual \ Pred | habit | expense | todo | rejected |
|---|---:|---:|---:|---:|
| habit | 34 | 0 | 0 | 6 |
| expense | 0 | 48 | 0 | 4 |
| todo | 0 | 0 | 52 | 4 |
| rejected | 0 | 3 | 1 | 48 |

### Confidence Threshold Sweep

| Threshold | Auto-Verified | Auto-Ver Precision | Verified Coverage | Human Review Queue | >= 95% Gate |
|---:|---:|---:|---:|---:|---|
| 0.50 | 138 | 97.1% | 90.5% | 6 (3.0%) | PASS |
| 0.60 | 138 | 97.1% | 90.5% | 6 (3.0%) | PASS |
| 0.70 | 115 | 96.5% | 75.0% | 29 (14.5%) | PASS |
| 0.75 | 102 | 97.1% | 66.9% | 44 (22.0%) | PASS |
| 0.80 | 99 | 97.0% | 64.9% | 47 (23.5%) | PASS |
| 0.85 | 99 | 97.0% | 64.9% | 50 (25.0%) | PASS |
| 0.90 | 88 | 96.6% | 57.4% | 63 (31.5%) | PASS |
| 0.95 | 40 | 100.0% | 27.0% | 116 (58.0%) | PASS |

### Top Errors (10 of 18)

- **false_negative** `ahnajib-oss/NJB_HBT_Tracker`: gt=`habit` vs pred=`rejected` (conf=0.22, stage=llm) — Repo has only 1 file: index.html.
- **false_negative** `Romanbali/habit-plus`: gt=`habit` vs pred=`rejected` (conf=0.92, stage=llm) — Repo contains only 2 files: `index.html` and no other source code entries are listed.
- **false_negative** `vidhit0001/habit-tracker`: gt=`habit` vs pred=`rejected` (conf=0.05, stage=llm) — Repo contains only 2 files: index.html and README.md.
- **false_negative** `trackerhabit02/habit_tracker`: gt=`habit` vs pred=`rejected` (conf=0.1, stage=llm) — Only 2 files present: index.html and README.md.
- **false_negative** `suandana1191/My-pink-habbit`: gt=`habit` vs pred=`rejected` (conf=0.83, stage=llm) — Repo contains only 1 file: index.html, with size_kb=9 (too small to confidently indicate a real habit tracker implementation).
- **false_negative** `opennsource/habit-tracker`: gt=`habit` vs pred=`rejected` (conf=0.18, stage=llm) — Repo contains only 2 files: index.html and README.md (32 KB total).
- **false_positive** `sthits123/financy.ai`: gt=`rejected` vs pred=`expense` (conf=0.74, stage=llm) — Repo description is "Expense-tracker" and search hints indicate expense.
- **false_negative** `Prabhattiwary/TASK-1`: gt=`expense` vs pred=`rejected` (conf=0.98, stage=llm) — Only 2 files present: `index.html` and `README.md`
- **false_positive** `Jannatul-Ferdows-Modina/expense-core`: gt=`rejected` vs pred=`expense` (conf=0.9, stage=llm) — Repository is explicitly titled/README says "Expense Tracker capstone — core" and contains expense-specific domain functions like validateExpense, filterExpenses, totalOf, budgetStatus.
- **false_negative** `sudasudakshina-sketch/Expense-tracker`: gt=`expense` vs pred=`rejected` (conf=0.8, stage=llm) — Repo has only 2 files: index.html and Sudakshina.java (very small size_kb: 7), insufficient to confirm a standalone expense tracking app.

## Config: `cascade:openai:gpt-6-luna@low->openai:gpt-6.1-terra@low`

- **Strict verified+category:** TP=145, FP=3, FN=3, TN=49, wrong_category=0
- **Cost:** total $0.08977 | $0.4488 / 1 000 repos | est. monthly: $1.35 (100/day), $2.69 (200/day)
- **Prefilter:** dropped 40/200 (20.0%), false rejections=0, LLM calls=160, escalated=56

### Per-Category Metrics

| Category | Support | Precision | Recall | F1 |
|---|---:|---:|---:|---:|
| habit | 40 | 100.0% | 100.0% | 100.0% |
| expense | 52 | 98.1% | 100.0% | 99.1% |
| todo | 56 | 96.4% | 94.6% | 95.5% |

### Confusion Matrix (rows = ground truth, cols = predicted)

| Actual \ Pred | habit | expense | todo | rejected |
|---|---:|---:|---:|---:|
| habit | 40 | 0 | 0 | 0 |
| expense | 0 | 52 | 0 | 0 |
| todo | 0 | 0 | 53 | 3 |
| rejected | 0 | 1 | 2 | 49 |

### Confidence Threshold Sweep

| Threshold | Auto-Verified | Auto-Ver Precision | Verified Coverage | Human Review Queue | >= 95% Gate |
|---:|---:|---:|---:|---:|---|
| 0.50 | 148 | 98.0% | 98.0% | 0 (0.0%) | PASS |
| 0.60 | 148 | 98.0% | 98.0% | 0 (0.0%) | PASS |
| 0.70 | 135 | 98.5% | 89.9% | 14 (7.0%) | PASS |
| 0.75 | 125 | 100.0% | 84.5% | 24 (12.0%) | PASS |
| 0.80 | 115 | 100.0% | 77.7% | 34 (17.0%) | PASS |
| 0.85 | 102 | 100.0% | 68.9% | 47 (23.5%) | PASS |
| 0.90 | 88 | 100.0% | 59.5% | 63 (31.5%) | PASS |
| 0.95 | 79 | 100.0% | 53.4% | 76 (38.0%) | PASS |

### Top Errors (6 of 6)

- **false_positive** `fikadusanyi-ux/expense-tracker`: gt=`rejected` vs pred=`expense` (conf=0.6, stage=llm_cascade) — Repository name and README identify an expense tracker.
- **false_negative** `Arkadipta/BackLog`: gt=`todo` vs pred=`rejected` (conf=0.62, stage=llm_cascade) — The description says TODO app, but the listed shared source files focus on database, platform, ordering, and sync infrastructure.
- **false_negative** `alextsc2014/todo`: gt=`todo` vs pred=`rejected` (conf=0.86, stage=llm) — The repository contains only index.html, mockup.html, and CLAUDE.md; no application source files are listed.
- **false_positive** `Fatima-Ahmad-05/TodoApp`: gt=`rejected` vs pred=`todo` (conf=0.72, stage=llm_cascade) — Repository name identifies it as a todo app.
- **false_negative** `rizqiyumnaaa-ops/TodoApp`: gt=`todo` vs pred=`rejected` (conf=0.93, stage=llm_cascade) — README describes task screens and Firebase configuration in `Screens/` and `config/firebase.js`, but those files are absent.
- **false_positive** `Kiko01010/todo-app`: gt=`rejected` vs pred=`todo` (conf=0.72, stage=llm_cascade) — Repository name identifies a todo app; app.py is a Python application entrypoint.
