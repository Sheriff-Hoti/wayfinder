import { Clock, Effect, Queue, Stream } from "effect"

const quietBeforeSpeakingMs = 15_000
const quietAfterSpeakingMs = 3_000

export type SpeechState =
  // Asked for the microphone. The browser may be showing its permission question.
  | { readonly _tag: "Starting" }
  | { readonly _tag: "Listening"; readonly text: string }
  // The last words are still being recognized.
  | { readonly _tag: "Finishing"; readonly text: string }
  | { readonly _tag: "Heard"; readonly text: string }
  | { readonly _tag: "Failed"; readonly reason: string }

// TypeScript only ships types for the results.
type Recognition = {
  continuous: boolean
  interimResults: boolean
  onstart: () => void
  onresult: (event: { readonly results: SpeechRecognitionResultList }) => void
  onerror: (event: { readonly error: string }) => void
  onend: () => void
  start(): void
  stop(): void
  abort(): void
}

const engine = () => {
  const { SpeechRecognition, webkitSpeechRecognition } = globalThis as {
    readonly SpeechRecognition?: new () => Recognition
    // Safari's name for it.
    readonly webkitSpeechRecognition?: new () => Recognition
  }
  return SpeechRecognition ?? webkitSpeechRecognition
}

export const canListen = () => engine() !== undefined

// Listens in the page's language. When `done` completes, it keeps what was said. Interrupting throws it away.
export const listen = (done: Effect.Effect<void>) =>
  Stream.callback<SpeechState>(
    Effect.fnUntraced(function* (queue) {
      let text = ""
      // After Done, an error or Cancel, so the microphone never comes back on.
      let stopped = false
      const clock = yield* Clock.Clock
      // Set once the microphone is on, so the browser's permission question doesn't use up the time.
      let deadline = Infinity
      const allowQuiet = (time: number) => {
        deadline = clock.currentTimeMillisUnsafe() + time
      }
      const emit = (state: SpeechState) => Queue.offerUnsafe(queue, state)

      emit({ _tag: "Starting" })
      const recognition = yield* Effect.acquireRelease(
        Effect.sync(() => new (engine()!)()),
        (recognition) =>
          Effect.sync(() => {
            stopped = true
            recognition.abort()
          }),
      )
      // Otherwise Chrome stops at the first short pause.
      recognition.continuous = true
      recognition.interimResults = true
      const fail = (reason: string) => {
        stopped = true
        emit({ _tag: "Failed", reason })
        Queue.endUnsafe(queue)
      }
      const finish = () => {
        if (!text) return fail("no-speech")
        emit({ _tag: "Heard", text })
        Queue.endUnsafe(queue)
      }
      const start = () => {
        try {
          recognition.start()
        } catch {
          fail("not-started")
        }
      }
      recognition.onstart = () => {
        if (deadline === Infinity) allowQuiet(quietBeforeSpeakingMs)
        emit({ _tag: "Listening", text })
      }
      recognition.onresult = ({ results }) => {
        text = Array.from(results, (result) => result[0].transcript).join("").trim()
        // Noise can arrive as a result without words.
        if (text) allowQuiet(quietAfterSpeakingMs)
        emit({ _tag: stopped ? "Finishing" : "Listening", text })
      }
      // onend deals with silence.
      recognition.onerror = ({ error }) => {
        if (error === "no-speech") return
        if (stopped) finish()
        else fail(error)
      }
      // Always comes last. If the browser gave up on silence sooner than we do, start again.
      recognition.onend = () => {
        const started = deadline !== Infinity
        if (started && !text && !stopped && clock.currentTimeMillisUnsafe() < deadline) return start()
        finish()
      }
      start()

      const quiet = Effect.sleep("250 millis").pipe(
        Effect.repeat({ until: () => clock.currentTimeMillisUnsafe() >= deadline }),
      )
      yield* Effect.raceFirst(done, quiet)
      stopped = true
      emit({ _tag: "Finishing", text })
      recognition.stop()
      // The last words can take a moment. Don't wait for them forever.
      yield* Effect.sleep("3 seconds")
      finish()
    }),
  )
