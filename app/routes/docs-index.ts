// Page list and text for the local MCP server.
import { pageMarkdown, pages } from "@/lib/markdown";

export async function loader() {
  return Response.json(
    await Promise.all(pages("en").map(async (p) => ({ path: p.url, title: p.data.title, text: await pageMarkdown(p) }))),
  );
}
