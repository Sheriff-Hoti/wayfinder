import { OpenAiClient, OpenAiLanguageModel } from "@effect/ai-openai-compat"
import { agentTools, type createAgent } from "@ui-sdk/core/agent"
import { Context, Effect, Layer, Option, type Redacted, Ref, Schedule, Schema, Stream, SubscriptionRef } from "effect"
import { type AiError, Chat, Prompt, Tool, Toolkit } from "effect/ai"
import { HttpClient, HttpClientError, HttpClientRequest, HttpClientResponse } from "effect/http"
import { Connection, openRouterApi } from "./connection.ts"

// Free models are often busy, so OpenRouter tries these in order. Each has a different provider.
const model = "z-ai/glm-5.3:free"
const fallbacks = ["nvidia/nemotron-3.5-lightning:free", "google/gemma-4-31b-it:free"]
// One command may use at most this many of the person's free daily requests.
export const maxRequests = 8

const system = `You operate the Wayfinder website for the person using it, through the tools you are given.
Open a page by pressing its link in the main navigation, by name.
Answer questions from the names and values the tools return.
Do only what the person asked. Take steps marked "confirm" without asking first: the page asks the person to approve them.
If the person says no to a step, don't try it again. When you are done, say what you did in one short sentence.
If something needs the person, or can't be done, say so plainly.`

export type LogEntry = {
  readonly id: number
  readonly kind: "command" | "step" | "answer" | "problem"
  readonly text: string
  readonly models?: string
  // What the model received from a step, as indented JSON.
  readonly seen?: string
}
export type AgentState = {
  readonly running: boolean
  readonly log: ReadonlyArray<LogEntry>
  // Free requests the person's OpenRouter account has left today. Missing when OpenRouter didn't say.
  readonly freeRequestsLeft?: number
}

const KeyInfo = Schema.Struct({
  data: Schema.Struct({ free_model_daily_requests: Schema.Struct({ remaining: Schema.Int }) }),
})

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

// OpenRouter sends a reset time only when the person's own limit is used up. Waiting a moment can't help then.
const canRetry = (error: HttpClientError.HttpClientError) =>
  HttpClient.isTransientError(error) && error.response?.headers["x-ratelimit-reset"] === undefined

const retryTwice = (client: HttpClient.HttpClient) =>
  client.pipe(
    HttpClient.filterStatusOk,
    HttpClient.retry({ while: canRetry, schedule: Schedule.exponential("1 second"), times: 2 }),
  )

const ReportedError = Schema.Struct({
  error: Schema.Struct({
    message: Schema.String,
    // What the model's provider said, when it was the provider that failed.
    metadata: Schema.optional(Schema.Struct({ raw: Schema.optional(Schema.Unknown) })),
  }),
})
// The error is the whole body, or sits beside the partial reply it broke off.
const decodeErrorBody = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Union([ReportedError, Schema.Struct({ choices: Schema.NonEmptyArray(ReportedError) })])),
)

// OpenRouter answers 200 before the model finishes, so a later error arrives inside a successful reply.
const failOnReportedError = HttpClient.transformResponse(
  Effect.tap((response: HttpClientResponse.HttpClientResponse) =>
    Effect.flatMap(response.text, (body) =>
      Option.isNone(decodeErrorBody(body))
        ? Effect.void
        : Effect.fail(
            new HttpClientError.HttpClientError({
              reason: new HttpClientError.StatusCodeError({ request: response.request, response }),
            }),
          ),
    ),
  ),
)

class KeyRejected extends Schema.TaggedError<KeyRejected>()("KeyRejected", {}) {}
class FreeLimitReached extends Schema.TaggedError<FreeLimitReached>()("FreeLimitReached", { message: Schema.String }) {}
class ModelUnavailable extends Schema.TaggedError<ModelUnavailable>()("ModelUnavailable", { message: Schema.String }) {}
class ModelMistake extends Schema.TaggedError<ModelMistake>()("ModelMistake", { message: Schema.String }) {}

