import { Schema } from "effect"

export const contactSubjects = ["General", "Support", "Sales"] as const

export const ContactMessage = Schema.Struct({
  name: Schema.String.check(Schema.isNonEmpty({ message: "Enter your name." })),
  email: Schema.String.check(
    Schema.isPattern(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, {
      message: "Enter an email address like ada@example.com.",
    }),
  ),
  subject: Schema.Literals(contactSubjects).annotate({ message: "Choose a subject." }),
  message: Schema.String.check(
    Schema.isMinLength(10, { message: "Write at least 10 characters." }),
    Schema.isMaxLength(2000, { message: "Keep it under 2000 characters." }),
  ),
})

export type ContactMessage = typeof ContactMessage.Type
