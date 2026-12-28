import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { test } from "node:test"
import { Effect, Fiber, Layer, Logger, Redacted, SubscriptionRef } from "effect"
import { HttpClient, HttpClientError, type HttpClientRequest, HttpClientResponse } from "effect/http"
import { KeyValueStore } from "effect/persistence"
import { TestClock } from "effect/testing"
import { Connection } from "./connection.ts"

// Stands in for OpenRouter: gives out a key only for the code and verifier that match the login it was shown.
const fakeOpenRouter = () => {
  const login = { challenge: "", exchanges: 0 }
  const layer = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) =>
      Effect.sync(() => {
        assert.equal(url.href, "https://openrouter.ai/api/v1/auth/keys")
        login.exchanges++
        const body = request.body._tag === "Uint8Array" ? JSON.parse(new TextDecoder().decode(request.body.body)) : {}
        const challenge = createHash("sha256").update(body.code_verifier).digest("base64url")
        const ok = body.code === "good-code" && body.code_challenge_method === "S256" && challenge === login.challenge
        return HttpClientResponse.fromWeb(
          request,
          ok ? Response.json({ key: "sk-test" }) : Response.json({ error: { message: "Invalid code" } }, { status: 400 }),
        )
      }),
    ),
  )
  return { login, layer }
}

const run = <A, E>(
  openRouter: ReturnType<typeof fakeOpenRouter>,
  program: Effect.Effect<A, E, Connection>,
  storage = KeyValueStore.layerMemory,
) => Effect.runPromise(program.pipe(Effect.provide(Connection.layer.pipe(Layer.provide([openRouter.layer, storage])))))

const startLogin = Effect.fnUntraced(function* (openRouter: ReturnType<typeof fakeOpenRouter>) {
  const connection = yield* Connection
  const url = new URL((yield* connection.start({ origin: "https://wayfinder.test", returnTo: "/products" })) ?? "")
  openRouter.login.challenge = url.searchParams.get("code_challenge") ?? ""
  return { connection, url, state: url.searchParams.get("state") ?? "" }
})

test("a person who approves the login is connected and sent back to the page they left", async () => {
  const openRouter = fakeOpenRouter()
  await run(
    openRouter,
    Effect.gen(function* () {
      const { connection, url, state } = yield* startLogin(openRouter)
      assert.equal(url.origin + url.pathname, "https://openrouter.ai/auth")
      assert.equal(url.searchParams.get("callback_url"), "https://wayfinder.test/connect")
      assert.equal(url.searchParams.get("code_challenge_method"), "S256")
      assert.equal(url.searchParams.get("limit"), "1")
      assert.equal(url.searchParams.get("expiration"), "1-day")

      assert.equal(yield* connection.finish(new URLSearchParams({ code: "good-code", state })), "/products")

      const after = yield* SubscriptionRef.get(connection.state)
      assert.equal(after._tag === "Connected" && Redacted.value(after.key), "sk-test")
    }),
  )
})

for (const [name, params] of [
  ["a login the person declined", () => ({})],
  ["a callback that belongs to another login", () => ({ code: "good-code", state: "someone-elses" })],
] as const) {
  test(`${name} leaves them disconnected without asking for a key`, async () => {
    const openRouter = fakeOpenRouter()
    await run(
      openRouter,
      Effect.gen(function* () {
        const { connection } = yield* startLogin(openRouter)
        const finish = connection.finish(new URLSearchParams(params()))
        assert.equal(yield* finish, "/products")
        assert.equal(yield* finish, undefined, "React's second run must not send them elsewhere")
        const after = yield* SubscriptionRef.get(connection.state)
        assert.ok(after._tag === "Disconnected" && after.problem)
        assert.equal(openRouter.login.exchanges, 0)
      }),
    )
  })
}

test("a login OpenRouter rejects leaves them disconnected with a reason", async () => {
  const openRouter = fakeOpenRouter()
  await run(
    openRouter,
    Effect.gen(function* () {
      const { connection, state } = yield* startLogin(openRouter)
      assert.equal(yield* connection.finish(new URLSearchParams({ code: "expired", state })), "/products")
      const after = yield* SubscriptionRef.get(connection.state)
      assert.ok(after._tag === "Disconnected" && after.problem)
    }),
  )
})

type Answer = (
  request: HttpClientRequest.HttpClientRequest,
) => Effect.Effect<HttpClientResponse.HttpClientResponse, HttpClientError.HttpClientError>
const responds = (body: string, status = 200): Answer => (request) =>
  Effect.succeed(HttpClientResponse.fromWeb(request, new Response(body, { status })))

