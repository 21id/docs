import { FilePlus, Trash2, Upload } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import type { Lang } from "@/lib/i18n";
import { json, type App } from "@/lib/studio/api";
import type { Preview as Built } from "@/lib/studio/build";
import { build } from "@/lib/studio/builder";
import type { Strings } from "@/lib/studio/strings";
import { tarGz } from "@/lib/studio/tar";
import { Editor, type Language } from "../editor";
import { Preview } from "./preview";
import { Problem, useAction } from "./shared";
import type { Project } from "./use-project";

const LANGUAGES: Record<string, Language> = { html: "html", css: "css", js: "js", mjs: "js", jsx: "ts", ts: "ts", tsx: "ts", json: "js" };
const TEXT = /\.(html|css|m?js|jsx|tsx?|json|md|txt|svg|xml|csv|webmanifest|gitignore)$/i;
const IMAGES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", ico: "image/x-icon" };
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const extension = (path: string) => path.slice(path.lastIndexOf(".") + 1).toLowerCase();
const folderOf = (path: string) => path.slice(0, path.lastIndexOf("/") + 1);

export function Code({ lang, t, app, project }: { lang: Lang; t: Strings; app: App; project: Project }) {
  const { files, from, versions, live, change } = project;
  const [open, setOpen] = useState("public/index.html");
  /** Bumped when the open file's content changes outside the editor. */
  const [version, setVersion] = useState(0);
  const [preview, setPreview] = useState<{ id: string; code: Built } | null>(null);
  const [status, setStatus] = useState("");
  const { busy, error, run } = useAction();

  const paths = useMemo(() => [...(files?.keys() ?? [])].sort(), [files]);
  const selected = files?.has(open) ? open : paths.find((p) => p.endsWith("index.html")) ?? paths[0] ?? "";

  if (!files)
    return (
      <div className="panel">
        <Problem error={project.error ?? versions.error} t={t} lang={lang} retry={live ? () => void project.load(live.version) : versions.reload} />
        {project.busy || versions.busy ? <p className="muted">{t.loading}</p> : live && !live.source ? <p className="muted">{t.noSource}</p> : null}
        {versions.data && !versions.data.length && (
          <>
            <p className="muted">{t.noVersions}</p>
            <button type="button" className="primary" onClick={project.startTemplate}>{t.startTemplate}</button>
          </>
        )}
      </div>
    );

  const compile = async (forPreview: boolean) => build({ files, appId: app.id, preview: forPreview });
  const start = () =>
    void run(async () => {
      setStatus(t.building);
      try {
        setPreview({ id: crypto.randomUUID(), code: (await compile(true)).preview! });
      } finally {
        setStatus("");
      }
    });
  const deploy = () => {
    if (!confirm(t.confirmDeploy)) return;
    void run(async () => {
      setStatus(t.building);
      try {
        const result = await compile(false);
        const archive = await tarGz(result.files);
        setStatus(t.deploying);
        const done = await json<{ version: number }>(`${project.url}/deployments`, {
          method: "POST",
          headers: { "content-type": "application/gzip" },
          body: archive,
        });
        await project.deployed(result.source, done.version);
        setVersion((v) => v + 1);
        setStatus(`${t.deployed} ${done.version}`);
      } catch (failure) {
        setStatus("");
        throw failure;
      }
    });
  };

  const write = (path: string, data: Uint8Array) => {
    change(path, data);
    setOpen(path);
    setVersion((v) => v + 1);
  };
  const add = () => {
    const path = prompt(t.filePath, `${folderOf(selected) || "public/"}`)?.trim().replace(/^\/+/, "");
    if (path && !path.endsWith("/") && !path.split("/").includes("..")) write(path, files.get(path) ?? new Uint8Array());
  };
  const upload = async (list: FileList, replace?: string) => {
    const folder = folderOf(selected) || "public/";
    for (const file of list) write(replace ?? folder + file.name, new Uint8Array(await file.arrayBuffer()));
  };

  const data = files.get(selected);
  return (
    <>
      <div className="bar">
        <p className="muted">{from ? `${t.editing} ${from}` : ""}{project.dirty ? ` · ${t.unsaved}` : ""}</p>
        <div className="row">
          <button type="button" disabled={busy} onClick={start}>{t.preview}</button>
          <button type="button" className="primary" disabled={busy} onClick={deploy}>{t.deploy}</button>
        </div>
      </div>
      <p role="status" className="muted">{status}</p>
      <Problem error={error} t={t} lang={lang} />
      <div className="ide">
        <div className="tree">
          <div className="row">
            <strong>{t.files}</strong>
            <button type="button" onClick={add} title={t.newFile} aria-label={t.newFile}><FilePlus /></button>
            <label className="button" title={t.upload}>
              <Upload />
              <input type="file" multiple aria-label={t.upload} onChange={(e) => e.target.files && void upload(e.target.files)} />
            </label>
          </div>
          <ul>
            {paths.map((path, i) => {
              const folder = folderOf(path);
              return (
                <li key={path}>
                  {folder && folder !== folderOf(paths[i - 1] ?? "") && <span className="folder">{folder}</span>}
                  <button type="button" aria-current={path === selected} data-nested={folder ? "" : undefined} title={path} onClick={() => setOpen(path)}>
                    {path.slice(folder.length)}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="file">
          {data === undefined ? <p className="muted">{t.pick}</p> : (
            <>
              <div className="file-bar">
                <code>{selected}</code>
                <label className="button">
                  {t.replace}
                  <input type="file" aria-label={t.replace} onChange={(e) => e.target.files && void upload(e.target.files, selected)} />
                </label>
                <button type="button" title={t.remove} aria-label={t.remove} onClick={() => confirm(t.confirmRemove) && change(selected, null)}><Trash2 /></button>
              </div>
              {IMAGES[extension(selected)] && <Image data={data} type={IMAGES[extension(selected)]!} />}
              {TEXT.test(selected) ? (
                <Editor key={selected} language={LANGUAGES[extension(selected)] ?? "text"} label={selected} version={version} value={decoder.decode(data)}
                  onRun={start} onChange={(text) => change(selected, encoder.encode(text))} />
              ) : !IMAGES[extension(selected)] && <p className="muted">{t.binary} {data.length} B</p>}
            </>
          )}
        </div>
      </div>
      {preview && <Preview lang={lang} t={t} run={preview} />}
    </>
  );
}

function Image({ data, type }: { data: Uint8Array; type: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    // An <img> never runs script, so even an SVG is only drawn.
    const next = URL.createObjectURL(new Blob([data as Uint8Array<ArrayBuffer>], { type }));
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [data, type]);
  return url ? <img className="asset" src={url} alt="" /> : null;
}
