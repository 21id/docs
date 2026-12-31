import { useEffect, useRef } from "react";
import type { EditorView } from "codemirror";

export type Language = "html" | "css" | "js" | "ts" | "text";

/** CodeMirror, loaded only when an example is on the page. `value` is read when `version` changes. */
export function Editor({ language, value, version, label, onChange, onRun }: {
  language: Language; value: string; version: number; label: string;
  onChange: (value: string) => void; onRun: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const handlers = useRef({ onChange, onRun, value });
  handlers.current = { onChange, onRun, value };

  useEffect(() => {
    let view: EditorView | undefined;
    let stale = false;
    void (async () => {
      const [{ EditorView, basicSetup }, { keymap }, { Prec }, pack, { oneDark }] = await Promise.all([
        import("codemirror"),
        import("@codemirror/view"),
        import("@codemirror/state"),
        language === "html" ? import("@codemirror/lang-html").then((m) => m.html())
          : language === "css" ? import("@codemirror/lang-css").then((m) => m.css())
          : language === "text" ? []
          : import("@codemirror/lang-javascript").then((m) => m.javascript({ typescript: language === "ts", jsx: language === "ts" })),
        import("@codemirror/theme-one-dark"),
      ]);
      if (stale || !host.current) return;
      view = new EditorView({
        parent: host.current,
        doc: handlers.current.value,
        extensions: [
          Prec.highest(keymap.of([{ key: "Mod-Enter", run: () => (handlers.current.onRun(), true) }])),
          basicSetup, pack, oneDark, EditorView.lineWrapping,
          EditorView.contentAttributes.of({ "aria-label": label }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) handlers.current.onChange(update.state.doc.toString());
          }),
        ],
      });
    })();
    return () => {
      stale = true;
      view?.destroy();
    };
  }, [language, version, label]);

  return <div ref={host} className="pg-editor" />;
}
