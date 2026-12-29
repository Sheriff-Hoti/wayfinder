import { Effect, Stream } from "effect"
import { Atom } from "effect/reactivity"
import { listen } from "@/ai/speech"
import { commandInput } from "./command-input"

// Add one to stop listening once the last words are in.
export const doneAtom = Atom.make(0)

// Write to it to start listening. What it hears goes after the text already in the command panel's input.
// Write Atom.Reset to stop at once.
export const speechAtom = Atom.fn((_: void, get) =>
  Stream.suspend(() => {
    let before = commandInput.getValue()
    let shown = before
    const show = (heard: string) => {
      // An example from the home page may have replaced the text meanwhile.
      if (commandInput.getValue() !== shown) before = commandInput.getValue()
      commandInput.setValue(`${before.trimEnd()} ${heard}`.trimStart())
      shown = commandInput.getValue()
    }
    const done = get.stream(doneAtom, { withoutInitialValue: true }).pipe(Stream.take(1), Stream.runDrain)

    return listen(done).pipe(
      Stream.tap((state) =>
        Effect.sync(() => {
          if ("text" in state && state.text) show(state.text)
          // So the person can fix a word or send it.
          if (state._tag === "Heard") commandInput.focus()
        }),
      ),
    )
  }),
)