type Reason = { readonly message: string; readonly http?: { readonly body?: string } }

// OpenRouter's own explanation, when it sent one.
const explanation = ({ http }: Reason) =>
  Option.map(decodeErrorBody(http?.body), (body) => {
    const { error } = "choices" in body ? body.choices[0] : body
    const raw = error.metadata?.raw
    return `OpenRouter: ${typeof raw === "string" ? raw : error.message}`
  })

const unavailable = (reason: Reason) =>
  new ModelUnavailable({
    message: Option.getOrElse(explanation(reason), () => `The model couldn't be reached. ${reason.message}`),
  })
const mistake = (reason: Reason) => new ModelMistake({ message: `The model made a mistake. ${reason.message}` })

const limitReached = (reset: unknown) => {
  const time = new Date(Number(reset))
  const when = Number.isNaN(time.getTime())
    ? ""
    : ` You get more on ${time.toLocaleString("en-US", { weekday: "long", hour: "numeric", minute: "2-digit" })}.`
  return new FreeLimitReached({ message: `You've used up your free requests for now.${when}` })
}

// Turns the provider's many error reasons into the few this app tells apart.
const nameErrors = <A, R>(effect: Effect.Effect<A, AiError.AiError, R>) =>
  Effect.catchReasons(
    effect,
    "AiError",
    {
      AuthenticationError: (reason) => (reason.kind === "InvalidKey" ? new KeyRejected() : unavailable(reason)),
      RateLimitError: (reason) => {
        const reset = reason.http?.response?.headers["x-ratelimit-reset"]
        if (reset) return limitReached(reset)
        const detail = Option.getOrElse(explanation(reason), () => reason.message)
        return new ModelUnavailable({ message: `All the free models are busy right now. Try again in a minute. ${detail}` })
      },
      ToolNotFoundError: mistake,
      ToolParameterValidationError: mistake,
    },
    unavailable,
  )

export class Agent extends Context.Service<
  Agent,
  {
    readonly state: SubscriptionRef.SubscriptionRef<AgentState>
    // Interrupt it to stop the command.
    run(command: string): Effect.Effect<void>
    // Forgets the log and every earlier command. Does nothing while a command is running.
    readonly clear: Effect.Effect<void>
  }
