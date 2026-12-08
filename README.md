# Next Message

When a bb thread finishes a turn, Next Message suggests a short reply in its empty composer, with alternatives above it when there is a choice. On touchscreens, tap any suggested reply to put it in the composer. With a keyboard, press Tab or Right Arrow in the editor to copy the first suggestion into your draft, or choose a different reply by clicking it. Edit and send as usual.

Next Message personalizes new suggestions using bb’s existing durable history. It selects up to four examples from your last 100 submitted prompts across projects, using text overlap, thread membership and recency. Edits contribute the wording you actually send. Turn off **Learn from my sent prompts** to omit style cues.

**Suggestion model** starts on Apple on-device. GPT-6.1 Terra and GPT-6.2 Sol run through the bb server’s Codex CLI and its ChatGPT sign-in, at low reasoning effort, in an ephemeral read-only session. The plugin disables shell commands, apps, plugins, web search, hooks and memory for the request. Selecting GPT sends up to six recent conversation messages to OpenAI. By default, GPT receives aggregate style cues such as typical length and repeated requests. **Include example wording with GPT** also allows sending the selected historical excerpts. Apple uses those examples locally and provides a fallback when GPT is unavailable. Apple requires FoundationModels, a Swift toolchain, and Apple Intelligence on the server Mac.

Run `npm ci`, `npm run check`, and `bb plugin build` from this directory. Install with `bb plugin install .`.
