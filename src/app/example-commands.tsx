"use client"

import { Button } from "@/components/ui/button"
import { exampleCommands } from "@/data/example-commands"
import { commandDrawer, commandInput } from "./command-input"

export function ExampleCommands() {
  return (
    // Hidden from the agent, which would read these as things to do.
    <section aria-labelledby="examples" data-agent-hidden className="mt-10">
      <h2 id="examples" className="font-heading text-lg font-medium">
        Connect OpenRouter, then try one of these
      </h2>
      <ul className="mt-4 flex flex-wrap gap-2">
        {exampleCommands.map((command) => (
          <li key={command}>
            <Button
              variant="outline"
              className="h-auto min-h-8 py-1 text-left whitespace-normal"
              onClick={() => {
                commandInput.setValue(command)
                commandInput.focus()
                commandDrawer.open({ payload: "focus-input" })
              }}
            >
              {/* Or the agent could take "Contact" to mean this button, which it may not press. */}
              <span data-agent-hidden>{command}</span>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
