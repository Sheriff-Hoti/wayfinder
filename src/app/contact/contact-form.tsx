"use client"

import { useState } from "react"
import { Button } from "@ui-sdk/react/button"
import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select"
import { Textarea } from "@ui-sdk/react/textarea"
import { contactSubjects } from "@/data/contact"

export function ContactForm() {
  const [sentTo, setSentTo] = useState<string | null>(null)

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    setSentTo(String(new FormData(form).get("name")))
    form.reset()
  }

  return (
    <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
      <Field name="name">
        <FieldLabel>Contact name</FieldLabel>
        <Input autoComplete="name" required />
        <FieldError match="valueMissing">Enter your name.</FieldError>
      </Field>
      <Field name="email">
        <FieldLabel>Contact email</FieldLabel>
        <Input type="email" autoComplete="email" required />
        <FieldError match="valueMissing">Enter your email address.</FieldError>
        <FieldError match="typeMismatch">Enter an email address like ada@example.com.</FieldError>
      </Field>
      <Field name="subject">
        <FieldLabel>Subject</FieldLabel>
        <Select items={[...contactSubjects]} placeholder="Choose a subject" required>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {contactSubjects.map((subject) => (
              <SelectItem key={subject} value={subject}>
                {subject}
                <SelectItemIndicator />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError match="valueMissing">Choose a subject.</FieldError>
      </Field>
      <Field name="message">
        <FieldLabel>Message</FieldLabel>
        <Textarea required minLength={10} maxLength={2000} />
        <FieldError match="valueMissing">Write your message.</FieldError>
        <FieldError match="tooShort">Write at least 10 characters.</FieldError>
      </Field>
      <div>
        <Button type="submit" data-variant="solid">
          Send message
        </Button>
      </div>
      <p role="status" className="text-sm">
        {sentTo && `Thanks, ${sentTo}. Your message was sent.`}
      </p>
    </form>
  )
}
