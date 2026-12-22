"use client"

import { createAgent } from "@ui-sdk/react/agent"
import { Effect, Fiber, Layer, ManagedRuntime, Stream, SubscriptionRef } from "effect"
import { FetchHttpClient } from "effect/http"
import { KeyValueStore } from "effect/persistence"
import { useEffect, useState } from "react"
import { Agent, type AgentState, Page } from "./agent"
import { Connection, type ConnectionState } from "./connection"

// One runtime for the whole visit: the key lives in it, so a reload forgets the key.
const runtime = ManagedRuntime.make(
  Agent.layer.pipe(
    Layer.provideMerge(Connection.layer),
    Layer.provide([
      FetchHttpClient.layer,
      KeyValueStore.layerStorage(() => sessionStorage),
      Layer.sync(Page, () => createAgent()),
    ]),
  ),
)

function useLatest<A>(changes: Stream.Stream<A, never, Agent | Connection>, initial: A) {
  const [value, setValue] = useState(initial)
  useEffect(() => {
    const fiber = runtime.runFork(Stream.runForEach(changes, (next) => Effect.sync(() => setValue(next))))
    return () => {
      Effect.runFork(Fiber.interrupt(fiber))
    }
  }, [changes])
  return value
}

const connectionChanges = Stream.unwrap(
  Effect.gen(function* () {
    return SubscriptionRef.changes((yield* Connection).state)
  }),
)
const agentChanges = Stream.unwrap(
  Effect.gen(function* () {
    return SubscriptionRef.changes((yield* Agent).state)
  }),
)

export const useConnection = () => useLatest<ConnectionState>(connectionChanges, { _tag: "Disconnected" })
export const useAgent = () => useLatest<AgentState>(agentChanges, { running: false, log: [] })

/** Resolves to the OpenRouter page to send the person to. */
export const startConnecting = (returnTo: string) =>
  runtime.runPromise(
    Effect.gen(function* () {
      return yield* (yield* Connection).start({ origin: window.location.origin, returnTo })
    }),
  )

/** Resolves to the page to go back to, or nothing when this login is already being finished. */
export const finishConnecting = (params: URLSearchParams) =>
  runtime.runPromise(
    Effect.gen(function* () {
      return yield* (yield* Connection).finish(params)
    }),
  )

export const disconnect = () =>
  runtime.runPromise(
    Effect.gen(function* () {
      yield* (yield* Connection).disconnect()
    }),
  )

/** Carries out a command and returns a function that stops it. */
export const runCommand = (command: string) => {
  const fiber = runtime.runFork(
    Effect.gen(function* () {
      yield* (yield* Agent).run(command)
    }),
  )
  return () => {
    Effect.runFork(Fiber.interrupt(fiber))
  }
}
