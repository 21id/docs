import { useState } from "react";
import type { Lang } from "@/lib/i18n";
import { json, type App, type Bases, type Key } from "@/lib/studio/api";
import type { Strings } from "@/lib/studio/strings";
import { Problem, useAction, useLoad } from "./shared";

export function Keys({ lang, t, bases, app }: { lang: Lang; t: Strings; bases: Bases; app: App }) {
  const url = `${bases.apps}/${app.id}`;
  const keys = useLoad(async () => (await json<{ items: Key[] }>(`${url}/keys`)).items, url);
  const [shown, setShown] = useState("");
  const { busy, error, run } = useAction();
  const create = (mode: "test" | "live") =>
    void run(async () => {
      setShown((await json<{ key: string }>(`${url}/keys`, { method: "POST", body: { mode } })).key);
      await keys.reload();
    });
  const rotate = (environment: "test" | "production") => {
    if (!confirm(t.confirmSecret)) return;
    void run(async () => setShown((await json<{ client_secret: string }>(`${url}/secret`, { method: "POST", body: { environment } })).client_secret));
  };
  return (
    <div className="panel">
      <h3>{t.apiKeys}</h3>
      <div className="row">
        <button type="button" disabled={busy} onClick={() => create("test")}>{t.newTest}</button>
        <button type="button" disabled={busy} onClick={() => create("live")}>{t.newLive}</button>
      </div>
      {shown && (
        <div className="notice" role="status">
          <p>{t.shownOnce}</p>
          <code className="secret">{shown}</code>
        </div>
      )}
      {keys.data && !keys.data.length && <p className="muted">{t.noKeys}</p>}
      <ul className="rows">
        {keys.data?.map((key) => (
          <li key={key.id}>
            <code>{key.prefix}…</code>
            <span className="muted">{key.mode} · {key.created_at.slice(0, 10)}</span>
            {key.revoked_at ? <span className="muted">{t.revoked}</span> : (
              <button type="button" disabled={busy} onClick={() => confirm(t.confirmRevoke) && void run(async () => {
                await json(`${url}/keys/${key.id}`, { method: "DELETE" });
                await keys.reload();
              })}>{t.revoke}</button>
            )}
          </li>
        ))}
      </ul>
      {app.client_type === "confidential" && (
        <>
          <h3>{t.secret}</h3>
          <div className="row">
            <button type="button" disabled={busy} onClick={() => rotate("test")}>{t.rotateTest}</button>
            <button type="button" disabled={busy || app.status !== "approved"} onClick={() => rotate("production")}>{t.rotateLive}</button>
          </div>
        </>
      )}
      <Problem error={error ?? keys.error} t={t} lang={lang} />
    </div>
  );
}
