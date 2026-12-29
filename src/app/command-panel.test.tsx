import assert from "node:assert/strict"
import { after, afterEach, before, beforeEach, test } from "node:test"
import { JSDOM } from "jsdom"
import type { ComponentType } from "react"
import type { Root } from "react-dom/client"
import { FakeEngine } from "@/ai/fake-speech-engine"

// The real pages, command panel and ui-sdk bridge. Only OpenRouter and the speech engine are fake.

const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>", {
  url: "http://localhost/",
  pretendToBeVisual: true,
})
const { window } = dom
for (const key of Object.getOwnPropertyNames(window)) {
  if (!(key in globalThis)) Object.defineProperty(globalThis, key, { get: () => window[key], configurable: true })
}
// Node has its own versions of these, which jsdom's elements don't accept.
for (const key of ["window", "document", "navigator", "sessionStorage", "Event", "EventTarget", "CustomEvent", "FormData", "AbortController", "AbortSignal"]) {
  Object.defineProperty(globalThis, key, { value: window[key], configurable: true, writable: true })
}
// Makes ui-sdk's development warnings fail the test.
Object.assign(globalThis, { __UI_SDK_STRICT__: true })
// What ui-sdk needs and jsdom lacks, from the ui-sdk skill's testing guide.
Object.assign(window.HTMLElement.prototype, { showPopover() {}, hidePopover() {} })
Object.assign(window.Element.prototype, {
  getAnimations: () => [],
  scrollIntoView() {},
  checkVisibility: () => true,
  getClientRects: () => [],
})
Object.assign(window.document, { elementFromPoint: () => null, elementsFromPoint: () => [] })
Object.assign(globalThis, {
  ResizeObserver: class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
})
// The window's width, as far as the page can tell. Tailwind's own styles don't load here.
let wide = true
const widthListeners = new Set<() => void>()
const setWide = (next: boolean) => {
  wide = next
  for (const listener of widthListeners) listener()
}
window.matchMedia = (query: string) =>
  ({
    get matches() {
      return query === "(min-width: 64rem)" && wide
    },
    addEventListener: (_: string, listener: () => void) => widthListeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => widthListeners.delete(listener),
  }) as unknown as MediaQueryList
const style = window.document.createElement("style")
style.textContent = "[popover] { display: block !important }"
window.document.head.append(style)

type Step = { ref: string; action: string; args?: Array<unknown> }
type Reply = { tool: "act"; steps: Array<Step> } | { tool: "snapshot" } | { tool: "query"; text: string } | string

let replies: Array<Reply> = []
// What the model was sent, one entry per request.
let requests: Array<string> = []
let freeRequestsLeft = 50
globalThis.fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input)
  if (url.endsWith("/auth/keys")) return Response.json({ key: "sk-test" })
  if (url.endsWith("/api/v1/key")) {
    return Response.json({ data: { free_model_daily_requests: { used: 0, limit: 50, remaining: freeRequestsLeft } } })
  }
  assert.equal(url, "https://openrouter.ai/api/v1/chat/completions")
  const { messages } = JSON.parse(await new Response(init?.body).text())
  requests.push(JSON.stringify(messages))
  const reply = replies.shift() ?? "Done."
  const message =
    typeof reply === "string"
      ? { role: "assistant", content: reply }
      : {
          role: "assistant",
          content: null,
          tool_calls: [
            {
              id: `call-${requests.length}`,
              type: "function",
              function: {
                name: reply.tool,
                arguments: JSON.stringify({ ...reply, tool: undefined }),
              },
            },
          ],
        }
  const finish_reason = typeof reply === "string" ? "stop" : "tool_calls"
  return Response.json({ id: "gen-1", object: "chat.completion", model: "m", created: 1, choices: [{ index: 0, message, finish_reason }] })
}

const React = await import("react")
const { createRoot } = await import("react-dom/client")
const { finishConnecting } = await import("@/ai/browser")
const { CommandPanel } = await import("./command-panel")
const { ContactForm } = await import("./contact/contact-form")
const { default: Home } = await import("./page")
const { DashboardTabs } = await import("./dashboard/dashboard-tabs")
const { ProductList } = await import("./products/product-list")
const { SettingsForm } = await import("./settings/settings-form")
const { SignupWizard } = await import("./signup/signup-wizard")
const { SiteNav } = await import("./site-nav")

