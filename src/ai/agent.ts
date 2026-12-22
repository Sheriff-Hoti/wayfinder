import { OpenAiClient, OpenAiLanguageModel } from "@effect/ai-openai-compat"
import { agentTools, type createAgent } from "@ui-sdk/core/agent"
import { Context, Effect, Layer, Option, type Redacted, Schema, SubscriptionRef } from "effect"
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
  readonly id: number
  readonly kind: "command" | "step" | "answer" | "problem"
  readonly text: string
}
export type AgentState = { readonly running: boolean; readonly log: ReadonlyArray<LogEntry> }

// ui-sdk's bridge to the components on the page.
export class Page extends Context.Service<
  Page,
  Pick<ReturnType<typeof createAgent>, "snapshot" | "query" | "act">
>()("wayfinder/ai/Page") {}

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

const describeAct = (
  input: unknown,
  result: { readonly error?: string | { readonly message: string } | undefined },
) => {
  const steps = Option.match(Schema.decodeUnknownOption(ActInput)(input), {
    onNone: () => "Tried a step the page doesn't understand",
    onSome: ({ steps }) =>
      steps.map(({ ref, action, args }) => [action, ref, ...(args ?? []).map((arg) => JSON.stringify(arg))].join(" ")).join(", "),
  })
  if (!result.error) return steps
  return `${steps}. Failed: ${typeof result.error === "string" ? result.error : result.error.message}`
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
    // Interrupt it to stop the command.
    run(command: string): Effect.Effect<void>
  }
>()("wayfinder/ai/Agent") {
  static readonly layer = Layer.effect(
    Agent,
    Effect.gen(function* () {
      const connection = yield* Connection
      const page = yield* Page
      const http = yield* HttpClient.HttpClient
      const chat = yield* Chat.fromPrompt([{ role: "system", content: system }])
      const state = yield* SubscriptionRef.make<AgentState>({ running: false, log: [] })

      const add = (kind: LogEntry["kind"], text: string) =>
        SubscriptionRef.update(state, (current) => ({ ...current, log: [...current.log, { id: current.log.length, kind, text }] }))

      // A call the page can't take goes back to the model as an error it can correct.
      const attempt = <A>(call: (signal: AbortSignal) => Promise<A>) =>
        Effect.tryPromise({ try: call, catch: (error) => ({ error: String(error) }) }).pipe(
          Effect.catch((error) => Effect.succeed(error)),
        )

      const tools = toolkit.toLayer({
        snapshot: () => Effect.andThen(add("step", "Looked at the page"), attempt(async () => page.snapshot())),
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
        yield* Effect.gen(function* () {
          let prompt: string | [] = command
          for (let request = 0; request < maxRequests; request++) {
            const reply = yield* chat.generateText({ prompt, toolkit })
            const text = reply.text.trim()
            if (text) yield* add("answer", text)
            if (reply.toolCalls.length === 0) {
              if (!text || reply.finishReason !== "stop") yield* add("problem", "The model's reply broke off. Try again.")
              return
            }
            // The chat already holds the command and the tool results.
            prompt = []
          }
          yield* add("problem", `Stopped after ${maxRequests} requests to the model.`)
        }).pipe(Effect.provide([languageModel, tools]))
      })

      const explain = Effect.fnUntraced(function* (error: AiError.AiError) {
        const reason = error.reason
        if (reason._tag === "AuthenticationError" && reason.kind === "InvalidKey") {
          const problem = "OpenRouter no longer accepts this connection. Connect again."
          yield* connection.disconnect(problem)
          return yield* add("problem", problem)
        }
        if (reason._tag === "ToolNotFoundError" || reason._tag === "ToolParameterValidationError") {
          return yield* add("problem", `The model made a mistake. ${reason.message}`)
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
        const free = yield* SubscriptionRef.modify(state, (current) => [!current.running, { ...current, running: true }])
        if (!free) return
        yield* add("command", command)
        yield* operate(command, connected.key).pipe(
          Effect.catch(explain),
          Effect.catchDefect((defect) => add("problem", `Something went wrong. ${defect}`)),
          Effect.onInterrupt(() => add("problem", "Stopped.")),
          Effect.ensuring(SubscriptionRef.update(state, (current) => ({ ...current, running: false }))),
        )
      })

      return Agent.of({ state, run })
    }),
  )
}
