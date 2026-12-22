# Running an LLM agent loop in the browser with Effect v4

Researched 2026-12-21 against the installed `effect@4.2.1` (`node_modules/effect`) and the `Effect-TS/effect` repo at the `4.2.1` tags. Unless marked otherwise, paths are relative to `node_modules/effect/`.

## TL;DR

- **The AI layer is in core.** `effect/ai` ships `LanguageModel`, `Chat`, `Tool`, `Toolkit`, `Prompt`, `Response`, `AiError`, `McpClient` and more (`src/ai/`). It is provider-agnostic and runs anywhere `fetch` runs. Every module is marked `@stability unstable`.
- **Plugging in an in-browser model takes one function call.** Wrap the engine (WebLLM, transformers.js, the Chrome Prompt API and so on) with `LanguageModel.make({ generateText, streamText })` and provide it as a `Layer`. The sketch below does this, passes `tsc`, and ran against a fake engine.
- **You write the loop yourself, a few lines.** Each `generateText` call is one model step, and it runs the tool handlers for that step. `Chat` adds the tool calls and results to its history, so the loop is "call again until `toolCalls` is empty". Upstream's own example does exactly this (`ai-docs/src/71_ai/30_chat.ts:501-520`).
- **Browser APIs are in `@effect/platform-browser`, which is not installed.** It has `Permissions`, `Clipboard`, `Geolocation`, `BrowserKeyValueStore` (localStorage, sessionStorage, IndexedDB), IndexedDB, `BrowserWorker` and `BrowserWorkerRunner`, `BrowserHttpClient`, `BrowserSocket`, `BrowserStream` and `BrowserRuntime`. Core `effect` already has `FetchHttpClient`, `KeyValueStore.layerStorage`, `Stream.fromEventListener` and the worker protocol.
- **For React, use `@effect/atom-react` (not installed) or a `ManagedRuntime`.** The atom package works with core `effect/reactivity` `Atom.runtime(layer)` and `runtime.fn(...)`. A module-level `ManagedRuntime.make(AppLayer)` works today with no new dependency.

## 1. Effect AI in v4: what exists

| Module | What it is | Source |
|---|---|---|
| `LanguageModel` | Service with `generateText`, `generateObject` (Schema-decoded), `streamText` (a `Stream` of parts) | `src/ai/LanguageModel.ts:107-240` |
| `LanguageModel.make` | **Provider constructor**: you supply `generateText(ProviderOptions)` returning encoded parts, and `streamText(ProviderOptions)` returning a stream of encoded parts | `src/ai/LanguageModel.ts:890-915` |
| `ProviderOptions` | What your provider receives: the normalised `prompt`, the `tools`, `toolChoice`, `responseFormat` (text or json plus a schema), the tracing `span` | `src/ai/LanguageModel.ts:780-870` |
| `Tool.make` / `Toolkit.make` / `toolkit.toLayer` | Tools have Schema `parameters` and `success` (and optionally `failure`), `failureMode: "error" \| "return"`, and `needsApproval` | `src/ai/Tool.ts:1583`, `:293`; `src/ai/Toolkit.ts:739`; example `ai-docs/src/71_ai/20_tools.ts` |
| `Tool.getJsonSchema` / `Tool.getDescription` | Turn a tool into JSON Schema for a model that needs it (a custom provider does) | `src/ai/Tool.ts:2144`, `:2097` |
| `Chat` | Stateful session: `history: Ref<Prompt>`, `generateText`, `streamText`, `generateObject`, `export` and `exportJson`, `fromPrompt` and `fromJson` | `src/ai/Chat.ts:125-440`, `:677`, `:766` |
| `Chat.Persistence` / `Chat.layerPersisted` | Persisted chats on top of a `BackingPersistence`, so they can be stored in IndexedDB (see §3) | `src/ai/Chat.ts:808-900`, `:1062` |
| `ExecutionPlan` + `Effect.withExecutionPlan` | Try provider A N times, then fall back to provider B (for example the in-browser model, then a remote one) | `ai-docs/src/71_ai/10_language-model.ts:45-56`, `src/Effect.ts:8854` |
| `AiError` | Tagged error with a Schema `reason` union, built with `AiError.make` | `src/ai/AiError.ts:1680`, `:1793` |
| Also present | `EmbeddingModel`, `Tokenizer`, `McpClient`/`McpServer`, `AgUi` (AG-UI protocol events from `streamText`), `Skill`, `TranscriptionModel` | `src/ai/` |

