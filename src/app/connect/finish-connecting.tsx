"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"

export function FinishConnecting() {
  const router = useRouter()

  useEffect(() => {
    // Loaded separately, like the command panel, which shares it.
    import("@/ai/browser")
      .then(({ finishConnecting }) => finishConnecting(new URLSearchParams(window.location.search)))
      .then((returnTo) => {
        if (returnTo) router.replace(returnTo)
      })
  }, [router])

  return null
}
