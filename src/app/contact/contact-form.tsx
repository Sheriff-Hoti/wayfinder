"use client"

import { useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { SelectField, TextareaField, TextField } from "@/components/ui/form-fields"
import { ContactMessage, contactSubjects } from "@/data/contact"
import { validateForm, type FieldErrors } from "@/lib/validate"

type Status = { kind: "idle" } | { kind: "error"; count: number } | { kind: "sent"; name: string }

export function ContactForm() {
  const [errors, setErrors] = useState<FieldErrors>({})
  const [status, setStatus] = useState<Status>({ kind: "idle" })
  const clear = (name: string) => () => setErrors((prev) => ({ ...prev, [name]: undefined }))

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const result = validateForm(ContactMessage, new FormData(form))
    if (!result.ok) {
      setErrors(result.errors)
      setStatus({ kind: "error", count: Object.keys(result.errors).length })
      return
    }
    setErrors({})
    setStatus({ kind: "sent", name: result.value.name })
    form.reset()
  }

  return (
    <form noValidate onSubmit={submit} className="mt-6 flex flex-col gap-4">
      <TextField name="name" label="Contact name" autoComplete="name" error={errors.name} onValueChange={clear("name")} />
      <TextField
        name="email"
        label="Contact email"
        inputMode="email"
        autoComplete="email"
        error={errors.email}
        onValueChange={clear("email")}
      />
      <SelectField
        name="subject"
        label="Subject"
        placeholder="Choose a subject"
        items={contactSubjects}
        error={errors.subject}
        onValueChange={clear("subject")}
      />
      <TextareaField name="message" label="Message" error={errors.message} onValueChange={clear("message")} />
      <div>
        <Button type="submit" data-variant="solid">
          Send message
        </Button>
      </div>
      <p role="status" className="text-sm">
        {status.kind === "sent" && `Thanks, ${status.name}. Your message was sent.`}
        {status.kind === "error" &&
          `Fix ${status.count} ${status.count === 1 ? "field" : "fields"} before sending.`}
      </p>
    </form>
  )
}
