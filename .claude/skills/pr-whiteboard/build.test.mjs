// Run: node --test build.test.mjs
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const script = fileURLToPath(new URL("build.mjs", import.meta.url));

test("embeds the linked lines and the diff, and refuses wrong lines", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "whiteboard-"));
  t.after(() => rmSync(cwd, { recursive: true }));
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], { cwd });
  const commit = (text) => { writeFileSync(join(cwd, "a.ts"), text); git("add", "a.ts"); git("commit", "-qm", "change\ta"); };
  git("init", "-q");
  commit("one\ntwo\nthree\n");
  commit("one\nTWO </script>\nthree\n");
  const build = (source) => {
    writeFileSync(join(cwd, "board.json"), JSON.stringify({ title: "T", base: "HEAD~1", blocks: [{ type: "code_peek", source }] }));
    return spawnSync("node", [script, "board.json", "out.html"], { cwd, encoding: "utf8" });
  };

  assert.equal(build("head/a.ts#L1-L2").status, 0);
  const html = readFileSync(join(cwd, "out.html"), "utf8");
  const data = JSON.parse(/id="board">(.*?)<\/script>/s.exec(html)[1]);
  assert.deepEqual(data.sources["head/a.ts#L1-L2"].rows, [[" ", 1, "one"], ["-", 2, "two"], ["+", 2, "TWO </script>"]]);
  assert.deepEqual([data.files[0].status, data.files[0].add, data.files[0].del, data.commits[0].subject], ["M", 1, 1, "change\ta"]);

  const wrong = build("head/a.ts#L9");
  assert.equal(wrong.status, 1);
  assert.match(wrong.stderr, /not in the file/);
});
