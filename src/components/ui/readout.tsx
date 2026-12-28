"use client"

import { definePrimitive } from "@ui-sdk/core"
import { createParts, type PartProps } from "@ui-sdk/react/primitive"

const readValue = ({ value }: { value: string }) => ({ value })

// The agent only sees ui-sdk components, so text it should read needs one. Not in the shadcn registry.
const readout = definePrimitive({
  name: "readout",
  options: { value: "string" },
  state: readValue,
  sync: readValue,
  api: () => ({}),
  slots: (slot) => ({ root: slot({}) }),
  agent: { actions: [] },
})

const { Root } = createParts(readout, { root: "div" })

// Text the agent can read but not change. Shows the value unless it has children.
function Readout({
  value,
  children = value,
  ...props
}: Omit<PartProps<"div">, "children"> & {
  value: string
  "aria-label": string
  role: "group" | "status"
  children?: React.ReactNode
}) {
  return (
    <Root value={value} {...props}>
      {children}
    </Root>
  )
}

export { Readout }
