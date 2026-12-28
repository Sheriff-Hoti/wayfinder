import assert from "node:assert/strict"
import { test } from "node:test"
import { Effect, Fiber, Layer, Redacted, SubscriptionRef } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { TestClock } from "effect/testing"
import { Agent, Page } from "./agent.ts"
import { Connection, type ConnectionState } from "./connection.ts"

type Body = {
  model: string
  models: Array<string>
  messages: Array<{ role: string; content: unknown; tool_calls?: unknown }>
  tool_choice?: string
  tools: Array<{ function: { name: string; strict?: boolean } }>
}
type Reply = (body: Body) => Response

const completion = (message: object, finish_reason: string, model = "m") =>
  Response.json({ id: "gen-1", object: "chat.completion", model, created: 1, choices: [{ index: 0, message, finish_reason }] })
const says = (content: string, model?: string): Reply => () => completion({ role: "assistant", content }, "stop", model)
const calls = (name: string, args: object | string, content: string | null = null): Reply => () =>
  completion(
    {
      role: "assistant",
      content,
      tool_calls: [
        {
          id: "call-1",
          type: "function",
          function: { name, arguments: typeof args === "string" ? args : JSON.stringify(args) },
        },
      ],
    },
    "tool_calls",
  )

const pressProducts = { steps: [{ ref: "Products", action: "press" }] }

// Runs the agent against a model that gives these replies in order, repeating the last one.
const setup = (
  replies: Array<Reply>,
  act: Page["Service"]["act"] = async () => ({ ok: true, appeared: [], values: {}, steps: [] }),
  // By default OpenRouter doesn't say how many free requests are left.
  keyInfo: () => Response = () => new Response(null, { status: 500 }),
) => {
  const requests: Array<{ body: Body; authorization: string | undefined }> = []
  const acted: Array<unknown> = []
  const http = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) =>
      Effect.sync(() => {
        if (url.href === "https://openrouter.ai/api/v1/key") {
          assert.equal(request.headers.authorization, "Bearer sk-test")
          return HttpClientResponse.fromWeb(request, keyInfo())
        }
        assert.equal(url.href, "https://openrouter.ai/api/v1/chat/completions")
        const body = request.body._tag === "Uint8Array" ? JSON.parse(new TextDecoder().decode(request.body.body)) : {}
        const reply = replies[Math.min(requests.length, replies.length - 1)]!
        requests.push({ body, authorization: request.headers.authorization })
        return HttpClientResponse.fromWeb(request, reply(body))
      }),
    ),
  )
  const connection = Layer.effect(
    Connection,
    Effect.gen(function* () {
      const state = yield* SubscriptionRef.make<ConnectionState>({ _tag: "Connected", key: Redacted.make("sk-test") })
      return Connection.of({
        state,
        start: () => Effect.die("not used"),
        finish: () => Effect.die("not used"),
        disconnect: (problem) => SubscriptionRef.set(state, { _tag: "Disconnected", problem }),
      })
    }),
  )
  const page = Layer.succeed(Page, {
    snapshot: () => [{ ref: "c1", component: "button", label: "Products", actions: ["press"] }],
    query: async () => [],
    act: (input) => {
      acted.push(input)
      return act(input)
    },
  })
  return {
    requests,
    acted,
    layer: Agent.layer.pipe(Layer.provideMerge(Layer.mergeAll(http, connection, page))),
  }
}

const log = Effect.gen(function* () {
  const agent = yield* Agent
  return (yield* SubscriptionRef.get(agent.state)).log
})

test("a command operates the page, then reports back", async () => {
  const { requests, acted, layer } = setup([calls("act", pressProducts, "On it."), says("I opened Products.")])
  await Effect.runPromise(
    Effect.gen(function* () {
      const agent = yield* Agent
      yield* agent.run("go to the products page")

      assert.deepEqual(acted, [pressProducts])
      assert.deepEqual(
        (yield* log).map((entry) => entry.kind),
        ["command", "step", "answer", "answer"],
      )
      assert.equal((yield* log).at(-1)?.text, "I opened Products.")
      assert.equal((yield* SubscriptionRef.get(agent.state)).running, false)
    }).pipe(Effect.provide(layer)),
  )

  assert.equal(requests.length, 2)
  assert.equal(requests[0]?.authorization, "Bearer sk-test")
  assert.equal(requests[0]?.body.model, "z-ai/glm-5.3:free")
  assert.deepEqual(requests[0]?.body.models, ["nvidia/nemotron-3.5-lightning:free", "google/gemma-4-31b-it:free"])
  assert.deepEqual(requests[0]?.body.tools.map((tool) => tool.function.name).sort(), ["act", "query", "snapshot"])
  // ui-sdk's act schema has optional and untyped args, which strict mode forbids.
  assert.ok(requests[0]?.body.tools.every((tool) => tool.function.strict !== true))
  assert.deepEqual(
    requests[1]?.body.messages.map((message) => message.role),
    ["system", "user", "assistant", "tool"],
  )
  assert.deepEqual(JSON.parse(String(requests[1]?.body.messages.at(-1)?.content)), {
    ok: true,
    appeared: [],
    values: {},
    steps: [],
  })
})

