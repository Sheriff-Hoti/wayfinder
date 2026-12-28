"use client"

import dynamic from "next/dynamic"
import { Suspense } from "react"

function PanelUnavailable() {
  return <p role="alert">The command panel couldn&apos;t load. Reload the page to try again.</p>
}

const CommandPanel = dynamic(() =>
  import("./command-panel").then(
    (panel) => panel.CommandPanel,
    // Without this, a failed download would take the whole page down.
    () => PanelUnavailable,
  ),
)

// Its code is large, so it loads separately. It is still prerendered, so nothing moves when the code arrives.
// A client component, because Next.js doesn't split what a Server Component imports.
export function LazyCommandPanel() {
  return (
    // Without its own boundary, the whole page would wait for the code before it responds.
    <Suspense>
      <CommandPanel />
    </Suspense>
  )
}
