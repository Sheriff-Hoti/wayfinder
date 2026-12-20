# Wayfinder

Demo pages built from accessible UI SDK components. A later phase adds an in-browser LLM that operates these pages through UI SDK's agent bridge (`@ui-sdk/react/agent`), so every control has a stable, human-readable label.

## Stack

- Next.js 16 (App Router, Turbopack, Cache Components), React 19, TypeScript strict
- Tailwind CSS 4 for layout
- Vercel UI SDK (`@ui-sdk/react` + `@ui-sdk/core`, pinned beta) for every interactive component, styled with its default `web.css`
- Effect 4 Schema for form validation and data models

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
    layout.tsx         header nav, main area, right-side command panel placeholder
    contact/           contact form
  components/ui/       shared UI SDK wrappers (labelled form fields, nav link)
  data/                mock data and Effect Schema models
  lib/validate.ts      decodes FormData with an Effect Schema into a value or per-field errors
```

## Conventions

- Forms validate only with Effect Schema (`noValidate` on the form), and errors show inline through UI SDK `Field`.
- Use UI SDK parts, never bare `<button>`/`<input>`, so the agent bridge can see them.
- UI SDK docs for the installed version live in `node_modules/@ui-sdk/react/docs/` (start at `llms.txt`).
