import starterRules from "../../content/agents/starter-rules.md?raw";
import { pageMarkdown, pages } from "@/lib/markdown";

export async function loader() {
  const sections = await Promise.all(pages("en").map(pageMarkdown));
  return new Response([...sections, starterRules].join("\n---\n\n"));
}
