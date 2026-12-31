import { useState } from "react";
import type { Lang } from "@/lib/i18n";
import { json, type App, type Bases, type MiniContent, type MiniSettings } from "@/lib/studio/api";
import type { Strings } from "@/lib/studio/strings";
import { Field, Problem, reasonsFor, Scopes, useAction, useLoad } from "./shared";

const FREE = ["openid", "profile"];

export function MiniForm({ lang, t, bases, app, changed }: { lang: Lang; t: Strings; bases: Bases; app: App; changed: () => Promise<unknown> }) {
  const url = `${bases.apps}/${app.id}/mini`;
  const settings = useLoad(() => json<MiniSettings>(`${url}?lang=${lang}`), `${url} ${lang}`);
  if (!settings.data) return <><Problem error={settings.error} t={t} lang={lang} retry={settings.reload} />{settings.busy && <p className="muted">{t.loading}</p>}</>;
  return <Settings key={JSON.stringify(settings.data.mini)} lang={lang} t={t} url={url} data={settings.data}
    onSaved={async (next) => {
      settings.setData(next);
      await changed();
    }} />;
}

function Settings({ lang, t, url, data, onSaved }: { lang: Lang; t: Strings; url: string; data: MiniSettings; onSaved: (next: MiniSettings) => Promise<unknown> }) {
  const current = data.mini?.change ?? data.mini;
  const [form, setForm] = useState<MiniContent>({
    source: current?.source ?? "hosted", url: current?.url ?? "", slug: current?.slug ?? "",
    scopes: current?.scopes ?? ["openid"], scope_reasons: current?.scope_reasons ?? {},
  });
  const { busy, error, run } = useAction();
  const set = (patch: Partial<MiniContent>) => setForm((value) => ({ ...value, ...patch }));
  const save = (event: React.FormEvent) => {
    event.preventDefault();
    const body = { ...form, url: form.source === "external" ? form.url : "", scope_reasons: reasonsFor(form.scopes, form.scope_reasons ?? {}, FREE) };
    void run(async () => onSaved(await json<MiniSettings>(`${url}?lang=${lang}`, { method: "PUT", body })));
  };
  const status = data.mini?.status;
  return (
    <form className="panel" onSubmit={save}>
      {status && <p>{t.status}: <span className="tags"><span data-status={status}>{status}</span></span></p>}
      {data.mini?.review_reason && <p className="notice bad">{t.reviewNote}: {data.mini.review_reason}</p>}
      {data.mini?.change && <p className="muted">{t.changePending}</p>}
      {data.hosts_on && <p className="muted">{t.opensAt} <a href={data.hosts_on} target="_blank" rel="noreferrer">{data.hosts_on}</a></p>}
      <div className="columns">
        <Field label={t.source}>
          <select value={form.source} onChange={(e) => set({ source: e.target.value as MiniContent["source"] })}>
            <option value="hosted">{t.hosted}</option>
            <option value="external">{t.external}</option>
          </select>
        </Field>
        <Field label={t.slug}>
          <input required pattern="[a-z0-9]([a-z0-9\-]{1,38}[a-z0-9])" maxLength={40} value={form.slug} onChange={(e) => set({ slug: e.target.value })} />
          {form.source === "hosted" && <small>{form.slug || "slug"}.{data.hosting_domain}</small>}
        </Field>
        {form.source === "external" && (
          <Field label={t.address}><input required type="url" maxLength={1024} value={form.url} onChange={(e) => set({ url: e.target.value })} /></Field>
        )}
      </div>
      <Scopes t={t} choices={data.available_scopes} scopes={form.scopes} reasons={form.scope_reasons ?? {}} free={FREE}
        onChange={(scopes, scope_reasons) => set({ scopes, scope_reasons })} />
      <div className="row">
        <button type="submit" className="primary" disabled={busy}>{t.save}</button>
        <button type="button" disabled={busy || !(status === "draft" || status === "rejected")}
          onClick={() => void run(async () => onSaved(await json<MiniSettings>(`${url}/submit?lang=${lang}`, { method: "POST" })))}>{t.submit}</button>
      </div>
      <Problem error={error} t={t} lang={lang} />
    </form>
  );
}
