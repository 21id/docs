// The elements of a page, read the way a browser tokenizes them, with their places in the text so a
// build can rewrite them. It runs in a worker, which has no DOMParser.
export interface Attribute {
  value: string;
  /** Where the value stands in the page, without its quotes. */
  from: number;
  to: number;
}

export interface Element {
  name: string;
  attributes: Map<string, Attribute>;
  start: number;
  /** End of the start tag. */
  open: number;
  /** Text of a script, style, textarea or title, up to its end tag. */
  text: string;
  /** End of the element: of the end tag for those four, else of the start tag. */
  end: number;
}

const RAW = new Set(["script", "style", "textarea", "title"]);
const NAME = /<([a-zA-Z][^\s/>]*)/y;
const ATTRIBUTE = /[\s/]*([^\s/>][^\s/>=]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/dy;

export function elements(html: string): Element[] {
  const lower = html.replace(/[A-Z]+/g, (letters) => letters.toLowerCase());
  const found: Element[] = [];
  for (let at = html.indexOf("<"); at !== -1; at = html.indexOf("<", at)) {
    if (html.startsWith("<!--", at)) {
      const end = html.indexOf("-->", at + 4);
      at = end === -1 ? html.length : end + 3;
      continue;
    }
    NAME.lastIndex = at;
    const tag = NAME.exec(html);
    if (!tag) {
      at++;
      continue;
    }
    const name = tag[1]!.toLowerCase();
    const attributes = new Map<string, Attribute>();
    let next = NAME.lastIndex;
    ATTRIBUTE.lastIndex = next;
    for (let match = ATTRIBUTE.exec(html); match; match = ATTRIBUTE.exec(html)) {
      const group = match[2] !== undefined ? 2 : match[3] !== undefined ? 3 : 4;
      const [from, to] = match.indices![group] ?? [ATTRIBUTE.lastIndex, ATTRIBUTE.lastIndex];
      const key = match[1]!.toLowerCase();
      // A browser keeps the first of repeated attributes.
      if (!attributes.has(key)) attributes.set(key, { value: match[group] ?? "", from, to });
      next = ATTRIBUTE.lastIndex;
    }
    const close = html.indexOf(">", next);
    const open = close === -1 ? html.length : close + 1;
    let text = "";
    let end = open;
    if (RAW.has(name)) {
      // The end tag is the name followed by a space, a slash or ">": "</script >" ends a script too.
      let stop = lower.indexOf(`</${name}`, open);
      while (stop !== -1 && !/[\s/>]/.test(html.charAt(stop + name.length + 2))) stop = lower.indexOf(`</${name}`, stop + 1);
      const last = stop === -1 ? -1 : html.indexOf(">", stop);
      text = html.slice(open, stop === -1 ? html.length : stop);
      end = last === -1 ? html.length : last + 1;
    }
    found.push({ name, attributes, start: at, open, text, end });
    at = end;
  }
  return found;
}

/** Replaces parts of `text` between `from` and `to`; the parts must not overlap. */
export function splice(text: string, edits: [start: number, end: number, next: string][], from = 0, to = text.length): string {
  let result = "";
  let at = from;
  for (const [start, end, next] of [...edits].sort((a, b) => a[0] - b[0])) {
    if (start < from || end > to) continue;
    result += text.slice(at, start) + next;
    at = end;
  }
  return result + text.slice(at, to);
}
