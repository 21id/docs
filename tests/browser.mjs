// A minimal DevTools client for the tests: the installed Chrome, no packages.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const chromePath = [
  process.env.CHROME,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((path) => path && existsSync(path));

export async function openPage() {
  const profile = mkdtempSync(join(tmpdir(), "docs-nav-"));
  const chrome = spawn(chromePath, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--window-size=1280,900", "--no-first-run", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const port = await new Promise((resolve, reject) => {
    let log = "";
    chrome.on("exit", () => reject(new Error(`chrome exited: ${log}`)));
    chrome.stderr.on("data", (data) => {
      const match = (log += data).match(/DevTools listening on ws:\/\/[^:]+:(\d+)\//);
      if (match) resolve(match[1]);
    });
  });
  const [target] = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).filter((t) => t.type === "page");
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  const waiting = new Map();
  let next = 0;
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    const answer = waiting.get(message.id);
    // Events carry no id of a call of ours.
    if (typeof answer === "function") answer(message);
    waiting.delete(message.id);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++next;
    waiting.set(id, ({ result, error }) => (error ? reject(new Error(error.message)) : resolve(result)));
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  /** Polls an expression in the page until it is truthy. */
  const until = async (expression, what) => {
    const end = Date.now() + 8000;
    for (;;) {
      const value = await evaluate(expression).catch(() => false);
      if (value) return value;
      if (Date.now() > end) throw new Error(`timed out: ${what}`);
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  };
  // Uncaught errors (a failed hydration is one) stay readable after the page loads.
  await send("Page.enable");
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__errors = []; addEventListener("error", (e) => window.__errors.push(e.message));` });
  return {
    evaluate,
    until,
    send,
    async goto(url) {
      // The mark tells the old document from the new one when the address is the same.
      await evaluate("window.__stale = true");
      await send("Page.navigate", { url });
      await until(`!window.__stale && location.href === ${JSON.stringify(url)} && document.readyState === "complete"`, `load ${url}`);
    },
    async close() {
      socket.close();
      const gone = new Promise((resolve) => chrome.on("exit", resolve));
      chrome.kill();
      await gone;
      rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    },
  };
}
