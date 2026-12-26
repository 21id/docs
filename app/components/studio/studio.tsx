import { useEffect, useMemo } from "react";
import { Link, useSearchParams } from "react-router";
import type { Lang } from "@/lib/i18n";
import { json, type App, type Bases } from "@/lib/studio/api";
import { studioStrings, type Strings } from "@/lib/studio/strings";
import { SignInButton } from "../sign-in-button";
import { useConfig, useSession } from "../use-session";
import { AppForm } from "./app-form";
import { AppPage } from "./app-page";
import { Problem, useLoad } from "./shared";

export function Studio({ lang }: { lang: Lang }) {
  const t = studioStrings[lang];
  const session = useSession();
  const config = useConfig();
  const bases = useMemo<Bases | null>(() => config && { apps: `${config.appUrl}/api/v1/apps`, deploy: `${config.deployUrl}/v1/apps` }, [config]);
  if (!session || !bases || !config)
    return (
      <div className="panel center">
        <p>{t.signInFirst}</p>
        <SignInButton lang={lang} />
      </div>
    );
  return <Signed lang={lang} t={t} bases={bases} portal={config.appUrl} />;
}

function Signed({ lang, t, bases, portal }: { lang: Lang; t: Strings; bases: Bases; portal: string }) {
  const [params, setParams] = useSearchParams();
  const selected = params.get("app");
  const { data: apps, error, reload, busy } = useLoad(() => json<App[]>(bases.apps), bases.apps);
  const app = apps?.find((a) => a.id === selected);

  // An address of an app that is not mine falls back to the list.
  useEffect(() => {
    if (apps && selected && selected !== "new" && !app) setParams({}, { replace: true });
  }, [apps, selected, app, setParams]);

  return (
    <>
      <Problem error={error} t={t} lang={lang} retry={reload} />
      {!apps ? busy && <p className="muted">{t.loading}</p> : app ? (
        <AppPage key={app.id} lang={lang} t={t} bases={bases} portal={portal} app={app} changed={reload} />
      ) : selected === "new" ? (
        <>
          <Link to="." className="back">← {t.back}</Link>
          <h2>{t.create}</h2>
          <AppForm lang={lang} t={t} bases={bases} portal={portal} onSaved={async (created) => {
            await reload();
            if (created) setParams({ app: created.id });
          }} />
        </>
      ) : (
        <>
          <div className="bar">
            <h2>{t.apps}</h2>
            <Link className="button primary" to="?app=new">{t.create}</Link>
          </div>
          {!apps.length && <p className="muted">{t.none}</p>}
          <ul className="cards apps">
            {apps.map((a) => (
              <li key={a.id}>
                <Link to={`?app=${a.id}`}>
                  <Icon portal={portal} app={a} />
                  <span>
                    <strong>{a.name}</strong>
                    <small>{a.description}</small>
                    <span className="tags">
                      <span data-status={a.status}>{a.status}</span>
                      {a.mini && <span>{a.mini.source === "hosted" ? a.mini.slug : a.mini.source}</span>}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

export function Icon({ portal, app, version = 0 }: { portal: string; app: App; version?: number }) {
  return app.icon_url ? (
    <img className="app-icon" src={`${portal}${app.icon_url}${version ? `?v=${version}` : ""}`} alt="" />
  ) : (
    <span className="app-icon initials" aria-hidden="true">{app.name.slice(0, 2)}</span>
  );
}
