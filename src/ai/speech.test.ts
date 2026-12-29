import assert from "node:assert/strict"
import { beforeEach, test } from "node:test"
import { Deferred, Effect, Fiber, Stream } from "effect"
import { TestClock } from "effect/testing"
import { FakeEngine } from "./fake-speech-engine.ts"
import { listen, type SpeechState } from "./speech.ts"

beforeEach(() => {
  Object.assign(globalThis, { SpeechRecognition: FakeEngine })
})

const settle = Effect.promise(() => new Promise((resolve) => setImmediate(resolve)))

const listening = <A>(
  body: (session: {
    engine: FakeEngine
    states: Array<SpeechState>
    done: Effect.Effect<unknown>
    cancel: Effect.Effect<unknown>
    wait: (time: "2 seconds" | "4 seconds" | "7 seconds" | "14 seconds" | "16 seconds") => Effect.Effect<void>
  }) => Effect.Effect<A>,
) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const states: Array<SpeechState> = []
      const done = yield* Deferred.make<void>()
      const fiber = yield* Effect.forkChild(
        Stream.runForEach(listen(Deferred.await(done)), (state) => Effect.sync(() => void states.push(state))),
      )
      yield* settle
      yield* body({
        engine: FakeEngine.current,
        states,
        done: Effect.andThen(Deferred.succeed(done, undefined), settle),
        cancel: Effect.andThen(Fiber.interrupt(fiber), settle),
        wait: (time) => Effect.andThen(TestClock.adjust(time), settle),
      })
    }).pipe(Effect.provide(TestClock.layer())),
  )

test("stopping it keeps what was said and frees the microphone", () =>
  listening(({ engine, states, done }) =>
    Effect.gen(function* () {
      engine.hear("open the", " products page")
      yield* settle
      assert.deepEqual(states.at(-1), { _tag: "Listening", text: "open the products page" })
      yield* done
      assert.deepEqual(states.at(-1), { _tag: "Heard", text: "open the products page" })
      assert.equal(engine.microphoneOn, false)
    }),
  ))

test("a pause doesn't end it, but 3 seconds of quiet after speaking does", () =>
  listening(({ engine, states, wait }) =>
    Effect.gen(function* () {
      engine.hear("open the")
      yield* wait("2 seconds")
      engine.hear("open the", " products page")
      yield* wait("2 seconds")
      assert.equal(states.at(-1)?._tag, "Listening")
      yield* wait("2 seconds")
      assert.deepEqual(states.at(-1), { _tag: "Heard", text: "open the products page" })
      assert.equal(engine.microphoneOn, false)
    }),
  ))

test("when the browser gives up on silence early, it listens again until 15 seconds have passed", () =>
  listening(({ engine, states, wait }) =>
    Effect.gen(function* () {
      yield* wait("7 seconds")
      engine.fail("no-speech")
      yield* wait("7 seconds")
      assert.equal(engine.microphoneOn, true)
      assert.equal(states.at(-1)?._tag, "Listening")
      yield* wait("2 seconds")
      assert.deepEqual(states.at(-1), { _tag: "Failed", reason: "no-speech" })
      assert.equal(engine.microphoneOn, false)
    }),
  ))

test("after an error it says why, and the microphone stays off", () =>
  listening(({ engine, states, wait }) =>
    Effect.gen(function* () {
      engine.fail("network")
      yield* wait("2 seconds")
      assert.deepEqual(states.at(-1), { _tag: "Failed", reason: "network" })
      assert.equal(engine.microphoneOn, false)
    }),
  ))

test("interrupting it before anything was said leaves the microphone off", () =>
  listening(({ engine, states, cancel, wait }) =>
    Effect.gen(function* () {
      yield* cancel
      yield* wait("2 seconds")
      assert.equal(states.at(-1)?._tag, "Listening", "nothing is reported")
      assert.equal(engine.microphoneOn, false)
    }),
  ))

test("a browser that refuses to start is an error, not a crash", async () => {
  class Refusing extends FakeEngine {
    start() {
      throw new Error("not now")
    }
  }
  Object.assign(globalThis, { SpeechRecognition: Refusing })
  await listening(({ states }) =>
    Effect.sync(() => assert.deepEqual(states.at(-1), { _tag: "Failed", reason: "not-started" })),
  )
})

test("a noise without words doesn't use up the time to start speaking", () =>
  listening(({ engine, states, wait }) =>
    Effect.gen(function* () {
      engine.hear("")
      yield* wait("7 seconds")
      assert.equal(states.at(-1)?._tag, "Listening")
      assert.equal(engine.microphoneOn, true)
    }),
  ))

test("stopping it keeps the words even if the browser never finishes, or fails while finishing", async () => {
  class Stuck extends FakeEngine {
    stop() {}
  }
  Object.assign(globalThis, { SpeechRecognition: Stuck })
  await listening(({ engine, states, done, wait }) =>
    Effect.gen(function* () {
      engine.hear("go to products")
      yield* done
      assert.equal(states.at(-1)?._tag, "Finishing")
      yield* wait("4 seconds")
      assert.deepEqual(states.at(-1), { _tag: "Heard", text: "go to products" })
      assert.equal(engine.microphoneOn, false)
    }),
  )
  await listening(({ engine, states, done }) =>
    Effect.gen(function* () {
      engine.hear("go to products")
      yield* done
      engine.fail("network")
      yield* settle
      assert.deepEqual(states.at(-1), { _tag: "Heard", text: "go to products" })
    }),
  )
})
