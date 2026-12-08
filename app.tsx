import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  definePluginApp, experimental_useConversationOutline, experimental_useThread, useComposer, useRpc,
  type PluginComposerApi,
} from "@get-bb/plugin-sdk/app";
import type { rpcContract } from "./server";

function emptyIdle(composer: PluginComposerApi) {
  return composer.scope.kind === "thread" && !composer.isRunning && !composer.isSubmitting
    && composer.isEmpty && composer.text === "";
}

function Suggestions() {
  const composer = useComposer();
  const threadId = composer.scope.kind === "thread" ? composer.scope.threadId : "";
  const { thread } = experimental_useThread(threadId);
  const enabled = thread?.runtime.displayStatus === "idle" && emptyIdle(composer);
  const users = experimental_useConversationOutline(threadId, "user", { enabled });
  const replies = experimental_useConversationOutline(threadId, "assistant", { enabled });
  const seq = replies.items.at(-1)?.messageSeq;
  const ready = enabled && seq !== undefined && seq > (users.items.at(-1)?.messageSeq ?? -1)
    && replies.status === "ready" && users.status === "ready";
  const key = ready ? JSON.stringify([threadId, seq]) : null;
  const rpc = useRpc<typeof rpcContract>();
  const [result, setResult] = useState<{ key: string; choices: string[]; failed?: boolean }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!key || seq === undefined) return;
    let current = true;
    rpc.call("suggest", { threadId, seq }).then(
      choices => { if (current) setResult({ key, choices }); },
      () => { if (current) setResult({ key, choices: [], failed: true }); },
    );
    return () => { current = false; };
  }, [rpc, key, seq, threadId, attempt]);

  const choices = result?.key === key ? result?.choices : undefined;
  const banner = useRef<HTMLDivElement>(null);
  function accept(text: string) {
    if (!emptyIdle(composer) || !choices?.includes(text)) return;
    composer.insert(text);
    composer.focus();
  }
  useLayoutEffect(() => {
    const shell = banner.current?.closest<HTMLElement>("[data-app-composer]");
    if (!shell || !choices?.length) return;
    const first = choices[0];
    const placeholder = choices.length === 1
      ? shell.querySelector<HTMLElement>("[data-follow-up-composer-anchor] [contenteditable=true] p.is-editor-empty[data-placeholder]")
      : null;
    if (placeholder) {
      shell.dataset.nextMessagePreview = "";
      shell.style.setProperty("--next-message-preview", JSON.stringify(first.replace(/\s+/g, " ")));
    }
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.repeat
        || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
        || (event.key !== "Tab" && event.key !== "ArrowRight")) return;
      const editor = event.target;
      if (!(editor instanceof HTMLElement) || !editor.matches('[contenteditable="true"], textarea')
        || editor.closest("[data-app-composer]") !== shell
        || !editor.closest("[data-follow-up-composer-anchor]")
        || editor.closest('[role="dialog"]') || !emptyIdle(composer)) return;
      event.preventDefault();
      event.stopPropagation();
      accept(first);
    }
    shell.addEventListener("keydown", onKey, true);
    return () => {
      shell.removeEventListener("keydown", onKey, true);
      if (placeholder) {
        delete shell.dataset.nextMessagePreview;
        shell.style.removeProperty("--next-message-preview");
      }
    };
  }, [composer, choices]);
  if (result?.key === key && result?.failed) {
    return <button type="button" onClick={() => { setResult(undefined); setAttempt(n => n + 1); }}>
      Suggestions unavailable · Retry
    </button>;
  }
  if (!choices?.length) return null;
  return <div ref={banner} role="group" aria-label="Suggested follow-ups"
    data-next-message-choices={choices.length} className="flex flex-wrap gap-1.5">
    <style>{`
      @media not all and (any-pointer: coarse) {
        [data-next-message-preview] [data-next-message-choices="1"] { display: none; }
        [data-next-message-preview] [data-follow-up-composer-anchor] [contenteditable=true] p.is-editor-empty::before {
          content: var(--next-message-preview) !important;
        }
      }
      @media (any-pointer: coarse) {
        [data-next-message-choices] button { min-height: 44px; }
        [data-next-message-shortcut] { display: none; }
      }
    `}</style>
    {choices.map((choice, index) => <button type="button" key={choice}
      className="rounded-md border px-2.5 py-1.5 text-left text-sm hover:bg-muted focus-visible:outline"
      aria-label={choice} onClick={() => accept(choice)}>
      {choice}{index === 0 && <small data-next-message-shortcut="" className="ml-2 opacity-60">Tab / →</small>}
    </button>)}
  </div>;
}

export default definePluginApp(app => {
  app.composer.customize({ id: "follow-ups", scopes: ["thread"],
    banners: [{ id: "suggestions", chrome: "bare", component: Suggestions }] });
});
