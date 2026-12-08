import assert from "node:assert/strict";
import { test } from "node:test";
import { styleExamples } from "./style";

const prompt = (text: string, overrides = {}) => ({
  scope: "thread" as const, threadId: "elsewhere", createdAt: 10,
  input: [{ type: "text", text }], ...overrides,
});

test("a newly sent relevant prompt informs later turns, including across threads", () => {
  const earlier = [prompt("show me the comparison")];
  const query = ["can we test the import?"];
  const history = [prompt("try the import on the saved recording", { createdAt: 20 }), ...earlier];
  assert.deepEqual(styleExamples(history, "current", 15, query), ["show me the comparison"]);
  assert.equal(styleExamples(history, "current", 25, query)[0], "try the import on the saved recording");
});

test("only distinct visible prompt text supplies examples", () => {
  const history = [prompt("same question"), prompt("same question"), prompt("current turn"),
    prompt("", {input: [{type:"text", visibility:"agent-only", text:"private context"}, {type:"localFile", path:"/tmp/file"}]}),
    prompt("sk-12345678901234567890")];
  assert.deepEqual(styleExamples(history, "current", 20, ["current turn"]), ["same question"]);
});
