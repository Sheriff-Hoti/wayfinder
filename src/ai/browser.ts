"use client"

import { createAgent } from "@ui-sdk/react/agent"
import { createConfirm } from "@ui-sdk/react/alert-dialog"
import { Effect, Layer, ManagedRuntime, type SubscriptionRef } from "effect"
import { FetchHttpClient } from "effect/http"
import { KeyValueStore } from "effect/persistence"
import { AsyncResult, Atom } from "effect/reactivity"
import { Agent, type AgentState, Page } from "./agent"
import { Connection, type ConnectionState } from "./connection"

// Asks the person before the agent does something marked data-agent-confirm. The command panel shows the question.
export const askPerson = createConfirm<string>()

const layer = Agent.layer.pipe(
  Layer.provideMerge(Connection.layer),
  Layer.provide([
    FetchHttpClient.layer,
    KeyValueStore.layerStorage(() => sessionStorage),
    Layer.sync(Page, () =>
      createAgent({ allow: (step, { signal }) => (step.confirm ? askPerson(step.confirm, { signal }) : true) }),
    ),
  ]),
)

// One runtime for the whole visit: the key lives in it, so a reload forgets the key.
const runtime = ManagedRuntime.make(layer)
// Shares the runtime's services, which outlive the atoms.
const atoms = Atom.context({ memoMap: runtime.memoMap })(layer)

const latest = <A>(state: Effect.Effect<SubscriptionRef.SubscriptionRef<A>, never, Agent | Connection>, initial: A) => {
  const result = atoms.subscriptionRef(state)
  return Atom.make((get) => AsyncResult.getOrElse(get(result), () => initial)).pipe(
    // The services need a browser, so prerendering must not build them.
    Atom.withServerValue(() => initial),
  )
}

export const connectionAtom = latest<ConnectionState>(
  Effect.map(Connection, ({ state }) => state),
  { _tag: "Disconnected" },
)
export const agentAtom = latest<AgentState>(
  Effect.map(Agent, ({ state }) => state),
  { running: false, log: [] },
)

// Write a command to it to run it, or Atom.Interrupt to stop.
// Kept alive, so a command carries on when the panel that sent it goes away.
export const commandAtom = atoms.fn((command: string) => Agent.use((agent) => agent.run(command))).pipe(Atom.keepAlive)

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
