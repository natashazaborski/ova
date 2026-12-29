"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { NeutralToneMapping, type PerspectiveCamera, PMREMGenerator, Raycaster, Vector2, Vector3, type WebGLRenderer } from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { createLatest } from "@/lib/viewer/latest";
import { filesFor, findPart, presetPose, SCENES, type ModelFile, type Sketch3dSubject } from "@/lib/viewer/manifest";
import type { TargetId, ViewId } from "@/lib/visual/registry";
import type { VisualState } from "@/lib/visual/state";
import { acquireModel, releaseModel } from "./assets";
import { CameraRig } from "./camera-rig";
import { ModelLayer } from "./model-layer";
import type { LabelPosition, PoseMemory, ViewerCommands } from "./types";

type SceneProps = {
  subject: Sketch3dSubject;
  view: ViewId;
  targetId: TargetId | null;
  thinLining: boolean;
  request: VisualState["camera"];
  /** Touch screens hand over gestures only while this is true. */
  engaged: boolean;
  coarse: boolean;
  calm: boolean;
  memory: PoseMemory;
  onCommands: (commands: ViewerCommands | null) => void;
  labelIds: TargetId[];
  onLabels: (positions: LabelPosition[]) => void;
  onPick: (id: TargetId) => void;
  onReady: () => void;
  onFail: (reason: string) => void;
};

export default function Scene(props: SceneProps) {
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, props.coarse ? 1.75 : 2]}
      shadows="percentage"
      gl={{ antialias: true, stencil: true, toneMapping: NeutralToneMapping }}
      camera={{ fov: 28, near: 0.5, far: 90 }}
      aria-hidden="true"
    >
      <Lights detail={props.coarse ? 1024 : 2048} />
      <Content {...props} />
    </Canvas>
  );
}

/**
 * Calls back once the graphics chip has finished the frames sent so far. The
 * first ones include building the materials, which can take a while.
 */
function whenPainted(renderer: WebGLRenderer, done: () => void) {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!sync) return done();
  gl.flush();
  const check = () => {
    if (gl.isContextLost()) return;
    if (gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) return void setTimeout(check, 30);
    gl.deleteSync(sync);
    done();
  };
  setTimeout(check, 0);
}

/** Broad, soft studio light. The room is generated, so nothing is downloaded. */
function Lights({ detail }: { detail: number }) {
  const get = useThree((s) => s.get);
  useEffect(() => {
    const { gl, scene, invalidate } = get();
    const generator = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const map = generator.fromScene(room, 0.05);
    scene.environment = map.texture;
    scene.environmentIntensity = 0.5;
    invalidate();
    return () => {
      scene.environment = null;
      map.dispose();
      room.dispose();
      generator.dispose();
    };
  }, [get]);
  return (
    <directionalLight castShadow position={[-6, 9, 11]} intensity={1.9} color="#fff5ec" shadow-mapSize={[detail, detail]} shadow-bias={-0.0005} shadow-normalBias={0.03} shadow-radius={5}>
      <orthographicCamera attach="shadow-camera" args={[-9, 9, 8, -9, 1, 40]} />
    </directionalLight>
  );
}

