/**
 * The voice. Kokoro 82M runs on this computer, so no script leaves it. Only
 * the finished recordings are ever served. Nothing in src/ imports this.
 */
import path from "node:path";

export const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
export const SPEED = 0.96, RATE = 24000, DTYPE = "q8", DEVICE = "cpu";
export const VOICES = ["af_heart", "af_bella"];
/** Goes up when the way takes are made changes, so old ones are made again. */
export const RECIPE = 1;

const root = process.cwd();
export const CACHE = path.join(root, "content", "drafts", "audio", ".models");
/** The same copy that kokoro-js uses, told to keep its models out of node_modules. */
export async function transformers() {
  const lib = await import("@huggingface/transformers");
  lib.env.cacheDir = CACHE;
  return lib;
}

/** Words the voice is given in place of the written ones. The caption never changes. */
const SAY = [
  [/\bIUDs\b/g, "I U Dees"], [/\bIUD\b/g, "I U D"], [/\bLH\b/g, "L H"], [/\bFSH\b/g, "F S H"], [/\bSTIs\b/g, "S T Eyes"], [/\bSTI\b/g, "S T I"],
  // Drug names the voice gets wrong when it reads the spelling.
  [/\bdrospirenone\b/gi, "droh-spy-rennown"], [/\bnorethindrone\b/gi, "nor-eth-in-drone"], [/\bulipristal\b/gi, "youlipristal"],
];
export const spoken = (text) => SAY.reduce((t, [r, to]) => t.replace(r, to), text.replace(/[’‘]/g, "'"));

export async function openVoice() {
  await transformers();
  const { KokoroTTS } = await import("kokoro-js");
  const tts = await KokoroTTS.from_pretrained(MODEL, { dtype: DTYPE, device: DEVICE });
  return { say: async (text, voice, speed = SPEED) => (await tts.generate(spoken(text), { voice, speed })).audio };
}
