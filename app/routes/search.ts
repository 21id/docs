import { createFromSource } from "fumadocs-core/search/server";
import { source } from "@/lib/source.server";

const server = createFromSource(source);

export const loader = () => server.staticGET();
