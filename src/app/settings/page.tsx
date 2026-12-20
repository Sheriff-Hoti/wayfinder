import type { Metadata } from "next"
import { SettingsForm } from "./settings-form"

export const metadata: Metadata = { title: "Settings · Wayfinder" }

export default function SettingsPage() {
  return (
    <div className="max-w-xl">
      <h1 className="font-heading text-2xl font-semibold">Settings</h1>
      <p className="mt-2 text-muted-foreground">Choose how and when we contact you.</p>
      <SettingsForm />
    </div>
  )
}
