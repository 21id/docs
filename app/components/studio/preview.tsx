import { useEffect, useRef, useState } from "react";
import { fakeLaunchData } from "@/lib/playground/launch";
import { readMessage, type FrameMessage } from "@/lib/playground/protocol";
import type { Lang } from "@/lib/i18n";
import type { Preview as Built } from "@/lib/studio/build";
import type { Strings } from "@/lib/studio/strings";

type Line = Extract<FrameMessage, { type: "console" }>;

/** The built app in the playground sandbox: opaque origin, no network, made-up student. */
export function Preview({ lang, t, run }: { lang: Lang; t: Strings; run: { id: string; code: Built } }) {
  const [lines, setLines] = useState<Line[]>([]);
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    setLines([]);
    const listen = async (event: MessageEvent) => {
      const window_ = frame.current?.contentWindow;
      const message = readMessage(event, window_, run.id);
      if (!message || !window_) return;
      const theme = document.documentElement.classList.contains("dark") ? "dark" : "light";
      // The frame's origin is opaque, so "*" is the only possible target; the window is checked above.
      if (message.type === "boot") {
        const wasm = /\bdb\b/.test(run.code.js.join("") + run.code.server) ? await (await fetch("/vendor/sql-wasm.wasm")).arrayBuffer() : undefined;
        // Sandboxed frame without allow-same-origin: its origin is opaque, only "*" can reach it.
        // nosemgrep: javascript.browser.security.wildcard-postmessage-configuration.wildcard-postmessage-configuration
        window_.postMessage({ type: "playground:run", run: run.id, ...run.code, theme, wasm }, "*");
      } else if (message.type === "ready" || message.type === "refresh") {
        // Sandboxed frame without allow-same-origin: its origin is opaque, only "*" can reach it.
        // nosemgrep: javascript.browser.security.wildcard-postmessage-configuration.wildcard-postmessage-configuration
        window_.postMessage({ type: "21id:launch", data: fakeLaunchData(lang), theme, lang, safeArea: { top: 0, right: 0, bottom: 0, left: 0 } }, "*");
      } else if (message.type === "console") {
        setLines((all) => [...all.slice(-199), message]);
      }
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, [run, lang]);

  return (
    <div className="pg preview">
      <div className="pg-title">{t.frame}</div>
      <div className="pg-stage">
        <iframe key={run.id} ref={frame} title={t.frame} src="/sandbox.html" sandbox="allow-scripts allow-forms" allow="" referrerPolicy="no-referrer" />
      </div>
      <div className="pg-title">{t.console}</div>
      <div className="pg-console" role="log">
        {!lines.length && <p className="pg-empty">{t.emptyConsole}</p>}
        {lines.map((line, i) => <pre key={i} data-level={line.level}>{line.text}</pre>)}
      </div>
      <p className="pg-hint">{t.previewNote}</p>
    </div>
  );
}