const until = async <T,>(what: string, check: () => T | undefined | null | false): Promise<T> => {
  for (let tries = 0; tries < 400; tries++) {
    const found = check()
    if (found) return found
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  throw new Error(`Never happened: ${what}\n${document.body.textContent}`)
}
const button = (name: string, within: ParentNode = document) =>
  [...within.querySelectorAll("button")].find((el) => el.textContent?.trim() === name)
const click = (name: string, within?: ParentNode) => {
  const found = button(name, within)
  assert.ok(found, `no "${name}" button`)
  found.click()
}
// The question's dialog, not the dashboard's own.
const question = () =>
  [...document.querySelectorAll('[role="alertdialog"][data-open]')].find((el) => button("Approve", el))
const main = () => document.querySelector("main")!
const idle = () => until("the command ends", () => button("Send"))

const send = (text: string) => {
  const input = document.querySelector<HTMLTextAreaElement>('[name="command"]')!
  input.value = text
  input.form!.requestSubmit()
}

let root: Root
const open = async (Page: ComponentType) => {
  root.render(
    <>
      <main>
        <Page />
      </main>
      <aside data-agent-hidden>
        <CommandPanel />
      </aside>
    </>,
  )
  await until("the page shows", () => document.querySelector("main button") && button("Send"))
}

before(async () => {
  window.sessionStorage.setItem("openrouter-login", JSON.stringify({ verifier: "v", state: "s", returnTo: "/" }))
  await finishConnecting(new URLSearchParams({ code: "c", state: "s" }))
})
beforeEach(() => {
  setWide(true)
  replies = []
  requests = []
  Object.assign(globalThis, { SpeechRecognition: FakeEngine })
  const container = document.body.appendChild(document.createElement("div"))
  root = createRoot(container)
})
afterEach(async () => {
  root.unmount()
  await new Promise((resolve) => setTimeout(resolve, 20))
  document.body.replaceChildren()
})
after(() => window.close())

const contactDetails: Array<Step> = [
  { ref: "Contact name", action: "setValue", args: ["Ada"] },
  { ref: "Contact email", action: "setValue", args: ["ada@example.com"] },
  { ref: "Subject", action: "setValue", args: ["Support"] },
  { ref: "Message", action: "setValue", args: ["Hello, this is a test."] },
]

const finalActions: Array<{ name: string; Page: ComponentType; steps: Array<Step>; asks: RegExp; done: string }> = [
  {
    name: "resetting the dashboard",
    Page: DashboardTabs,
    steps: [{ ref: "Reset statistics", action: "press", args: ["Reset to zero"] }],
    asks: /statistic/,
    done: "Statistics reset.",
  },
  {
    name: "creating an account",
    Page: SignupWizard,
    steps: [
      { ref: "Full name", action: "setValue", args: ["Ada"] },
      { ref: "Email", action: "setValue", args: ["ada@example.com"] },
      { ref: "Password", action: "setValue", args: ["correct horse"] },
      { ref: "Continue", action: "press" },
      { ref: "Role", action: "setValue", args: ["Developer"] },
      { ref: "Continue", action: "press" },
      { ref: "Create account", action: "press" },
    ],
    asks: /account/,
    done: "Your account is ready.",
  },
  {
    name: "sending the contact form",
    Page: ContactForm,
    steps: [...contactDetails, { ref: "Send message", action: "press" }],
    asks: /message/,
    done: "Your message was sent.",
  },
]

for (const { name, Page, steps, asks, done } of finalActions) {
  test(`${name} waits for the person, and happens once they approve`, async () => {
    await open(Page)
    replies = [{ tool: "act", steps }]
    send("do it")
    const dialog = await until("the question", question)
    assert.match(dialog.querySelector("p")?.textContent ?? "", asks)
    assert.ok(!main().textContent?.includes(done), "nothing happens before the answer")
    assert.equal(requests.length, 1, "the agent waits too")

    click("Approve", dialog)
    await idle()
    assert.ok(main().textContent?.includes(done))
    assert.equal(question(), undefined)
  })

  test(`${name} doesn't happen when the person refuses, and the agent is told`, async () => {
    await open(Page)
    replies = [{ tool: "act", steps }]
    send("do it")
    click("Refuse", await until("the question", question))
    await idle()
    assert.ok(!main().textContent?.includes(done))
    assert.equal(requests.length, 2)
    assert.match(requests[1]!, /The person said no/)
  })

  test(`${name} doesn't happen when the person stops the command`, async () => {
    await open(Page)
    replies = [{ tool: "act", steps }]
    send("do it")
    click("Stop", await until("the question", question))
    await idle()
    await until("the question closes", () => !question())
    assert.ok(!main().textContent?.includes(done))
    assert.equal(requests.length, 1, "the agent doesn't carry on")
    assert.match(document.querySelector('[role="log"]')?.textContent ?? "", /Stopped\.$/)
  })
}

test("the agent can neither see nor answer the question", async () => {
  await open(ContactForm)
  const { createAgent } = await import("@ui-sdk/react/agent")
  const other = createAgent({ allow: () => true })
  replies = [{ tool: "act", steps: [...contactDetails, { ref: "Send message", action: "press" }] }]
  send("send it")
  const dialog = await until("the question", question)

  assert.doesNotMatch(JSON.stringify(other.snapshot()), /Approve|Refuse|Let the agent/)
  assert.doesNotMatch(JSON.stringify(await other.query({ text: "Approve" })), /"component"/)
  assert.equal((await other.act({ steps: [{ ref: "Approve", action: "press" }] })).ok, false)
  assert.ok(question(), "still waiting for the person")
  click("Refuse", dialog)
  await idle()
})

test("the agent can't get around the question by closing the dashboard's dialog itself", async () => {
  await open(DashboardTabs)
  replies = [{ returnValue: "confirm" }, { returnValue: "confirm", reason: "close-press" }].flatMap((options) => [
    { tool: "act", steps: [{ ref: "Reset statistics", action: "press" }] },
    { tool: "act", steps: [{ ref: "alert-dialog", action: "close", args: [options] }] },
  ])
  send("reset it")
  await until("every reply is used", () => requests.length === 5)
  await idle()
  // Otherwise the steps were refused for another reason, and this proves nothing.
  assert.match(requests[2]!, /\\"ok\\":true/)
  assert.ok(!main().textContent?.includes("Statistics reset."))
})

test("a person using the page isn't asked", async () => {
  await open(DashboardTabs)
  click("Reset statistics")
  await until("the dashboard's own dialog", () => button("Reset to zero"))
  click("Reset to zero")
  await until("the reset", () => main().textContent?.includes("Statistics reset."))
  assert.equal(question(), undefined)
})

const emailFields: Array<{ name: string; Page: ComponentType; label: string; steps: Array<Step> }> = [
  { name: "contact form", Page: ContactForm, label: "Contact email", steps: contactDetails },
  { name: "sign-up", Page: SignupWizard, label: "Email", steps: finalActions[1]!.steps.slice(0, 3) },
]
const toolResults = () =>
  (JSON.parse(requests.at(-1)!) as Array<{ role: string; content: string }>)
    .filter(({ role }) => role === "tool")
    .map(({ content }) => content)

for (const { name, Page, label, steps } of emailFields) {
  test(`the agent can fill in the ${name}'s email but not read it back`, async () => {
    await open(Page)
    replies = [{ tool: "act", steps }, { tool: "snapshot" }, { tool: "query", text: label }]
    send("fill it in")
    await until("every reply is used", () => requests.length === 4)
    await idle()
    const input = document.querySelector<HTMLInputElement>('input[name="email"]')!
    assert.equal(input.value, "ada@example.com")
    const results = toolResults().slice(-3)
    assert.equal(results.length, 3)
    for (const result of results) {
      assert.match(result, /\[redacted\]/)
      assert.doesNotMatch(result, /ada@example\.com/)
    }
  })
}

test("the agent can't read the email on sign-up's review step", async () => {
  await open(SignupWizard)
  replies = [
    { tool: "act", steps: finalActions[1]!.steps.slice(0, -1) },
    { tool: "snapshot" },
    { tool: "query", text: "Create account" },
    { tool: "query", text: "ada@example.com" },
  ]
  send("fill it in")
  await until("every reply is used", () => requests.length === 5)
  await idle()
  assert.ok(main().textContent?.includes("ada@example.com"), "the person still sees it")
  const results = toolResults().slice(-4)
  assert.match(results[1]!, /Create account/)
  for (const result of results) assert.doesNotMatch(result, /ada@example\.com/)
})

test("the person can clear the conversation, but not while a command is running", async () => {
  await open(ContactForm)
  replies = [{ tool: "act", steps: [...contactDetails, { ref: "Send message", action: "press" }] }]
  send("send it")
  const dialog = await until("the question", question)
  assert.equal(button("Clear conversation")?.disabled, true)
  click("Refuse", dialog)
  await idle()

  click("Clear conversation")
  await until("the log empties", () => !document.querySelector('[role="log"]')?.textContent)
  assert.ok(button("Disconnect"), "still connected")
  send("say hello")
  await until("the answer", () => document.querySelector('[role="log"]')?.textContent?.includes("Done."))
  assert.doesNotMatch(requests.at(-1)!, /send it/)
})

type Entry = { component: string; label?: string; value?: unknown; offPage?: boolean }
// The readouts the agent sees after these steps, as [name, value].
const readAfter = async (Page: ComponentType, steps: Array<Step>) => {
  await open(Page)
  replies = [{ tool: "act", steps }, { tool: "snapshot" }]
  send("look")
  await until("every reply is used or the question", () => requests.length === 3 || question())
  if (question()) click("Approve", question())
  await idle()
  return (JSON.parse(toolResults().at(-1)!) as Array<Entry>)
    .filter(({ component, offPage }) => component === "readout" && !offPage)
    .map(({ label, value }) => [label, value])
}

test("the agent can read the products it filtered and sorted", async () => {
  const read = await readAfter(ProductList, [
    { ref: "Category", action: "setValue", args: ["Gear"] },
    { ref: "Sort by", action: "setValue", args: ["Price: low to high"] },
  ])
  assert.deepEqual(read, [
    ["Status", "3 products"],
    ["Steel Water Bottle", "Gear, $28.00, In stock"],
    ["Headlamp", "Gear, $35.00, In stock"],
    ["Camp Stove", "Gear, $74.00, Sold out"],
  ])
})

test("the agent can read the statistics and that they were reset", async () => {
  const read = await readAfter(DashboardTabs, finalActions[0]!.steps)
  assert.deepEqual(read, [
    ["Revenue this month", "$0"],
    ["Active users", "0"],
    ["Open tickets", "0"],
    ["Status", "Statistics reset."],
  ])
})

for (const { name, Page, steps, status } of [
  { name: "settings were saved", Page: SettingsForm, steps: [{ ref: "Save settings", action: "press" }], status: "Settings saved." },
  { name: "message was sent", Page: ContactForm, steps: finalActions[2]!.steps, status: "Thanks, Ada. Your message was sent." },
  { name: "account was created", Page: SignupWizard, steps: finalActions[1]!.steps, status: "Welcome, Ada. Your account is ready." },
]) {
  test(`the agent can read that the ${name}`, async () => {
    assert.deepEqual(await readAfter(Page, steps), [["Status", status]])
  })
}

test("each step expands to what the model received from it", async () => {
  await open(ContactForm)
  replies = [
    { tool: "act", steps: contactDetails },
    { tool: "snapshot" },
    { tool: "query", text: "Contact email" },
    { tool: "act", steps: [{ ref: "No such field", action: "setValue", args: ["x"] }] },
  ]
  click("Clear conversation")
  send("fill it in")
  await until("every reply is used", () => requests.length === 5)
  await idle()

  const log = document.querySelector('[role="log"]')!
  const triggers = [...log.querySelectorAll<HTMLButtonElement>("button[aria-expanded]")]
  assert.equal(triggers.length, 4)
  assert.ok(triggers.every((trigger) => trigger.getAttribute("aria-expanded") === "false"))
  assert.equal(log.querySelector("pre"), null, "collapsed at first")

  for (const trigger of triggers) trigger.click()
  const seen = await until("the steps open", () => {
    const found = [...log.querySelectorAll("pre")]
    return found.length === 4 && found.map((el) => el.textContent!)
  })
  assert.deepEqual(seen.map((text) => JSON.parse(text)), toolResults().map((content) => JSON.parse(content)))
  for (const text of seen.slice(0, 3)) {
    assert.match(text, /\[redacted\]/)
    assert.doesNotMatch(text, /ada@example\.com/)
  }
  assert.match(seen[3]!, /No component/)
})

test("the panel shows the free requests left, and says when there are none", async () => {
  await open(ContactForm)
  const panel = document.querySelector("aside")!
  for (const [left, text] of [
    [7, "7 free requests left today."],
    [1, "1 free request left today."],
    [0, "You have no free requests left today."],
  ] as const) {
    freeRequestsLeft = left
    send("say hello")
    await until(text, () => panel.textContent?.includes(text))
  }
})

test("an example on the home page fills in the command, and sending clears it", async () => {
  await open(Home)
  click("Reset the dashboard statistics")
  const input = document.querySelector<HTMLTextAreaElement>('[name="command"]')!
  await until("the command is filled in", () => input.value === "Reset the dashboard statistics")
  assert.equal(document.activeElement, input)
  assert.equal(requests.length, 0, "the person sends it")

  input.form!.requestSubmit()
  await until("the request", () => requests.length === 1)
  assert.match(requests[0]!, /Reset the dashboard statistics/)
  await until("the input clears", () => input.value === "")
})

const bar = () => document.querySelector<HTMLButtonElement>('aside [data-slot="drawer-trigger"]')!
const sheet = () => document.querySelector<HTMLElement>('[role="dialog"]')!
const expanded = () => bar().getAttribute("aria-expanded") === "true"
const openSmall = async (Page: ComponentType) => {
  setWide(false)
  await open(Page)
  click("Clear conversation")
  await until("the bar is idle", () => bar().textContent === "Command panel")
}
const fillIn: Reply = { tool: "act", steps: contactDetails }

test("on a small screen, sending shrinks the panel to a bar that ends up showing the answer", async () => {
  await openSmall(ContactForm)
  assert.equal(expanded(), false, "collapsed at first")
  bar().click()
  await until("the panel expands", expanded)
  assert.equal(sheet().getAttribute("aria-modal"), null, "the page stays usable")

  replies = [fillIn, "Filled it in."]
  send("fill it in")
  await until("the panel shrinks", () => !expanded())
  await until("the answer", () => bar().textContent?.includes("Filled it in."))
  await idle()
  assert.equal(expanded(), false, "it waits for a tap")
  assert.equal(document.activeElement, bar())
  assert.match(document.querySelector('aside [role="status"]')?.textContent ?? "", /Agent: Filled it in\./)
  assert.equal(document.querySelector<HTMLInputElement>('input[name="email"]')!.value, "ada@example.com")
})

test("on a small screen, the agent keeps working while the panel is expanded", async () => {
  await openSmall(ContactForm)
  replies = [{ tool: "act", steps: [...contactDetails, { ref: "Send message", action: "press" }] }, fillIn]
  send("send it")
  const dialog = await until("the question", question)
  bar().click()
  await until("the panel expands", expanded)
  click("Refuse", dialog)
  await until("the next step", () => requests.length === 3)
  await idle()
  assert.ok(expanded())
  assert.match(toolResults().at(-1)!, /"ok":true/)
})

test("the person can stop a command from the bar, even after the window changes width", async () => {
  await open(ContactForm)
  click("Clear conversation")
  // The model never answers, so only Stop ends the command.
  const answer = globalThis.fetch
  globalThis.fetch = (input, init) =>
    String(input instanceof Request ? input.url : input).endsWith("/chat/completions")
      ? new Promise<Response>(() => {})
      : answer(input, init)
  try {
    send("take your time")
    await until("the command runs", () => button("Stop"))
    setWide(false)
    await until("the bar", bar)
    click("Stop", bar().parentElement!)
    await until("it stops", () => bar().textContent?.includes("Stopped."))
    await idle()
  } finally {
    globalThis.fetch = answer
  }
})

test("on a small screen, an example expands the panel and fills in the command", async () => {
  await openSmall(Home)
  click("Reset the dashboard statistics")
  await until("the panel expands", expanded)
  const input = document.querySelector<HTMLTextAreaElement>('[name="command"]')!
  await until("the command has focus", () => document.activeElement === input)
  assert.equal(input.value, "Reset the dashboard statistics")
  assert.equal(requests.length, 0, "the person sends it")
})

test("the agent can open a page through the closed menu, which closes again", async () => {
  // What Tailwind does with this class below lg.
  const hidden = document.head.appendChild(document.createElement("style"))
  hidden.textContent = ".hidden { display: none }"
  const { checkVisibility } = window.Element.prototype
  window.Element.prototype.checkVisibility = function () {
    return !this.closest(".hidden")
  }
  const followed: Array<string | null> = []
  const follow = (event: MouseEvent) => {
    const link = (event.target as Element).closest("a")
    if (!link) return
    event.preventDefault()
    followed.push(link.getAttribute("href"))
  }
  document.addEventListener("click", follow)
  try {
    await openSmall(() => (
      <>
        <SiteNav />
        <Home />
      </>
    ))
    // Twice, because the example commands and the first step in the log both say "contact" too.
    const press: Reply = { tool: "act", steps: [{ ref: "Contact", action: "press" }] }
    replies = [press, press]
    send("go to contact")
    await until("every reply is used", () => requests.length === 3)
    await idle()
    assert.deepEqual(followed, ["/contact", "/contact"], toolResults().join("\n"))
    await until("the menu closes", () => button("Menu")?.getAttribute("aria-expanded") === "false")
  } finally {
    document.removeEventListener("click", follow)
    window.Element.prototype.checkVisibility = checkVisibility
    hidden.remove()
  }
})

const box = () => document.querySelector<HTMLTextAreaElement>('[name="command"]')!
const speakButton = () => document.querySelector<HTMLButtonElement>('button[aria-label="Speak a command"]')
const speak = async () => {
  speakButton()!.click()
  await until("it listens", () => document.querySelector("aside form [role=status]")?.textContent === "Listening…")
  assert.equal(speakButton()!.getAttribute("aria-pressed"), "true")
  return FakeEngine.current
}
const listeningEnds = () =>
  until("it ends", () => !box().readOnly && speakButton()!.getAttribute("aria-pressed") === "false")
const type = (text: string) => {
  // React tracks the value it last saw, so a plain assignment would look like no change.
  Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value")!.set!.call(box(), text)
  box().dispatchEvent(new window.Event("input", { bubbles: true }))
}

test("Enter sends the command, and Shift+Enter starts a new line", async () => {
  await open(Home)
  // Returns whether the key still did what it normally does, which is starting a new line.
  const enter = (init?: KeyboardEventInit) =>
    box().dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...init }))
  type("Go to settings")
  assert.ok(enter({ shiftKey: true }))
  assert.ok(enter({ isComposing: true }), "Enter also accepts a suggestion while typing Japanese, for example")
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.equal(requests.length, 0)

  assert.equal(enter(), false)
  await until("the request", () => requests.length === 1)
  assert.match(requests[0]!, /Go to settings/)
  await until("the input clears", () => box().value === "")
  await idle()
})

