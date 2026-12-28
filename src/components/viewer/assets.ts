import { type BufferGeometry, type Matrix4, Mesh } from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { ModelFile } from "@/lib/viewer/manifest";

export type LoadedMesh = { name: string; geometry: BufferGeometry; matrix: Matrix4 };
type Entry = { users: number; loading: Promise<LoadedMesh[]> };

const store = new Map<ModelFile, Entry>();
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

async function load(file: ModelFile): Promise<LoadedMesh[]> {
  const response = await fetch(`/draft-models/${file}.glb`);
  if (!response.ok) throw new Error(`Model "${file}" answered ${response.status}`);
  const gltf = await loader.parseAsync(await response.arrayBuffer(), "");
  const meshes: LoadedMesh[] = [];
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    // The viewer paints with its own materials, so the file's are released.
    for (const material of [node.material].flat()) material.dispose();
    meshes.push({ name: node.name, geometry: node.geometry, matrix: node.matrixWorld.clone() });
  });
  return meshes;
}

/** Shares one copy of each model. Pair every call with `releaseModel`. */
export function acquireModel(file: ModelFile): Promise<LoadedMesh[]> {
  let entry = store.get(file);
  if (!entry) {
    entry = { users: 0, loading: load(file) };
    store.set(file, entry);
    // A failed download must not be remembered, or Try again could not work.
    entry.loading.catch(() => store.delete(file));
  }
  entry.users++;
  return entry.loading;
}

/** Frees the geometry once no viewer uses it. */
export function releaseModel(file: ModelFile) {
  const entry = store.get(file);
  if (!entry || --entry.users > 0) return;
  store.delete(file);
  entry.loading.then((meshes) => meshes.forEach((m) => m.geometry.dispose())).catch(() => {});
}
