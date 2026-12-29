import { useCallback, useEffect, useRef, useState } from "react";
import { claimsFor, fakeLaunchData } from "@/lib/playground/launch";
import { PRESETS, type PresetName } from "@/lib/playground/presets";
import { readMessage, type FrameMessage } from "@/lib/playground/protocol";
import { decodeCode, encodeCode, type Code } from "@/lib/playground/share";
import { strings } from "@/lib/playground/strings";
import type { Lang } from "@/lib/i18n";
import { Editor, type Language } from "./editor";

type Line = Extract<FrameMessage, { type: "console" }>;
type Dialog = { kind: "consent"; id: string; scopes: string[] } | { kind: "link"; url: string } | null;
const FILES: [Language, keyof Code, string][] = [["html", "html", "HTML"], ["css", "css", "CSS"], ["js", "js", "JS"]];

export function Playground({ lang, preset = "signin", compact = false }: { lang: Lang; preset?: PresetName; compact?: boolean }) {
  const t = strings[lang];
  const [name, setName] = useState<PresetName>(preset);
  const [code, setCode] = useState<Code>(PRESETS[preset]);
  const [version, setVersion] = useState(0);
  const [file, setFile] = useState<Language>("js");
  const [run, setRun] = useState<{ id: string; code: Code; dark: boolean } | null>(null);
  const [dark, setDark] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [closed, setClosed] = useState(false);
  const [notice, setNotice] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);
  const latest = useRef({ code, dark });
  latest.current = { code, dark };

  const start = useCallback((next?: { code?: Code; dark?: boolean }) => {
    setLines([]);
    setDialog(null);
    setClosed(false);
    setRun({ id: crypto.randomUUID(), code: next?.code ?? latest.current.code, dark: next?.dark ?? latest.current.dark });
  }, []);

  const load = useCallback((next: Code) => {
    setCode(next);
    setVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    const prefersDark = document.documentElement.classList.contains("dark");
    setDark(prefersDark);
    const fromLink = !compact && location.hash.startsWith("#code=") ? location.hash.slice(6) : null;
    if (fromLink === null) {
      const wanted = !compact ? new URLSearchParams(location.search).get("preset") : null;
      const chosen = wanted && Object.hasOwn(PRESETS, wanted) ? (wanted as PresetName) : preset;
      setName(chosen);
      load(PRESETS[chosen]);
      start({ code: PRESETS[chosen], dark: prefersDark });
      return;
    }
    // Shared code is shown, not run.
    void decodeCode(fromLink).then((shared) => {
      if (shared) load(shared);
      setNotice(shared ? t.sharedNote : t.badLink);
    });
  }, [compact, preset, load, start, t]);

  useEffect(() => {
    const listen = async (event: MessageEvent) => {
      const window_ = frame.current?.contentWindow;
      if (!run) return;
      const message = readMessage(event, window_, run.id);
      if (!message || !window_) return;
      // The frame's origin is opaque, so "*" is the only possible target; the window is checked above.
      if (message.type === "boot") {
        const wasm = /\bdb\b/.test(run.code.js) ? await (await fetch("/vendor/sql-wasm.wasm")).arrayBuffer() : undefined;
        // Sandboxed frame without allow-same-origin: its origin is opaque, only "*" can reach it.
        // nosemgrep: javascript.browser.security.wildcard-postmessage-configuration.wildcard-postmessage-configuration
        window_.postMessage({ type: "playground:run", run: run.id, ...run.code, theme: run.dark ? "dark" : "light", wasm }, "*");
      } else if (message.type === "ready" || message.type === "refresh") {
        // Sandboxed frame without allow-same-origin: its origin is opaque, only "*" can reach it.
        // nosemgrep: javascript.browser.security.wildcard-postmessage-configuration.wildcard-postmessage-configuration
        window_.postMessage({ type: "21id:launch", data: fakeLaunchData(lang), theme: run.dark ? "dark" : "light", lang, safeArea: { top: 0, right: 0, bottom: 0, left: 0 } }, "*");
      } else if (message.type === "console") {
        setLines((all) => [...all.slice(-199), message]);
      } else if (message.type === "close") {
        setClosed(true);
      } else if (message.type === "open-link") {
        setDialog({ kind: "link", url: message.url });
      } else if (message.type === "signin") {
        setDialog({ kind: "consent", id: message.id, scopes: message.scopes });
      }
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, [run, lang]);

  const answer = (id: string, scopes: string[] | null) => {
    setDialog(null);
    const result = scopes && { accessToken: "sandbox-access-token", scope: scopes.join(" "), claims: claimsFor(scopes) };
    // Sandboxed frame without allow-same-origin: its origin is opaque, only "*" can reach it.
    // nosemgrep: javascript.browser.security.wildcard-postmessage-configuration.wildcard-postmessage-configuration
    frame.current?.contentWindow?.postMessage({ type: "playground:signin-result", id, result, error: scopes ? undefined : "access_denied" }, "*");
  };

  const share = async () => {
    try {
      const url = `${location.origin}/${lang}/playground#code=${await encodeCode(code)}`;
      await navigator.clipboard.writeText(url);
      history.replaceState(null, "", compact ? location.href : url);
      setNotice(t.shared);
    } catch {
      setNotice(t.tooLarge);
    }
  };

  return (
    <div className={`pg not-prose${compact ? " pg-compact" : ""}`}>
      <div className="pg-bar">
        {!compact && (
          <label className="pg-preset">
            {t.preset}
            <select value={name} onChange={(e) => {
              const chosen = e.target.value as PresetName;
              setName(chosen);
              setNotice("");
              load(PRESETS[chosen]);
              start({ code: PRESETS[chosen] });
            }}>
              {(Object.keys(PRESETS) as PresetName[]).map((key) => <option key={key} value={key}>{t[key]}</option>)}
            </select>
          </label>
        )}
        <button type="button" className="pg-run" onClick={() => start()}>{t.run}</button>
        <button type="button" onClick={() => { load(PRESETS[name]); start({ code: PRESETS[name] }); setNotice(""); }}>{t.reset}</button>
        <button type="button" onClick={() => void navigator.clipboard.writeText(`${code.html}\n\n<style>\n${code.css}\n</style>\n\n<script type="module">\n${code.js}\n</script>\n`).then(() => setNotice(t.copied))}>{t.copy}</button>
        <button type="button" onClick={() => void share()}>{t.share}</button>
        {compact && <a href={`/${lang}/playground?preset=${name}`}>{t.open}</a>}
        <label className="pg-check">
          <input type="checkbox" checked={dark} onChange={(e) => { setDark(e.target.checked); start({ dark: e.target.checked }); }} />
          {t.theme}
        </label>
        <span role="status" className="pg-notice">{notice}</span>
      </div>
      <div className="pg-grid">
        <div className="pg-pane">
          <div className="pg-tabs" role="tablist">
            {FILES.map(([id, , label]) => (
              <button key={id} type="button" role="tab" aria-selected={file === id} onClick={() => setFile(id)}>{label}</button>
            ))}
          </div>
          {FILES.filter(([id]) => id === file).map(([id, key, label]) => (
            <Editor key={id} language={id} label={label} version={version} value={code[key]} onRun={() => start()}
              onChange={(value) => setCode((current) => ({ ...current, [key]: value }))} />
          ))}
        </div>
        <div className="pg-pane">
          <div className="pg-title">{t.preview}</div>
          <div className="pg-stage">
            {run && !closed && (
              <iframe key={run.id} ref={frame} title={t.preview} src="/sandbox.html" sandbox="allow-scripts allow-forms" allow="" referrerPolicy="no-referrer" />
            )}
            {closed && (
              <div className="pg-closed"><p>{t.closed}</p><button type="button" onClick={() => start()}>{t.reopen}</button></div>
            )}
            {dialog?.kind === "consent" && <Consent key={dialog.id} lang={lang} scopes={dialog.scopes} onAnswer={(s) => answer(dialog.id, s)} />}
            {dialog?.kind === "link" && (
              <div className="pg-dialog" role="dialog" aria-label={t.linkTitle}>
                <div className="pg-card">
                  <strong>{t.linkTitle}</strong>
                  <code>{dialog.url}</code>
                  <div className="pg-actions">
                    <a href={dialog.url} target="_blank" rel="noopener noreferrer" onClick={() => setDialog(null)}>{t.linkGo}</a>
                    <button type="button" onClick={() => setDialog(null)}>{t.cancel}</button>
                  </div>
                </div>
              </div>
            )}
          </div>
          <div className="pg-title">
            {t.console}
            <button type="button" onClick={() => setLines([])}>{t.clear}</button>
          </div>
          <div className="pg-console" role="log">
            {lines.length === 0 && <p className="pg-empty">{t.emptyConsole}</p>}
            {lines.map((line, i) => <pre key={i} data-level={line.level}>{line.text}</pre>)}
          </div>
        </div>
      </div>
      {!compact && <p className="pg-hint">{t.hint}</p>}
    </div>
  );
}

function Consent({ lang, scopes, onAnswer }: { lang: Lang; scopes: string[]; onAnswer: (scopes: string[] | null) => void }) {
  const t = strings[lang];
  const locked = (scope: string) => scope === "openid" || scope === "profile";
  const [chosen, setChosen] = useState(scopes);
  return (
    <div className="pg-dialog" role="dialog" aria-label={t.consentTitle}>
      <div className="pg-card">
        <strong>{t.consentTitle}</strong>
        {scopes.map((scope) => (
          <label key={scope} className="pg-check">
            <input type="checkbox" disabled={locked(scope)} checked={chosen.includes(scope)}
              onChange={(e) => setChosen(e.target.checked ? [...chosen, scope] : chosen.filter((s) => s !== scope))} />
            <code>{scope}</code>
            {locked(scope) && <small>{t.required}</small>}
          </label>
        ))}
        <small>{t.consentNote}</small>
        <div className="pg-actions">
          <button type="button" className="pg-run" onClick={() => onAnswer(scopes.filter((s) => chosen.includes(s)))}>{t.allow}</button>
          <button type="button" onClick={() => onAnswer(null)}>{t.cancel}</button>
        </div>
      </div>
    </div>
  );
}
