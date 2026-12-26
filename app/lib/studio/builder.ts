import type { BuildResult } from "./build";
import type { BuildRequest } from "./build.worker";

let worker: Worker | undefined;
let queue: Promise<unknown> = Promise.resolve();

/** One build at a time in the worker, which keeps esbuild loaded. */
export function build(request: BuildRequest): Promise<BuildResult> {
  const next = queue.then(
    () =>
      new Promise<BuildResult>((resolve, reject) => {
        worker ??= new Worker(new URL("./build.worker.ts", import.meta.url), { type: "module" });
        worker.onmessage = ({ data }) => (data.error ? reject(new Error(data.error)) : resolve(data.result));
        worker.onerror = () => {
          worker?.terminate();
          worker = undefined;
          reject(new Error("The builder could not start"));
        };
        worker.postMessage(request);
      }),
  );
  queue = next.catch(() => {});
  return next;
}
