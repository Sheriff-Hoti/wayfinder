import type { Metadata } from "next"
import { FinishConnecting } from "./finish-connecting"

export const metadata: Metadata = { title: "Connecting · Wayfinder" }

export default function ConnectPage() {
  return (
    <div>
      <h1 className="font-heading text-2xl font-semibold">Connecting to OpenRouter</h1>
      <p className="mt-2 text-muted-foreground">You&apos;ll be back where you were in a moment.</p>
      <FinishConnecting />
    </div>
  )
}
