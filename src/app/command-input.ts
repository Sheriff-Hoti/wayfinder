import { createDrawerController } from "@ui-sdk/react/drawer"
import { createInputController } from "@ui-sdk/react/input"

// Lets the home page fill in the command panel's input.
export const commandInput = createInputController()
// Opens and closes the command panel on small screens. Does nothing where it's always open.
export const commandDrawer = createDrawerController<"focus-input">()
