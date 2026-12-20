import type { Metadata } from "next"
import { ContactForm } from "./contact-form"

export const metadata: Metadata = { title: "Contact · Wayfinder" }

export default function ContactPage() {
  return (
    <div className="max-w-xl">
      <h1 className="font-heading text-2xl font-semibold">Contact us</h1>
      <p className="mt-2 text-muted-foreground">Send us a message and we&apos;ll get back to you.</p>
      <ContactForm />
    </div>
  )
}
