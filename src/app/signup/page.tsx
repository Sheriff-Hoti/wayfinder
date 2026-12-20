import type { Metadata } from "next"
import { SignupWizard } from "./signup-wizard"

export const metadata: Metadata = { title: "Sign up · Wayfinder" }

export default function SignupPage() {
  return (
    <div className="max-w-xl">
      <h1 className="font-heading text-2xl font-semibold">Create your account</h1>
      <p className="mt-2 text-muted-foreground">Three short steps, and you&apos;re in.</p>
      <SignupWizard />
    </div>
  )
}
