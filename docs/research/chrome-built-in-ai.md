# Chrome built-in AI (Gemini Nano, Prompt API and task APIs): status as of 2026-12-21

Checked on 2026-12-21 against primary sources only: developer.chrome.com, chromestatus.com (its JSON API), chromiumdash, the Web Machine Learning CG spec repos, Microsoft Learn (Edge), and the Mozilla and WebKit standards-positions repos.

## TL;DR: is it true?

**Yes.** Chrome ships an on-device LLM, **Gemini Nano**, that web pages can call from JavaScript.

- The general-purpose **Prompt API (`LanguageModel`) shipped to web pages in Chrome 148** (desktop). Chrome 148 went stable on 2026-05-05. Extensions have had it since Chrome 138. Sources: [built-in-apis](https://developer.chrome.com/docs/ai/built-in-apis), [chromestatus 5134603979063296](https://chromestatus.com/feature/5134603979063296), [chromiumdash M148](https://chromiumdash.appspot.com/fetch_milestone_schedule?mstone=148).
- **Summarizer**, **Translator** and **Language Detector** have been stable since **Chrome 138** (stable 2025-06-24) ([built-in-apis](https://developer.chrome.com/docs/ai/built-in-apis), [chromiumdash M138](https://chromiumdash.appspot.com/fetch_milestone_schedule?mstone=138)).
- **Writer**, **Rewriter** and **Proofreader** are **not shipped**. Their origin trials have ended, and they are back to "Developer trial", meaning behind a flag ([built-in-apis](https://developer.chrome.com/docs/ai/built-in-apis)).
- The model runs **only on desktop and laptop** computers: Windows, macOS, Linux and ChromeOS on Chromebook Plus. It is not available on Android or iOS yet ([get-started](https://developer.chrome.com/docs/ai/get-started)).
- **No other engine ships it in stable.** Edge has the APIs as a developer preview and origin trial, using its own model. Mozilla's position is *negative* and WebKit's is *oppose* ([mozilla#1213](https://github.com/mozilla/standards-positions/issues/1213), [webkit#495](https://github.com/WebKit/standards-positions/issues/495)).

The current Chrome stable is **159**, released 2026-12-08. Chrome 160 is due 2027-01-05 and Chrome 161 on 2027-01-19 ([chromiumdash schedule](https://chromiumdash.appspot.com/fetch_milestone_schedule?offset=-2&n=6)). Anything the docs list for Chrome 160 or 161 has therefore not reached stable yet.

## The model

- **The Prompt API uses Gemini Nano.** The Prompt API docs say: "The Prompt API uses the Gemini Nano model in Chrome… the model is downloaded separately the first time an origin uses the API" ([prompt-api](https://developer.chrome.com/docs/ai/prompt-api)).
- **There are size variants.** On the first `*.create()` call, Chrome runs a representative shader to estimate GPU performance. Based on the result it downloads either a larger Gemini Nano variant ("such as 4B parameters"), a smaller one ("such as 2B parameters"), or falls back to CPU inference ([model management](https://developer.chrome.com/docs/ai/understand-built-in-model-management)).
- **Some APIs add LoRA weights.** The Proofreader API, for example, uses LoRA weights on top of the base model. Those weights are downloaded together with the base model ([model management](https://developer.chrome.com/docs/ai/understand-built-in-model-management)).
- **Translator and Language Detector use separate "expert models"**, not the foundation LLM ([get-started](https://developer.chrome.com/docs/ai/get-started)).
- **Gemma: no primary source says Chrome uses a Gemma model.** The only Gemma mention I found in Chromium material is in the motivation for the [Prompt API Thinking Mode](https://chromestatus.com/feature/5098001721851904) entry, which cites "Gemma 4" as an example of a reasoning model in general. It does not say Chrome ships Gemma.
- **The model version is not exposed to JavaScript.** You can see it at `chrome://on-device-internals` ([model management](https://developer.chrome.com/docs/ai/understand-built-in-model-management)).

## API status in Chrome

All entries are from the [built-in-apis status table](https://developer.chrome.com/docs/ai/built-in-apis), last updated 2026-12-02, unless another source is cited.

| API | Global | Web | Extensions | Notes |
|---|---|---|---|---|
| Prompt API | `LanguageModel` | **Stable, Chrome 148** (desktop) | Stable, Chrome 138 | Origin trial ran Chrome 139–144, extended to 147. Intent to Ship: 148 ([chromestatus](https://chromestatus.com/feature/5134603979063296)). |
| Prompt API `samplingMode` | option on `LanguageModel.create()` | **Origin trial** | Chrome 148 | Origin trial Chrome 148–153, extended to 159 and then 165 "to await and address TAG feedback… before shipping". The ship milestone is listed as 160 but has not happened ([chromestatus](https://chromestatus.com/feature/6325545693478912), [OT](https://developer.chrome.com/origintrials/#/view_trial/4469259680211795969)). |
| Summarizer | `Summarizer` | **Stable, Chrome 138** | Stable, Chrome 138 | [summarizer-api](https://developer.chrome.com/docs/ai/summarizer-api) |
| Translator | `Translator` | **Stable, Chrome 138 desktop**. Android: Chrome 161 (not stable until 2027-01-19) | Chrome 138 | Android WebView and Android Automotive are not supported ([translator-api](https://developer.chrome.com/docs/ai/translator-api), [chromestatus Android](https://chromestatus.com/feature/5106126157905920)). |
| Language Detector | `LanguageDetector` | **Stable, Chrome 138 desktop; Chrome 157 Android** | Chrome 138 | Android WebView is not supported ([language-detection](https://developer.chrome.com/docs/ai/language-detection)). |
| Writer | `Writer` | **Developer trial (flag)** | Developer trial | Origin trial ended. The docs say it ran Chrome 137–148; chromestatus says 137–142, extended to 145. Flag: `chrome://flags/#writer-api` ([writer-api](https://developer.chrome.com/docs/ai/writer-api), [chromestatus](https://chromestatus.com/feature/4712595362414592)). |
| Rewriter | `Rewriter` | **Developer trial (flag)** | Developer trial | Same as Writer (joint origin trial). Flag: `chrome://flags/#rewriter-api` ([rewriter-api](https://developer.chrome.com/docs/ai/rewriter-api), [chromestatus](https://chromestatus.com/feature/5112320150470656)). |
| Proofreader | `Proofreader` | **Developer trial (flag)** | Developer trial | Origin trial ended. The docs say Chrome 141–145; chromestatus says 141–146. Flag: `chrome://flags/#proofreader-api` ([proofreader-api](https://developer.chrome.com/docs/ai/proofreader-api), [chromestatus](https://chromestatus.com/feature/5164677291835392)). |

Proposed or in-development features that are **not shipped**:
- Prompt API on Android ([chromestatus 5888755098583040](https://chromestatus.com/feature/5888755098583040)).
- Prompt API Thinking Mode, the `thinkingEffort` option ([chromestatus 5098001721851904](https://chromestatus.com/feature/5098001721851904)).
- Function calling ([chromestatus 5085580563841024](https://chromestatus.com/feature/5085580563841024)).
- Writing Assistance APIs Context Usage, listed as dev trial in Chrome 162 ([chromestatus 5189818162741248](https://chromestatus.com/feature/5189818162741248)).

Source caveats:
- The prose on [built-in-apis](https://developer.chrome.com/docs/ai/built-in-apis) still says "The Prompt API is available from Chrome 138 stable, only for Chrome Extensions". That sentence is out of date: the table on the same page and the [Intent to Ship stage on chromestatus](https://chromestatus.com/feature/5134603979063296) both give web stable in Chrome 148.
- Chromestatus's coarse "status" label also lags. It still shows "Proposed" or "In developer trial" for features that have shipped. I used the milestone fields instead.

## Platform and hardware requirements

These apply to the APIs that use Gemini Nano: Prompt, Summarizer, Writer, Rewriter and Proofreader ([get-started](https://developer.chrome.com/docs/ai/get-started)).

- **OS:** Windows 10 or 11; macOS 13+; Linux; ChromeOS (Platform 16389.0.0+) on Chromebook Plus devices only. Chrome for Android and iOS are not supported, and neither are other ChromeOS devices.
- **Storage:** at least 22 GB free on the volume that holds the Chrome profile. If free space drops below 10 GB, the model is removed.
- **GPU:** strictly more than 4 GB of VRAM. **CPU fallback:** 16 GB of RAM or more and 4 or more CPU cores. **Audio input requires a GPU.**
- **Network:** unlimited or unmetered, needed only for the download. After that, inference works offline and "No data is sent to Google or any third party".
- **Languages:** English, Spanish, Japanese, German and French for the foundation model ([get-started](https://developer.chrome.com/docs/ai/get-started), [prompt-api](https://developer.chrome.com/docs/ai/prompt-api)).
- **Download behaviour** ([model management](https://developer.chrome.com/docs/ai/understand-built-in-model-management)):
  - The download is triggered by the first `create()` call and needs **user activation** when `availability()` returns `"downloadable"` or `"downloading"` ([get-started](https://developer.chrome.com/docs/ai/get-started)).
  - The download resumes after a network drop, a closed tab, or a browser restart within 30 days.
  - Updates are full re-downloads and are hot-swapped in.
  - The model can be purged at any time, even mid-session. It is purged when disk space runs low, when an enterprise policy disables it, or after 30 days of ineligibility. From Chrome 160 (not yet stable) that becomes 45 days of non-use.
- **Enterprise policies:** `GenAILocalFoundationalModelSettings` blocks the model download, and `BuiltInAIAPIsEnabled` blocks the APIs ([chromestatus Prompt API](https://chromestatus.com/feature/5134603979063296)).
- **Contexts:** the APIs are available in top-level windows and same-origin iframes. Cross-origin iframes need `allow="language-model"`. They are **not available in Web Workers** ([prompt-api](https://developer.chrome.com/docs/ai/prompt-api)).

## Prompt API capabilities

| Capability | Status in Chrome | Source |
|---|---|---|
| Streaming | Yes. `promptStreaming()` returns a `ReadableStream`. | [prompt-api](https://developer.chrome.com/docs/ai/prompt-api) |
| Structured output | Yes. `responseConstraint` accepts a JSON Schema or a RegExp, available since Chrome 137. `omitResponseConstraintInput` keeps the schema out of the context. | [structured-output](https://developer.chrome.com/docs/ai/structured-output-for-prompt-api), [explainer](https://github.com/webmachinelearning/prompt-api#structured-output-with-json-schema-or-regexp-constraints) |
| Multimodal input | Yes: text, image and audio in; text out only. Accepts images (Blob, canvas, `ImageBitmap`, `VideoFrame`, and so on) and audio (`AudioBuffer`, `ArrayBuffer`, Blob). The shipped feature lists "text, image, and audio inputs". | [prompt-api](https://developer.chrome.com/docs/ai/prompt-api), [chromestatus](https://chromestatus.com/feature/5134603979063296) |
| Tool / function calling | **In the spec, not documented as available in Chrome.** The CG explainer and spec define `tools`, `LanguageModelToolCall`, `LanguageModelToolSuccess` and `LanguageModelToolError` in "open loop" mode. Chrome's Prompt API docs don't mention tools, and the Chromium "Function Calling capability in Prompt API" entry is still at Intent to Prototype ("Proposed", last updated 2025-08-05). I could not verify any Chrome milestone for it. | [explainer#tool-use](https://github.com/webmachinelearning/prompt-api#tool-use), [spec](https://webmachinelearning.github.io/prompt-api/), [chromestatus 5085580563841024](https://chromestatus.com/feature/5085580563841024) |
| Context window | Exposed at runtime as `session.contextWindow` and `session.contextUsage`, with `measureContextUsage()` and a `contextoverflow` event. Overflowing past the system prompt throws `QuotaExceededError`. **Google does not publish a token count.** The number is unverified; read it at runtime. The old names `inputQuota`/`inputUsage` are removed on the web. | [prompt-api](https://developer.chrome.com/docs/ai/prompt-api), [explainer](https://github.com/webmachinelearning/prompt-api#renamed-features) |
| Sampling | Web: only `samplingMode` presets, origin trial only. Raw `topK`/`temperature` and `LanguageModel.params()` work only in extensions and are ignored on the web. | [prompt-api](https://developer.chrome.com/docs/ai/prompt-api), [explainer](https://github.com/webmachinelearning/prompt-api#sampling-parameters) |
| Other | System and initial prompts, `append()`, prefill with `prefix: true`, `clone()`, `destroy()`, `AbortSignal`. | [prompt-api](https://developer.chrome.com/docs/ai/prompt-api) |

## Feature detection and enabling

- **Detect the API:** check `'LanguageModel' in self` (or `Summarizer`, `Writer` and so on). Then call `X.availability(options)`, which returns `"unavailable" | "downloadable" | "downloading" | "available"`. Always pass `availability()` the same options you pass to `create()` and `prompt()` ([get-started](https://developer.chrome.com/docs/ai/get-started), [prompt-api](https://developer.chrome.com/docs/ai/prompt-api)).
- **Stable APIs** (Prompt from 148; Summarizer, Translator and Language Detector from 138) need no flag or token on supported hardware.
- **Developer-trial APIs:** enable `chrome://flags/#writer-api`, `#rewriter-api` or `#proofreader-api` ([writer-api](https://developer.chrome.com/docs/ai/writer-api), [rewriter-api](https://developer.chrome.com/docs/ai/rewriter-api), [proofreader-api](https://developer.chrome.com/docs/ai/proofreader-api)).
- **`samplingMode` on the web:** register for the [Prompt API Sampling Parameters origin trial](https://developer.chrome.com/origintrials/#/view_trial/4469259680211795969) and add the token to your pages.
- **Debugging:** open `chrome://on-device-internals` and check the Broker State tab and the Event Logs ([get-started](https://developer.chrome.com/docs/ai/get-started), [debug](https://developer.chrome.com/docs/ai/debug-gemini-nano)).
- **TypeScript types:** the `@types/dom-chromium-ai` package ([built-in-apis](https://developer.chrome.com/docs/ai/built-in-apis)).

## Minimal code (current API shape)

```js
// Feature-detect, check availability with the same options you will use,
// create on a user gesture (required if a download is needed), then stream.
const opts = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
};

button.onclick = async () => {
  if (!('LanguageModel' in self)) return fallback();
  const availability = await LanguageModel.availability(opts);
  if (availability === 'unavailable') return fallback();

  const session = await LanguageModel.create({
    ...opts,
    initialPrompts: [{ role: 'system', content: 'You are concise.' }],
    monitor(m) {
      m.addEventListener('downloadprogress', (e) => console.log(`${e.loaded * 100}%`));
    },
  });

  // Structured output
  const verdict = JSON.parse(await session.prompt('Is "Mugs and ramen bowls" about pottery?', {
    responseConstraint: { type: 'boolean' },
  }));

  // Streaming
  for await (const chunk of session.promptStreaming('Write a haiku about pottery.')) {
    out.textContent += chunk;
  }
  console.log(verdict, `${session.contextUsage}/${session.contextWindow}`);
  session.destroy();
};
```

The snippet uses the API shape from [prompt-api](https://developer.chrome.com/docs/ai/prompt-api). Chrome's docs show `promptStreaming()` chunks being consumed with `for await`.

## Other browsers

- **Microsoft Edge** implements the same APIs on **its own model, "Aion Instruct"**. It is a 2.3B-parameter SLM; see the [model card](https://huggingface.co/microsoft/Aion-1.0-Instruct-2.3B).
  - The Prompt API is a **developer preview** (flag, Edge 158+) **plus an origin trial**.
  - Summarizer, Writer, Rewriter and Proofreader are **developer preview** from Edge 158.
  - Requirements: Windows 10/11, macOS 13.3+, or x64 Linux with Vulkan (Edge 159+); at least 20 GB of disk; at least 3 GB of VRAM.
  - Since Edge 158, generated text carries an invisible watermark.
  - Edge also documents a Translator and a Language Detector API backed by task-specific models. Those pages don't state a channel status.
  - Sources: [Edge Prompt API](https://learn.microsoft.com/en-us/microsoft-edge/web-platform/prompt-api), [Edge Writing Assistance](https://learn.microsoft.com/en-us/microsoft-edge/web-platform/writing-assistance-apis), [Edge Proofreader](https://learn.microsoft.com/en-us/microsoft-edge/web-platform/proofreader-api), [Edge Translator](https://learn.microsoft.com/en-us/microsoft-edge/web-platform/translator-api) (all last updated 2026-11-23).
- **Firefox:** no implementation that I found.
  - Prompt API: Mozilla's position is **negative**; jakearchibald wrote on 2026-04-29, "We continue to oppose this API" ([mozilla#1213](https://github.com/mozilla/standards-positions/issues/1213)).
  - Writing Assistance and Translation APIs: also *negative*, as recorded on chromestatus ([#1067](https://github.com/mozilla/standards-positions/issues/1067), [#1015](https://github.com/mozilla/standards-positions/issues/1015)). I did not open those two issues directly.
- **Safari / WebKit:** no implementation that I found.
  - Prompt API: WebKit's position is **oppose**, closed 2026-05-27. The reasons given are user consent and cost, interoperability, portability and privacy/fingerprinting ([webkit#495](https://github.com/WebKit/standards-positions/issues/495)).
  - Writing Assistance and Translation: "No signal", as recorded on chromestatus ([#393](https://github.com/WebKit/standards-positions/issues/393), [#339](https://github.com/WebKit/standards-positions/issues/339)).

## Spec status

- **None of these are W3C standards.** All four specs are **Draft Community Group Reports** dated 9 November 2026, published by the **W3C Web Machine Learning Community Group**. Each says it is "not a W3C Standard nor is it on the W3C Standards Track". The specs:
  - [Prompt API](https://webmachinelearning.github.io/prompt-api/)
  - [Writing Assistance APIs](https://webmachinelearning.github.io/writing-assistance-apis/) (Summarizer, Writer, Rewriter)
  - [Translator and Language Detector APIs](https://webmachinelearning.github.io/translation-api/)
  - [Proofreader API](https://webmachinelearning.github.io/proofreader-api/)
- **The repos moved.** Explainers now live under [github.com/webmachinelearning](https://github.com/webmachinelearning/prompt-api). Chrome's docs still link some of them to the older `explainers-by-googlers` repos ([built-in-apis](https://developer.chrome.com/docs/ai/built-in-apis)).
- **The Prompt API explainer goes beyond what Chrome ships.** It already specifies tool use, `samplingMode` and thinking mode (`thinkingEffort`), and says implementations are "experimentally available" in Chrome and Edge ([explainer](https://github.com/webmachinelearning/prompt-api)).
- **TAG reviews:** the Prompt API's TAG review is [w3ctag/design-reviews#1093](https://github.com/w3ctag/design-reviews/issues/1093), marked "Issues addressed" on chromestatus. The sampling-mode feature is waiting on [#1308](https://github.com/w3ctag/design-reviews/issues/1308) ([chromestatus](https://chromestatus.com/feature/6325545693478912)).

## Unverified / open

- **Exact context-window token count:** not published. Read `session.contextWindow` at runtime.
- **Exact Gemini Nano version and size shipping today:** only visible locally at `chrome://on-device-internals`.
- **Whether Chrome has any build with tool calling enabled:** none found beyond Intent to Prototype.
- **I did not read the blink-dev Intent threads.** Milestones come from chromestatus and developer.chrome.com.