test("what the person says joins what they typed, and they send it", async () => {
  await open(Home)
  type("Go to settings")
  const engine = await speak()
  assert.ok(button("Send")!.disabled, "a half-heard command can't be sent")
  assert.ok(box().readOnly)
  engine.hear("and turn on")
  await until("the words appear", () => box().value === "Go to settings and turn on")
  engine.hear("and turn on", " dark mode")
  box().form!.requestSubmit()
  speakButton()!.click()
  await listeningEnds()
  assert.equal(box().value, "Go to settings and turn on dark mode")
  assert.equal(document.activeElement, box())
  assert.equal(engine.microphoneOn, false)
  assert.equal(requests.length, 0, "the person sends it")

  click("Send")
  await until("the request", () => requests.length === 1)
  assert.match(requests[0]!, /Go to settings and turn on dark mode/)
  await idle()
})

test("pressing the button again before the microphone is ready turns it off", async () => {
  // The browser is still asking for permission.
  class Asking extends FakeEngine {
    start() {
      this.microphoneOn = true
    }
  }
  Object.assign(globalThis, { SpeechRecognition: Asking })
  await open(Home)
  speakButton()!.click()
  await until("it waits", () => speakButton()!.getAttribute("aria-pressed") === "true")
  speakButton()!.click()
  await listeningEnds()
  await until("the microphone is off", () => !FakeEngine.current.microphoneOn)
})