/** Hands React's state to the camera and the meshes, and reports back. */
function Content(props: SceneProps) {
  const { subject, view, targetId, thinLining, request, engaged, coarse, calm, memory, onCommands } = props;
  const labelKey = props.labelIds.join();
  const get = useThree((s) => s.get);
  const rig = useRef<CameraRig | null>(null);
  const layer = useRef<ModelLayer | null>(null);
  const lastRequest = useRef(request.count);
  const latestProps = useRef(props);
  useEffect(() => {
    latestProps.current = props;
  });

  // The camera, meshes, picking and context watch live as long as the canvas.
  useEffect(() => {
    const { gl, scene, camera, invalidate } = get();
    const canvas = gl.domElement;
    const model = new ModelLayer();
    const cameraRig = new CameraRig(camera as PerspectiveCamera, canvas, memory, calm, invalidate);
    scene.add(model.group);
    layer.current = model;
    rig.current = cameraRig;
    onCommands({ run: (command) => cameraRig.run(command), refresh: () => invalidate(), inspect: () => ({ pose: cameraRig.pose, meshes: model.visibleNames }) });

    const stop = new AbortController();
    const on = <K extends keyof HTMLElementEventMap>(type: K, handler: (event: HTMLElementEventMap[K]) => void) => canvas.addEventListener(type, handler, { signal: stop.signal });
    let start: PointerEvent | null = null;
    const fingers = new Set<number>();
    on("pointerdown", (e) => {
      fingers.add(e.pointerId);
      start = fingers.size === 1 && e.button === 0 ? e : null;
    });
    // A drag that comes back to where it began is still a drag.
    on("pointermove", (e) => {
      if (start?.pointerId === e.pointerId && Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) >= (e.pointerType === "touch" ? 10 : 5)) start = null;
    });
    on("pointercancel", (e) => {
      fingers.delete(e.pointerId);
      start = null;
    });
    on("pointerup", (e) => {
      fingers.delete(e.pointerId);
      // A tap, not the end of a drag or a pinch.
      const tap = start?.pointerId === e.pointerId && e.timeStamp - start.timeStamp < 600;
      start = null;
      if (!tap) return;
      const box = canvas.getBoundingClientRect();
      const ray = new Raycaster();
      ray.setFromCamera(new Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera);
      const id = model.pick(ray);
      if (id) latestProps.current.onPick(id);
    });
    canvas.addEventListener(
      "webglcontextlost",
      (e) => {
        e.preventDefault();
        latestProps.current.onFail("context lost");
      },
      { signal: stop.signal },
    );
    return () => {
      stop.abort();
      onCommands(null);
      rig.current = null;
      layer.current = null;
      scene.remove(model.group);
      model.dispose();
      cameraRig.dispose();
    };
  }, [get, memory, calm, onCommands]);

  useEffect(() => rig.current?.setGestures(coarse, engaged), [coarse, engaged, calm]);
  useEffect(() => rig.current?.open(view, SCENES[subject].poses[view]), [view, subject, calm]);

  useEffect(() => {
    if (request.count === lastRequest.current) return;
    lastRequest.current = request.count;
    const part = findPart(subject, targetId);
    const start = SCENES[subject].poses[view];
    if (request.to === "part" && part) rig.current?.focus(part);
    else if (request.to === "pose" && request.pose) rig.current?.go(request.pose);
    else if (request.to === "angled" || request.to === "back" || request.to === "front") {
      const pose = presetPose(subject, view, request.to);
      if (pose) rig.current?.go(pose);
    } else if (request.to === "start" && start) rig.current?.go(start);
  }, [request, subject, view, targetId]);

  // Fetch what this view needs. An older, slower request is ignored.
  const wanted = filesFor(subject, view).join();
  const held = useRef(new Set<ModelFile>());
  const queue = useRef(createLatest());
  // Ready means drawn, not downloaded, so the drawing never leaves a gap.
  const framesUntilReady = useRef(0);
  useEffect(() => {
    const files = wanted.split(",") as ModelFile[];
    const { current: mine } = held;
    const { current: latest } = queue;
    void latest.run(
      () =>
        Promise.all(
          files.map(async (file) => {
            const extra = mine.has(file);
            mine.add(file);
            const meshes = await acquireModel(file);
            if (extra) releaseModel(file);
            return [file, meshes] as const;
          }),
        ),
      (models) => {
        for (const [file, meshes] of models) layer.current?.add(file, meshes);
        framesUntilReady.current = 3;
        get().invalidate();
      },
      () => latestProps.current.onFail("model did not load"),
    );
    return latest.cancel;
  }, [wanted, get, calm, memory]);
  useEffect(() => {
    const { current: mine } = held;
    return () => {
      mine.forEach(releaseModel);
      mine.clear();
    };
  }, []);

  useEffect(() => {
    layer.current?.set({ subject, view, targetId, thinLining });
    get().invalidate();
  }, [subject, view, targetId, thinLining, labelKey, calm, get]);

  useFrame(({ gl, camera, size, invalidate }, delta) => {
    rig.current?.frame(delta);
    if (layer.current?.frame(delta, calm)) invalidate();
    if (framesUntilReady.current > 0) {
      framesUntilReady.current -= 1;
      if (framesUntilReady.current === 0) whenPainted(gl, () => latestProps.current.onReady());
      else invalidate();
    }
    const point = new Vector3();
    latestProps.current.onLabels(
      latestProps.current.labelIds.flatMap((id) => {
        const part = findPart(subject, id);
        if (!part) return [];
        point.set(...part.anchor).project(camera);
        return [{ id, x: ((point.x + 1) / 2) * size.width, y: ((1 - point.y) / 2) * size.height }];
      }),
    );
  });
  return null;
}
