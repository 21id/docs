// Code travels in the URL hash (never sent to a server), deflated and base64url encoded.
export interface Code {
  html: string;
  css: string;
  js: string;
}

const LIMIT = 200_000;

async function pipe(bytes: Uint8Array<ArrayBuffer>, transform: GenericTransformStream): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob([bytes]).stream().pipeThrough(transform).getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (let next = await reader.read(); !next.done; next = await reader.read()) {
    size += next.value.length;
    // A short link must not expand into megabytes.
    if (size > LIMIT) throw new Error("too_large");
    chunks.push(next.value);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}

export async function encodeCode({ html, css, js }: Code): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify([html, css, js]));
  const packed = await pipe(bytes, new CompressionStream("deflate-raw"));
  return btoa(String.fromCharCode(...packed)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export async function decodeCode(text: string): Promise<Code | null> {
  try {
    if (text.length > LIMIT) return null;
    const bytes = Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
    const value: unknown = JSON.parse(new TextDecoder().decode(await pipe(bytes, new DecompressionStream("deflate-raw"))));
    if (!Array.isArray(value) || value.length !== 3 || !value.every((part) => typeof part === "string")) return null;
    const [html, css, js] = value as string[];
    return { html: html!, css: css!, js: js! };
  } catch {
    return null;
  }
}
