import { type PerspectiveCamera, Spherical, Vector3 } from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { poseFrom, type CameraPose, type ScenePart, type Vec3 } from "@/lib/viewer/manifest";
import type { ViewId } from "@/lib/visual/registry";
import type { CameraCommand, PoseMemory } from "./types";

const NEAR_LIMIT = new Vector3(-6, -5.5, -2.5);
const FAR_LIMIT = new Vector3(6, 5.5, 2.5);
/** Eases in as well as out, so nothing lurches. */
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
/** Longer journeys take a little longer, within limits. */
const secondsFor = (turn: number, zoom: number, shift: number) => Math.min(1.25, 0.55 + turn * 0.22 + zoom * 0.35 + shift * 0.04);

type Move = { fromTarget: Vector3; toTarget: Vector3; from: Spherical; to: Spherical; time: number; seconds: number };

/** Owns the camera. It moves for a request or a gesture, and at no other time. */
export class CameraRig {
  private controls: OrbitControls;
  private move: Move | null = null;
  private view: ViewId | null = null;

  constructor(
    private camera: PerspectiveCamera,
    private canvas: HTMLCanvasElement,
    private memory: PoseMemory,
    private calm: boolean,
    private redraw: () => void,
  ) {
    const c = new OrbitControls(camera, canvas);
    c.enableDamping = !calm;
    c.dampingFactor = 0.12;
    c.rotateSpeed = 0.75;
    c.zoomSpeed = 0.7;
    c.minDistance = 4.5;
    c.maxDistance = 44;
    c.minPolarAngle = 0.35;
    c.maxPolarAngle = Math.PI - 0.35;
    c.addEventListener("change", this.changed);
    c.addEventListener("start", this.interrupt);
    this.controls = c;
  }

  private changed = () => {
    // Panning cannot lose the model.
    this.controls.target.clamp(NEAR_LIMIT, FAR_LIMIT);
    if (!this.move && this.view) this.memory[this.view] = { position: this.camera.position.toArray() as Vec3, target: this.controls.target.toArray() as Vec3 };
    this.redraw();
  };
  private interrupt = () => {
    this.move = null;
  };
  private grab = () => {
    this.controls.enableZoom = true;
  };
  private letGo = () => {
    this.controls.enableZoom = false;
  };

  /** Until a reader chooses to explore, touch and wheel scroll the page. */
  setGestures(coarse: boolean, engaged: boolean) {
    this.controls.enabled = !coarse || engaged;
    this.controls.enableZoom = coarse && engaged;
    this.canvas.style.touchAction = coarse && !engaged ? "pan-y pinch-zoom" : "none";
    this.canvas.style.cursor = coarse ? "" : "grab";
    this.canvas.removeEventListener("pointerdown", this.grab);
    this.canvas.removeEventListener("pointerleave", this.letGo);
    if (coarse) return;
    this.canvas.addEventListener("pointerdown", this.grab);
    this.canvas.addEventListener("pointerleave", this.letGo);
  }

  /** A new view opens where the reader last left it, or at its first angle. */
  open(view: ViewId, start: CameraPose | undefined) {
    if (this.view === view) return;
    const first = this.view === null;
    this.view = view;
    const pose = this.memory[view] ?? start;
    if (pose) this.go(pose, first);
  }

  /** Comes closer along the current line of sight, unless it is from behind. */
  focus(part: ScenePart) {
    const direction = this.camera.position.clone().sub(this.controls.target);
    if (direction.z < 0.2 * direction.length()) direction.set(0.3, 0.15, 1);
    this.go(poseFrom(part.anchor, direction.toArray() as Vec3, part.distance));
  }

  run(command: CameraCommand) {
    const c = this.controls;
    const target = (this.move?.toTarget ?? c.target).clone();
    const s = this.move ? this.move.to.clone() : new Spherical().setFromVector3(this.camera.position.clone().sub(c.target));
    const step = Math.PI / 8;
    if (command === "left") s.theta -= step;
    if (command === "right") s.theta += step;
    if (command === "up") s.phi = Math.max(c.minPolarAngle, s.phi - step);
    if (command === "down") s.phi = Math.min(c.maxPolarAngle, s.phi + step);
    if (command === "in") s.radius = Math.max(c.minDistance, s.radius * 0.78);
    if (command === "out") s.radius = Math.min(c.maxDistance, s.radius / 0.78);
    this.go({ target: target.toArray() as Vec3, position: new Vector3().setFromSpherical(s).add(target).toArray() as Vec3 });
  }

  go(pose: CameraPose, instant = false) {
    const c = this.controls;
    const toTarget = new Vector3(...pose.target);
    const to = new Spherical().setFromVector3(new Vector3(...pose.position).sub(toTarget));
    if (instant || this.calm) {
      this.move = null;
      c.target.copy(toTarget);
      this.camera.position.setFromSpherical(to).add(toTarget);
      c.update();
    } else {
      const from = new Spherical().setFromVector3(this.camera.position.clone().sub(c.target));
      // Turn the short way round.
      to.theta = from.theta + Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta));
      this.move = { fromTarget: c.target.clone(), toTarget, from, to, time: 0, seconds: secondsFor(Math.abs(to.theta - from.theta), Math.abs(Math.log(to.radius / from.radius)), c.target.distanceTo(toTarget)) };
    }
    this.redraw();
  }

  frame(delta: number) {
    const m = this.move;
    if (m) {
      // The first frame after idling reports a long delta, so it is capped.
      m.time = Math.min(1, m.time + Math.min(delta, 0.1) / m.seconds);
      const t = ease(m.time);
      const mixed = new Spherical(m.from.radius * (m.to.radius / m.from.radius) ** t, m.from.phi + (m.to.phi - m.from.phi) * t, m.from.theta + (m.to.theta - m.from.theta) * t);
      this.controls.target.lerpVectors(m.fromTarget, m.toTarget, t);
      this.camera.position.setFromSpherical(mixed).add(this.controls.target);
      if (m.time === 1) this.move = null;
      this.redraw();
    }
    this.controls.update();
  }

  /** For tests and saved places: where the camera is heading. */
  get pose() {
    const target = this.move?.toTarget ?? this.controls.target;
    const position = this.move ? new Vector3().setFromSpherical(this.move.to).add(target) : this.camera.position;
    return [...position.toArray(), ...target.toArray()].map((v) => Math.round(v * 100) / 100);
  }

  dispose() {
    this.canvas.removeEventListener("pointerdown", this.grab);
    this.canvas.removeEventListener("pointerleave", this.letGo);
    this.controls.removeEventListener("change", this.changed);
    this.controls.removeEventListener("start", this.interrupt);
    this.controls.dispose();
  }
}
