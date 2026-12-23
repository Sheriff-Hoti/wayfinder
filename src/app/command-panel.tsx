"use client"

import { usePathname } from "next/navigation"
import { useRef } from "react"
import type { LogEntry } from "@/ai/agent"
import { disconnect, runCommand, startConnecting, useAgent, useConnection } from "@/ai/browser"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

export function CommandPanel() {
  const connection = useConnection()

  return (
    <div className="flex flex-col gap-4">
      <h2 className="font-heading font-semibold">Command panel</h2>
      {connection._tag === "Connected" ? (
        <Commands />
      ) : (
        <Connect
          connecting={connection._tag === "Connecting"}
          problem={connection._tag === "Disconnected" ? connection.problem : undefined}
        />
      )}
    </div>
  )
}

function Connect({ connecting, problem }: { connecting: boolean; problem?: string }) {
  const pathname = usePathname()

  async function connect() {
    const url = await startConnecting(pathname)
    if (url) window.location.assign(url)
  }

  return (
    <>
      <p>
        Type what you want done on these pages and an AI agent does it for you. It uses a free model through your own
        OpenRouter account.
      </p>
      <p className="text-muted-foreground">
        Your commands and what&apos;s on the page, including what you type into forms, go to OpenRouter and the
        model&apos;s provider, which may train on them. Don&apos;t enter real personal details. Reloading the page
        disconnects you.
      </p>
      <p role="alert" className="text-destructive empty:hidden">
        {problem}
      </p>
      <Button onClick={connect} disabled={connecting}>
        {connecting ? "Connecting…" : "Connect OpenRouter"}
      </Button>
    </>
  )
}

const speaker: Record<LogEntry["kind"], string> = {
  command: "You: ",
  step: "Step: ",
  answer: "Agent: ",
  problem: "Problem: ",
}

function Commands() {
  const { running, log } = useAgent()
  const stop = useRef<() => void>(undefined)

  function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const text = String(new FormData(form).get("command")).trim()
    if (!text || running) return
    form.reset()
    stop.current = runCommand(text)
  }

  return (
    <>
      <ol role="log" aria-label="Commands" className="flex flex-col gap-2 empty:hidden">
        {log.map((entry) => (
          <li
            key={entry.id}
            className={cn(
              "wrap-anywhere",
              entry.kind === "command" && "rounded-2xl bg-muted px-3 py-2",
              entry.kind === "step" && "text-xs text-muted-foreground",
              entry.kind === "problem" && "text-destructive",
            )}
          >
            <span className="sr-only">{speaker[entry.kind]}</span>
            {entry.text}
            {entry.models && <span className="block text-xs text-muted-foreground">{entry.models}</span>}
          </li>
        ))}
      </ol>
      <form onSubmit={send} className="flex flex-col gap-3">
        <Field name="command">
          <FieldLabel>Command</FieldLabel>
          <Input placeholder="Go to the products page" autoComplete="off" required />
          <FieldError match="valueMissing">Type a command.</FieldError>
        </Field>
        <div className="flex gap-2">
          <Button type="submit" disabled={running}>
            {running ? "Working…" : "Send"}
          </Button>
          {running && (
            <Button variant="outline" onClick={() => stop.current?.()}>
              Stop
            </Button>
          )}
        </div>
      </form>
      <Button variant="ghost" size="sm" className="self-start" disabled={running} onClick={() => disconnect()}>
        Disconnect
      </Button>
    </>
  )
}
