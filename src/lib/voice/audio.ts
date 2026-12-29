import { containerOf, CONTAINERS, MAX_AUDIO_BYTES, type Container, type TranscribeError } from "./types";

export class VoiceProblem extends Error {
  constructor(public code: TranscribeError) {
    super(code);
  }
}

const ascii = (bytes: Uint8Array, from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
/** Reads the first bytes, because a name or a header can say anything. */
export function sniff(bytes: Uint8Array): Container | null {
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return "audio/webm";
  if (ascii(bytes, 4, 8) === "ftyp") return "audio/mp4";
  if (ascii(bytes, 0, 4) === "OggS") return "audio/ogg";
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WAVE") return "audio/wav";
  return null;
}

/** Stops reading as soon as the limit is passed, whatever the headers claim. */
async function readCapped(request: Request, limit: number): Promise<Uint8Array<ArrayBuffer>> {
  if (Number(request.headers.get("content-length") ?? 0) > limit) throw new VoiceProblem("too-long");
  const reader = request.body?.getReader();
  if (!reader) throw new VoiceProblem("bad-audio");
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel().catch(() => {});
      throw new VoiceProblem("too-long");
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.byteLength;
  }
  return all;
}

export type Clip = { bytes: Uint8Array<ArrayBuffer>; type: Container; name: string };

/** One short recording and nothing else. Extra fields are refused, not ignored. */
export async function readClip(request: Request): Promise<Clip> {
  const type = request.headers.get("content-type") ?? "";
  if (!type.startsWith("multipart/form-data")) throw new VoiceProblem("bad-audio");
  const body = await readCapped(request, MAX_AUDIO_BYTES + 2_000);
  let entries: [string, FormDataEntryValue][];
  try {
    entries = [...(await new Response(body, { headers: { "Content-Type": type } }).formData()).entries()];
  } catch {
    throw new VoiceProblem("bad-audio");
  }
  const [name, file] = entries[0] ?? [];
  if (entries.length !== 1 || name !== "audio" || !(file instanceof File)) throw new VoiceProblem("bad-audio");
  if (file.size > MAX_AUDIO_BYTES) throw new VoiceProblem("too-long");
  if (file.size < 200) throw new VoiceProblem("no-speech");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const real = sniff(bytes);
  if (!real || real !== containerOf(file.type)) throw new VoiceProblem("bad-audio");
  return { bytes, type: real, name: `question.${CONTAINERS[real]}` };
}
