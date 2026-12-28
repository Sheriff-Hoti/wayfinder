"use client"

import * as React from "react"
import {
  CollapsiblePanel as CollapsiblePanelPrimitive,
  Collapsible as CollapsiblePrimitive,
  CollapsibleTrigger as CollapsibleTriggerPrimitive,
} from "@ui-sdk/react/collapsible"
import { cn } from "cn"
import { ChevronRightIcon } from "lucide-react"

const Collapsible = CollapsiblePrimitive

function CollapsibleTrigger({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof CollapsibleTriggerPrimitive>, "children"> & {
  children?: React.ReactNode
}) {
  return (
    <CollapsibleTriggerPrimitive
      className={cn(
        "group/collapsible-trigger flex w-full items-start gap-1 rounded-md text-left outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/30",
        className
      )}
      {...props}
    >
      <ChevronRightIcon
        aria-hidden="true"
        className="mt-0.5 size-3 shrink-0 group-aria-expanded/collapsible-trigger:rotate-90"
      />
      <span className="min-w-0 wrap-anywhere">{children}</span>
    </CollapsibleTriggerPrimitive>
  )
}

const CollapsibleContent = CollapsiblePanelPrimitive

export { Collapsible, CollapsibleTrigger, CollapsibleContent }
