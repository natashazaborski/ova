import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "vitest";
import { sniff } from "@/lib/voice/audio";
import { transcribeWithGroq, voiceSettings } from "@/lib/voice/transcribe";
import { fileSettings } from "./settings";

/**
 * Opt-in: `npm run test:voice`. Sends one short, made-up sentence to Groq and
 * costs a few hundredths of a cent. It never opens a microphone. On Windows
 * the computer speaks the clip into a file. Elsewhere, set OVA_VOICE_SAMPLE
 * to a short WAV of the same sentence.
 */
const SENTENCE = "What about the vaginal ring?";
const settings = voiceSettings({ ...fileSettings(), OVA_VOICE_MODE: "groq" });

function sample(): Buffer | null {
  const given = process.env.OVA_VOICE_SAMPLE;
  if (given && existsSync(given)) return readFileSync(given);
  if (process.platform !== "win32") return null;
  const folder = mkdtempSync(path.join(tmpdir(), "ova-voice-"));
  const file = path.join(folder, "sample.wav");
  try {
    execFileSync("powershell.exe", ["-NoProfile", "-Command", "Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SetOutputToWaveFile($env:OVA_CLIP); $s.Speak($env:OVA_LINE); $s.Dispose()"], { env: { ...process.env, OVA_CLIP: file, OVA_LINE: SENTENCE } });
    return readFileSync(file);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

test("the clip is a real recording", () => {
  const clip = sample();
  if (clip) expect(sniff(new Uint8Array(clip))).toBe("audio/wav");
}, 30_000);

test.skipIf(settings.mode !== "groq")("Groq hears a made-up question", async () => {
  const clip = sample();
  if (!clip || settings.mode !== "groq") return console.log("No clip on this system. Set OVA_VOICE_SAMPLE.");
  const start = performance.now();
  const heard = await transcribeWithGroq({ bytes: new Uint8Array(clip), type: "audio/wav", name: "question.wav" }, settings);
  console.log(`${Math.round(performance.now() - start)} ms, heard “${heard.text}”${heard.unsure ? " (unsure)" : ""}`);
  expect(heard.text.toLowerCase()).toContain("ring");
}, 30_000);
