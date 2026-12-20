"use client"

import type { ComponentProps } from "react"
import { Field, FieldDescription, FieldError, FieldLabel } from "@ui-sdk/react/field"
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

type FieldProps = {
  name: string
  label: string
  description?: string
  error?: string
}

function FieldShell({ name, label, description, error, children }: FieldProps & { children: React.ReactNode }) {
  return (
    <Field name={name} invalid={error ? true : undefined}>
      <FieldLabel>{label}</FieldLabel>
      {children}
      {description && <FieldDescription>{description}</FieldDescription>}
      {error && <FieldError match>{error}</FieldError>}
    </Field>
  )
}

export function TextField({
  name,
  label,
  description,
  error,
  ...input
}: FieldProps & Omit<ComponentProps<typeof Input>, "name">) {
  return (
    <FieldShell name={name} label={label} description={description} error={error}>
      <Input {...input} />
    </FieldShell>
  )
}

export function TextareaField({
  name,
  label,
  description,
  error,
  ...textarea
}: FieldProps & Omit<ComponentProps<typeof Textarea>, "name">) {
  return (
    <FieldShell name={name} label={label} description={description} error={error}>
      <Textarea {...textarea} />
    </FieldShell>
  )
}

export function SelectField({
  name,
  label,
  description,
  error,
  items,
  ...select
}: FieldProps & { items: readonly string[] } & {
  placeholder?: string
  defaultValue?: string
  onValueChange?: (value: string | null) => void
}) {
  return (
    <FieldShell name={name} label={label} description={description} error={error}>
      <Select items={[...items]} {...select}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item} value={item}>
              {item}
              <SelectItemIndicator />
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FieldShell>
  )
}
