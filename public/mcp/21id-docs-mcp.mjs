#!/usr/bin/env node
// 21ID documentation for coding agents: a local MCP server over stdio. No dependencies, no key.
// It only reads <docs>/docs-index.json. Set DOCS_URL to use another copy of the docs.
import { createInterface } from "node:readline";

const DOCS = process.env.DOCS_URL ?? "https://docs.21id.uz";
let index;
const pages = async () => {
  index ??= fetch(`${DOCS}/docs-index.json`).then((response) => {
    if (!response.ok) throw new Error(`docs answered ${response.status}`);
    return response.json();
  });
  return index.catch((error) => {
    index = undefined;
    throw error;
  });
};

const text = (name, description) => ({ name, description, inputSchema: { type: "object", properties: { [name === "read_page" ? "path" : "query"]: { type: "string" } }, required: [name === "read_page" ? "path" : "query"] } });
const tools = [
  text("search_docs", "Search the 21ID developer docs. Returns matching page paths and titles."),
  text("read_page", "Read one page of the 21ID docs as Markdown, by its path, e.g. /en/sign-in/oauth."),
];

async function call(name, args) {
  const all = await pages();
  if (name === "read_page") {
    const page = all.find((p) => p.path === args.path);
    if (!page) throw new Error("No such page; use search_docs.");
    return page.text;
  }
  if (name !== "search_docs") throw new Error("Unknown tool");
  const words = String(args.query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const score = (p) => words.reduce((sum, w) => sum + (p.title.toLowerCase().includes(w) ? 10 : 0) + Math.min(p.text.toLowerCase().split(w).length - 1, 5), 0);
  return all.map((p) => [score(p), p]).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]).slice(0, 8)
    .map(([, p]) => `${p.path}  ${p.title}`).join("\n") || "Nothing found.";
}

async function handle({ id, method, params }) {
  if (id === undefined) return;
  let result;
  if (method === "initialize")
    result = { protocolVersion: params?.protocolVersion ?? "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "21id-docs", version: "1.0.0" } };
  else if (method === "ping") result = {};
  else if (method === "tools/list") result = { tools };
  else if (method === "tools/call") {
    try {
      result = { content: [{ type: "text", text: await call(params.name, params.arguments ?? {}) }] };
    } catch (error) {
      result = { content: [{ type: "text", text: error.message }], isError: true };
    }
  } else return { jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } };
  return { jsonrpc: "2.0", id, result };
}

createInterface({ input: process.stdin }).on("line", async (line) => {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    return;
  }
  const answer = await handle(message);
  if (answer) process.stdout.write(`${JSON.stringify(answer)}\n`);
});
