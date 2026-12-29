# Wayfinder

**[Open the live site](https://wayfinder-ruddy-five.vercel.app)**

Demo pages built from accessible UI SDK components. The command panel lets an AI agent operate them through UI SDK's agent bridge (`@ui-sdk/react/agent`), so every control has a stable, human-readable label.

There is no server or API key to set up: each person connects their own OpenRouter account, and the browser calls a free model directly. The key stays in page memory, so a reload disconnects ([why](docs/adr/0001-browser-talks-directly-to-openrouter.md)).

![The agent has filled in the contact form, and the command panel lists each step it took](docs/screenshots/contact-form.png)

## What it can do

Connect OpenRouter in the command panel, then type a command or speak it (in browsers with speech recognition). The agent opens pages, fills in forms and answers questions about what's on the page. The home page has examples to try.

**It asks before final actions.** Sending the contact form, creating an account and resetting the dashboard wait for your approval.

![A dialog asks "Let the agent do this? Resets every dashboard statistic to zero." with Stop, Refuse and Approve buttons](docs/screenshots/approval.png)

![After approval, the dashboard statistics are zero and the agent says what it did](docs/screenshots/dashboard-reset.png)

**It shows its work.** Expand a step to see exactly what the model received. The agent can fill in email fields but can't read them back.

![An expanded step shows the data the model received](docs/screenshots/what-the-agent-saw.png)

**It works on small screens.** The panel shrinks to a bar that shows the latest answer, and expands when you need it.

<p>
  <img src="docs/screenshots/small-screen-bar.png" width="300" alt="On a small screen, a bar at the bottom shows the agent's answer">
  <img src="docs/screenshots/small-screen-panel.png" width="300" alt="The command panel expanded over the page on a small screen">
</p>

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
pnpm test    # node --test on src/**/*.test.{ts,tsx}
```

## Folder structure

```
src/
  app/                 routes; pages are server components, interactive parts are "use client" files next to them
    layout.tsx         header nav, main area, command panel (on the right, or a bar at the bottom of small screens)
    connect/           where OpenRouter sends people back to after they approve
    contact/ signup/ settings/ products/ dashboard/   one folder per demo page
  ai/                  Effect services: `Connection` (OpenRouter login and key) and `Agent` (runs a command), and `speech.ts` (listens to the microphone); `browser.ts` has the atoms and functions React uses
  components/ui/       shadcn/ui components on UI SDK (add more with `pnpm dlx shadcn@latest add <name>`), plus nav link and password input
  data/                mock data
```

## Conventions

- Forms use native constraints (`required`, `type="email"`, `minLength`) on UI SDK controls inside `Field`; `FieldError` with `match` shows the message inline instead of the browser bubble.
- Use UI SDK parts, never bare `<button>`/`<input>`, so the agent bridge can see them.
- UI SDK docs for the installed version live in `node_modules/@ui-sdk/react/docs/` (start at `llms.txt`).
