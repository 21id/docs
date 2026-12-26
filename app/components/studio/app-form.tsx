import { useState } from "react";
import type { Lang } from "@/lib/i18n";
import { json, type App, type Bases, type MiniSettings } from "@/lib/studio/api";
import type { Strings } from "@/lib/studio/strings";
import { Icon } from "./studio";
import { Field, Problem, reasonsFor, Scopes, useAction, useLoad, type Choice } from "./shared";

const FREE = ["openid", "profile", "offline_access"];
const BASIC: Choice[] = [
  { id: "openid", title: "OpenID", locked: true },
  { id: "profile", title: "Profile", locked: true },
];
const TEXTS = [["url", "url"], ["domain", "domain"], ["redirect_uri", "redirect"], ["privacy_url", "privacy"], ["tos_url", "tos"]] as const;

export function AppForm({ lang, t, bases, portal, app, onSaved }: {
  lang: Lang; t: Strings; bases: Bases; portal: string; app?: App; onSaved: (created?: App) => Promise<unknown>;
}) {
  const [form, setForm] = useState({
    name: app?.name ?? "", description: app?.description ?? "", url: app?.url ?? "", domain: app?.domain ?? "",
    redirect_uri: app?.redirect_uri ?? "", privacy_url: app?.privacy_url ?? "", tos_url: app?.tos_url ?? "",
    client_type: app?.client_type ?? "public", scopes: app?.scopes ?? ["openid", "profile"], scope_reasons: app?.scope_reasons ?? {},
  });
  const [saved, setSaved] = useState(false);
  const [iconVersion, setIconVersion] = useState(0);
  const { busy, error, run } = useAction();
  // The permission list comes with an app's mini-app settings; a new app starts with the basics.
  const catalog = useLoad(
    async () => (app ? (await json<MiniSettings>(`${bases.apps}/${app.id}/mini?lang=${lang}`)).available_scopes : BASIC),
    `${app?.id} ${lang}`,
  );
  const locked = !!app && app.status !== "pending";
  const set = (patch: Partial<typeof form>) => {
    setSaved(false);
    setForm((current) => ({ ...current, ...patch }));
  };

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const body = {
        ...form,
        device_flow: app?.device_flow ?? false,
        hosting: app?.hosting ?? false,
        subdomain: app?.subdomain ?? "",
        scope_reasons: reasonsFor(form.scopes, form.scope_reasons, FREE),
      };
      const created = await json<App | null>(app ? `${bases.apps}/${app.id}` : bases.apps, { method: app ? "PUT" : "POST", body });
      setSaved(true);
      await onSaved(created ?? undefined);
    });
  };

  const icon = (file: File) =>
    void run(async () => {
      const data = new FormData();
      data.set("file", file);
      await json(`${bases.apps}/${app!.id}/icon`, { method: "POST", body: data });
      setIconVersion(Date.now());
      await onSaved();
    });

  return (
    <>
      {app && (
        <div className="panel icon-row">
          <Icon portal={portal} app={app} version={iconVersion} />
          <Field label={t.icon}>
            <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => e.target.files?.[0] && icon(e.target.files[0])} />
            <small>{t.iconHint}</small>
          </Field>
        </div>
      )}
      <form className="panel" onSubmit={save}>
        {locked && <p className="muted">{t.onlyPending}</p>}
        <fieldset disabled={locked}>
          <Field label={t.name}><input required maxLength={80} value={form.name} onChange={(e) => set({ name: e.target.value })} /></Field>
          <Field label={t.description}><textarea required maxLength={2000} rows={3} value={form.description} onChange={(e) => set({ description: e.target.value })} /></Field>
          <div className="columns">
            {TEXTS.map(([key, label]) => (
              <Field key={key} label={t[label]}>
                <input required type={key === "domain" ? "text" : "url"} maxLength={key === "domain" ? 253 : 1024} value={form[key]} onChange={(e) => set({ [key]: e.target.value })} />
              </Field>
            ))}
            <Field label={t.clientType}>
              <select value={form.client_type} onChange={(e) => set({ client_type: e.target.value })}>
                <option value="public">{t.public}</option>
                <option value="confidential">{t.confidential}</option>
              </select>
            </Field>
          </div>
          <Scopes t={t} choices={catalog.data ?? BASIC} scopes={form.scopes} reasons={form.scope_reasons} free={FREE}
            onChange={(scopes, scope_reasons) => set({ scopes, scope_reasons })} />
          <div className="row">
            <button type="submit" className="primary" disabled={busy}>{app ? t.save : t.createApp}</button>
            <span role="status" className="muted">{saved ? t.saved : ""}</span>
          </div>
        </fieldset>
      </form>
      <Problem error={error ?? catalog.error} t={t} lang={lang} />
    </>
  );
}
