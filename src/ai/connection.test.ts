import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { test } from "node:test"
import { Effect, Layer, Redacted, SubscriptionRef } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { KeyValueStore } from "effect/persistence"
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
) =>
  Effect.runPromise(
    program.pipe(
      Effect.provide(Connection.layer.pipe(Layer.provide([openRouter.layer, KeyValueStore.layerMemory]))),
    ),
  )

test("a person who approves the login is connected and sent back to the page they left", async () => {
  const openRouter = fakeOpenRouter()
  await run(
    openRouter,
    Effect.gen(function* () {
      const connection = yield* Connection
      const url = new URL(yield* connection.start({ origin: "https://wayfinder.test", returnTo: "/products" }))
      assert.equal(url.origin + url.pathname, "https://openrouter.ai/auth")
      assert.equal(url.searchParams.get("callback_url"), "https://wayfinder.test/connect")
      assert.equal(url.searchParams.get("code_challenge_method"), "S256")
      assert.equal(url.searchParams.get("limit"), "1")
      assert.equal(url.searchParams.get("expiration"), "1-day")
      openRouter.login.challenge = url.searchParams.get("code_challenge") ?? ""

      const state = url.searchParams.get("state") ?? ""
      assert.equal(yield* connection.finish(new URLSearchParams({ code: "good-code", state })), "/products")

      const after = yield* SubscriptionRef.get(connection.state)
      assert.equal(after._tag === "Connected" && Redacted.value(after.key), "sk-test")
    }),
  )
})

const startLogin = (openRouter: ReturnType<typeof fakeOpenRouter>) =>
  Effect.gen(function* () {
    const connection = yield* Connection
    const url = new URL(yield* connection.start({ origin: "https://wayfinder.test", returnTo: "/products" }))
    openRouter.login.challenge = url.searchParams.get("code_challenge") ?? ""
    return { connection, state: url.searchParams.get("state") ?? "" }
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
        assert.equal(yield* connection.finish(new URLSearchParams(params())), "/products")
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
      yield* connection.finish(new URLSearchParams({ code: "good-code", state }))
      yield* connection.disconnect()
      assert.deepEqual(yield* SubscriptionRef.get(connection.state), { _tag: "Disconnected" })
    }),
  )
})
