import { Link, useSearchParams } from "react-router";
import type { Lang } from "@/lib/i18n";
import type { App, Bases } from "@/lib/studio/api";
import type { Strings } from "@/lib/studio/strings";
import { AppForm } from "./app-form";
import { Code } from "./code";
import { Keys } from "./keys";
import { MiniForm } from "./mini-form";
import { Versions } from "./versions";
import { useProject } from "./use-project";

const TABS = ["details", "mini", "code", "versions", "keys"] as const;

export function AppPage({ lang, t, bases, portal, app, changed }: {
  lang: Lang; t: Strings; bases: Bases; portal: string; app: App; changed: () => Promise<unknown>;
}) {
  const [params] = useSearchParams();
  const tab = TABS.find((name) => name === params.get("tab")) ?? "details";
  const hosted = app.mini?.source === "hosted";
  // Lives here so that unsaved code survives switching tabs.
  const project = useProject(bases, app, hosted);
  return (
    <>
      <Link to="." className="back">← {t.back}</Link>
      <h2>{app.name}</h2>
      <nav className="tabs">
        {TABS.map((name) => (
          <Link key={name} to={`?app=${app.id}&tab=${name}`} replace aria-current={tab === name ? "page" : undefined}>
            {t[name]}{name === "code" && project.dirty ? " •" : ""}
          </Link>
        ))}
      </nav>
      {tab === "details" && <AppForm lang={lang} t={t} bases={bases} portal={portal} app={app} onSaved={changed} />}
      {tab === "mini" && <MiniForm lang={lang} t={t} bases={bases} app={app} changed={changed} />}
      {tab === "keys" && <Keys lang={lang} t={t} bases={bases} app={app} />}
      {(tab === "code" || tab === "versions") && !hosted && <p className="panel muted">{t.notHosted}</p>}
      {tab === "code" && hosted && <Code lang={lang} t={t} app={app} project={project} />}
      {tab === "versions" && hosted && <Versions lang={lang} t={t} bases={bases} app={app} project={project} />}
    </>
  );
}
