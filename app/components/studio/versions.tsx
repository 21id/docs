import type { Lang } from "@/lib/i18n";
import { json, send, type App, type Bases, type LogEntry } from "@/lib/studio/api";
import type { Strings } from "@/lib/studio/strings";
import { Problem, useAction, useLoad } from "./shared";
import type { Project } from "./use-project";

export function Versions({ lang, t, bases, app, project }: { lang: Lang; t: Strings; bases: Bases; app: App; project: Project }) {
  const { url, versions } = project;
  const logs = useLoad(async () => (await json<{ items: LogEntry[] }>(`${bases.deploy}/${app.id}/logs`)).items, app.id);
  const { busy, error, run } = useAction();

  const download = (version: number) =>
    void run(async () => {
      const blob = await (await send(`${url}/deployments/${version}/archive`)).blob();
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `${app.mini?.slug ?? "app"}-version-${version}.tar.gz`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 0);
    });
  const rollback = (version: number) => {
    if (!confirm(t.confirmRollback)) return;
    void run(async () => {
      await json(`${url}/rollback`, { method: "POST", body: { version } });
      await versions.reload();
    });
  };

  return (
    <>
      <div className="panel">
        {versions.data && !versions.data.length && <p className="muted">{t.noVersions}</p>}
        <ul className="rows">
          {versions.data?.map((v) => (
            <li key={v.version}>
              <strong>#{v.version}</strong>
              <span className="muted">{new Date(v.created_at).toLocaleString(lang)} · {(v.size / 1024).toFixed(0)} KB</span>
              {v.active && <span className="tags"><span data-status="approved">{t.active}</span></span>}
              <span className="row">
                {v.source && (
                  <button type="button" disabled={project.busy} onClick={() => (!project.dirty || confirm(t.discard)) && void project.load(v.version)}>
                    {t.edit}
                  </button>
                )}
                <button type="button" disabled={busy} onClick={() => download(v.version)}>{t.download}</button>
                {!v.active && <button type="button" disabled={busy} onClick={() => rollback(v.version)}>{t.rollback}</button>}
              </span>
            </li>
          ))}
        </ul>
        <Problem error={error ?? versions.error ?? project.error} t={t} lang={lang} />
      </div>
      <div className="bar">
        <h3>{t.logs}</h3>
        <button type="button" disabled={logs.busy} onClick={() => void logs.reload()}>{t.refresh}</button>
      </div>
      <Problem error={logs.error} t={t} lang={lang} />
      <div className="pg-console logs" role="log">
        {logs.data && !logs.data.length && <p className="pg-empty">{t.noLogs}</p>}
        {logs.data?.map((entry) => (
          <pre key={entry.seq} data-level={entry.level}>{entry.at.slice(0, 19).replace("T", " ")} {entry.level} {entry.message}</pre>
        ))}
      </div>
    </>
  );
}
