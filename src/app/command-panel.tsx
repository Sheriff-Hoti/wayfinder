"use client"

import { useAtom, useAtomSet, useAtomValue } from "@effect/atom-react"
import { Drawer, DrawerClose, DrawerContent, DrawerTitle, DrawerTrigger } from "@ui-sdk/react/drawer"
import { Option } from "effect"
import { AsyncResult, Atom } from "effect/reactivity"
import { Toggle } from "@ui-sdk/react/toggle"
import { ChevronUpIcon, MicIcon, XIcon } from "lucide-react"
import { usePathname } from "next/navigation"
import { useEffect, useState, useSyncExternalStore } from "react"
import { type AgentState, type LogEntry, maxRequests } from "@/ai/agent"
import {
  agentAtom,
  askPerson,
  clearConversation,
  commandAtom,
  connectionAtom,
  disconnect,
  startConnecting,
} from "@/ai/browser"
import { canListen } from "@/ai/speech"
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
import { Button, buttonVariants } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { commandDrawer, commandInput } from "./command-input"
import { doneAtom, speechAtom } from "./command-speech"

// Tailwind's lg.
const wideQuery = "(min-width: 64rem)"
const onWidthChange = (listener: () => void) => {
  const query = window.matchMedia(wideQuery)
  query.addEventListener("change", listener)
  return () => query.removeEventListener("change", listener)
}
const useIsWide = () =>
  useSyncExternalStore(
    onWidthChange,
    () => window.matchMedia(wideQuery).matches,
    () => true,
  )

export function CommandPanel() {
  const wide = useIsWide()
  const connection = useAtomValue(connectionAtom)
  const agent = useAtomValue(agentAtom)
  const connected = connection._tag === "Connected"
  const problem = connection._tag === "Disconnected" ? connection.problem : undefined

  const content = connected ? (
    <Commands {...agent} />
  ) : (
    <Connect
      connecting={connection._tag === "Connecting"}
      problem={problem}
      keyStillWorks={connection._tag === "Disconnected" && connection.keyStillWorks}
    />
  )

  return (
    <>
      {wide ? (
        // Prerendered on every screen, so CSS hides it until a small one switches to the bar.
        // As tall as the window minus the header, so the panel scrolls and not the page.
        <div className="sticky top-0 hidden max-h-[calc(100dvh-3.5rem)] flex-col lg:flex">
          <h2 className="px-4 pt-4 pb-2 font-heading font-semibold">Command panel</h2>
          <PanelScroller>{content}</PanelScroller>
        </div>
      ) : (
        <SmallPanel running={agent.running} news={connected ? latest(agent) : problem}>
          {content}
        </SmallPanel>
      )}
      {connected && <Question />}
    </>
  )
}

function latest({ log }: AgentState) {
  const entry = log.at(-1)
  return entry && (entry.kind === "command" ? "Working…" : <EntryText entry={entry} />)
}

function PanelScroller({ children }: { children: React.ReactNode }) {
  return (
    // Reversed, so a long conversation opens at its end and stays there as it grows.
    <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain px-4 pb-4">
      <div className="flex flex-col gap-4">{children}</div>
    </div>
  )
}

