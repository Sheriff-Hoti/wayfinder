import { Effect, Exit, Stream } from "effect"
import { Atom } from "effect/reactivity"
import { listen } from "@/ai/speech"
import { commandInput } from "./command-input"

// Counts presses of Done.
export const doneAtom = Atom.make(0)

// Write to it to start listening. What it hears goes after the text already in the command panel's input.
// Write Atom.Reset to cancel, which brings that text back.
export const speechAtom = Atom.fn((_: void, get) =>
  Stream.suspend(() => {
    let before = commandInput.getValue()
    let shown = before
    const show = (heard: string) =>
      Effect.sync(() => {
        // An example from the home page may have replaced the text meanwhile.
        if (commandInput.getValue() !== shown) before = commandInput.getValue()
        commandInput.setValue(heard ? `${before.trimEnd()} ${heard}`.trimStart() : before)
        shown = commandInput.getValue()
      })
    const done = get.stream(doneAtom, { withoutInitialValue: true }).pipe(Stream.take(1), Stream.runDrain)

    return listen(done).pipe(
      Stream.tap((state) =>
        Effect.andThen(
          show("text" in state ? state.text : ""),
          // The button that had focus is about to disappear.
          state._tag === "Heard" || state._tag === "Failed" ? Effect.sync(commandInput.focus) : Effect.void,
        ),
      ),
      Stream.onExit((exit) => (Exit.isFailure(exit) ? show("") : Effect.void)),
    )
  }),
)
