import { Schema } from "effect"

type StructSchema = Schema.ConstraintDecoder<unknown> & { readonly fields: Schema.Struct.Fields }

export type FieldErrors = Partial<Record<string, string>>

export type Validation<A> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly errors: FieldErrors }

// Reads only the schema's own keys, trimmed, so missing or stray form entries never reach the decoder.
export function validateForm<S extends StructSchema>(
  schema: S,
  data: FormData,
): Validation<S["Type"]> {
  const input = Object.fromEntries(
    Object.keys(schema.fields).map((key) => [key, String(data.get(key) ?? "").trim()]),
  )
  const result = Schema.toStandardSchemaV1(schema, {
    parseOptions: { errors: "all" },
  })["~standard"].validate(input)
  if (result instanceof Promise) throw new Error("Form schemas must validate synchronously")
  if (!result.issues) return { ok: true, value: result.value }

  const errors: FieldErrors = {}
  for (const issue of result.issues) {
    const key = String(issue.path?.[0] ?? "")
    errors[key] ??= issue.message
  }
  return { ok: false, errors }
}