const failsWith = (status: number, message: string, options: { raw?: string; headers?: HeadersInit } = {}): Reply => () =>
  Response.json(
    { error: { message, code: status, metadata: options.raw ? { raw: options.raw } : undefined } },
    { status, headers: options.headers },
  )
const providerBusy = failsWith(429, "Provider returned error", { raw: "m is temporarily rate-limited upstream." })
// OpenRouter sends the reset time only when the person's own limit is used up.
const dailyLimit = failsWith(429, "Rate limit exceeded: free-models-per-day", {
  headers: { "x-ratelimit-reset": "1800000000000" },
})

// Runs a command without really waiting between retries.
const runSkippingWaits = (command: string) =>
  Effect.gen(function* () {
    const agent = yield* Agent
    const fiber = yield* Effect.forkChild(agent.run(command))
    while (fiber.pollUnsafe() === undefined) {
      yield* TestClock.adjust("1 second")
      yield* Effect.promise(() => new Promise((resolve) => setImmediate(resolve)))
    }
  }).pipe(Effect.provide(TestClock.layer()))

test("a rejected key ends the Connection", async () => {
  const { layer } = setup([failsWith(401, "User not found.")])
  await Effect.runPromise(
    Effect.gen(function* () {
      yield* (yield* Agent).run("go to the products page")
      const after = yield* SubscriptionRef.get((yield* Connection).state)
      assert.ok(after._tag === "Disconnected" && after.problem)
      assert.equal((yield* log).at(-1)?.kind, "problem")
    }).pipe(Effect.provide(layer)),
  )
})