function SmallPanel({ running, news, children }: { running: boolean; news?: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const setSpeech = useAtomSet(speechAtom)
  const setCommand = useAtomSet(commandAtom)

  function changeOpen(open: boolean) {
    setOpen(open)
    // The microphone is never on out of sight.
    if (!open) setSpeech(Atom.Reset)
  }

  return (
    // Never modal: the agent can't operate a page that is blocked.
    // On touch screens, the default driver would cover the page and take its taps.
    <Drawer controller={commandDrawer} open={open} onOpenChange={changeOpen} modal={false} driver="pointer">
      <div className="flex items-center gap-2">
        <DrawerTrigger className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "min-w-0 flex-1 justify-between")}>
          <span className="truncate">
            <span className={news ? "sr-only" : undefined}>Command panel</span>
            {news && <span className="sr-only">. </span>}
            {/* For the same reason as in the log. */}
            <span data-agent-hidden>{news}</span>
          </span>
          <ChevronUpIcon aria-hidden="true" />
        </DrawerTrigger>
        {running && (
          <Button variant="outline" size="lg" onClick={() => setCommand(Atom.Interrupt)}>
            Stop
          </Button>
        )}
      </div>
      {/* The log reads itself out while the panel is expanded. */}
      <p role="status" className="sr-only">
        {!open && news}
      </p>
      <DrawerContent
        keepMounted
        initialFocus={() =>
          commandDrawer.getPayload() === "focus-input" ? document.querySelector<HTMLElement>("[name=command]") : null
        }
        className="flex max-h-[70dvh] w-full flex-col rounded-t-2xl border-t bg-popover text-popover-foreground shadow-xl outline-none"
      >
        <div className="flex items-center justify-between px-4 pt-3 pb-2">
          <DrawerTitle className="font-heading font-semibold">Command panel</DrawerTitle>
          <DrawerClose aria-label="Collapse" className={buttonVariants({ variant: "ghost", size: "icon-lg" })}>
            <XIcon aria-hidden="true" />
          </DrawerClose>
        </div>
        <PanelScroller>{children}</PanelScroller>
      </DrawerContent>
    </Drawer>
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

const speechProblems: Record<string, string> = {
  "not-allowed": "The microphone is blocked. Allow it in your browser's settings for this site.",
  "service-not-allowed": "Your browser doesn't allow speech recognition here.",
  "audio-capture": "No microphone was found.",
  "no-speech": "Nothing was heard.",
  network: "Your browser couldn't reach its speech service.",
}

function Commands({ running, log, freeRequestsLeft }: AgentState) {
  const [speech, setSpeech] = useAtom(speechAtom)
  const setDone = useAtomSet(doneAtom)
  const setCommand = useAtomSet(commandAtom)
  const listening = speech.waiting
  const speechState = Option.getOrUndefined(AsyncResult.value(speech))
  const microphone =
    listening && speechState?._tag === "Starting"
      ? "starting"
      : listening && speechState?._tag === "Listening"
        ? "on"
        : "off"
  const speechProblem = !listening && speechState?._tag === "Failed" ? speechState.reason : undefined

  // Disconnecting, or a window that changes width, takes the panel away.
  useEffect(() => () => setSpeech(Atom.Reset), [setSpeech])

  function changeMicrophone(on: boolean) {
    if (on) setSpeech()
    else if (microphone === "on") setDone((presses) => presses + 1)
    else setSpeech(Atom.Reset)
  }

  function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const text = String(new FormData(form).get("command")).trim()
    if (!text || running || listening) return
    form.reset()
    setCommand(text)
    commandDrawer.close()
  }

  return (
    <>
      <ol role="log" aria-label="Commands" className="flex flex-col gap-2 empty:hidden">
        {log.map((entry) => (
          <li
            key={entry.id}
            className={cn(
              "wrap-anywhere",
              entry.kind === "command" && "whitespace-pre-wrap rounded-2xl bg-muted px-3 py-2",
              entry.kind === "step" && "text-xs text-muted-foreground",
              entry.kind === "problem" && "text-destructive",
            )}
          >
            {entry.seen === undefined ? (
              <EntryText entry={entry} />
            ) : (
              <Collapsible>
                <CollapsibleTrigger>
                  {/* Or the agent could take a name in here to mean this button, which it may not press. */}
                  <span data-agent-hidden>
                    <EntryText entry={entry} />
                  </span>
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
          <div className="flex items-end gap-2">
            <Textarea
              autoResize
              className="min-h-[calc(3lh+1rem+2px)]"
              controller={commandInput}
              placeholder="Go to the products page"
              autoComplete="off"
              enterKeyHint="send"
              required
              readOnly={listening}
              onValueChange={() => {
                if (speechProblem) setSpeech(Atom.Reset)
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return
                event.preventDefault()
                event.currentTarget.form?.requestSubmit()
              }}
            />
            {canListen() && (
              <Toggle
                aria-label="Speak a command"
                pressed={microphone !== "off"}
                onPressedChange={changeMicrophone}
                className={cn(
                  buttonVariants({ variant: "outline", size: "icon" }),
                  "relative data-pressed:border-transparent data-pressed:bg-destructive data-pressed:text-background dark:data-pressed:bg-destructive",
                  microphone === "starting" && "motion-safe:animate-pulse",
                )}
              >
                {microphone === "on" && (
                  <>
                    <span className="absolute inset-0.5 rounded-full bg-destructive/50 motion-safe:animate-ping motion-safe:[animation-duration:2s] motion-reduce:-inset-1 motion-reduce:bg-destructive/30" />
                    <span className="absolute inset-0.5 rounded-full bg-destructive/50 [animation-delay:1s] motion-safe:animate-ping motion-safe:[animation-duration:2s] motion-reduce:hidden" />
                    <span className="absolute inset-0 rounded-full bg-destructive" />
                  </>
                )}
                <MicIcon aria-hidden="true" className="relative" />
              </Toggle>
            )}
          </div>
          <FieldError match="valueMissing">Type a command.</FieldError>
        </Field>
        <p role="alert" className="text-destructive empty:hidden">
          {speechProblem && (speechProblems[speechProblem] ?? "Speech recognition stopped working. Try again.")}
        </p>
        <p role="status" className="text-muted-foreground empty:hidden">
          {microphone === "starting" && "Waiting for the microphone…"}
          {microphone === "on" && "Listening…"}
        </p>
        {canListen() && (
          <p className="text-xs text-muted-foreground">
            Your browser may send what you say to its own speech service. Don&apos;t say real personal details.
          </p>
        )}
        <div className="flex gap-2">
          <Button type="submit" disabled={running || listening}>
            {running ? "Working…" : "Send"}
          </Button>
          {running && (
            <Button variant="outline" onClick={() => setCommand(Atom.Interrupt)}>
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
    </>
  )
}

function Question() {
  const setDone = useAtomSet(doneAtom)
  const setCommand = useAtomSet(commandAtom)

  return (
    <AlertDialog
      controller={askPerson.controller}
      onOpenChange={(open) => {
        // It covers the panel, so the person couldn't stop the microphone.
        if (open) setDone((presses) => presses + 1)
      }}
    >
      <AlertDialogContent data-agent-hidden>
        {({ payload }) => (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>Let the agent do this?</AlertDialogTitle>
              <AlertDialogDescription>{String(payload ?? "")}.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              {/* The dialog covers the panel's own Stop button. */}
              <Button variant="ghost" onClick={() => setCommand(Atom.Interrupt)}>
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
