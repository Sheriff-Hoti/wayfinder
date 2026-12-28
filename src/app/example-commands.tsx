"use client"

import { Button } from "@/components/ui/button"
import { exampleCommands } from "@/data/example-commands"
import { commandInput } from "./command-input"

export function ExampleCommands() {
  return (
    // Hidden where the command panel is, and from the agent, which would read these as things to do.
    <section aria-labelledby="examples" data-agent-hidden className="mt-10 hidden lg:block">
      <h2 id="examples" className="font-heading text-lg font-medium">
        Connect OpenRouter, then try one of these
      </h2>
      <ul className="mt-4 flex flex-wrap gap-2">
        {exampleCommands.map((command) => (
          <li key={command}>
            <Button
              variant="outline"
              onClick={() => {
                commandInput.setValue(command)
                commandInput.focus()
              }}
            >
              {command}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
