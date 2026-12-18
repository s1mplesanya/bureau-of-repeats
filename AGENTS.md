# Бюро повторений / Bureau of Repeats

Ориентируйся на PLAN.md и README. Публичные числа относятся к известным подтверждённым GitHub-репозиториям, а не ко всем приложениям. Дата создания берётся из источника, сутки UTC. Один GitHub ID учитывается один раз, категория одна, учебные реализации допустимы, AI-коуч — дополнительный тег. AI-происхождение: confirmed_platform, self_declared или unknown. Не выводи fixtures в production.

Ключи Supabase service role и GitHub хранятся в локальных env, Vercel и секретах Actions. Публичные данные доступны через ограниченную функцию чтения. Операции админки проверяют пользователя на сервере. Чужой код не выполняй. Не выполняй git commit или push без явного разрешения.

UI-текст держи в словарях. Проверяй RU и EN, узкие экраны, клавиатуру и reduced motion. Запускай npm run lint, npm run typecheck, npm test и npm run build.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
