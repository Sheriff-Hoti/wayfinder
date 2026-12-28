# Wayfinder

Demo pages built from accessible UI SDK components. The command panel lets an AI agent operate them through UI SDK's agent bridge (`@ui-sdk/react/agent`), so every control has a stable, human-readable label.

There is no server or API key to set up: each person connects their own OpenRouter account, and the browser calls a free model directly. The key stays in page memory, so a reload disconnects ([why](docs/adr/0001-browser-talks-directly-to-openrouter.md)).

## Stack

- Next.js 16 (App Router, Turbopack, Cache Components), React 19, TypeScript strict
- Tailwind CSS 4 for layout
- Vercel UI SDK (`@ui-sdk/react` + `@ui-sdk/core`, pinned beta) for every interactive component, styled with shadcn/ui's UI SDK components (`components.json`, preset `b3yNDdip04`)
- Effect 4 for the OpenRouter login and the agent loop, with `@effect/ai-openai-compat` as the model client

## Run it

```sh
pnpm install
pnpm dev     # http://localhost:3000
pnpm build
pnpm lint
pnpm test    # node --test on src/**/*.test.ts
```

## Folder structure

```
src/
  app/                 routes; pages are server components, interactive parts are "use client" files next to them
    layout.tsx         header nav, main area, command panel (on the right, or a bar at the bottom of small screens)
    connect/           where OpenRouter sends people back to after they approve
    contact/ signup/ settings/ products/ dashboard/   one folder per demo page
  ai/                  Effect services: `Connection` (OpenRouter login and key) and `Agent` (runs a command); `browser.ts` is what React uses
  components/ui/       shadcn/ui components on UI SDK (add more with `pnpm dlx shadcn@latest add <name>`), plus nav link and password input
  data/                mock data
```

## Conventions

- Forms use native constraints (`required`, `type="email"`, `minLength`) on UI SDK controls inside `Field`; `FieldError` with `match` shows the message inline instead of the browser bubble.
- Use UI SDK parts, never bare `<button>`/`<input>`, so the agent bridge can see them.
- UI SDK docs for the installed version live in `node_modules/@ui-sdk/react/docs/` (start at `llms.txt`).