test("a problem shows under the input until the person types or speaks again", async () => {
  await open(Home)
  const problem = () => document.querySelector("aside form [role=alert]")?.textContent
  type("Go to settings")
  const engine = await speak()
  engine.hear("and")
  engine.fail("not-allowed")
  await until("the problem", () => problem()?.includes("microphone is blocked"))
  assert.equal(box().value, "Go to settings and", "what was heard stays")
  type("Go to products")
  await until("the problem goes away", () => !problem())

  ;(await speak()).fail("network")
  await until("the next problem", () => problem()?.includes("speech service"))
  await speak()
  assert.ok(!problem())
  speakButton()!.click()
  await listeningEnds()
})

test("the person is told where their voice may go, and only offered to speak where the browser can listen", async () => {
  const notice = "Your browser may send what you say to its own speech service. Don't say real personal details."
  const panel = document.body
  await open(Home)
  assert.ok(panel.textContent?.includes(notice))
  root.render(null)
  await until("the panel goes", () => !button("Send"))
  Object.assign(globalThis, { SpeechRecognition: undefined })
  await open(Home)
  assert.equal(speakButton(), null)
  assert.ok(!panel.textContent?.includes(notice))
})

test("the person can speak the next command while the agent works", async () => {
  await open(ContactForm)
  replies = [{ tool: "act", steps: [...contactDetails, { ref: "Send message", action: "press" }] }, "Done."]
  send("send it")
  const dialog = await until("the question", question)
  const engine = await speak()
  assert.ok(button("Stop"), "the agent can still be stopped")
  engine.hear("go to products")
  speakButton()!.click()
  await listeningEnds()
  assert.equal(box().value, "go to products")
  assert.equal(button("Working…")!.disabled, true)
  click("Refuse", dialog)
  await idle()
  assert.equal(box().value, "go to products")
})

