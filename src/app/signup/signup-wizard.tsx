"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PasswordInput, PasswordInputControl, PasswordInputToggle } from "@/components/ui/password-input"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Readout } from "@/components/ui/readout"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { roles, signupSteps, teamSizes } from "@/data/signup"

type Values = Partial<Record<"name" | "email" | "password" | "role" | "teamSize", string>>

const read = (form: HTMLFormElement | null) =>
  Object.fromEntries([...new FormData(form ?? undefined)].map(([key, value]) => [key, String(value)])) as Values

export function SignupWizard() {
  const [step, setStep] = useState(0)
  const [values, setValues] = useState<Values>({})
  const [moved, setMoved] = useState(false)
  const [done, setDone] = useState(false)

  function go(to: number, form: HTMLFormElement | null) {
    setValues((prev) => ({ ...prev, ...read(form) }))
    setStep(to)
    setMoved(true)
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (step < signupSteps.length - 1) go(step + 1, event.currentTarget)
    else setDone(true)
  }

  if (done) {
    return (
      <Card role="status" className="mt-6">
        <CardContent className="flex flex-col items-start gap-4">
          <Readout
            role="group"
            aria-label="Status"
            value={`Welcome, ${values.name}. Your account is ready.`}
            render={<p />}
          />
          <Button
            variant="secondary"
            onClick={() => {
              setValues({})
              setStep(0)
              setDone(false)
            }}
          >
            Start over
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="mt-6 flex flex-col gap-6">
      <ol aria-label="Sign-up steps" className="flex gap-2 text-sm">
        {signupSteps.map((name, index) => (
          <li
            key={name}
            aria-current={index === step ? "step" : undefined}
            className="flex-1 border-t-4 pt-2 text-muted-foreground aria-[current=step]:border-primary aria-[current=step]:font-medium aria-[current=step]:text-foreground"
          >
            {index + 1}. {name}
          </li>
        ))}
      </ol>

      {/* A form per step, so the browser checks only the fields on screen before moving on. */}
      <form key={step} onSubmit={submit}>
        <FieldGroup>
          {/* Moves focus to the new step's heading, but not on first load. */}
          <h2
            tabIndex={-1}
            ref={(el) => void (moved && el?.focus())}
            className="font-heading text-lg font-medium outline-none"
          >
            {signupSteps[step]}
          </h2>

          {step === 0 && (
            <>
              <Field name="name">
                <FieldLabel>Full name</FieldLabel>
                <Input autoComplete="name" required defaultValue={values.name} />
                <FieldError match="valueMissing">Enter your name.</FieldError>
              </Field>
              <Field name="email" data-agent-secret>
                <FieldLabel>Email</FieldLabel>
                <Input type="email" autoComplete="email" required defaultValue={values.email} />
                <FieldError match="valueMissing">Enter your email address.</FieldError>
                <FieldError match="typeMismatch">Enter an email address like ada@example.com.</FieldError>
              </Field>
              <Field name="password">
                <FieldLabel>Password</FieldLabel>
                <PasswordInput required autoComplete="new-password" defaultValue={values.password}>
                  {/* pattern, not minLength: browsers skip minLength for values an agent sets. */}
                  <PasswordInputControl pattern=".{8,}" />
                  <PasswordInputToggle />
                </PasswordInput>
                <FieldError match="valueMissing">Choose a password.</FieldError>
                <FieldError match="patternMismatch">Use at least 8 characters.</FieldError>
              </Field>
            </>
          )}

          {step === 1 && (
            <>
              <Field name="role">
                <FieldLabel>Role</FieldLabel>
                <Select items={[...roles]} placeholder="Choose a role" required defaultValue={values.role}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {roles.map((role) => (
                      <SelectItem key={role} value={role}>
                        {role}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError match="valueMissing">Choose a role.</FieldError>
              </Field>
              <Field>
                <FieldLabel>Team size</FieldLabel>
                <RadioGroup name="teamSize" defaultValue={values.teamSize ?? teamSizes[0]}>
                  {teamSizes.map((size) => (
                    <Label key={size} className="font-normal">
                      <RadioGroupItem value={size} />
                      {size}
                    </Label>
                  ))}
                </RadioGroup>
              </Field>
            </>
          )}

          {step === 2 && (
            <Card>
              <CardContent>
                <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
                  <dt className="text-muted-foreground">Name</dt>
                  <dd>{values.name}</dd>
                  <dt className="text-muted-foreground">Email</dt>
                  <dd>{values.email}</dd>
                  <dt className="text-muted-foreground">Role</dt>
                  <dd>{values.role}</dd>
                  <dt className="text-muted-foreground">Team size</dt>
                  <dd>{values.teamSize}</dd>
                </dl>
              </CardContent>
            </Card>
          )}

          <div className="flex gap-3">
            {step > 0 && (
              <Button variant="secondary" onClick={(event) => go(step - 1, event.currentTarget.closest("form"))}>
                Back
              </Button>
            )}
            {step === signupSteps.length - 1 ? (
              <Button type="submit" data-agent-confirm="Creates an account with the details you see on this page">
                Create account
              </Button>
            ) : (
              <Button type="submit">Continue</Button>
            )}
          </div>
        </FieldGroup>
      </form>
    </div>
  )
}
