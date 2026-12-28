"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Readout } from "@/components/ui/readout"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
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
    <form onSubmit={submit} className="mt-6">
      <FieldGroup>
        <Field name="name">
          <FieldLabel>Contact name</FieldLabel>
          <Input autoComplete="name" required />
          <FieldError match="valueMissing">Enter your name.</FieldError>
        </Field>
        <Field name="email" data-agent-secret>
          <FieldLabel>Contact email</FieldLabel>
          <Input type="email" autoComplete="email" required />
          <FieldError match="valueMissing">Enter your email address.</FieldError>
          <FieldError match="typeMismatch">Enter an email address like ada@example.com.</FieldError>
        </Field>
        <Field name="subject">
          <FieldLabel>Subject</FieldLabel>
          <Select items={[...contactSubjects]} placeholder="Choose a subject" required>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {contactSubjects.map((subject) => (
                <SelectItem key={subject} value={subject}>
                  {subject}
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
          <Button type="submit" data-agent-confirm="Sends the message in the contact form">
            Send message
          </Button>
        </div>
        <Readout
          role="status"
          aria-label="Status"
          value={sentTo ? `Thanks, ${sentTo}. Your message was sent.` : ""}
          render={<p />}
          className="text-sm"
        />
      </FieldGroup>
    </form>
  )
}