for (const [name, answer, expected] of [
  ["a rejection", responds("{}", 403), /didn't approve/],
  [
    "a network failure",
    (request) =>
      Effect.fail(new HttpClientError.HttpClientError({ reason: new HttpClientError.TransportError({ request }) })),
    /couldn't be reached/,
  ],
  ["no answer", () => Effect.never, /took too long/],
  ["an outage at OpenRouter", responds("{}", 503), /having trouble/],
  ["too many logins at once", responds("{}", 429), /having trouble/],
  ["a reply without a key", responds("{}"), /didn't understand/],
  ["a reply that isn't JSON", responds("<html>"), /didn't understand/],
] as ReadonlyArray<[string, Answer, RegExp]>) {
  test(`${name} during login is explained as what it is`, { timeout: 5000 }, async () => {
    const openRouter = { login: { challenge: "", exchanges: 0 }, layer: Layer.succeed(HttpClient.HttpClient, HttpClient.make(answer)) }
    await run(
      openRouter,
      Effect.gen(function* () {
        const { connection, state } = yield* startLogin(openRouter)
        const fiber = yield* Effect.forkChild(connection.finish(new URLSearchParams({ code: "good-code", state })))
        while (fiber.pollUnsafe() === undefined) {
          yield* TestClock.adjust("10 seconds")
          yield* Effect.promise(() => new Promise((resolve) => setImmediate(resolve)))
        }
        assert.equal(yield* Fiber.join(fiber), "/products")
        const after = yield* SubscriptionRef.get(connection.state)
        assert.match((after._tag === "Disconnected" && after.problem) || "", expected)
      }).pipe(Effect.provide(TestClock.layer())),
    )
  })
}

test("a bug in our code is logged, not blamed on the browser, and doesn't leave the login hanging", async () => {
  const bug = Effect.die(new Error("a bug"))
  const broken = Layer.succeed(
    KeyValueStore.KeyValueStore,
    KeyValueStore.makeStringOnly({ get: () => bug, set: () => bug, remove: () => bug, clear: bug, clearPrefix: () => bug, size: bug, keys: bug }),
  )
  const logged: Array<string> = []
  const logger = Logger.layer([Logger.map(Logger.formatLogFmt, (line) => void logged.push(line))])
  await run(
    fakeOpenRouter(),
    Effect.gen(function* () {
      const connection = yield* Connection
      const problem = Effect.map(SubscriptionRef.get(connection.state), (now) => (now._tag === "Disconnected" && now.problem) || "")
      assert.equal(yield* connection.start({ origin: "https://wayfinder.test", returnTo: "/products" }), undefined)
      assert.match(yield* problem, /Something went wrong/)
      assert.equal(logged.length, 1)
      assert.equal(yield* connection.finish(new URLSearchParams({ code: "good-code", state: "any" })), "/")
      assert.match(yield* problem, /Something went wrong/)
      assert.equal(logged.length, 2)
      assert.ok(logged.every((line) => line.includes("a bug")))
    }).pipe(Effect.provide(logger)),
    broken,
  )
})

// React runs effects twice in development, and a code only works once.
test("finishing the same login twice still connects, and uses the code once", async () => {
  const openRouter = fakeOpenRouter()
  await run(
    openRouter,
    Effect.gen(function* () {
      const { connection, state } = yield* startLogin(openRouter)
      const params = new URLSearchParams({ code: "good-code", state })
      yield* Effect.all([connection.finish(params), connection.finish(params)], { concurrency: "unbounded" })
      assert.equal((yield* SubscriptionRef.get(connection.state))._tag, "Connected")
      assert.equal(openRouter.login.exchanges, 1)
    }),
  )
})

test("disconnecting forgets the key", async () => {
  const openRouter = fakeOpenRouter()
  await run(
    openRouter,
    Effect.gen(function* () {
      const { connection, state } = yield* startLogin(openRouter)
      assert.deepEqual(yield* SubscriptionRef.get(connection.state), { _tag: "Disconnected" })
      yield* connection.finish(new URLSearchParams({ code: "good-code", state }))
      yield* connection.disconnect()
      assert.deepEqual(yield* SubscriptionRef.get(connection.state), { _tag: "Disconnected", keyStillWorks: true })
    }),
  )
})

test("a browser that blocks storage gets an explanation instead of hanging", async () => {
  const blocked = KeyValueStore.layerStorage(() => {
    const refuse = () => {
      throw new Error("The operation is insecure.")
    }
    return { length: 0, key: refuse, getItem: refuse, setItem: refuse, removeItem: refuse, clear: refuse }
  })
  await run(
    fakeOpenRouter(),
    Effect.gen(function* () {
      const connection = yield* Connection
      const problem = Effect.map(SubscriptionRef.get(connection.state), (now) => now._tag === "Disconnected" && now.problem)
      assert.equal(yield* connection.start({ origin: "https://wayfinder.test", returnTo: "/products" }), undefined)
      assert.match((yield* problem) || "", /browser blocked/)
      assert.equal(yield* connection.finish(new URLSearchParams({ code: "good-code", state: "any" })), "/")
      assert.match((yield* problem) || "", /browser blocked/)
    }),
    blocked,
  )
})
