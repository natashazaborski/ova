/**
 * Builds the draft teaching models: `npm run models`.
 * Output goes to content/drafts/models, which Git ignores and production
 * never serves. The geometry is original; see content/models.md.
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { Document, NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { quantize, reorder } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { CUT, PARTS, bend, lumen, shade } from "./anatomy.mjs";
import { buildDevice, deviceField } from "./devices.mjs";
import { gradient, mesh } from "./field.mjs";

const OUT = path.join(process.cwd(), "content", "drafts", "models");
const FILES = ["anatomy.glb", "device-copper.glb", "device-hormonal.glb"];
if (process.argv.includes("--if-missing") && FILES.every((f) => existsSync(path.join(OUT, f)))) process.exit(0);

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
mkdirSync(OUT, { recursive: true });

/** Reduces triangles while protecting silhouettes, shading and colour. */
function simplify(part) {
  const { positions, normals, colors, indices, triangles } = part;
  if (!triangles || indices.length / 3 <= triangles) return part;
  const count = positions.length / 3;
  const attributes = new Float32Array(count * 6);
  for (let i = 0; i < count; i++) {
    attributes.set(normals.subarray(i * 3, i * 3 + 3), i * 6);
    if (colors) attributes.set(colors.subarray(i * 3, i * 3 + 3), i * 6 + 3);
  }
  const [next] = MeshoptSimplifier.simplifyWithAttributes(indices, positions, 3, attributes, 6, [0.5, 0.5, 0.5, 0.6, 0.6, 0.6], null, triangles * 3, 0.01, []);
  const map = new Map(), pick = (a) => a && Float32Array.from([...map.keys()].flatMap((v) => [a[v * 3], a[v * 3 + 1], a[v * 3 + 2]]));
  const remapped = next.map((v) => map.get(v) ?? (map.set(v, map.size), map.size - 1));
  return { ...part, indices: remapped, positions: pick(positions), normals: pick(normals), colors: pick(colors) };
}

async function save(file, parts) {
  const doc = new Document();
  doc.getRoot().getAsset().generator = "Ova scripts/models/build.mjs";
  doc.getRoot().getAsset().copyright = "Ova. Schematic draft, not clinically reviewed.";
  const buffer = doc.createBuffer(), scene = doc.createScene();
  const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  let triangles = 0;
  for (const raw of parts) {
    const p = simplify(raw);
    triangles += p.indices.length / 3;
    const prim = doc.createPrimitive().setIndices(accessor("SCALAR", p.indices)).setAttribute("POSITION", accessor("VEC3", p.positions)).setAttribute("NORMAL", accessor("VEC3", p.normals));
    if (p.colors) prim.setAttribute("COLOR_0", accessor("VEC3", p.colors));
    scene.addChild(doc.createNode(p.name).setMesh(doc.createMesh(p.name).addPrimitive(prim)));
  }
  await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeColor: 8 }));
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const io = new NodeIO().registerExtensions([KHRMeshQuantization, EXTMeshoptCompression]).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
  const bytes = await io.writeBinary(doc);
  writeFileSync(path.join(OUT, file), bytes);
  console.log(`${file}: ${(bytes.length / 1024).toFixed(0)} KB (${(gzipSync(bytes).length / 1024).toFixed(0)} KB gzip), ${Math.round(triangles)} triangles, ${parts.length} parts`);
}

/** The devices must sit inside the open cavity, in front of nothing. */
function checkFit(kind) {
  const device = deviceField(kind);
  let worst = -Infinity, front = -Infinity;
  for (let x = -1.4; x <= 1.4; x += 0.03)
    for (let y = 0.3; y <= 3.4; y += 0.03)
      for (let z = -0.6; z <= 1; z += 0.03)
        if (device(x, y, z) < 0) {
          worst = Math.max(worst, lumen(x, y, z - bend(y), 0.3));
          front = Math.max(front, z - bend(y));
        }
  console.log(`  ${kind}: clearance to lining ${(-worst * 10).toFixed(1)} mm, behind the section by ${((CUT - front) * 10).toFixed(1)} mm`);
  if (worst > 0 || front > CUT) throw new Error(`${kind} device touches the lining or crosses the section`);
}

console.log("Checking fit");
checkFit("copper");
checkFit("hormonal");

const started = Date.now();
const anatomy = PARTS.map((part) => {
  const m = mesh(part.f, part.box, part.step);
  const colors = new Float32Array(m.positions.length);
  // Split organs are shaded as one, so the split does not show as a line.
  for (let i = 0; part.organ && i < m.positions.length; i += 3) {
    const p = m.positions.subarray(i, i + 3);
    if (Math.abs(part.organ(...p)) < 0.04) m.normals.set(gradient(part.organ, ...p, part.step * 0.45).n, i);
  }
  for (let i = 0; i < colors.length; i += 3) colors.set(shade(part, m.positions.subarray(i, i + 3), m.normals.subarray(i, i + 3)), i);
  return { name: part.name, triangles: part.triangles, ...m, colors };
});
await save("anatomy.glb", anatomy);
await save("device-copper.glb", buildDevice("copper"));
await save("device-hormonal.glb", buildDevice("hormonal"));
console.log(`Done in ${((Date.now() - started) / 1000).toFixed(0)} s`);