**Providers are separate packages, and none is installed.** At 4.2.1 the repo has `@effect/ai-openai`, `ai-anthropic`, `ai-openai-compat`, `ai-openrouter`, `ai-amazon-bedrock` and `ai-cloudflare`, plus a `typesafe` package (`gh api repos/Effect-TS/effect/contents/packages/ai`). They talk HTTP through `HttpClient`, so they run in the browser with `FetchHttpClient.layer` (`src/http/FetchHttpClient.ts:257`). In `ai-openai-compat`, `apiKey` is optional and `apiUrl` can be changed (`packages/ai/openai-compat/src/OpenAiClient.ts:99-100,149-151` at tag `@effect/ai-openai-compat@4.2.1`). So from the browser, point it at your own Next.js route that holds the key. Do not ship a key to the client.

**There is no in-browser provider (WebGPU, Gemma or Chrome Prompt API).** You write that one with `LanguageModel.make`. The engine's own API is outside this research. Check the WebLLM, transformers.js or Chrome docs for how each handles tool calling.

### Is the loop automatic?

No. The loop is not automatic, but each step's tools are. `generateText` with a `toolkit` makes **one** provider call, decodes it, then runs the handlers for every tool call. Handlers run concurrently, `"unbounded"` by default, and the results come back in the same response (`src/ai/LanguageModel.ts:1154-1370`, `resolveToolCalls` at `:2423`). It does not call the model again with the results. `Chat.generateText` appends the assistant tool calls and the tool results to `history`. Your loop just calls again with `prompt: []` until there are no tool calls (`ai-docs/src/71_ai/30_chat.ts:491-520`). I checked this at runtime: the second model call received 4 messages, against 2 on the first.

Other controls:
- `disableToolCallResolution: true` sends the tool definitions but runs no handlers (`LanguageModel.ts:315-324`). Use it when the UI must confirm before a tool runs.
- Or set `needsApproval` on a tool (`Tool.ts:283-293`). The response then contains a `tool-approval-request` part, and approvals and denials are read back from the history (`LanguageModel.ts:2445-2470`). This is the built-in "ask the user for permission" hook.

## 2. Effect primitives you'd use for the loop

| Need | API | Source |
|---|---|---|
| Wrap a Promise API with cancellation | `Effect.tryPromise({ try: (signal) => ..., catch })`. Interruption aborts the `signal`, but the operation only stops if it observes that signal | `src/Effect.ts:1527`, `:1406-1416` |
| Wrap a callback API | `Effect.callback`; `Stream.callback(queue => ...)` for multi-value sources (token callbacks) | `src/Stream.ts:774` |
| DOM events as a stream | `Stream.fromEventListener` | `src/Stream.ts:1526` |
| Web `ReadableStream` in and out | `Stream.fromReadableStream`, `Stream.toReadableStream` | `src/Stream.ts:1353`, `:20476` |
| Cancel a run (a Stop button) | `Fiber.interrupt`; `Stream.interruptWhen`; `Effect.runPromise(eff, { signal })` (`RunOptions.signal`) | `src/Fiber.ts:423`, `src/Stream.ts:17526`, `src/Effect.ts:19470-19475` |
| Retry or timeout a model step | `Effect.retry({ schedule: Schedule.exponential(...), times })`, `Effect.timeout` | `src/Effect.ts:8064`, `:9290`; `src/Schedule.ts:1065` |
| Tool parameters and structured output | `Schema` for `Tool.make` parameters and `generateObject({ schema })` | `ai-docs/src/71_ai/10_language-model.ts:103-116` |
| Swap providers (in-browser, remote or a fake in tests) | `Context.Service` + `Layer`; `LanguageModel.LanguageModel` is the service key | `src/ai/LanguageModel.ts:78`; example at `:44-73` |
| Load and unload the model or a worker | `Effect.acquireRelease` in a layer. The finalizer runs on `ManagedRuntime.dispose` or interruption | `src/Effect.ts:14268`; `ai-docs/src/01_effect/05_resources/10_acquire-release.ts` |
| Background fibers | `Effect.forkChild` / `forkScoped` / `forkDetach`; `FiberSet` and `FiberMap` | `src/Effect.ts:19046`, `:19296`, `:19354` |

## 3. Browser platform support

