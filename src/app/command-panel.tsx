"use client"

import { usePathname } from "next/navigation"
import { useRef } from "react"
import { type LogEntry, maxRequests } from "@/ai/agent"
import { askPerson, clearConversation, disconnect, runCommand, startConnecting, useAgent, useConnection } from "@/ai/browser"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { commandInput } from "./command-input"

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
          keyStillWorks={connection._tag === "Disconnected" && connection.keyStillWorks}
        />
      )}
    </div>
  )
}

function Connect({
  connecting,
  problem,
  keyStillWorks,
}: {
  connecting: boolean
  problem?: string
  keyStillWorks?: boolean
}) {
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
      {keyStillWorks && (
        <p role="status">
          You&apos;re disconnected, but your key still works on OpenRouter until it expires. To stop it now, delete the
          key named Wayfinder in{" "}
          <a
            href="https://openrouter.ai/settings/keys"
            target="_blank"
            rel="noreferrer"
            className="text-primary underline underline-offset-4"
          >
            your OpenRouter keys<span className="sr-only"> (opens in a new tab)</span>
          </a>
          .
        </p>
      )}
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

function EntryText({ entry }: { entry: LogEntry }) {
  return (
    <>
      <span className="sr-only">{speaker[entry.kind]}</span>
      {entry.text}
    </>
  )
}

function Commands() {
  const { running, log, freeRequestsLeft } = useAgent()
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
            {entry.seen === undefined ? (
              <EntryText entry={entry} />
            ) : (
              <Collapsible>
                <CollapsibleTrigger>
                  <EntryText entry={entry} />
                </CollapsibleTrigger>
                {/* Off, or the log would read all of it out when it opens. */}
                <CollapsibleContent aria-live="off">
                  <pre
                    tabIndex={0}
                    role="group"
                    aria-label="What the agent saw"
                    className="mt-1 max-h-64 overflow-auto rounded-md bg-muted p-2 wrap-anywhere whitespace-pre-wrap outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
                  >
                    {entry.seen}
                  </pre>
                </CollapsibleContent>
              </Collapsible>
            )}
            {entry.models && <span className="block text-xs text-muted-foreground">{entry.models}</span>}
          </li>
        ))}
      </ol>
      <form onSubmit={send} className="flex flex-col gap-3">
        <Field name="command">
          <FieldLabel>Command</FieldLabel>
          <Input controller={commandInput} placeholder="Go to the products page" autoComplete="off" required />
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
      {freeRequestsLeft !== undefined && (
        <p className="text-xs text-muted-foreground">
          {freeRequestsLeft === 0
            ? "You have no free requests left today."
            : `${freeRequestsLeft} free ${freeRequestsLeft === 1 ? "request" : "requests"} left today. A command can use up to ${maxRequests}.`}
        </p>
      )}
      <div className="flex gap-2">
        <Button variant="ghost" size="sm" disabled={running} onClick={() => clearConversation()}>
          Clear conversation
        </Button>
        <Button variant="ghost" size="sm" disabled={running} onClick={() => disconnect()}>
          Disconnect
        </Button>
      </div>
      <Question onStop={() => stop.current?.()} />
    </>
  )
}

function Question({ onStop }: { onStop: () => void }) {
  return (
    // In the body, because the panel is hidden on narrow windows and the question must not be.
    <AlertDialog controller={askPerson.controller} container={document.body}>
      <AlertDialogContent data-agent-hidden>
        {({ payload }) => (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>Let the agent do this?</AlertDialogTitle>
              <AlertDialogDescription>{String(payload ?? "")}.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              {/* The dialog covers the panel's own Stop button. */}
              <Button variant="ghost" onClick={onStop}>
                Stop
              </Button>
              <AlertDialogCancel>Refuse</AlertDialogCancel>
              <AlertDialogAction value="confirm">Approve</AlertDialogAction>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialogContent>
    </AlertDialog>
  )
}
