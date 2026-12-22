import { Context, Effect, Layer, Option, Redacted, Schema, SubscriptionRef } from "effect"
import { Digest, SecureRandom } from "effect/crypto"
import { Base64Url } from "effect/encoding"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import { KeyValueStore } from "effect/persistence"

export const openRouterApi = "https://openrouter.ai/api/v1"

export type ConnectionState =
  | { readonly _tag: "Disconnected"; readonly problem?: string }
  | { readonly _tag: "Connecting" }
  | { readonly _tag: "Connected"; readonly key: Redacted.Redacted<string> }

const PendingLogin = Schema.Struct({ verifier: Schema.String, state: Schema.String, returnTo: Schema.String })
const pendingKey = "openrouter-login"

export class Connection extends Context.Service<
  Connection,
  {
    readonly state: SubscriptionRef.SubscriptionRef<ConnectionState>
    // Returns the OpenRouter page to send the person to, or nothing if the browser can't start a login.
    start(options: { readonly origin: string; readonly returnTo: string }): Effect.Effect<string | undefined>
    // Returns the page to go back to, or nothing when this visit's login was already finished.
    finish(params: URLSearchParams): Effect.Effect<string | undefined>
    // The key keeps working on OpenRouter until it expires or the person deletes it there.
    disconnect(problem?: string): Effect.Effect<void>
  }
>()("wayfinder/ai/Connection") {
  static readonly layer = Layer.effect(
    Connection,
    Effect.gen(function* () {
      const http = yield* HttpClient.HttpClient
      const random = yield* SecureRandom.SecureRandom
      const { digest } = yield* Digest.Digest
      const pending = KeyValueStore.toSchemaStore(yield* KeyValueStore.KeyValueStore, PendingLogin)
      const state = yield* SubscriptionRef.make<ConnectionState>({ _tag: "Disconnected" })

      const randomText = Effect.map(random.randomBytes(32), Base64Url.encode)

      const disconnect = (problem?: string) =>
        SubscriptionRef.set(state, problem ? { _tag: "Disconnected", problem } : { _tag: "Disconnected" })

      const start = Effect.fn("Connection.start")(function* (options: { origin: string; returnTo: string }) {
        const login = { verifier: yield* randomText, state: yield* randomText, returnTo: options.returnTo }
        yield* pending.set(pendingKey, login)
        const challenge = yield* digest(Digest.sha256, new TextEncoder().encode(login.verifier))
        return `https://openrouter.ai/auth?${new URLSearchParams({
          callback_url: `${options.origin}/connect`,
          code_challenge: Base64Url.encode(challenge),
          code_challenge_method: "S256",
          state: login.state,
          key_label: "Wayfinder",
          limit: "1",
          expiration: "1-day",
        })}`
      }, Effect.catchCause(() => Effect.as(disconnect("Your browser blocked the connection. Check its privacy settings."), undefined)))

      const exchange = (code: string, verifier: string) =>
        HttpClientRequest.post(`${openRouterApi}/auth/keys`).pipe(
          HttpClientRequest.bodyJsonUnsafe({ code, code_verifier: verifier, code_challenge_method: "S256" }),
          HttpClient.filterStatusOk(http).execute,
          Effect.flatMap(HttpClientResponse.schemaBodyJson(Schema.Struct({ key: Schema.String }))),
        )

      let finished = false
      const finish = Effect.fn("Connection.finish")(function* (params: URLSearchParams) {
        // React runs effects twice in development, and a login code only works once.
        // Every login loads the page afresh, so one finish per visit is enough.
        if (finished) return undefined
        finished = true
        yield* SubscriptionRef.set(state, { _tag: "Connecting" })

        const login = Option.getOrUndefined(yield* pending.get(pendingKey))
        yield* pending.remove(pendingKey)
        const code = params.get("code")
        if (!login || !code || params.get("state") !== login.state) {
          yield* disconnect("OpenRouter wasn't connected. You can try again.")
          return login?.returnTo ?? "/"
        }

        yield* exchange(code, login.verifier).pipe(
          Effect.timeout("30 seconds"),
          Effect.matchEffect({
            onFailure: () => disconnect("OpenRouter didn't approve the connection. Try again."),
            onSuccess: ({ key }) => SubscriptionRef.set(state, { _tag: "Connected", key: Redacted.make(key) }),
          }),
        )
        return login.returnTo
      }, Effect.catchCause(() => Effect.as(disconnect("OpenRouter wasn't connected. You can try again."), "/")))

      return Connection.of({ state, start, finish, disconnect })
    }),
  ).pipe(Layer.provide([Digest.layerWebCrypto, SecureRandom.layerWebCrypto]))
}
