"use client"

import * as React from "react"
import * as PasswordInputPrimitive from "@ui-sdk/react/password-input"
import { cn } from "cn"
import { EyeIcon, EyeOffIcon } from "lucide-react"

// Not in the shadcn registry: the ui-sdk PasswordInput styled like shadcn's Input.
// The root is the box; the native input and the toggle sit inside it.
function PasswordInput({
  className,
  children,
  ...props
}: React.ComponentProps<typeof PasswordInputPrimitive.PasswordInput>) {
  return (
    <PasswordInputPrimitive.PasswordInput
      className={cn(
        "flex h-8 w-full min-w-0 items-center rounded-2xl border border-transparent bg-input/50 ps-2.5 transition-[color,box-shadow] duration-200 has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/30 has-aria-invalid:border-destructive has-aria-invalid:ring-3 has-aria-invalid:ring-destructive/20 data-disabled:opacity-50 dark:has-aria-invalid:border-destructive/50 dark:has-aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
    >
      {children}
    </PasswordInputPrimitive.PasswordInput>
  )
}

function PasswordInputControl({
  className,
  ...props
}: React.ComponentProps<typeof PasswordInputPrimitive.PasswordInputControl>) {
  return (
    <PasswordInputPrimitive.PasswordInputControl
      className={cn(
        "h-full min-w-0 flex-1 bg-transparent py-1 text-base outline-none placeholder:text-muted-foreground md:text-sm",
        className
      )}
      {...props}
    />
  )
}

function PasswordInputToggle({
  className,
  "aria-label": ariaLabel = "Show password",
  ...props
}: Omit<React.ComponentProps<typeof PasswordInputPrimitive.PasswordInputToggle>, "children">) {
  return (
    <PasswordInputPrimitive.PasswordInputToggle
      aria-label={ariaLabel}
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-2xl text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/30 [&_svg]:size-4",
        className
      )}
      {...props}
    >
      {(state) => (state.visible ? <EyeOffIcon aria-hidden="true" /> : <EyeIcon aria-hidden="true" />)}
    </PasswordInputPrimitive.PasswordInputToggle>
  )
}

export { PasswordInput, PasswordInputControl, PasswordInputToggle }