test("any other failure is explained and keeps the Connection", async () => {
  const { requests, layer } = setup([dailyLimit])
  await Effect.runPromise(
    Effect.gen(function* () {
      const agent = yield* Agent
      yield* agent.run("go to the products page")
      const last = (yield* log).at(-1)
      assert.equal(last?.kind, "problem")
      // The day and time depend on the time zone.
      assert.match(last?.text ?? "", /^You've used up your free requests for now\. You get more on \w+day.* [AP]M\.$/)
      assert.equal((yield* SubscriptionRef.get(agent.state)).running, false)
      assert.equal((yield* SubscriptionRef.get((yield* Connection).state))._tag, "Connected")
    }).pipe(Effect.provide(layer)),
  )
  assert.equal(requests.length, 1, "retrying can't help before the limit resets")
})

test("a busy model is tried again before giving up", { timeout: 5000 }, async () => {
  const { requests, layer } = setup([providerBusy, providerBusy, says("Done.")])
  await Effect.runPromise(
    Effect.gen(function* () {
      yield* runSkippingWaits("go to the products page")
      assert.deepEqual((yield* log).map((entry) => entry.text), ["go to the products page", "Done."])
    }).pipe(Effect.provide(layer)),
  )
  assert.equal(requests.length, 3)
})

test("a model that stays busy is explained after two retries", { timeout: 5000 }, async () => {
  const { requests, layer } = setup([providerBusy])
  await Effect.runPromise(
    Effect.gen(function* () {
      yield* runSkippingWaits("go to the products page")
      const problem = (yield* log).at(-1)?.text ?? ""
      assert.match(problem, /busy/)
      assert.match(problem, /m is temporarily rate-limited upstream/, "says which model and why")
    }).pipe(Effect.provide(layer)),
  )
  assert.equal(requests.length, 3)
})

test("a reply that breaks off is a problem, not an answer", async () => {
  const { layer } = setup([() => completion({ role: "assistant", content: "I was about" }, "error")])
  await Effect.runPromise(
    Effect.gen(function* () {
      yield* (yield* Agent).run("go to the products page")
      assert.deepEqual((yield* log).map((entry) => entry.kind), ["command", "answer", "problem"])
      assert.equal((yield* log).at(-1)?.text, "The model's reply broke off. Try again.")
    }).pipe(Effect.provide(layer)),
  )
})

const disconnected = { code: 502, message: "Provider disconnected mid-stream" }
for (const [name, body, explanation] of [
  ["instead of a reply", { error: disconnected }, disconnected.message],
  [
    "beside a partial reply",
    {
      id: "gen-1",
      model: "m",
      created: 1,
      choices: [
        { index: 0, message: { role: "assistant", content: "I was about" }, finish_reason: "error", error: disconnected },
      ],
    },
    disconnected.message,
  ],
  [
    "with the provider's own words",
    { error: { code: 502, message: "Provider returned error", metadata: { raw: "m is overloaded." } } },
    "m is overloaded.",
  ],
  [
    "with provider details that aren't text",
    { error: { ...disconnected, metadata: { raw: { status: "down" } } } },
    disconnected.message,
  ],
] as const) {
  test(`an error inside a successful reply is explained: ${name}`, async () => {
    const { requests, layer } = setup([() => Response.json(body)])
    await Effect.runPromise(
      Effect.gen(function* () {
        yield* (yield* Agent).run("go to the products page")
        const last = (yield* log).at(-1)
        assert.equal(last?.kind, "problem")
        assert.equal(last?.text, `OpenRouter: ${explanation}`)
      }).pipe(Effect.provide(layer)),
    )
    assert.equal(requests.length, 1)
  })
}

test("a command stops after 8 model requests", async () => {
  const { requests, layer } = setup([calls("snapshot", {})])
  await Effect.runPromise(
    Effect.gen(function* () {
      yield* (yield* Agent).run("go to the products page")
      assert.equal((yield* log).at(-1)?.kind, "problem")
    }).pipe(Effect.provide(layer)),
  )
  assert.equal(requests.length, 8)
})

test("a step the page refuses is shown as failed", async () => {
  const { layer } = setup([calls("act", pressProducts), says("I couldn't.")], async () => ({
    ok: false,
    appeared: [],
    values: {},
    steps: [],
    error: { step: 0, message: "Needs a person" },
  }))
  await Effect.runPromise(
    Effect.gen(function* () {
      yield* (yield* Agent).run("go to the products page")
      const step = (yield* log).find((entry) => entry.kind === "step")
      assert.match(step?.text ?? "", /Products/)
      assert.match(step?.text ?? "", /Needs a person/)
    }).pipe(Effect.provide(layer)),
  )
})

test("a stopped command leaves nothing behind that breaks the next one", { timeout: 5000 }, async () => {
  const { requests, acted, layer } = setup(
    [calls("act", pressProducts), says("Done.")],
    () => new Promise<never>(() => {}),
  )
  await Effect.runPromise(
    Effect.gen(function* () {
      const agent = yield* Agent
      const fiber = yield* Effect.forkChild(agent.run("go to the products page"))
      while (acted.length === 0) yield* Effect.sleep("5 millis")
      yield* Fiber.interrupt(fiber)
      assert.equal((yield* SubscriptionRef.get(agent.state)).running, false)

      yield* agent.run("never mind, say hello")
      assert.equal((yield* log).at(-1)?.text, "Done.")
      assert.deepEqual(
        requests.at(-1)?.body.messages.map((message) => message.role),
        ["system", "user"],
      )
    }).pipe(Effect.provide(layer)),
  )
})

test("a failure keeps the steps already done, so the person can say continue", async () => {
  const { requests, layer } = setup([calls("act", pressProducts), failsWith(400, "Bad request"), says("Done.")])
  await Effect.runPromise(
    Effect.gen(function* () {
      const agent = yield* Agent
      yield* agent.run("go to the products page")
      yield* agent.run("continue")
    }).pipe(Effect.provide(layer)),
  )
  assert.deepEqual(
    requests.at(-1)?.body.messages.map((message) => message.role),
    ["system", "user", "assistant", "tool", "user"],
  )
})

for (const [name, reply] of [
  ["an invented tool", calls("navigate", { to: "/products" })],
  ["garbled arguments", calls("act", '{"steps": [')],
] as const) {
  test(`${name} is explained as the model's mistake`, async () => {
    const { layer } = setup([reply])
    await Effect.runPromise(
      Effect.gen(function* () {
        const agent = yield* Agent
        yield* agent.run("go to the products page")
        const last = (yield* log).at(-1)
        assert.equal(last?.kind, "problem")
        assert.match(last?.text ?? "", /model made a mistake/)
        assert.equal((yield* SubscriptionRef.get(agent.state)).running, false)
      }).pipe(Effect.provide(layer)),
    )
  })
}

test("only one command runs at a time", async () => {
  const { requests, layer } = setup([says("Done.")])
  await Effect.runPromise(
    Effect.gen(function* () {
      const agent = yield* Agent
      yield* Effect.all([agent.run("first"), agent.run("second")], { concurrency: "unbounded" })
      assert.deepEqual((yield* log).map((entry) => entry.text), ["first", "Done."])
    }).pipe(Effect.provide(layer)),
  )
  assert.equal(requests.length, 1)
})

test("an answer names every model that worked on the command", async () => {
  const { layer } = setup([calls("act", pressProducts), says("Done.", "backup")])
  await Effect.runPromise(
    Effect.gen(function* () {
      yield* (yield* Agent).run("go to the products page")
      assert.equal((yield* log).at(-1)?.models, "m, then backup")
    }).pipe(Effect.provide(layer)),
  )
})

test("clearing forgets the log and earlier commands, and keeps the Connection", async () => {
  const { requests, layer } = setup([calls("act", pressProducts), says("Done.")])
  await Effect.runPromise(
    Effect.gen(function* () {
      const agent = yield* Agent
      yield* agent.run("go to the products page")
      yield* agent.clear
      assert.deepEqual(yield* log, [])
      assert.equal((yield* SubscriptionRef.get((yield* Connection).state))._tag, "Connected")

      yield* agent.run("say hello")
      assert.deepEqual((yield* log).map((entry) => entry.text), ["say hello", "Done."])
    }).pipe(Effect.provide(layer)),
  )
  assert.deepEqual(
    requests.at(-1)?.body.messages.map((message) => message.role),
    ["system", "user"],
  )
  assert.doesNotMatch(JSON.stringify(requests.at(-1)?.body.messages), /go to the products page/)
})

test("a running command can't be cleared", { timeout: 5000 }, async () => {
  const { acted, layer } = setup([calls("act", pressProducts)], () => new Promise<never>(() => {}))
  await Effect.runPromise(
    Effect.gen(function* () {
      const agent = yield* Agent
      const fiber = yield* Effect.forkChild(agent.run("go to the products page"))
      while (acted.length === 0) yield* Effect.sleep("5 millis")
      yield* agent.clear
      assert.equal((yield* log)[0]?.text, "go to the products page")
      yield* Fiber.interrupt(fiber)
    }).pipe(Effect.provide(layer)),
  )
})

test("the last request asks for an answer instead of another tool call", async () => {
  const { requests, layer } = setup([
    (body) => (body.tool_choice === "none" ? says("I couldn't find it.") : calls("snapshot", {}))(body),
  ])
  await Effect.runPromise(
    Effect.gen(function* () {
      yield* (yield* Agent).run("find the cheapest product")
      const last = (yield* log).at(-1)
      assert.equal(last?.kind, "answer")
      assert.equal(last?.text, "I couldn't find it.")
    }).pipe(Effect.provide(layer)),
  )
  assert.equal(requests.length, 8)
})

test("a step the page can't take shows the error the model received", async () => {
  const { requests, layer } = setup([calls("act", pressProducts), says("I couldn't.")], () =>
    Promise.reject(new Error("Page is gone")),
  )
  await Effect.runPromise(
    Effect.gen(function* () {
      yield* (yield* Agent).run("go to the products page")
      const step = (yield* log).find((entry) => entry.kind === "step")
      assert.deepEqual(JSON.parse(step?.seen ?? ""), { error: "Error: Page is gone" })
      assert.deepEqual(JSON.parse(String(requests[1]?.body.messages.at(-1)?.content)), JSON.parse(step?.seen ?? ""))
    }).pipe(Effect.provide(layer)),
  )
})

const freeRequestsLeft = Effect.gen(function* () {
  return (yield* SubscriptionRef.get((yield* Agent).state)).freeRequestsLeft
})

test("the free requests left are counted once connected and after each command", { timeout: 5000 }, async () => {
  let remaining = 50
  const { layer } = setup(
    [
      () => {
        remaining--
        return completion({ role: "assistant", content: "Done." }, "stop")
      },
    ],
    undefined,
    () => Response.json({ data: { free_model_daily_requests: { used: 50 - remaining, limit: 50, remaining } } }),
  )
  await Effect.runPromise(
    Effect.gen(function* () {
      while ((yield* freeRequestsLeft) !== 50) yield* Effect.sleep("5 millis")
      yield* (yield* Agent).run("say hello")
      while ((yield* freeRequestsLeft) !== 49) yield* Effect.sleep("5 millis")
    }).pipe(Effect.provide(layer)),
  )
})

for (const [name, keyInfo] of [
  ["fails", () => new Response(null, { status: 500 })],
  ["doesn't have the count", () => Response.json({ data: { label: "Wayfinder" } })],
] as const) {
  test(`a command still works when OpenRouter's answer about the key ${name}`, async () => {
    const { layer } = setup([says("Done.")], undefined, keyInfo)
    await Effect.runPromise(
      Effect.gen(function* () {
        yield* (yield* Agent).run("say hello")
        yield* Effect.sleep("20 millis")
        assert.equal((yield* log).at(-1)?.text, "Done.")
        assert.equal(yield* freeRequestsLeft, undefined)
      }).pipe(Effect.provide(layer)),
    )
  })
}