**In core `effect` (installed):**
- `FetchHttpClient.layer`: an `HttpClient` built on global `fetch` (`src/http/FetchHttpClient.ts:257`).
- `KeyValueStore.layerStorage(() => localStorage)` (`src/persistence/KeyValueStore.ts:1022`), and `Persistence.layerKvs` / `layerBackingKvs` on top of it (`src/persistence/Persistence.ts:1177`, `:1079`).
- The worker protocol: `effect/workers` `Worker`, `WorkerRunner` and `Transferable` (platform-neutral, `src/workers/Worker.ts:1-12`). Also RPC over workers: `RpcClient.layerProtocolWorker` and `RpcServer.layerProtocolWorkerRunner` (`src/rpc/RpcClient.ts:1796`, `src/rpc/RpcServer.ts:1858`).
- `Atom.kvs` and `Atom.searchParam` for stored or URL-backed state (`src/reactivity/Atom.ts:2830`, `:2907`).
- No `Clipboard`, `Permissions` or `Geolocation` service in core. Core's own docs wrap the clipboard ad hoc: `Effect.tryPromise(() => navigator.clipboard.writeText(url))` (`src/ui/Command.ts:66`).

**In `@effect/platform-browser@4.2.1` (repo `packages/platform/browser/src/`, not installed).** The official v4 docs name it as the browser platform package but don't document it (https://effect.website/docs/v4/platform/introduction).

| Module | Provides |
|---|---|
| `Permissions` | `Permissions.query(name)` wraps `navigator.permissions.query` in `Effect.tryPromise`, with `PermissionsError` (`InvalidStateError` or `TypeError`) (`Permissions.ts:29-43,139-154`). Query only, no `request` |
| `Clipboard` | read and write text, `ClipboardItem`, a `Blob`, and clear (`Clipboard.ts:1-11`) |
| `Geolocation` | current position, plus `watchPosition` as a `Stream` with a sliding buffer; errors `PermissionDenied`, `PositionUnavailable` and `Timeout` (`Geolocation.ts:1-12,233`) |
| `BrowserKeyValueStore` | `layerLocalStorage`, `layerSessionStorage`, `layerIndexedDb({ database })` (`BrowserKeyValueStore.ts:27,38,69`) |
| `BrowserPersistence` | IndexedDB `BackingPersistence` and `Persistence` layers, which can back `Chat.layerPersisted` (`BrowserPersistence.ts:43,87`) |
| `IndexedDb*` | typed IndexedDB with versioned migrations and a query builder (`IndexedDbDatabase.ts:1-12`) |
| `BrowserWorker` | `layer(spawn: id => Worker \| SharedWorker \| MessagePort)`. Closing the scope sends a close message but does **not** terminate dedicated workers (`BrowserWorker.ts:25-48`) |
| `BrowserWorkerRunner` | `layer` (uses `self`) and `layerMessagePort` for code inside the worker (`BrowserWorkerRunner.ts:192,203`) |
| `BrowserHttpClient` | re-exports fetch, and adds `layerXMLHttpRequest` (`BrowserHttpClient.ts:1-14,494`) |
| `BrowserSocket` | `layerWebSocket(url)` (`BrowserSocket.ts:40`) |
| `BrowserStream` | `fromEventListenerWindow` and `fromEventListenerDocument` (`BrowserStream.ts:27,50`) |
| `BrowserRuntime` | `runMain` that interrupts the main fiber on `pagehide` (`BrowserRuntime.ts:1-9,38`) |
| `BrowserCrypto` | present (`src/` listing), not read |

**What you would still wrap yourself.** Asking for a permission (as opposed to querying it), WebGPU adapter and device setup, `navigator.storage.persist()` and `estimate()`, and the model engine itself. Each is a few lines with `Effect.tryPromise` (passing the `signal` where the API takes one) or `Effect.acquireRelease` (for anything that needs cleanup).

**Worker pattern for heavy in-browser inference.** Run the engine inside a Web Worker behind an `RpcServer`, using `layerProtocolWorkerRunner` with `BrowserWorkerRunner.layer`. On the page, implement `LanguageModel.make` by calling that RPC client through `layerProtocolWorker` with `BrowserWorker.layer`. This keeps WebGPU work off the main thread. I did not build or verify this combination.

## 4. React integration

