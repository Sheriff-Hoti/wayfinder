#!/usr/bin/env node
// Usage: node build.mjs board.json out.html   (run inside the repository)
// Checks board.json, reads every linked line range and the diff from git, and writes one self-contained HTML file.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [input, output] = process.argv.slice(2);
if (!input || !output) fail(["Usage: node build.mjs board.json out.html"]);
const board = JSON.parse(readFileSync(input, "utf8"));

function fail(errors) {
  console.error(errors.map((e) => "error: " + e).join("\n"));
  process.exit(1);
}
let top;
const git = (...args) =>
  execFileSync("git", ["-c", "core.quotePath=false", ...args], { cwd: top, encoding: "utf8", maxBuffer: 2 ** 30, stdio: ["ignore", "pipe", "pipe"] });
const sha = (rev) => {
  try {
    return git("rev-parse", "--verify", "--end-of-options", rev + "^{commit}").trim();
  } catch {
    fail(["git does not know the commit " + rev]);
  }
};

// ---- check the blocks and collect every code anchor
const errors = [];
const anchors = new Set();
const TYPES = ["section", "markdown", "callout", "divider", "code", "code_peek", "trace_quote", "sequence", "flow_diagram", "call_stack_diff", "database_lens"];
const need = (ok, message) => ok || errors.push(message);
const unique = (keys, where) => need(new Set(keys).size === keys.length, where + ": keys must be unique");

function anchorsIn(value, key) {
  if (typeof value === "string") {
    if (["source", "sources", "callSite", "contextSources"].includes(key)) anchors.add(value);
    for (const m of value.matchAll(/\]\(whiteboard:source\/([^)\s]+)\)/g)) anchors.add(m[1]);
  } else if (Array.isArray(value)) value.forEach((v) => anchorsIn(v, key));
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) anchorsIn(v, k);
}
const rules = {
  section: (b) => check(b.children),
  callout: (b) => check(b.children),
  markdown: (b) => need(typeof b.markdown === "string", "markdown block without markdown"),
  code: (b) => need(typeof b.text === "string", "code block without text"),
  code_peek: (b) => need(b.source, "code_peek without source"),
  sequence(b) {
    for (const [i, s] of b.steps.entries()) {
      const where = `sequence "${b.title}" step ${i + 1}`;
      for (const k of [s.from, s.to]) need(Object.hasOwn(b.actors, k), `${where}: no actor "${k}"`);
      need(s.label, where + ": needs a label");
      need([s.source, s.explanation, s.code].filter((v) => v !== undefined).length === 1, where + ": give exactly one of source, explanation or code");
    }
  },
  flow_diagram(b) {
    const keys = b.nodes.map((n) => n.key);
    unique(keys, `flow "${b.title}"`);
    for (const e of b.edges) for (const k of [e.from, e.to]) need(keys.includes(k), `flow "${b.title}": no node "${k}"`);
  },
  call_stack_diff(b) {
    for (const side of ["base", "head"]) {
      unique(b[side].flatMap((f) => f.key ?? []), `call tree "${b.title}" ${side}`);
      b[side].forEach((f, i) => {
        need(f.source, `call tree "${b.title}" ${side} frame ${i + 1}: needs a source`);
        need(!f.parentKey || b[side].slice(0, i).some((p) => p.key === f.parentKey), `call tree "${b.title}": parentKey "${f.parentKey}" must name an earlier ${side} frame`);
      });
    }
  },
  database_lens(b) {
    need(b.useCases.length, `database lens "${b.title}": needs a use case`);
    for (const o of b.useCases.flatMap((u) => u.operations)) {
      let at = b.stores[o.store]?.collections[o.collection];
      for (const part of o.field?.split(".") ?? []) at = at?.fields?.[part];
      need(at && Object.hasOwn(b.actors, o.actor), `database lens "${b.title}", "${o.label}": actor, store, collection and field must be declared`);
    }
  },
};
function check(blocks) {
  need(Array.isArray(blocks), "blocks and children must be arrays");
  for (const b of blocks ?? []) {
    need(TYPES.includes(b.type), `unknown block type "${b.type}"; use ${TYPES.join(", ")}`);
    try {
      rules[b.type]?.(b);
    } catch (e) {
      errors.push(`${b.type} "${b.title ?? ""}" is missing a field: ${e.message}`);
    }
  }
}
need(board.title, "the board needs a title");
check(board.blocks);
anchorsIn(board.blocks);
anchorsIn(board.lenses);
if (errors.length) fail(errors);