test("a question from the agent ends listening and keeps the words, because it covers the panel", async () => {
  await open(ContactForm)
  let answer = () => {}
  const ready = new Promise<void>((resolve) => (answer = resolve))
  const fake = globalThis.fetch
  globalThis.fetch = async (input, init) => {
    if (String(input instanceof Request ? input.url : input).endsWith("/chat/completions")) await ready
    return fake(input, init)
  }
  try {
    replies = [{ tool: "act", steps: [...contactDetails, { ref: "Send message", action: "press" }] }, "Done."]
    send("send it")
    await until("it works", () => button("Working…"))
    const engine = await speak()
    engine.hear("go to products")
    answer()
    const dialog = await until("the question", question)
    await until("the microphone is off", () => !engine.microphoneOn)
    assert.equal(box().value, "go to products")
    click("Refuse", dialog)
    await idle()
  } finally {
    globalThis.fetch = fake
  }
})

test("an example pressed while listening isn't lost", async () => {
  await open(Home)
  const engine = await speak()
  engine.hear("please")
  await until("the words appear", () => box().value === "please")
  click("Reset the dashboard statistics")
  speakButton()!.click()
  await listeningEnds()
  assert.match(box().value, /^Reset the dashboard statistics/)
})

test("on a small screen, collapsing the panel stops listening", async () => {
  await openSmall(Home)
  bar().click()
  await until("the panel expands", expanded)
  const engine = await speak()
  engine.hear("go to")
  await until("the words appear", () => box().value === "go to")
  click("", sheet().querySelector('[aria-label="Collapse"]')!.parentElement!)
  await until("the panel collapses", () => !expanded())
  await until("the microphone is off", () => !engine.microphoneOn)
  assert.equal(box().value, "go to", "what was heard stays")
  assert.notEqual(document.activeElement, box())
})