>()("wayfinder/ai/Agent") {
  static readonly layer = Layer.effect(
    Agent,
    Effect.gen(function* () {
      const connection = yield* Connection
      const page = yield* Page
      const http = yield* HttpClient.HttpClient
      const instructions = Prompt.make([{ role: "system", content: system }])
      const chat = yield* Chat.fromPrompt(instructions)
      const state = yield* SubscriptionRef.make<AgentState>({ running: false, log: [] })

      const add = (kind: LogEntry["kind"], text: string, more?: Pick<LogEntry, "models" | "seen">) =>
        SubscriptionRef.update(state, (current) => ({
          ...current,
          log: [...current.log, { id: current.log.length, kind, text, ...more }],
        }))

      // A call the page can't take goes back to the model as an error it can correct.
      const attempt = <A>(call: (signal: AbortSignal) => Promise<A>) =>
        Effect.tryPromise({ try: call, catch: (error) => ({ error: String(error) }) }).pipe(
          Effect.catch((error) => Effect.succeed(error)),
        )

      const addStep = (text: string, result: unknown) => add("step", text, { seen: JSON.stringify(result, null, 2) })

      const tools = toolkit.toLayer({
        snapshot: () =>
          attempt(async () => page.snapshot()).pipe(Effect.tap((result) => addStep("Looked at the page", result))),
        query: (input: unknown) =>
          attempt(async () => page.query(input as Parameters<typeof page.query>[0])).pipe(
            Effect.tap((result) => addStep("Searched the page", result)),
          ),
        act: (input: unknown) =>
          attempt(async (signal) => page.act(input as Parameters<typeof page.act>[0], { signal })).pipe(
            Effect.tap((result) => addStep(describeAct(input, result), result)),
          ),
      })

      const modelFor = (key: Redacted.Redacted<string>) =>
        OpenAiLanguageModel.layer({ model, config: { strictJsonSchema: false, models: fallbacks } }).pipe(
          Layer.provide(
            OpenAiClient.layer({
              apiKey: key,
              apiUrl: openRouterApi,
              transformClient: (client) => failOnReportedError(retryTwice(client)),
            }),
          ),
          Layer.provide(Layer.succeed(HttpClient.HttpClient, http)),
        )

      const countFreeRequests = Effect.gen(function* () {
        const current = yield* SubscriptionRef.get(connection.state)
        if (current._tag !== "Connected") return
        const info = yield* HttpClientRequest.get(`${openRouterApi}/key`).pipe(
          HttpClientRequest.bearerToken(current.key),
          HttpClient.filterStatusOk(http).execute,
          Effect.flatMap(HttpClientResponse.schemaBodyJson(KeyInfo)),
          Effect.timeout("10 seconds"),
          // Only a nicety: commands work without it.
          Effect.option,
        )
        const freeRequestsLeft = Option.getOrUndefined(info)?.data.free_model_daily_requests.remaining
        yield* SubscriptionRef.update(state, (current) => ({ ...current, freeRequestsLeft }))
      })
      yield* SubscriptionRef.changes(connection.state).pipe(
        Stream.runForEach(() => countFreeRequests),
        Effect.forkScoped,
      )
      const scope = yield* Effect.scope

      const operate = Effect.fnUntraced(function* (command: string) {
        const used = new Set<string>()
        for (let request = 0; request < maxRequests; request++) {
          // After the first request, the chat already holds the command and the tool results.
          const reply = yield* nameErrors(
            chat.generateText({
              prompt: request === 0 ? command : [],
              toolkit,
              // The last request must be an answer: nothing could follow up on another tool call.
              toolChoice: request === maxRequests - 1 ? "none" : "auto",
            }),
          )
          for (const part of reply.content) if (part.type === "response-metadata" && part.modelId) used.add(part.modelId)
          const text = reply.text.trim()
          if (text) yield* add("answer", text, { models: [...used].join(", then ") })
          if (reply.toolCalls.length > 0) continue
          if (text && reply.finishReason === "stop") return
          return yield* new ModelMistake({ message: "The model's reply broke off. Try again." })
        }
        return yield* new ModelMistake({ message: `Stopped after ${maxRequests} requests to the model.` })
      })

      const run = Effect.fn("Agent.run")(function* (command: string) {
        const connected = yield* SubscriptionRef.get(connection.state)
        if (connected._tag !== "Connected") return
        const free = yield* SubscriptionRef.modify(state, (current) => [!current.running, { ...current, running: true }])
        if (!free) return
        yield* add("command", command)
        yield* operate(command).pipe(
          Effect.provide([modelFor(connected.key), tools]),
          Effect.catchTags({
            KeyRejected: () => {
              const problem = "OpenRouter no longer accepts this connection. Connect again."
              return Effect.andThen(connection.disconnect(problem), add("problem", problem))
            },
            FreeLimitReached: ({ message }) => add("problem", message),
            ModelUnavailable: ({ message }) => add("problem", message),
            ModelMistake: ({ message }) => add("problem", message),
          }),
          Effect.catchDefect((defect) => add("problem", `Something went wrong. ${defect}`)),
          Effect.onInterrupt(() => add("problem", "Stopped.")),
          Effect.ensuring(SubscriptionRef.update(state, (current) => ({ ...current, running: false }))),
          // In the background, so the person can already send the next command. A stopped command used requests too.
          Effect.ensuring(Effect.forkIn(countFreeRequests, scope)),
        )
      })

      const clear = Effect.gen(function* () {
        if ((yield* SubscriptionRef.get(state)).running) return
        yield* Ref.set(chat.history, instructions)
        yield* SubscriptionRef.update(state, (current) => ({ ...current, log: [] }))
      })

      return Agent.of({ state, run, clear })
    }),
  )
}
