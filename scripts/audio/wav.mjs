/** Plain 16-bit WAV, in and out, and the few things done to a take before it is saved. */
export function encode(samples, rate) {
  const out = Buffer.alloc(44 + samples.length * 2);
  out.write("RIFF", 0); out.writeUInt32LE(36 + samples.length * 2, 4); out.write("WAVEfmt ", 8);
  out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22); out.writeUInt32LE(rate, 24); out.writeUInt32LE(rate * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34);
  out.write("data", 36); out.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  return out;
}
/** Throws if this is not a whole, readable recording. */
export function decode(bytes) {
  if (bytes.length < 44 || bytes.toString("latin1", 0, 4) !== "RIFF" || bytes.toString("latin1", 8, 12) !== "WAVE") throw new Error("not a WAV file");
  let at = 12, rate = 0, channels = 0, bits = 0;
  while (at + 8 <= bytes.length) {
    const id = bytes.toString("latin1", at, at + 4), size = bytes.readUInt32LE(at + 4), from = at + 8;
    if (id === "fmt ") { channels = bytes.readUInt16LE(from + 2); rate = bytes.readUInt32LE(from + 4); bits = bytes.readUInt16LE(from + 14); }
    if (id === "data") {
      if (channels !== 1 || bits !== 16) throw new Error("not 16-bit mono");
      if (from + size > bytes.length) throw new Error("cut short");
      return { rate, samples: Float32Array.from({ length: size / 2 }, (_, i) => bytes.readInt16LE(from + i * 2) / 32768) };
    }
    at = from + size + (size % 2);
  }
  throw new Error("has no sound in it");
}
export const peakOf = (s) => s.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
export const loudness = (s) => {
  let sum = 0, n = 0;
  for (const x of s) if (Math.abs(x) > 0.01) { sum += x * x; n++; }
  return n ? Math.sqrt(sum / n) : 0;
};
/** Cuts the silence off both ends and leaves a little air. */
export function trim(s, rate, floor = 0.008, air = 0.04) {
  let a = 0, b = s.length - 1;
  while (a < b && Math.abs(s[a]) < floor) a++;
  while (b > a && Math.abs(s[b]) < floor) b--;
  return s.slice(Math.max(0, a - Math.round(rate * air)), Math.min(s.length, b + Math.round(rate * air)));
}
/** The same loudness for every take, never loud enough to distort. */
export function level(s, target = 0.12, ceiling = 0.89) {
  const gain = Math.min(target / (loudness(s) || 1), ceiling / (peakOf(s) || 1));
  return s.map((x) => x * gain);
}
export const quiet = (seconds, rate) => new Float32Array(Math.round(seconds * rate));
export function join(parts) {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
export function resample(s, from, to) {
  const step = from / to;
  return Float32Array.from({ length: Math.floor(s.length / step) }, (_, i) => {
    const x = i * step, j = Math.floor(x), next = s[Math.min(j + 1, s.length - 1)];
    return s[j] + (next - s[j]) * (x - j);
  });
}
