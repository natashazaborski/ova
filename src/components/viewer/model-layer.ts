import { type BufferGeometry, Color, CylinderGeometry, Group, Matrix4, Mesh, Quaternion, type MeshBasicMaterial, type MeshPhysicalMaterial, type Raycaster, Vector3 } from "three";
import { findPart, isMeshShown, targetForMesh, type ModelFile, type Sketch3dSubject, type Vec3 } from "@/lib/viewer/manifest";
import type { TargetId, ViewId } from "@/lib/visual/registry";
import type { LoadedMesh } from "./assets";
import { createMaterial, createOutline } from "./look";

export type LayerState = { subject: Sketch3dSubject; view: ViewId; targetId: TargetId | null; thinLining: boolean };

type Node = {
  name: string;
  file: ModelFile;
  solid: Mesh<LoadedMesh["geometry"], MeshPhysicalMaterial>;
  outline: Mesh<BufferGeometry, MeshBasicMaterial>;
  base: Color;
  seen: number;
  lit: number;
};

/** Slim parts get a slightly wider reach. It never beats a direct hit. */
const THIN: { mesh: string; a: Vec3; b: Vec3; radius: number }[] = [
  { mesh: "coil", a: [0, 0.68, -0.02], b: [0, 2.68, 0.2], radius: 0.2 },
  { mesh: "threads_free", a: [0, 0.2, -0.02], b: [0, -1.2, 0.1], radius: 0.24 },
  { mesh: "threads_placed", a: [0, 0.2, -0.02], b: [0, -3.5, 0.06], radius: 0.13 },
  { mesh: "frame", a: [-1.2, 2.95, 0.24], b: [1.2, 2.95, 0.24], radius: 0.2 },
];
const DEVICE: Partial<Record<ModelFile, Sketch3dSubject>> = { "device-copper": "copper-iud", "device-hormonal": "hormonal-iud" };
const QUIET = new Color("#efe4dc");
const approach = (value: number, goal: number, step: number) => (value < goal ? Math.min(goal, value + step) : Math.max(goal, value - step));

/**
 * Outlining every turn of the wire would paint it solid. The coil gets one
 * sleeve around the whole winding instead, so the copper stays visible.
 */
function coilSleeve() {
  const [a, b] = [new Vector3(...THIN[0].a), new Vector3(...THIN[0].b)];
  const axis = b.clone().sub(a);
  const sleeve = new CylinderGeometry(0.128, 0.128, axis.length() + 0.14, 32, 1, true);
  const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), axis.normalize());
  return sleeve.applyMatrix4(new Matrix4().compose(a.add(b).multiplyScalar(0.5), turn, new Vector3(1, 1, 1)));
}

/** The meshes on screen: what shows, what is lit, and what a tap touched. */
export class ModelLayer {
  readonly group = new Group();
  private nodes: Node[] = [];
  private owned: BufferGeometry[] = [];
  private state: LayerState | null = null;

  add(file: ModelFile, meshes: LoadedMesh[]) {
    if (this.nodes.some((n) => n.file === file)) return;
    for (const { name, geometry, matrix } of meshes) {
      const holder = new Group();
      holder.matrixAutoUpdate = false;
      holder.matrix.copy(matrix);
      const solid = new Mesh(geometry, createMaterial(name, geometry.hasAttribute("color")));
      const sleeve = name === "coil" ? coilSleeve() : null;
      const outline = new Mesh<BufferGeometry, MeshBasicMaterial>(sleeve ?? geometry, createOutline(sleeve !== null));
      solid.name = name;
      solid.receiveShadow = true;
      outline.renderOrder = sleeve ? -1 : 2;
      solid.visible = outline.visible = false;
      holder.add(solid);
      (sleeve ? this.group : holder).add(outline);
      this.group.add(holder);
      if (sleeve) this.owned.push(sleeve);
      this.nodes.push({ name, file, solid, outline, base: solid.material.color.clone(), seen: 0, lit: 0 });
    }
  }

  set(state: LayerState) {
    this.state = state;
  }

  private shows(node: Node) {
    const s = this.state;
    if (!s || (DEVICE[node.file] && DEVICE[node.file] !== s.subject)) return false;
    return isMeshShown(node.name, s.subject, s.view, s.thinLining);
  }

  /** Eases toward the current state. Returns true while still changing. */
  frame(delta: number, calm: boolean) {
    const s = this.state;
    if (!s) return false;
    const step = calm ? 1 : Math.min(delta, 0.12) / 0.28;
    const chosen = findPart(s.subject, s.targetId)?.meshes ?? [];
    const closed = this.nodes.some((n) => n.name === "uterus_whole" && n.seen > 0.5);
    let busy = false;
    for (const node of this.nodes) {
      const { material } = node.solid;
      const show = this.shows(node) ? 1 : 0;
      // Devices swap at once, so two are never seen together. Under a closed
      // organ the section is ready at once, and the outside fades to reveal it.
      node.seen = node.file !== "anatomy" || (show === 1 && closed) ? show : approach(node.seen, show, step);
      const lit = chosen.length === 0 ? 0 : chosen.includes(node.name) ? 1 : -1;
      node.lit = approach(node.lit, lit, step * 1.4);
      busy ||= node.seen !== show || node.lit !== lit;

      node.solid.visible = node.seen > 0.01;
      node.solid.castShadow = node.seen > 0.9;
      const fading = node.seen < 1;
      if (material.transparent !== fading) {
        material.transparent = fading;
        material.needsUpdate = true;
      }
      material.opacity = node.seen;
      material.color.copy(node.base).lerp(QUIET, Math.max(0, -node.lit) * (node.file === "anatomy" ? 0.5 : 0.2));
      node.solid.renderOrder = node.lit > 0 ? 1 : 0;
      material.stencilWrite = node.lit > 0;
      node.outline.visible = node.lit > 0.05 && node.seen > 0.5;
      node.outline.material.opacity = Math.max(0, node.lit);
    }
    return busy;
  }

  pick(ray: Raycaster): TargetId | null {
    const s = this.state;
    if (!s) return null;
    const shown = this.nodes.filter((n) => this.shows(n));
    const hit = ray.intersectObjects(shown.map((n) => n.solid), false)[0];
    let name: string | null = hit?.object.name ?? null;
    const touched = shown.find((n) => n.solid === hit?.object);
    if (touched && DEVICE[touched.file]) return targetForMesh(s.subject, s.view, touched.name);
    let nearest = hit ? hit.distance + 0.05 : Infinity;
    for (const thin of THIN) {
      if (!shown.some((n) => n.name === thin.mesh)) continue;
      const onRay = new Vector3();
      const gap = Math.sqrt(ray.ray.distanceSqToSegment(new Vector3(...thin.a), new Vector3(...thin.b), onRay));
      const along = onRay.distanceTo(ray.ray.origin);
      if (gap < thin.radius && along < nearest) {
        nearest = along;
        name = thin.mesh;
      }
    }
    return name ? targetForMesh(s.subject, s.view, name) : null;
  }

  get visibleNames() {
    return this.nodes.filter((n) => this.shows(n)).map((n) => n.name);
  }

  /** Model geometry belongs to the asset store. The rest is ours. */
  dispose() {
    this.owned.forEach((geometry) => geometry.dispose());
    this.owned = [];
    for (const { solid, outline } of this.nodes) {
      solid.material.dispose();
      outline.material.dispose();
    }
    this.nodes = [];
    this.group.clear();
  }
}
