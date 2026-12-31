import defaultComponents from "fumadocs-ui/mdx";
import { createContext, use, type ReactNode } from "react";
import type { Lang } from "@/lib/i18n";
import type { PresetName } from "@/lib/playground/presets";
import { Playground } from "./playground";

export const LangContext = createContext<Lang>("en");

/** A live example inside a guide. */
function Example({ preset }: { preset: PresetName }) {
  return <Playground lang={use(LangContext)} preset={preset} compact />;
}

/** A sequence diagram written as a Markdown list, so it reads the same as raw Markdown. */
const Flow = ({ children }: { children: ReactNode }) => <div className="flow">{children}</div>;
/** Connected boxes; each item of the list is one box. */
const Diagram = ({ children }: { children: ReactNode }) => <div className="diagram">{children}</div>;

export const mdxComponents = { ...defaultComponents, Example, Flow, Diagram };
