import assert from "node:assert/strict"
import { test } from "node:test"
import { ContactMessage } from "../data/contact.ts"
import { validateForm } from "./validate.ts"

const form = (entries: Record<string, string>) => {
  const data = new FormData()
  for (const [key, value] of Object.entries(entries)) data.set(key, value)
  return data
}

test("reports one message per invalid field", () => {
  const result = validateForm(ContactMessage, form({ name: "  ", email: "nope", message: "short" }))
  assert.deepEqual(result, {
    ok: false,
    errors: {
      name: "Enter your name.",
      email: "Enter an email address like ada@example.com.",
      subject: "Choose a subject.",
      message: "Write at least 10 characters.",
    },
  })
})

test("returns the trimmed, typed value when valid", () => {
  const result = validateForm(
    ContactMessage,
    form({ name: " Ada ", email: "ada@example.com", subject: "Sales", message: "Hello there, Wayfinder!", extra: "x" }),
  )
  assert.deepEqual(result, {
    ok: true,
    value: { name: "Ada", email: "ada@example.com", subject: "Sales", message: "Hello there, Wayfinder!" },
  })
})