- **No new dependency: `ManagedRuntime`.** Use `const runtime = ManagedRuntime.make(AppLayer)` at module level in a `"use client"` file, then `runtime.runPromise(effect, { signal })` from event handlers, and `runtime.dispose()` to run finalizers such as unloading the model (`src/ManagedRuntime.ts:325`; `ai-docs/src/04_integration/10_managed-runtime.ts:67-125`). The runtime run of the sketch below used this, and `dispose` called `unload`.
- **Official bindings: `@effect/atom-react@4.2.1`** (repo `packages/atom/react`, not installed). It exports `RegistryProvider` and the hooks `useAtomValue`, `useAtom`, `useAtomSet`, `useAtomSuspense`, `useAtomRefresh` and `useAtomSubscribe` (`packages/atom/react/src/Hooks.ts:143-582`, `RegistryContext.ts:84`). It pairs with core `effect/reactivity`:
  - `Atom.runtime(layer)` (`src/reactivity/Atom.ts:837-842,970`)
  - `runtime.fn(...)`, a writable atom that runs an Effect or Stream and exposes an `AsyncResult` (`Atom.ts:1350`)
  - `Atom.Interrupt`, which you write to cancel the run (`Atom.ts:1332`)

  Sketch, not compiled because the package is absent: `const rt = Atom.runtime(AppLayer); const askAtom = rt.fn((q: string) => Effect.gen(function*() { return yield* (yield* Agent).ask(q) }))`, then `const [result, ask] = useAtom(askAtom)` in the component.

## 5. Minimal agent loop (checked against `effect@4.2.1`)

I checked this file with `tsc --strict` against the installed package. I also ran it under Node with a fake `loadEngine` and a stubbed `navigator.geolocation`. The output was: model call 1 (2 messages) → tool call `GetLocation` → model call 2 (4 messages) → `"You are at 1,2"` → `unloaded` on `dispose`.

```ts
import { Context, Effect, Layer, Schedule, Schema, Stream } from "effect"
import { AiError, Chat, LanguageModel, Prompt, Response, Tool, Toolkit } from "effect/ai"

// --- 1. A custom in-browser provider --------------------------------------
// `Engine` stands in for WebLLM / transformers.js / Chrome Prompt API etc.
interface Engine {
  complete(req: { messages: ReadonlyArray<unknown>; tools: ReadonlyArray<unknown>; signal: AbortSignal }): Promise<{
    text: string
    toolCalls: ReadonlyArray<{ id: string; name: string; arguments: string }>
  }>
  unload(): Promise<void>
}
declare const loadEngine: (modelId: string) => Promise<Engine>

class EngineError extends Schema.TaggedError<EngineError>()("EngineError", { cause: Schema.Defect() }) {}

const toMessages = (prompt: Prompt.Prompt) => prompt.content // map Prompt messages to engine format here

const BrowserModel = (modelId: string) =>
  Layer.effect(
    LanguageModel.LanguageModel,
    Effect.gen(function*() {
      // Scope ties model lifetime to the layer: unload on dispose / interrupt.
      const engine = yield* Effect.acquireRelease(
        Effect.tryPromise({ try: () => loadEngine(modelId), catch: (cause) => new EngineError({ cause }) }),
        (e) => Effect.promise(() => e.unload())
      ).pipe(Effect.orDie)

      const generateText = (options: LanguageModel.ProviderOptions) =>
        Effect.tryPromise({
          try: (signal) =>
            engine.complete({
              messages: toMessages(options.prompt),
              tools: options.tools.map((t) => ({
                name: t.name,
                description: Tool.getDescription(t),
                parameters: Tool.getJsonSchema(t)
              })),
              signal // aborted when the fiber is interrupted
            }),
          catch: (cause) => AiError.make({ module: "BrowserModel", method: "generateText", reason: new AiError.UnknownError({ description: String(cause) }) })
        }).pipe(
          Effect.map((res): Array<Response.PartEncoded> => [
            ...(res.text ? [{ type: "text" as const, text: res.text }] : []),
            ...res.toolCalls.map((c) => ({ type: "tool-call" as const, id: c.id, name: c.name, params: JSON.parse(c.arguments) })),
            { type: "finish" as const, reason: res.toolCalls.length > 0 ? "tool-calls" as const : "stop" as const, usage: { inputTokens: {}, outputTokens: {} } }
          ])
        )

      return yield* LanguageModel.make({
        generateText,
        // shortcut: no token-by-token streaming; the whole answer arrives as one delta
        streamText: (options) =>
          Stream.fromIterableEffect(generateText(options)).pipe(
            Stream.flatMap((part): Stream.Stream<Response.StreamPartEncoded> =>
              part.type === "text"
                ? Stream.make(
                  { type: "text-start", id: "t" },
                  { type: "text-delta", id: "t", delta: part.text },
                  { type: "text-end", id: "t" }
                )
                : Stream.succeed(part as Response.StreamPartEncoded)
            )
          )
      })
    })
  )

// --- 2. Tools ---------------------------------------------------------------
const GetLocation = Tool.make("GetLocation", {
  description: "Get the user's current coordinates",
  parameters: Tool.EmptyParams,
  success: Schema.Struct({ lat: Schema.Number, lon: Schema.Number })
})
const Tools = Toolkit.make(GetLocation)
const ToolsLayer = Tools.toLayer({
  GetLocation: () =>
    Effect.callback<{ lat: number; lon: number }, AiError.AiError>((resume) => {
      navigator.geolocation.getCurrentPosition(
        (p) => resume(Effect.succeed({ lat: p.coords.latitude, lon: p.coords.longitude })),
        (err) => resume(Effect.die(err))
      )
    })
})

// --- 3. The agent loop --------------------------------------------------------
class Agent extends Context.Service<Agent, {
  ask(question: string): Effect.Effect<string, AiError.AiError>
}>()("wayfinder/Agent") {
  static readonly layer = Layer.effect(
    Agent,
    Effect.gen(function*() {
      const toolkit = yield* Tools
      const model = yield* LanguageModel.LanguageModel
      const ask = Effect.fn("Agent.ask")(function*(question: string) {
        const chat = yield* Chat.fromPrompt([
          { role: "system", content: "You are a helpful assistant." },
          { role: "user", content: question }
        ])
        for (let step = 0; step < 8; step++) {
          const res = yield* chat.generateText({ prompt: [], toolkit }).pipe(
            Effect.provideService(LanguageModel.LanguageModel, model),
            Effect.retry({ schedule: Schedule.exponential("200 millis"), times: 2 }),
            Effect.timeout("60 seconds"),
            Effect.catchTag("TimeoutError", (e) => Effect.die(e))
          )
          if (res.toolCalls.length === 0) return res.text
        }
        return "Stopped after 8 steps."
      })
      return Agent.of({ ask })
    })
  ).pipe(Layer.provide(ToolsLayer))
}

export const AppLayer = Agent.layer.pipe(Layer.provide(BrowserModel("gemma-3-1b")))

// In a "use client" module:
// const runtime = ManagedRuntime.make(AppLayer)
// const ctrl = new AbortController()   // Stop button -> ctrl.abort() interrupts the fiber
// runtime.runPromise(Effect.gen(function*() { return yield* (yield* Agent).ask(q) }), { signal: ctrl.signal })
```