// ---- read git
// A diff with the whole file as context gives every line of a changed file: [kind, old line, new line, text].
function parseDiff(text) {
  return text.split(/^(?=diff --git )/m).filter(Boolean).map((chunk) => {
    const lines = chunk.split("\n");
    const start = lines.findIndex((l) => l.startsWith("@@"));
    const head = start < 0 ? lines : lines.slice(0, start);
    const field = (p) => head.find((l) => l.startsWith(p))?.slice(p.length).replace(/\t$/, "");
    const from = field("rename from ");
    const same = /^diff --git a\/(.*) b\/\1$/.exec(lines[0])?.[1];
    const path = field("rename to ") ?? field("+++ b/") ?? field("--- a/") ?? same;
    const status = head.some((l) => l.startsWith("new file")) ? "A" : head.some((l) => l.startsWith("deleted file")) ? "D" : from ? "R" : "M";
    const full = [];
    let o = 0, n = 0;
    for (const l of start < 0 ? [] : lines.slice(start)) {
      const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(l);
      if (hunk) [o, n] = [+hunk[1], +hunk[2]];
      else if (l[0] === "+") full.push(["+", null, n++, l.slice(1)]);
      else if (l[0] === "-") full.push(["-", o++, null, l.slice(1)]);
      else if (l[0] === " ") full.push([" ", o++, n++, l.slice(1)]);
    }
    return { path, from, status, full, binary: start < 0 && head.some((l) => l.startsWith("Binary")) };
  });
}
const slim = (r) => [r[0], r[2] ?? r[1], r[3]];
const LIMIT = 3000;
function forDiffView({ path, from, status, full, binary }) {
  const add = full.filter((r) => r[0] === "+").length;
  const del = full.filter((r) => r[0] === "-").length;
  const file = { path, from, status, add, del };
  if (binary) return { ...file, note: "Binary file" };
  if (add + del > LIMIT || /(^|\/)(pnpm-lock\.yaml|package-lock\.json|yarn\.lock|[\w-]+\.lock)$/.test(path)) return { ...file, note: "Generated or very large file: lines left out" };
  const near = new Set();
  full.forEach((r, i) => { if (r[0] !== " ") for (let k = i - 3; k <= i + 3; k++) near.add(k); });
  const rows = [];
  full.forEach((r, i) => { if (near.has(i)) rows.push(slim(r)); else if (rows.length && rows.at(-1) !== null) rows.push(null); });
  if (rows.at(-1) === null) rows.pop();
  return rows.length ? { ...file, rows } : { ...file, note: "No text changes" };
}

let diffs = [], baseSha, headSha, headRev;
if (board.base || anchors.size) top = git("rev-parse", "--show-toplevel").trim();
if (board.head) headRev = sha(board.head);
if (board.base) {
  headSha = headRev ?? sha("HEAD");
  baseSha = git("merge-base", sha(board.base), headSha).trim();
  diffs = parseDiff(git("diff", "-M", "--no-color", "--no-ext-diff", "--no-textconv", "--src-prefix=a/", "--dst-prefix=b/", "-U1000000", baseSha, ...(headRev ? [headRev] : []), "--"));
  if (!diffs.length) fail(["the diff is empty: check base and head"]);
}

// ---- resolve anchors
const sources = {};
for (const anchor of anchors) {
  const m = /^(head|base|[0-9a-f]{7,40})\/(.+)#L(\d+)(?:-L(\d+))?$/.exec(anchor);
  if (!m) { errors.push(`bad anchor "${anchor}"; write head/path/file.ts#L10-L24`); continue; }
  const [, side, path] = m, from = +m[3], to = +(m[4] ?? m[3]);
  const col = side === "base" ? 1 : 2;
  const diff = side === "head" ? diffs.find((d) => d.path === path) : side === "base" ? diffs.find((d) => (d.from ?? d.path) === path) : undefined;
  let all = diff?.full.length ? diff.full : undefined;
  if (!all) {
    try {
      if (side === "base" && !baseSha) throw new Error("the board has no base");
      const rev = side === "head" ? headRev : side === "base" ? baseSha : sha(side);
      const text = rev ? git("show", rev + ":" + path) : readFileSync(join(top, path), "utf8");
      all = text.replace(/\n$/, "").split("\n").map((t, i) => [" ", i + 1, i + 1, t]);
    } catch (e) {
      errors.push(`${anchor}: cannot read it (${e.message.split("\n")[0]})`);
      continue;
    }
  }
  const a = all.findIndex((r) => r[col] === from), z = all.findIndex((r) => r[col] === to);
  if (a < 0 || z < a) { errors.push(`${anchor}: those lines are not in the file`); continue; }
  // Lines of the other side that sit inside the range come along, so an edit shows as an edit.
  sources[anchor] = { path, status: diff?.status, rows: all.slice(a, z + 1).map(slim) };
  console.log(`${anchor}\n    first: ${all[a][3].trim()}\n    last:  ${all[z][3].trim()}`);
}
const changed = new Set(diffs.map((d) => d.path));
for (const l of board.lenses ?? []) for (const f of l.files) need(changed.has(f), `lens "${l.title}": ${f} is not in the diff`);
if (errors.length) fail(errors);

const files = diffs.map(forDiffView);
const commits = baseSha
  ? git("log", "--format=%H%x09%as%x09%s", baseSha + ".." + headSha).trim().split("\n").filter(Boolean).map((l) => { const [sha, date, ...s] = l.split("\t"); return { sha, date, subject: s.join("\t") }; })
  : [];

// "<" is escaped so that text in the data cannot end the script element it sits in.
const data = JSON.stringify({ ...board, baseSha, headSha, sources, files, commits }).replaceAll("<", "\\" + "u003c");
const template = readFileSync(new URL("template.html", import.meta.url), "utf8");
const title = board.title.replace(/[&<>]/g, (c) => "&#" + c.charCodeAt() + ";");
const html = template
  .replace(/(<script type="application\/json" id="board">).*?(<\/script>)/s, (_, a, b) => a + data + b)
  .replace("<title>Whiteboard</title>", () => `<title>${title}</title>`);
writeFileSync(output, html);

const lensed = new Set((board.lenses ?? []).flatMap((l) => l.files));
const loose = [...changed].filter((p) => !lensed.has(p));
if (loose.length) console.log("not in any lens: " + loose.join(", "));
console.log(`wrote ${output}: ${Math.round(html.length / 1024)} KB, ${files.length} files, ${anchors.size} code ranges`);
