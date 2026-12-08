import { defineRpcContract, type BbPluginApi } from "@get-bb/plugin-sdk";
import { z } from "zod";
import { models, predict, type Model } from "./model";

import { styleExamples, styleSummary } from "./style";

export const rpcContract = defineRpcContract({
  suggest: {
    input: z.object({ threadId: z.string().min(1).max(128), seq: z.number().int().nonnegative() }),
    output: z.array(z.string().max(280)).max(3),
  },
});

export default function plugin(bb: BbPluginApi) {
  const settings = bb.settings.define({
    model: {
      type: "select", label: "Suggestion model", options: [...models], default: "apple",
      experimental_optionLabels: { "gpt-6.1-terra": "GPT-6.1 Terra", "gpt-6.2-sol": "GPT-6.2 Sol", apple: "Apple on-device" },
      description: "GPT sends recent conversation and enabled style information to OpenAI through your signed-in Codex CLI. Apple runs on this Mac.",
    },
    quoteExamples: {
      type: "boolean", label: "Include example wording with GPT", default: false,
      description: "Send selected past prompts across bb projects to OpenAI. When off, GPT receives only aggregate style cues alongside the current conversation.",
    },
    learnStyle: {
      type: "boolean", label: "Learn from my sent prompts", default: true,
      description: "Use up to four examples from your recent bb prompt history across projects.",
    },
  });
  const recent = new Map<string, Promise<string[]>>();
  async function generate(threadId: string, seq: number, model: Model, learnStyle: boolean, quoteExamples: boolean) {
    const result = await bb.sdk.threads.message({ threadId, seq, before: 8 });
    if (result.message.role !== "assistant") return [];
    const conversation = [...result.before, result.message].slice(-6).map(({ role, text }) => ({
      role,
      text: text.length > 1600 ? text.slice(0, 600) + " … " + text.slice(-1000) : text,
    }));
    let pastPrompts: string[] = [];
    if (learnStyle) {
      try {
        const { entries } = await bb.sdk.experimental_promptHistory.list({ limit: "100" });
        pastPrompts = styleExamples(entries, threadId, result.message.createdAt,
          [...result.before, result.message].map(message => message.text));
      } catch {
        bb.log.warn("Prompt history unavailable for this suggestion.");
      }
    }
    const localInput = JSON.stringify({ pastPrompts, conversation });
    const input = model === "apple" || quoteExamples ? localInput :
      JSON.stringify({ writingStyle: styleSummary(pastPrompts), conversation });
    try {
      const replies = await predict(input, model);
      bb.log.info(`Generated with ${model} and ${pastPrompts.length} style examples.`);
      return replies;
    } catch (error) {
      if (model === "apple") throw error;
      bb.log.warn(`${model} unavailable. Using Apple on-device for this turn.`);
      return predict(localInput, "apple");
    }
  }
  bb.rpc.register(rpcContract, {
    async suggest({ threadId, seq }) {
      const config = await settings.get();
      const model = z.enum(models).parse(config.model);
      const key = JSON.stringify([threadId, seq, model, config.learnStyle, config.quoteExamples]);
      const cached = recent.get(key);
      if (cached) return cached;
      const pending = generate(threadId, seq, model, config.learnStyle, config.quoteExamples).catch(error => {
        if (recent.get(key) === pending) recent.delete(key);
        throw error;
      });
      recent.set(key, pending);
      if (recent.size > 64) recent.delete(recent.keys().next().value!);
      return pending;
    },
  });
}