Notes:
- `toMessages` is a placeholder. A real provider maps `Prompt` messages to the engine's format: `system` has string content, `user` has text and file parts, `assistant` has text, file, reasoning and tool-call parts, and `tool` has tool-result parts (`src/ai/Prompt.ts:1330-1833`).
- **Token streaming.** For real token streaming, build `streamText` with `Stream.callback` around the engine's token callback. Emit `text-start`, then `text-delta` for each token, then `text-end`, and finally `finish` (`src/ai/Response.ts:489-507`). The UI then uses `chat.streamText(...)` and filters `text-delta` (`ai-docs/src/71_ai/10_language-model.ts:124-133`).
- **Small-model fallback.** For a weak in-browser model, wrap the step in an `ExecutionPlan` so a remote provider can be the fallback (§1).

## Sources

- Installed source: `node_modules/effect/AGENTS.md`, `src/ai/*`, `src/workers/*`, `src/persistence/*`, `src/reactivity/Atom.ts`, `src/rpc/*`, `src/Effect.ts`, `src/Stream.ts`, `src/ManagedRuntime.ts`, `ai-docs/src/71_ai/*`, `ai-docs/src/04_integration/10_managed-runtime.ts`
- GitHub, Effect-TS/effect at the `4.2.1` tags: `packages/platform/browser/src/*`, `packages/atom/react/src/*`, `packages/ai/openai-compat/src/OpenAiClient.ts`; package list under `packages/ai`, `packages/atom`, `packages/platform`
- https://effect.website/docs/v4/platform/introduction. The v4 guides index (https://effect.website/docs/v4/guides) has no AI, browser or React guide yet. https://effect.website/docs/ai/introduction redirects to the **v3** docs (`@effect/ai`), so ignore it for v4.
