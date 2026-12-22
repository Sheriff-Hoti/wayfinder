import { OpenAiClient, OpenAiLanguageModel } from "@effect/ai-openai-compat"
import { agentTools, type createAgent } from "@ui-sdk/core/agent"
import { Context, Effect, Exit, Layer, Option, type Redacted, Ref, Schema, Stream, SubscriptionRef } from "effect"
import { type AiError, Chat, Tool, Toolkit } from "effect/ai"
import { HttpClient } from "effect/http"
import { Connection, openRouterApi } from "./connection.ts"

const model = "google/gemma-4-31b-it:free"
// One command may use at most this many of the person's free daily requests.
const maxRequests = 8

const system = `You operate the Wayfinder website for the person using it, through the tools you are given.
Open a page by pressing its link in the main navigation, by name.
Do only what the person asked. When you are done, say what you did in one short sentence.
If something needs the person, or can't be done, say so plainly.`

export type LogEntry = {
  readonly kind: "command" | "step" | "answer" | "problem"
  readonly text: string
}
export type AgentState = { readonly running: boolean; readonly log: ReadonlyArray<LogEntry> }

/** ui-sdk's bridge to the components on the page. */
export class Page extends Context.Service<
  Page,
  Pick<ReturnType<typeof createAgent>, "snapshot" | "query" | "act">
>()("wayfinder/Page") {}

const toolkit = Toolkit.make(
  ...agentTools.map(({ name, description, inputSchema }) =>
    Tool.dynamic(name, { description, parameters: inputSchema, success: Schema.Unknown }),
  ),
)

const ActInput = Schema.Struct({
  steps: Schema.Array(
    Schema.Struct({
      ref: Schema.String,
      action: Schema.String,
      args: Schema.optional(Schema.Array(Schema.Unknown)),
    }),
  ),
})

const describeAct = (input: unknown, result: object) => {
  const steps = Option.match(Schema.decodeUnknownOption(ActInput)(input), {
    onNone: () => "Tried a step the page doesn't understand",
    onSome: ({ steps }) =>
      steps.map(({ ref, action, args }) => [action, ref, ...(args ?? []).map((arg) => JSON.stringify(arg))].join(" ")).join(", "),
  })
  const error = "error" in result ? result.error : undefined
  if (!error) return steps
  return `${steps}. Failed: ${typeof error === "object" && "message" in error ? error.message : error}`
}

const decodeErrorBody = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      error: Schema.Struct({
        message: Schema.String,
        // What the model's provider said, when it was the provider that failed.
        metadata: Schema.optional(Schema.Struct({ raw: Schema.optional(Schema.String) })),
      }),
    }),
  ),
)

export class Agent extends Context.Service<
  Agent,
  {
    readonly state: SubscriptionRef.SubscriptionRef<AgentState>
    /** Carries out one command. Interrupt it to stop. */
    run(command: string): Effect.Effect<void>
  }
>()("wayfinder/Agent") {
  static readonly layer = Layer.effect(
    Agent,
    Effect.gen(function* () {
      const connection = yield* Connection
      const page = yield* Page
      const http = yield* HttpClient.HttpClient
      const chat = yield* Chat.fromPrompt([{ role: "system", content: system }])
      const state = yield* SubscriptionRef.make<AgentState>({ running: false, log: [] })

      const add = (kind: LogEntry["kind"], text: string) =>
        SubscriptionRef.update(state, (current) => ({ ...current, log: [...current.log, { kind, text }] }))

      // A call the page can't take goes back to the model as an error it can correct.
      const attempt = <A>(call: (signal: AbortSignal) => Promise<A>) =>
        Effect.tryPromise({ try: call, catch: (error) => ({ error: String(error) }) }).pipe(
          Effect.catch((error) => Effect.succeed(error)),
        )

      const tools = toolkit.toLayer({
        snapshot: () => Effect.as(add("step", "Looked at the page"), page.snapshot()),
        query: (input: unknown) =>
          Effect.andThen(
            add("step", "Searched the page"),
            attempt(async () => page.query(input as Parameters<typeof page.query>[0])),
          ),
        act: (input: unknown) =>
          attempt(async (signal) => page.act(input as Parameters<typeof page.act>[0], { signal })).pipe(
            Effect.tap((result) => add("step", describeAct(input, result))),
          ),
      })

      const operate = Effect.fnUntraced(function* (command: string, key: Redacted.Redacted<string>) {
        const languageModel = OpenAiLanguageModel.layer({ model, config: { strictJsonSchema: false } }).pipe(
          Layer.provide(OpenAiClient.layer({ apiKey: key, apiUrl: openRouterApi })),
          Layer.provide(Layer.succeed(HttpClient.HttpClient, http)),
        )
        let answer = ""
        let finish: string | undefined
        yield* chat.streamText({ prompt: command, toolkit, maxSteps: maxRequests }).pipe(
          Stream.runForEach((part) =>
            Effect.sync(() => {
              if (part.type === "text-delta") answer += part.delta
              if (part.type === "finish") finish = part.reason
            }),
          ),
          Effect.provide([languageModel, tools]),
        )
        if (answer.trim()) yield* add("answer", answer.trim())
        if (finish === "tool-calls") yield* add("problem", `Stopped after ${maxRequests} requests to the model.`)
        else if (finish !== "stop" || !answer.trim()) yield* add("problem", "The model's reply broke off. Try again.")
      })

      const explain = Effect.fnUntraced(function* (error: AiError.AiError) {
        const reason = error.reason
        if (reason._tag === "AuthenticationError" && reason.kind === "InvalidKey") {
          const problem = "OpenRouter no longer accepts this connection. Connect again."
          yield* connection.disconnect(problem)
          return yield* add("problem", problem)
        }
        const body = "http" in reason ? decodeErrorBody(reason.http?.body) : Option.none()
        yield* add(
          "problem",
          Option.match(body, {
            onNone: () => `The model couldn't be reached. ${reason.message}`,
            onSome: ({ error }) => `OpenRouter: ${error.metadata?.raw ?? error.message}`,
          }),
        )
      })

      const run = Effect.fn("Agent.run")(function* (command: string) {
        const connected = yield* SubscriptionRef.get(connection.state)
        if (connected._tag !== "Connected") return
        yield* add("command", command)
        const before = yield* Ref.get(chat.history)
        yield* SubscriptionRef.update(state, (current) => ({ ...current, running: true }))
        yield* operate(command, connected.key).pipe(
          Effect.onExit((exit) =>
            Effect.gen(function* () {
              // A half-finished exchange has tool calls without results, which the next request would be rejected for.
              if (Exit.isFailure(exit)) yield* Ref.set(chat.history, before)
              if (Exit.hasInterrupts(exit)) yield* add("problem", "Stopped.")
              yield* SubscriptionRef.update(state, (current) => ({ ...current, running: false }))
            }),
          ),
          Effect.catch(explain),
        )
      })

      return Agent.of({ state, run })
    }),
  )
}
