interface PastPrompt {
  createdAt: number;
  threadId: string;
  scope: "thread" | "project";
  input: readonly { type: string; text?: string; visibility?: string }[];
}

function keywords(text: string) {
  return new Set(text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []);
}

export function styleExamples(history: readonly PastPrompt[], threadId: string, before: number, context: string[]) {
  const topics = keywords(context.join(" "));
  const seen = new Set(context.map(s => s.trim()));
  const ranked = [];
  for (const [index, prompt] of history.entries()) {
    if (prompt.createdAt > before) continue;
    const text = prompt.input.filter(p => p.type === "text" && !p.visibility)
      .map(p => p.text ?? "").join("\n").trim();
    if (text.length < 3 || text.length > 2000 || seen.has(text)
      || /BEGIN [A-Z ]*PRIVATE KEY|\b(?:sk-|ghp_|github_pat_)\S{12,}|```/.test(text)) continue;
    seen.add(text);
    const excerpt = text.length > 320 ? text.slice(0, 315).replace(/\s+\S*$/, "") + "…" : text;
    const overlap = [...keywords(excerpt)].filter(word => topics.has(word)).length;
    const score = Math.min(overlap, 5) + (prompt.threadId === threadId ? 2 : 0)
      + (prompt.scope === "thread" ? 1 : 0) + 1 / (1 + index);
    ranked.push({ excerpt, score });
  }
  return ranked.sort((a, b) => b.score - a.score).slice(0, 4).map(item => item.excerpt);
}

export function styleSummary(examples: readonly string[]) {
  if (!examples.length) return undefined;
  const counts = examples.map(s => s.split(/\s+/).length).sort((a, b) => a - b);
  const recurring = [
    ["ask for verification", /\b(test|verify|check|prove|verified)\b/i],
    ["request a comparison", /\b(compare|comparison|tradeoffs?|alternatives?)\b/i],
    ["ask to see the result", /\b(show|preview|open|screenshot)\b/i],
    ["prefer focused changes", /\b(narrow|minimal|focused|smallest)\b/i],
  ] as const;
  return {
    typicalWords: counts[Math.floor(counts.length / 2)],
    lowercaseStarts: examples.filter(s => /^[a-z]/.test(s)).length / examples.length,
    questionRate: examples.filter(s => s.includes("?")).length / examples.length,
    repeatedRequests: recurring.filter(([, pattern]) => examples.filter(s => pattern.test(s)).length >= 2)
      .map(([description]) => description),
  };
}
