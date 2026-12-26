import { useCallback, useEffect, useRef, useState } from "react";
import { json, send, type App, type Bases, type Version } from "@/lib/studio/api";
import { TEMPLATE } from "@/lib/studio/template";
import { untarGz } from "@/lib/studio/tar";
import { useAction, useLoad } from "./shared";

const encoder = new TextEncoder();

export type Project = ReturnType<typeof useProject>;

/** The versions of a hosted app and the source files being edited, kept in memory. */
export function useProject(bases: Bases, app: App, hosted: boolean) {
  const url = `${bases.deploy}/${app.id}`;
  const versions = useLoad(async () => (hosted ? (await json<{ items: Version[] }>(`${url}/deployments`)).items : []), `${url} ${hosted}`);
  const [files, setFiles] = useState<Map<string, Uint8Array>>();
  /** The version the files came from; 0 is the template. */
  const [from, setFrom] = useState<number>();
  const [dirty, setDirty] = useState(false);
  const { busy, error, run } = useAction();
  const opened = useRef(false);

  const load = useCallback(
    (version: number) =>
      run(async () => {
        const archive = new Uint8Array(await (await send(`${url}/deployments/${version}/archive`)).arrayBuffer());
        const source = [...(await untarGz(archive))].filter(([path]) => path.startsWith("source/"));
        setFiles(new Map(source.map(([path, data]) => [path.slice("source/".length), data])));
        setFrom(version);
        setDirty(false);
      }),
    [url, run],
  );

  const startTemplate = () => {
    const slug = app.mini?.slug ?? "my-app";
    setFiles(new Map(Object.entries(TEMPLATE).map(([path, text]) => [path, encoder.encode(text(slug))])));
    setFrom(0);
    setDirty(true);
  };

  // The live version opens by itself.
  const live = versions.data?.find((v) => v.active);
  useEffect(() => {
    if (opened.current || !live?.source) return;
    opened.current = true;
    void load(live.version);
  }, [live, load]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const change = (path: string, data: Uint8Array | null) => {
    setFiles((current) => {
      const next = new Map(current);
      if (data) next.set(path, data);
      else next.delete(path);
      return next;
    });
    setDirty(true);
  };

  /** After a deploy the built source (with its lock file) is the saved state. */
  const deployed = async (source: Map<string, Uint8Array>, version: number) => {
    setFiles(source);
    setFrom(version);
    setDirty(false);
    await versions.reload();
  };

  return { url, versions, files, from, dirty, busy, error, load, live, startTemplate, change, deployed };
}