test("the connection and a running command outlast the panel", async () => {
  await open(ContactForm)
  click("Clear conversation")
  const answer = globalThis.fetch
  let release = () => {}
  const released = new Promise<void>((resolve) => (release = resolve))
  globalThis.fetch = async (input, init) => {
    if (String(input instanceof Request ? input.url : input).endsWith("/chat/completions")) await released
    return answer(input, init)
  }
  try {
    send("take your time")
    await until("the command runs", () => button("Stop"))
    root.unmount()
    // Longer than atoms last after nothing uses them.
    await new Promise((resolve) => setTimeout(resolve, 1000))
    root = createRoot(document.body.appendChild(document.createElement("div")))
    root.render(<CommandPanel />)
    await until("the command still runs", () => button("Stop"))
    release()
    await idle()
    assert.match(document.querySelector('[role="log"]')?.textContent ?? "", /take your time.*Done\./)
  } finally {
    release()
    globalThis.fetch = answer
  }
})

// Last, because a visit can connect only once.
test("disconnecting says the key still works and links to where to delete it", async () => {
  await open(Home)
  const link = () => document.querySelector<HTMLAnchorElement>('a[href="https://openrouter.ai/settings/keys"]')
  assert.equal(link(), null)
  const engine = await speak()
  click("Disconnect")
  await until("the microphone is off", () => !engine.microphoneOn)
  await until("the link", link)
  assert.match(link()!.closest("p")?.textContent ?? "", /still works on OpenRouter/)
  assert.ok(button("Connect OpenRouter"))
  // Without the input there is nothing to fill in, and nothing breaks.
  click("Reset the dashboard statistics")
})
