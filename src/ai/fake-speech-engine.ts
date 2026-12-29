// For tests. Stands in for the browser's speech engine. Each test decides what it hears and when it gives up.
export class FakeEngine {
  static current: FakeEngine
  onstart = () => {}
  onresult: (event: unknown) => void = () => {}
  onerror: (event: { error: string }) => void = () => {}
  onend = () => {}
  microphoneOn = false
  constructor() {
    FakeEngine.current = this
  }
  start() {
    this.microphoneOn = true
    this.onstart()
  }
  // A real engine ends a moment after it is told to.
  stop() {
    queueMicrotask(() => this.end())
  }
  abort() {
    queueMicrotask(() => this.end())
  }
  end() {
    this.microphoneOn = false
    this.onend()
  }
  hear(...phrases: Array<string>) {
    this.onresult({ results: phrases.map((transcript) => [{ transcript }]) })
  }
  fail(error: string) {
    this.onerror({ error })
    this.end()
  }
}
