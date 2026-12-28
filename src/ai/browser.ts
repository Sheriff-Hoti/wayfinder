"use client"

import { createAgent } from "@ui-sdk/react/agent"
import { createConfirm } from "@ui-sdk/react/alert-dialog"
import { Effect, Fiber, Layer, ManagedRuntime, Stream, SubscriptionRef } from "effect"
import { FetchHttpClient } from "effect/http"
import { KeyValueStore } from "effect/persistence"
import { useEffect, useState } from "react"
import { Agent, type AgentState, Page } from "./agent"
import { Connection, type ConnectionState } from "./connection"

// Asks the person before the agent does something marked data-agent-confirm. The command panel shows the question.
export const askPerson = createConfirm<string>()

// One runtime for the whole visit: the key lives in it, so a reload forgets the key.
const runtime = ManagedRuntime.make(
  Agent.layer.pipe(
    Layer.provideMerge(Connection.layer),
    Layer.provide([
      FetchHttpClient.layer,
      KeyValueStore.layerStorage(() => sessionStorage),
      Layer.sync(Page, () =>
        createAgent({ allow: (step, { signal }) => (step.confirm ? askPerson(step.confirm, { signal }) : true) }),
      ),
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

export const startConnecting = (returnTo: string) =>
  runtime.runPromise(
    Effect.gen(function* () {
      return yield* (yield* Connection).start({ origin: window.location.origin, returnTo })
    }),
  )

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

export const clearConversation = () =>
  runtime.runPromise(
    Effect.gen(function* () {
      yield* (yield* Agent).clear
    }),
  )

let running: Fiber.Fiber<void> | undefined

export const runCommand = (command: string) => {
  running = runtime.runFork(
    Effect.gen(function* () {
      yield* (yield* Agent).run(command)
    }),
  )
}

export const stopCommand = () => {
  if (running) Effect.runFork(Fiber.interrupt(running))
}
