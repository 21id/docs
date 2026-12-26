import { pageMarkdown, pages } from "@/lib/markdown";

export async function loader() {
  return new Response((await Promise.all(pages("en").map(pageMarkdown))).join("\n---\n\n"));
}
