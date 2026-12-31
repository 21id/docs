// gzipped ustar in the browser: the format the deploy API accepts and returns.
export interface ArchiveFile {
  path: string;
  data: Uint8Array;
}

const BLOCK = 512;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** ustar keeps long paths in two fields, split at a slash. */
function splitPath(path: string): [name: string, prefix: string] {
  if (encoder.encode(path).length <= 100) return [path, ""];
  for (let at = path.indexOf("/"); at !== -1; at = path.indexOf("/", at + 1)) {
    const prefix = path.slice(0, at);
    const name = path.slice(at + 1);
    if (encoder.encode(prefix).length <= 155 && encoder.encode(name).length <= 100) return [name, prefix];
  }
  throw new Error(`The path is too long: ${path}`);
}

function header(path: string, size: number): Uint8Array {
  const block = new Uint8Array(BLOCK);
  const write = (text: string, at: number) => block.set(encoder.encode(text), at);
  const octal = (value: number, at: number, width: number) => write(value.toString(8).padStart(width - 1, "0"), at);
  const [name, prefix] = splitPath(path);
  write(name, 0);
  octal(0o644, 100, 8);
  octal(0, 108, 8);
  octal(0, 116, 8);
  octal(size, 124, 12);
  octal(0, 136, 12);
  write("        ", 148);
  write("0", 156);
  write("ustar\x0000", 257);
  write(prefix, 345);
  octal(block.reduce((sum, byte) => sum + byte, 0), 148, 7);
  return block;
}

const pipe = async (data: Uint8Array, through: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(through)).arrayBuffer());

export function tarGz(files: ArchiveFile[]): Promise<Uint8Array<ArrayBuffer>> {
  const size = files.reduce((sum, f) => sum + BLOCK + Math.ceil(f.data.length / BLOCK) * BLOCK, 2 * BLOCK);
  const tar = new Uint8Array(size);
  let at = 0;
  for (const { path, data } of files) {
    tar.set(header(path, data.length), at);
    tar.set(data, at + BLOCK);
    at += BLOCK + Math.ceil(data.length / BLOCK) * BLOCK;
  }
  return pipe(tar, new CompressionStream("gzip"));
}

/** Regular files of an archive made by the deploy API (ustar). */
export async function untarGz(archive: Uint8Array): Promise<Map<string, Uint8Array>> {
  const tar = await pipe(archive, new DecompressionStream("gzip"));
  const text = (start: number, length: number) => {
    const field = tar.subarray(start, start + length);
    const end = field.indexOf(0);
    return decoder.decode(end < 0 ? field : field.subarray(0, end));
  };
  const files = new Map<string, Uint8Array>();
  for (let at = 0; at + BLOCK <= tar.length && tar[at] !== 0; ) {
    const size = parseInt(text(at + 124, 12).trim() || "0", 8);
    const prefix = text(at + 345, 155);
    const name = prefix ? `${prefix}/${text(at, 100)}` : text(at, 100);
    const type = tar[at + 156];
    at += BLOCK;
    if (type === 48 || type === 0) files.set(name, tar.slice(at, at + size));
    at += Math.ceil(size / BLOCK) * BLOCK;
  }
  return files;
}
