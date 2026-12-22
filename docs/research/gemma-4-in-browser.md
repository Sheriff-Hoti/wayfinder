# Running Gemma 4 fully in the browser: status as of 2026-12-21

Checked on 2026-12-21 against primary sources only: gemma.ai (Google's Gemma docs; `ai.google.dev/gemma/docs/core` now 301-redirects there), developers.google.com/edge (LiteRT-LM, MediaPipe), the official Hugging Face orgs (`google`, `litert-community`, `onnx-community`, `mlc-ai`), the runtimes' GitHub repos and release notes, the published npm packages (I read the `.d.ts` files and READMEs shipped in the tarballs), and MDN browser-compat-data for browser support.

## TL;DR

- **Use Gemma 4 E2B (or E4B) for the browser.** Gemma 4 comes in E2B, E4B, 12B, 26B A4B and 31B. Google calls only the two small ones "built for ultra-mobile, edge, and browser deployment" ([overview](https://gemma.ai/models/gemma-4/)). The web build of E2B is a **2.39 GB download** and used **~1.8 GB of GPU memory** in Google's own WebGPU benchmark. E4B is 3.36 GB and ~3.3 GB ([HF tree](https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/tree/main), [E2B card](https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm), [E4B card](https://huggingface.co/litert-community/gemma-4-E4B-it-litert-lm)).
- **Four runtimes run Gemma 4 in a browser today:**
  - **LiteRT-LM JS** (`@litert-lm/core`, Google, early preview)
  - **Transformers.js** (v4.1+)
  - **WebLLM** (v0.2.86+, E2B only)
  - **wllama** (llama.cpp in WASM/WebGPU, with GGUF files)

  **MediaPipe LLM Inference** is in maintenance mode, and Google points web users to LiteRT-LM. **ONNX Runtime Web** is the engine under Transformers.js, not a separate Gemma 4 integration. **Chrome's built-in AI uses Gemini Nano, not Gemma.**
- **Tool calling differs a lot between runtimes.**
  - LiteRT-LM JS has built-in tool calling, including an automatic tool loop, and accepts WebMCP-shaped tools.
  - wllama has an OpenAI-style `tools` field plus JSON-schema output.
  - Transformers.js renders tools into the prompt, but you parse the calls yourself. It has JSON-schema constrained output through a separate package.
  - **WebLLM rejects `tools` for Gemma 4.** It allows them only for Hermes models.
- **All four practical options need WebGPU for usable speed.** WebGPU is in Chrome/Edge 113+ (Linux only from 144, on Intel Gen12+), Safari 26 and Firefox 141+ (Windows, and Apple-silicon macOS; not Linux) ([MDN BCD](https://github.com/mdn/browser-compat-data)).
- **License:** Gemma 4 is **Apache 2.0**. The older "Gemma Terms of Use" do not apply to it ([model card](https://gemma.ai/models/gemma-4/model-card/), [terms page](https://gemma.ai/resources/terms/)).
- **Recommendation for wayfinder:** use **LiteRT-LM JS + `gemma-4-E2B-it`**, loaded in a client component. It is Google's own runtime for these weights, it has the only built-in agent tool loop, and its tool format matches ui-sdk's `agentTools`. Fall back to wllama if you need non-Chromium caching or CPU-only machines.

## 1. Gemma 4 variants and what fits in a browser

| Variant | Params | Context | Modalities | Q4_0 weights (Google estimate) | Web `.litertlm` file |
|---|---|---|---|---|---|
| E2B | 2.3B effective (5.1B with embeddings) | 128K | text, image, audio | 2.9 GB | 2.39 GB (`-gpu`) |
| E4B | 4.5B effective (8B with embeddings) | 128K | text, image, audio | 4.5 GB | 3.36 GB (`-gpu`) |
| 12B "Unified" | 11.95B | 256K | text, image, audio | 6.7 GB | 6.41 GB (`-gpu`) |
| 26B A4B (MoE) | 25.2B total / 3.8B active | 256K | text, image | 14.4 GB | 16.66 GB (`-gpu`) |
| 31B | 30.7B | 256K | text, image | 17.5 GB | 20.13 GB (`-gpu`) |

Sources: parameters, context and modalities from the [model card](https://gemma.ai/models/gemma-4/model-card/). The Q4_0 column is from the memory table in the [Gemma 4 overview](https://gemma.ai/models/gemma-4/), which covers static weights only, with 20% overhead and no KV cache. File sizes are from the HF file listings of [E2B](https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/tree/main), [E4B](https://huggingface.co/litert-community/gemma-4-E4B-it-litert-lm/tree/main), [12B](https://huggingface.co/litert-community/gemma-4-12B-it-litert-lm/tree/main), [26B A4B](https://huggingface.co/litert-community/gemma-4-26B-A4B-it-litert-lm/tree/main) and [31B](https://huggingface.co/litert-community/gemma-4-31B-it-litert-lm/tree/main).

- **Memory table** ([overview](https://gemma.ai/models/gemma-4/)):
  - E2B: BF16 11.4 GB, SFP8 5.7 GB, Q4_0 2.9 GB, "Mobile" 1.1 GB (text-only 0.84 GB).
  - E4B: 17.9, 8.9, 4.5, 2.5 and 2.2 GB in the same order.
  - The "Mobile versions use LiteRT-LM."
- **Measured in-browser numbers**, all on a MacBook Pro M4 Max with WebGPU:
  - E2B: prefill 4,853 tok/s, decode 73 tok/s, TTFT 1.09 s, ~1,800 MB GPU memory ([E2B card](https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm)).
  - E4B: prefill 1,590 tok/s, decode 44 tok/s, TTFT 1.75 s, ~3,300 MB GPU memory ([E4B card](https://huggingface.co/litert-community/gemma-4-E4B-it-litert-lm)).
  - The E2B card says the web build is "a specially optimized model for Web because of its unique memory constraints" and supports up to 128K context.
- **Which sizes are browser-sized:**
  - **E2B and E4B are the browser candidates.** Google labels them for "ultra-mobile, edge, and browser deployment (e.g., Pixel, Chrome)" ([overview](https://gemma.ai/models/gemma-4/)).
  - **The larger sizes exist as web builds, but are large downloads (6–20 GB).** LiteRT-LM's JS README lists E2B, E4B, 12B, 26B A4B and 31B as supported ([npm README](https://www.npmjs.com/package/@litert-lm/core)).
- **Agent quality:**
  - Tau2 (an agentic benchmark) is 24.5% for E2B, 42.2% for E4B and 69.0% for 12B ([model card](https://gemma.ai/models/gemma-4/model-card/)). Expect E2B to need tight tool schemas and short tasks.
  - All sizes have "native function-calling support" and a native `system` role ([model card](https://gemma.ai/models/gemma-4/model-card/)).
- **QAT checkpoints** (quantization-aware training) are published for every size as `-qat-q4_0-gguf` and `-qat-q4_0-unquantized`. E2B and E4B also get `-qat-mobile-*` builds ([QAT page](https://gemma.ai/get-started/qat/)). Google's GGUF files are `gemma-4-E2B_q4_0-it.gguf` at 3.35 GB and `gemma-4-E4B_q4_0-it.gguf` at 5.15 GB, plus a 0.99 GB `mmproj` file for vision/audio ([E2B GGUF](https://huggingface.co/google/gemma-4-E2B-it-qat-q4_0-gguf/tree/main), [E4B GGUF](https://huggingface.co/google/gemma-4-E4B-it-qat-q4_0-gguf/tree/main)).

## 2. Runtimes

### 2.1 LiteRT-LM JavaScript (`@litert-lm/core`): Google, supports Gemma 4

- **Status:** "🚀 Early Preview" for "JavaScript (web)" ([LiteRT-LM overview](https://developers.google.com/edge/litert-lm/overview)). The latest npm release is 0.21.0 (2026-12-17), and nightlies are published daily ([npm](https://www.npmjs.com/package/@litert-lm/core)). The package is Apache-2.0 and lives in [google-ai-edge/LiteRT-LM `js/packages/core`](https://github.com/google-ai-edge/LiteRT-LM).
- **Gemma 4 support:** "supports the models in the Web LLM Models collection … including Gemma 4 E2B, E4B, 12B, 26B A4B, and 31B" ([JS guide](https://developers.google.com/edge/litert-lm/js)). See also the [collection](https://huggingface.co/collections/litert-community/web-llm-models).
  - **Loading:** `model: 'hf://litert-community/gemma-4-E2B-it-litert-lm'` picks the repo's `-gpu.litertlm` file, "which runs on WebGPU" (npm README).
  - **Gating:** the Gemma 4 `litert-community` repos are not gated (HF collection API), so no access token is needed.
- **WebGPU or WASM:**
  - The README says it "runs in WebGPU" and that `Backend.GPU` is the default ([`engine_config.d.ts`](https://www.npmjs.com/package/@litert-lm/core?activeTab=code)). A `Backend.CPU` enum exists, but the docs do not describe CPU-only browser inference for Gemma 4. Treat **WebGPU as required**.
  - The runtime itself is WASM. It ships JSPI and asyncify ("compat") builds and picks one by feature detection ([`load_litertlm.js` in the package](https://www.npmjs.com/package/@litert-lm/core?activeTab=code)).
  - The engine config warns about "the 4GB wasm32 limit" for extra vision signatures.
  - The official demo is advertised for Chrome ([JS guide](https://developers.google.com/edge/litert-lm/js)). **Support in Safari and Firefox is not documented. Unverified.**
- **Tool calling: yes, built in** (npm README "Tool Calling" section; [`tool_calling.d.ts`, `conversation_config.d.ts`](https://www.npmjs.com/package/@litert-lm/core?activeTab=code)).
  - **Automatic loop:** `ConversationConfig.tools` takes `ToolWithImplementation` (`{name, description, parameters, execute}`) or a **`WebMcpTool`** (`{name, description, inputSchema, execute}`). With `automaticToolCalling` on (the default), `sendMessage()` runs the tools in parallel and loops until a final answer, up to `DEFAULT_RECURRING_TOOL_CALL_LIMIT = 25` rounds.
  - **Manual loop:** set `automaticToolCalling: false` to get `response.tool_calls` back and run the loop yourself, for example to approve each call.
  - Google's overview describes it as "Function calling support for agentic workflows with constrained decoding" ([overview](https://developers.google.com/edge/litert-lm/overview)). In JS, the switch is `enableConstrainedDecoding: true`.
- **Structured output:**
  - **No general `response_format` / JSON-schema option exists** in the JS types. Constrained decoding is documented only for tool calls.
  - **Workaround:** use a tool whose `parameters` schema is the output you want. Tool schemas are a JSON-Schema subset: `type`, `properties`, `required`, `items`, `enum`, `description`.
- **Thinking:** `thinkingConfig: {enableThinking, thinkingTokenBudget}`. Thoughts come back in `response.channels.thought` (npm README).
- **Caching:**
  - In Chromium, `Engine.create()` caches downloaded models automatically in the Cache API, inside a Storage Bucket. It stores one entry per `.litertlm` section, so updates fetch only the sections that changed. It requests persistent storage by default.
  - **In other browsers it does not cache by default**; you must opt in with `createCacheApiModelCache()`.
  - `@litert-lm/core/model-cache` offers `prefetchModel`, `importModel`, and list/delete ([`model_load_settings.d.ts`](https://www.npmjs.com/package/@litert-lm/core?activeTab=code), npm README).
- **Doc drift to watch:**
  - The developers.google.com guide still shows `sendMessageStreaming` and `engine.delete()`.
  - The 0.21.0 README and types use `sendMessageStream` (the old name is a "deprecated alias") and `engine.close()`.
  - **Follow the package types.**

### 2.2 MediaPipe LLM Inference (`@mediapipe/tasks-genai`): maintenance mode

- The web docs open with: "The MediaPipe LLM Inference API is in **maintenance-only mode**. We recommend migrating your Web projects to LiteRT-LM JavaScript API" ([web_js guide](https://developers.google.com/edge/mediapipe/solutions/genai/llm_inference/web_js)). It "requires a web browser with WebGPU compatibility".
- **Gemma 4 support is ambiguous:**
  - The page links the Gemma 4 E2B/E4B `litert-community` repos as "converted specially for web". It also notes that Gemma 4 "follows a newer format" for prompts.
  - Each of those repos contains a `*-web.litertlm` file next to `*-gpu.litertlm` ([E2B tree](https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/tree/main)), but no doc says which runtime the `-web` file is for.
  - **Whether `tasks-genai` loads Gemma 4 is implied but not stated outright. Unverified.**
- **Tools and structured output:** no tool-calling or structured-output API. It takes a raw prompt via `generateResponse()` ([web_js guide](https://developers.google.com/edge/mediapipe/solutions/genai/llm_inference/web_js)).
- The page says use is subject to the Generative AI Prohibited Use Policy.
- **Not recommended for new work.**

### 2.3 Transformers.js (`@huggingface/transformers`): supports Gemma 4

- Gemma 4 support was added in **v4.1** ([release 4.1.0](https://github.com/huggingface/transformers.js/releases/tag/4.1.0), PR #1627). The latest is 4.3.2 ([releases](https://github.com/huggingface/transformers.js/releases)).
- **v4.3 changes** ([release 4.3.0](https://github.com/huggingface/transformers.js/releases/tag/4.3.0)):
  - "WebGPU support for Safari 26+".
  - A fix that pins the WebGPU KV cache for Gemma4.
  - An upgrade of ONNX Runtime.
- **Models:** [`onnx-community/gemma-4-E2B-it-ONNX`](https://huggingface.co/onnx-community/gemma-4-E2B-it-ONNX) and [`-E4B-it-ONNX`](https://huggingface.co/onnx-community/gemma-4-E4B-it-ONNX), Apache-2.0, plus `-qat-mobile-ONNX` variants.
  - The model card's JS example loads `Gemma4ForConditionalGeneration` with `dtype: "q4f16", device: "webgpu"`.
  - **Text-only download at q4f16** (HF file listing):
    - E2B: decoder 1.52 GB + `embed_tokens` 1.59 GB ≈ **3.1 GB**.
    - E4B: 2.89 GB + 2.02 GB ≈ **4.9 GB**.
  - The vision and audio encoders add about 0.1–0.2 GB each.
  - **This is larger than LiteRT-LM's E2B web file (2.39 GB).**
- **WebGPU or WASM:** WebGPU through ONNX Runtime Web; a WASM (CPU) fallback exists. For a 4–5B-total-parameter model on WASM, expect poor speed. Not benchmarked here.
- **Tool calling: partial.**
  - `apply_chat_template(..., { tools })` renders JSON-schema tools into Gemma 4's template ([`tokenization_utils.d.ts`](https://www.npmjs.com/package/@huggingface/transformers?activeTab=code)).
  - **There is no tool-call parser and no agent loop.** You parse Gemma 4's `<|tool_call>call:name{...}<tool_call|>` output yourself, as Google's guide does with a regex ([Gemma tool calling](https://gemma.ai/get-started/capabilities/function-calling/)).
- **Structured output:** yes, but experimental. The separate `@huggingface/transformers-structured-output` package constrains generation to a JSON schema, a JSON object or a regex ([release 4.3.0](https://github.com/huggingface/transformers.js/releases/tag/4.3.0)).
- **Caching:** Cache API by default (`env.useBrowserCache`), with optional custom caches and WASM-binary caching ([`env.d.ts`](https://www.npmjs.com/package/@huggingface/transformers?activeTab=code)).

### 2.4 ONNX Runtime Web (`onnxruntime-web`)

- It is the inference engine Transformers.js depends on (pinned to `1.31.0-dev` in Transformers.js 4.3.2's `package.json`). The latest is 1.31.1, MIT ([npm](https://www.npmjs.com/package/onnxruntime-web)).
- **Using it directly with the same `onnx-community` Gemma 4 files works**, but you write the tokenizer, chat template, KV-cache loop and multimodal glue yourself. The model card shows that loop only in Python ([onnx-community card](https://huggingface.co/onnx-community/gemma-4-E2B-it-ONNX)).
- **No tool calling or structured output.** It is a tensor runtime.
- **No reason to pick it over Transformers.js here.**

### 2.5 WebLLM (`@mlc-ai/web-llm`): supports Gemma 4 E2B only

- v0.2.86 (2026-10-11) added "Gemma 4 E2B instruction-tuned models in `q4f16_1` and `q4f32_1`, with text and audio input" ([release v0.2.86](https://github.com/mlc-ai/web-llm/releases/tag/v0.2.86)). The latest is v0.2.89, Apache-2.0.
- **Prebuilt config** ([`src/config.ts`](https://github.com/mlc-ai/web-llm/blob/main/src/config.ts)):
  - `gemma-4-E2B-it-q4f16_1-MLC`: `vram_required_MB: 3387.37`, needs the `shader-f16` feature.
  - `q4f32_1`: 3862.72 MB.
  - Both are capped at **`context_window_size: 4096`**.
  - The weights total ~2.83 GB ([HF tree](https://huggingface.co/mlc-ai/gemma-4-E2B-it-q4f16_1-MLC/tree/main)).
  - **No E4B or larger Gemma 4 builds** ([mlc-ai HF search](https://huggingface.co/mlc-ai)).
- **WebGPU only.**
- **Tool calling: no for Gemma 4.**
  - `chat_completion.ts` throws `UnsupportedModelIdError` when `tools` is set and the model is not in `functionCallingModelIds`.
  - That list contains only Hermes-2-Pro and Hermes-3 models ([`src/openai_api_protocols/chat_completion.ts`](https://github.com/mlc-ai/web-llm/blob/main/src/openai_api_protocols/chat_completion.ts), [`src/config.ts`](https://github.com/mlc-ai/web-llm/blob/main/src/config.ts)).
  - **Workaround:** prompt-level tools plus your own parser.
- **Structured output:** yes. `response_format` with `json_object` + `schema`, or `grammar`, through XGrammar (same file).
- **Caching:** `cacheBackend` can be `"cache"` (the default and "most well-tested"), `"indexeddb"`, `"cross-origin"` or `"opfs"` ([`src/config.ts`](https://github.com/mlc-ai/web-llm/blob/main/src/config.ts)).

### 2.6 wllama (`@wllama/wllama`): llama.cpp in the browser, supports Gemma 4 by inheritance

- **Features** (MIT; v4.1.0 from 2026-12-16 syncs llama.cpp 08c00f2) ([README](https://github.com/ngxson/wllama), [release 4.1.0](https://github.com/ngxson/wllama/releases/tag/4.1.0)):
  - an OpenAI-compatible API
  - WebGPU, with CPU offload for layers that do not fit
  - WASM SIMD CPU-only inference ("no backend or GPU is needed")
  - multimodal input
  - "Tool calling support"
  - loading GGUF files larger than 4 GB as-is
  - **OPFS caching** with resumable downloads
- **Gemma 4:**
  - wllama runs llama.cpp, and Google documents llama.cpp as fully supporting Gemma 4, with official `ggml-org/gemma-4-*-GGUF` repos ([gemma.ai llama.cpp](https://gemma.ai/deployment/llamacpp/)).
  - **wllama's own docs and examples do not name Gemma 4.** Its tool example uses Qwen3.5-0.8B. **Treat Gemma 4 on wllama as very likely but not explicitly verified.**
- **Structured output:** `response_format: {type: 'json_object' | 'json_schema'}` and a raw `grammar` field ([`src/types/oai-compat.ts`, `src/types/types.ts`](https://github.com/ngxson/wllama/tree/master/src/types)).
- **Requirements:**
  - **Multi-threading needs the `Cross-Origin-Embedder-Policy` and `Cross-Origin-Opener-Policy` headers.**
  - Each WASM instance is limited to 4 GB.
  - Parts of a model that do not fit go to RPC workers, which need multi-threading and JSPI or the compat build ([README](https://github.com/ngxson/wllama)).
  - Google's Q4_0 GGUF for E2B is 3.35 GB (+0.99 GB `mmproj`), larger than the LiteRT-LM web file.

### 2.7 Chrome built-in AI (Prompt API): not Gemma

- "The Prompt API uses the Gemini Nano model in Chrome" ([prompt-api](https://developer.chrome.com/docs/ai/prompt-api)). No primary source says Chrome ships Gemma. See the existing note [`chrome-built-in-ai.md`](./chrome-built-in-ai.md).
- **It cannot run Gemma 4.**
- **Capabilities, if Nano is acceptable as an alternative:**
  - It offers `responseConstraint` (JSON Schema or regex).
  - The spec explainer defines tool use ([prompt-api explainer](https://github.com/webmachinelearning/prompt-api#tool-use)), but **the Chrome docs do not mention tools**, so shipped support is unverified.
- **Hardware needed:** more than 4 GB VRAM (or 16 GB RAM and 4 cores on CPU) and 22 GB of free disk ([prompt-api](https://developer.chrome.com/docs/ai/prompt-api)).

## 3. Summary matrix

| Runtime | Gemma 4 sizes in browser | Backend | Tool calling | Structured output | Weight cache | License |
|---|---|---|---|---|---|---|
| LiteRT-LM JS 0.21 | E2B, E4B, 12B, 26B A4B, 31B | WebGPU (required in practice) | **Yes, built-in loop, WebMCP tools** | Only via tool schemas | Cache API + Storage Bucket (Chromium auto; others opt-in) | Apache-2.0 |
| MediaPipe tasks-genai | Implied E2B/E4B (unverified) | WebGPU | No | No | None documented | Apache-2.0 runtime; maintenance mode |
| Transformers.js 4.3 | E2B, E4B (ONNX) | WebGPU / WASM | Template only, parse yourself | Yes (experimental package) | Cache API | Apache-2.0 |
| ONNX Runtime Web | Same ONNX files, DIY | WebGPU / WASM | No | No | DIY | MIT |
| WebLLM 0.2.89 | E2B only, 4K context | WebGPU | **No (Hermes only)** | Yes (XGrammar) | Cache / IndexedDB / OPFS | Apache-2.0 |
| wllama 4.1 | Any GGUF (Gemma 4 via llama.cpp, not explicitly documented) | WebGPU + WASM CPU | Yes (OpenAI-style) | Yes (JSON schema, grammar) | OPFS | MIT |
| Chrome Prompt API | None (Gemini Nano) | Browser-managed | Spec only | Yes | Browser-managed | n/a |

## 4. WebGPU browser support

From MDN browser-compat-data 8.1.14 (2026-12-17), `api.GPU` ([BCD](https://github.com/mdn/browser-compat-data), [MDN GPU](https://developer.mozilla.org/en-US/docs/Web/API/GPU#browser_compatibility)):

- **Chrome/Edge:** 113+ on ChromeOS, macOS and Windows; from 144 also "Linux (Intel Gen12+ GPUs only)". Chrome Android 121+.
- **Safari:** 26+ on macOS and iOS.
- **Firefox:** 141+, partial. It supports Windows (141), Apple-silicon macOS (145/147), "Does not support macOS on Intel CPUs", "Does not support Linux".
- **WASM features** (relevant for wllama, and for LiteRT-LM's choice of build):
  - JSPI: Chrome 137, Firefox 153, Safari 27.
  - memory64: Chrome 133, Firefox 134, Safari 27.3.
- **Implication for this project's users:** Linux users on non-Intel GPUs, and all Firefox-on-Linux users, get no WebGPU. Only a WASM-CPU path (wllama, Transformers.js) would work for them, slowly.

## 5. Licensing

- **The weights are Apache 2.0.** "License: Apache 2.0" ([model card](https://gemma.ai/models/gemma-4/model-card/), [license text](https://gemma.ai/resources/apache-2/)).
- **The older terms do not cover Gemma 4.** The Gemma Terms of Use page says: "For Gemma 4 terms, see the Gemma 4 license" ([terms](https://gemma.ai/resources/terms/)).
- **No click-through on Hugging Face.** `google/gemma-4-E2B-it` and `-E4B-it` are not gated (HF API `gated: false`), and neither are the `litert-community` Gemma 4 repos. Users' browsers can download them with no token.
- **Prohibited Use Policy: unclear.** The [Gemma Prohibited Use Policy](https://gemma.ai/resources/prohibited-use/) (last modified 2024-02-21) belongs to the Gemma Terms. I found no primary statement that it binds Gemma 4 under Apache 2.0. **Unverified.** The MediaPipe web page separately says use of *that API* is subject to Google's Generative AI Prohibited Use Policy.
- **Runtime licenses:** LiteRT-LM, Transformers.js and WebLLM are Apache-2.0; wllama and onnxruntime-web are MIT (npm metadata).

## 6. Minimal sketch: LiteRT-LM JS + Gemma 4 E2B as an agent loop

This is based on the 0.21.0 README and types. It is not run here.

**It must run in the browser only.** In Next.js 16 that means a `"use client"` module, with the import done inside an effect or event handler so nothing loads during server rendering. Read `node_modules/next/dist/docs/` before wiring it in, as `AGENTS.md` requires.

```ts
"use client";
// shortcut: no fallback for browsers without WebGPU; add wllama/WASM if needed
import { Engine } from "@litert-lm/core";
import { agentTools } from "@ui-sdk/core/agent"; // {name, description, inputSchema}[]

export async function createLocalAgent(agent: { act: Function; query: Function; snapshot: Function }) {
  if (!("gpu" in navigator)) throw new Error("WebGPU not available");

  const engine = await Engine.create({
    model: "hf://litert-community/gemma-4-E2B-it-litert-lm", // ~2.4 GB, cached after first load (Chromium)
    maxNumTokens: 8192,
    onModelLoadProgress: ({ loadedBytes, totalBytes }) =>
      console.log(`model ${loadedBytes}/${totalBytes ?? "?"}`),
  });

  // LiteRT-LM accepts WebMCP-shaped tools; route each to the ui-sdk bridge method of the same name.
  const tools = agentTools.map((t) => ({
    ...t,
    execute: (args: Record<string, unknown>) => (agent as any)[t.name](args),
  }));

  const chat = await engine.createConversation({
    preface: { messages: [{ role: "system", content: "You operate this page using the tools." }] },
    tools,                       // automaticToolCalling defaults to true (max 25 rounds)
    enableConstrainedDecoding: true,
  });

  return {
    ask: (text: string) => chat.sendMessage(text), // runs tools until a final answer
    close: () => engine.close(),
  };
}
```

- **Tool shape:** ui-sdk documents `agentTools` as `{ name, description, inputSchema }` for "your own agent", which matches LiteRT-LM's `WebMcpTool` type. See `node_modules/@ui-sdk/react/docs/agents.md` ("agentTools").
- **Approval:** to approve each step, pass `automaticToolCalling: false` and run the loop yourself, or use ui-sdk's `allow` callback.

## 7. Recommendation for wayfinder

1. **Runtime: LiteRT-LM JS (`@litert-lm/core`). Model: `litert-community/gemma-4-E2B-it-litert-lm`.**
   - It is Google's supported web path; MediaPipe points to it.
   - It has the smallest Gemma 4 web download (2.39 GB) and the lowest measured GPU memory (~1.8 GB).
   - It supports 128K context, against WebLLM's 4K cap.
   - It is the only runtime with a **built-in tool loop that takes WebMCP-shaped tools**, which is exactly what ui-sdk's `agentTools` provides.
   - Section-level Cache API caching comes for free in Chromium.
2. **Move up to E4B** (3.36 GB, ~3.3 GB GPU memory) if E2B's tool-use quality is not good enough. Google's Tau2 numbers suggest it roughly doubles agentic accuracy (24.5% → 42.2%).
3. **Risks:**
   - The JS API is an "Early Preview", and the docs already lag the package (renamed methods). **Pin the version.**
   - Default caching and the demo target Chromium; Safari and Firefox are undocumented.
   - WebGPU is missing on Firefox/Linux and on most non-Intel Linux GPUs in Chrome.
   - The first visit downloads ~2.4 GB. Show progress and check `navigator.storage.estimate()`.
4. **Fallback:** for CPU-only or non-Chromium users, use **wllama** with Google's `gemma-4-E2B-it-qat-q4_0-gguf`. It gives you OpenAI-style tools, JSON schema, OPFS caching and a WASM CPU path. It needs COOP/COEP headers for threads. Its Gemma 4 support comes through llama.cpp and is not documented by wllama itself.
5. **Avoid for this use case:**
   - **WebLLM:** `tools` is rejected for Gemma 4, and context is capped at 4K.
   - **MediaPipe:** maintenance mode.
   - **Raw ONNX Runtime Web:** too much glue to write.
   - **Chrome Prompt API:** not Gemma.
