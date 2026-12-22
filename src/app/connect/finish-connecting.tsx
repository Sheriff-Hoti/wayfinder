"use client"

import { useRouter } from "next/navigation"
import { useEffect } from "react"
import { finishConnecting } from "@/ai/browser"

export function FinishConnecting() {
  const router = useRouter()

  useEffect(() => {
    finishConnecting(new URLSearchParams(window.location.search)).then((returnTo) => {
      if (returnTo) router.replace(returnTo)
    })
  }, [router])

  return null
}
