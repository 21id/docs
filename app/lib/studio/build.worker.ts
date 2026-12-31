// esbuild lives in its own worker: only this script's CSP allows WebAssembly and esm.sh,
// the documentation pages allow neither.
import * as esbuild from "esbuild-wasm";
import { buildProject, type BuildInput } from "./build";
import client from "./sdk/client.ts?raw";
import server from "./sdk/server.ts?raw";

export type BuildRequest = Pick<BuildInput, "files" | "appId" | "preview">;

let ready: Promise<void> | undefined;

self.onmessage = async ({ data, origin }: MessageEvent<BuildRequest>) => {
  // A dedicated worker hears only the page that made it, whose messages carry no other origin.
  if (origin && origin !== self.location.origin) return;
  try {
    await (ready ??= esbuild.initialize({ wasmURL: "/vendor/esbuild.wasm", worker: false }).catch((error) => {
      ready = undefined;
      throw error;
    }));
    const result = await buildProject({ ...data, esbuild, sdk: { client, server }, fetch: (url) => fetch(url, { credentials: "omit" }) });
    self.postMessage({ result });
  } catch (error) {
    self.postMessage({ error: (error as Error).message });
  }
};
