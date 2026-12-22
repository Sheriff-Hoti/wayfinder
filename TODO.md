# TODO

What's left for v1 of the command panel, in order. Terms are in [GLOSSARY.md](GLOSSARY.md).

## Done

- [x] Connect OpenRouter and run a typed command
- [x] Retry when a free model is busy, fall back to other free models, and name the ones that answered

## Slice 2: safety and "What the agent saw"

- [ ] Confirmation dialog before the agent resets the dashboard, creates an account or sends the contact form. Until then the reset is refused, but **the agent can submit the other two without asking**.
- [ ] Make email fields redacted fields
- [ ] Expand a step to see exactly what the model received, with `[redacted]` in place of private values
- [ ] Content Security Policy: the site connects only to itself and OpenRouter. **Needed before a public deploy.**

## Slice 3: everyday use

- [ ] Free requests left today
- [ ] Plain message when the daily limit is reached
- [ ] Clear button for the conversation
- [ ] Link to the key on OpenRouter after disconnecting, so people can delete it there
- [ ] Load the panel's code separately (it adds about 167 KB compressed to every page)

## Later

- [ ] Voice commands
- [ ] Panel layout for phones

## Check

- [ ] Try harder commands with the free models: filter and sort products, fill in the contact form without sending it, change a setting and save
- [ ] Explain errors that OpenRouter reports inside a successful reply (today: "The model's reply broke off")
- [ ] Correct two research notes: Effect's `Chat.streamText` does have a built-in loop, and Gemini Nano needs enough GPU memory **or** enough RAM, not both
