# Production Deploy Runbook — Бюро повторений / Bureau of Repeats

Пошаговая инструкция запуска живого прода (Supabase Free + GitHub Actions cron + Vercel Hobby + Umami Cloud). Все шаги бесплатные, кроме OpenAI API (~$0.78/мес при 200 реп/день).

---

## Шаг 1. Supabase Free (~3 мин)

1. Создай проект в [Supabase](https://supabase.com/dashboard) (Free tier).
2. Открой **SQL Editor** и выполни по очереди обе миграции:
   - `supabase/migrations/202611270001_bureau.sql`
   - `supabase/migrations/202612130001_ai_pipeline.sql`
3. *(Рекомендуется)* Прогони в SQL Editor оба транзакционных самотеста (они откатываются через `rollback;` и не оставляют мусорных данных):
   - `scripts/check-database.sql`
   - `scripts/check-ai-migration.sql`
4. Открой **Authentication → Providers → Email** и отключи публичную регистрацию (**Allow new users to sign up = OFF**).
5. В **Authentication → Users → Add user** создай единственного администратора (email + надёжный пароль) и скопируй его **UUID** (`ADMIN_USER_ID`).
6. В **Project Settings → API** скопируй:
   - `Project URL` → `SUPABASE_URL`
   - `anon public` → `SUPABASE_ANON_KEY`
   - `service_role` → `SUPABASE_SERVICE_ROLE_KEY`

---

## Шаг 2. Приватный GitHub-репозиторий + Actions cron (~3 мин)

1. Запушь проект в личный приватный GitHub-репозиторий *(не коммить `.env.local` — он в `.gitignore`)*.
2. В настройках репозитория открой **Settings → Secrets and variables → Actions**:

   **Secrets (вкладка Secrets):**
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `OPENAI_API_KEY`
   - `BUREAU_GITHUB_TOKEN` *(опционально: PAT с read-only public repos; если не задавать, workflow возьмёт встроенный `github.token`)*

   **Variables (вкладка Variables):**
   - `AI_CLASSIFY` = `1`
   - `AUTO_VERIFY` = `1`
   - `LLM_PROVIDER` = `openai`
   - `LLM_MODEL` = `gpt-6-luna`
   - `LLM_REASONING_EFFORT` = `low`
   - `LLM_VERIFY_THRESHOLD` = `0.80`

3. Открой вкладку **Actions → Collect public repositories → Run workflow**, поставь **`backfill = true`** и запусти первый сбор.
4. Убедись, что шаг завершился зелёным и в логе вывел статистику вида:
   `Collected N candidates | prefiltered=... | llm=... | cost=$0.00... | auto_verified=... | auto_rejected=...`
5. Дальше сбор будет запускаться автоматически каждый час на 17-й минуте (`17 * * * *`).

---

## Шаг 3. Vercel Hobby (~2 мин)

1. Импортируй репозиторий в [Vercel](https://vercel.com/new) (Hobby tier).
2. В **Settings → Environment Variables (Production)** добавь:
   - `SITE_URL` = `https://<твой-домен-или-проект.vercel.app>`
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `ADMIN_USER_ID`
   - `LLM_VERIFY_THRESHOLD` = `0.80`
   - `UMAMI_WEBSITE_ID` *(после Шага 4)*
   - *(Опционально `GITHUB_TOKEN` — если будешь добавлять репо вручную через `/admin`)*
   - **`BUREAU_DEMO` не задавай** (или `0`; production-сборка игнорирует демо-флаг).
3. Нажми **Deploy**.

---

## Шаг 4. Umami Cloud Hobby (~2 мин)

1. Создай сайт в [Umami Cloud](https://cloud.umami.is/) с твоим production-доменом.
2. Скопируй **Website ID**, впиши в `UMAMI_WEBSITE_ID` в Vercel (Production) и сделай Redeploy.
3. Проверь, что события `open_register`, `github_source`, `share_click`, `card_download` прилетают с параметром `language` (`ru` / `en`).

---

## Шаг 5. Чеклист приёмки прода (7 дней наблюдений до анонса)

- [ ] Главная (`/`, `/en`) показывает реальное сегодняшнее число без задержки, RU и EN совпадают.
- [ ] `/methodology` и `/en/methodology` показывают статус **«Работает штатно» / «Operational»**, реальное UTC-время последнего сбора, счётчики предфильтра/LLM/стоимости и метрики замороженного `holdout`.
- [ ] `/admin` открывает пограничную очередь (`confidence < 80%`), кнопка «Принять решение AI» работает, `GET /admin/export` отдаёт JSON-правки только авторизованному админу (анониму отдаёт `401`).
- [ ] После 7 дней стабильной работы cron (0 падений, контроль расхода OpenAI < $0.25/неделю) — можно переходить к Итерации 4 (финальный редизайн главной/ленты и анонс по `LAUNCH.md`).
