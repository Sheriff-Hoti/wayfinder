---
name: pr-whiteboard
description: Explain a code change or plan as a whiteboard, one self-contained HTML file with diagrams that open the code behind them. Use when the user wants a branch, PR or commit range explained visually, or an architecture plan drawn, as an HTML file or artifact.
---

# PR whiteboard

You write `board.json`: an interactive RFC for a staff engineer. `build.mjs` checks it, reads the linked code and the diff from git, and writes the HTML. Link code by line range; the script embeds the lines.

## Steps

1. **Fix the range.** Pick `base` and `head`. For a branch, `base` is the default branch, or the branch below it in a stack. For a PR, take both from `gh pr view <n> --json baseRefName,headRefOid,body` and run `git fetch origin pull/<n>/head` first. Leave `head` out to include uncommitted work (`git add -N` new files so that git sees them). A plan with no change yet has neither. Done when `git diff --stat <base>...<head>` shows the change you expect.
2. **Read the whole diff**, the PR description, and enough surrounding code to know the entry points and callers. Done when you can say what every changed file is for.
3. **Write `board.json`** outside the repository, following the structure and rules below.
4. **Build**, from inside the repository: `node <this skill's folder>/build.mjs board.json whiteboard.html`. Fix every `error`. For each range it prints the first and last line: check that they are the lines you meant, and correct those that are not. Done when the build succeeds and every quote matches.
5. **Look at it** if you have a browser tool: open each diagram once. Then check every claim in the prose against the code.
6. **Deliver.** Publish the HTML file as an artifact if you have a tool for that, otherwise give its path. Tell the user that the file contains the source code of the diff, so sharing it shares the code.

## Structure

Top-level `section`s, in this order. Leave out any that has nothing to say; a small change needs one or two.

- **What and why**: what the change is, and the reason if you have evidence for it.
- **Requirements**: the user's own words, as short bullets. Only if you have them.
- **Design**: components, data and control flow. Pick the one diagram that shows the shape of the change:
  - `sequence`: participants interact over time
  - `flow_diagram`: branches, retries or states are the interesting part
  - `database_lens`: a schema changes, or who reads and writes it does
  - `code_peek` of the key types: the change is mostly a contract. Add decisions, tradeoffs and alternatives that you have evidence for.
- **Implementation**: functions and files, in reading order. `call_stack_diff` from the user's entry point (a click, a CLI command) down, unchanged frames included. `code_peek` for the few places that carry the mechanism or an invariant.

## Rules

- At most 3 sentences of `markdown` before the next visual. When a diagram covers the same content, keep the diagram.
- Write simplified technical English: short sentences, active voice, one meaning per word.
- Link every phrase, node, step and frame that stands for code.
- A sequence step's `source` is the line where the arrow leaves `from` (the call, return or emit). The callee's body belongs to the next step.
- State a reason or requirement only when a source supports it: the PR, a commit, a doc, this conversation.

## board.json

```json
{
  "title": "Queue order emails",
  "branch": "queue-emails",
  "base": "main",
  "head": "queue-emails",
  "lenses": [{ "title": "Data model", "summary": "markdown", "files": ["src/db/schema.ts"], "collapsed": false }],
  "blocks": [{ "type": "section", "title": "What and why", "children": [] }]
}
```

`lenses` group the Diff tab, in reading order. Put every changed file in one: implementation split by the part of the design it serves, then tests, docs, generated files and config with `"collapsed": true`.

An **anchor** names code: `head/src/a.ts#L10-L24`, `base/...` for old code, or `<commit>/...`. Paths start at the repository root; line numbers are those at that commit. In markdown: `[label](whiteboard:source/head/src/a.ts#L10-L24)`.

Blocks (`?` marks optional fields):

- `section {title, children: block[], defaultCollapsed?}`, nested once at most
- `markdown {markdown}`: paragraphs, headings, flat lists, tables, quotes, fenced code
- `callout {children: block[], title?, tone?: info|warning|danger|success}`
- `code_peek {source: anchor, caption?}`
- `code {text, language?, caption?}`: code that is not in the repository, such as a proposed API
- `trace_quote {text, from?}`: the user's or an agent's own words
- `divider {}`
- `sequence {title, actors: {key: label}, steps: step[]}`
  - `step {from, to, label, style?: call|return|async}` and exactly one of `source: anchor or anchor[]`, `explanation: markdown`, `code: {text, language?}`
- `flow_diagram {title, nodes: node[], edges: edge[], direction?: down|right}`
  - `node {key, label, description?, kind?: process|decision|terminal, attachments?: {label, sources: anchor[]}[]}`
  - `edge {from, to, label?, style?: solid|dashed}`
- `call_stack_diff {title, base: frame[], head: frame[]}`; either side may be empty
  - `frame {source: anchor, label?, key?, parentKey?, callSite?: anchor, contextSources?: anchor[], via?: {kind: call|queue|callback|rpc, reason}}`
  - Without `parentKey` a frame is called by the one before it; `null` makes it a root. Give a frame the same `key` on both sides when it is the same function.
- `database_lens {title, actors: {key: label}, stores: {key: store}, useCases: useCase[]}`
  - `store {label, collections: {key: {label, fields: {key: field}}}}`
  - `field {label, dataType, nullable?, primaryKey?, references?: {store, collection, field}, fields?}`
  - `useCase {label, summary?, operations: {kind: read|write, actor, store, collection, field?, label, detail?, source: anchor}[]}`

Keep a sequence to about 6 actors and a flow to about 20 nodes; split larger ones.
