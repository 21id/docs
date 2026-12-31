import { useCallback, useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/i18n";
import { needsSignIn } from "@/lib/studio/api";
import type { Strings } from "@/lib/studio/strings";
import { SignInButton } from "../sign-in-button";
import { useSession } from "../use-session";

/** Runs one action at a time and keeps what went wrong. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const run = useCallback(async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (failure) {
      setError(failure);
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, run };
}

/** Loads on mount and on `reload`, and once more after signing in again. */
export function useLoad<T>(load: () => Promise<T>, key: string) {
  const [data, setData] = useState<T>();
  const { busy, error, run } = useAction();
  const session = useSession();
  const loader = useRef(load);
  loader.current = load;
  const reload = useCallback(() => run(async () => setData(await loader.current())), [run]);
  useEffect(() => void reload(), [reload, key, session?.accessToken]);
  return { data, setData, busy, error, reload };
}

export function Problem({ error, t, lang, retry }: { error: unknown; t: Strings; lang: Lang; retry?: () => void }) {
  if (!error) return null;
  if (needsSignIn(error))
    return (
      <div className="notice" role="alert">
        <p>{t.again}</p>
        <SignInButton lang={lang} fresh />
      </div>
    );
  return (
    <div className="notice bad" role="alert">
      <p>{(error as Error).message}</p>
      {retry && <button type="button" onClick={retry}>{t.retry}</button>}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export interface Choice {
  id: string;
  title: string;
  locked?: boolean;
}

/** Checkboxes with a reason for each permission that needs one. */
export function Scopes({ t, choices, scopes, reasons, free, onChange }: {
  t: Strings; choices: Choice[]; scopes: string[]; reasons: Record<string, string>; free: string[];
  onChange: (scopes: string[], reasons: Record<string, string>) => void;
}) {
  const all = [...choices, ...scopes.filter((id) => !choices.some((c) => c.id === id)).map((id) => ({ id, title: id, locked: false }))];
  return (
    <fieldset className="scopes">
      <legend>{t.permissions}</legend>
      {all.map(({ id, title, locked }) => {
        const on = locked || scopes.includes(id);
        return (
          <div key={id}>
            <label className="check">
              <input type="checkbox" checked={on} disabled={locked}
                onChange={(e) => onChange(e.target.checked ? [...scopes, id] : scopes.filter((s) => s !== id), reasons)} />
              <span>{title} <code>{id}</code></span>
            </label>
            {on && !free.includes(id) && (
              <input aria-label={`${t.reason}: ${id}`} placeholder={t.reason} required maxLength={300} value={reasons[id] ?? ""}
                onChange={(e) => onChange(scopes, { ...reasons, [id]: e.target.value })} />
            )}
          </div>
        );
      })}
    </fieldset>
  );
}

/** The reasons the API expects: exactly those of the chosen permissions that need one. */
export const reasonsFor = (scopes: string[], reasons: Record<string, string>, free: string[]) =>
  Object.fromEntries(scopes.filter((s) => !free.includes(s)).map((s) => [s, reasons[s] ?? ""]));
