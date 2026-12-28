"use client";

import dynamic from "next/dynamic";
import { Component, useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type Dispatch, type ReactNode } from "react";
import { layoutLabels } from "@/lib/viewer/labels";
import { findPart, has3d } from "@/lib/viewer/manifest";
import { VISUALS, type TargetId } from "@/lib/visual/registry";
import type { VisualAction, VisualState } from "@/lib/visual/state";
import { Icon } from "../icons";
import { poseMemory } from "./memory";
import type { CameraCommand, LabelPosition, ViewerCommands } from "./types";

// Three.js is fetched only when someone opens a 3D view.
const Scene = dynamic(() => import("./scene"), { ssr: false });

const useMedia = (query: string) =>
  useSyncExternalStore(
    (listener) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", listener);
      return () => media.removeEventListener("change", listener);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );

function canDraw() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return Boolean(gl);
  } catch {
    return false;
  }
}

class Guard extends Component<{ onFail: (reason: string) => void; children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError = () => ({ broken: true });
  componentDidCatch() {
    this.props.onFail("viewer error");
  }
  render = () => (this.state.broken ? null : this.props.children);
}

type Status = "loading" | "ready" | "failed";
const LABEL_GAP = 42;

/** Names of the parts that can be chosen in the current view. */
export function partsInView(state: VisualState) {
  const { targets, extras = [] } = VISUALS[state.methodId];
  return [...targets, ...extras].filter((t) => findPart(state.methodId, t.id)?.views.includes(state.view)).map(({ id, name }) => ({ id, name }));
}

/**
 * The 3D view in the same frame as the drawing. The drawing stays on screen
 * until the model is ready, and comes back, labelled as 2D, if it cannot be.
 */
export function ModelViewer({ state, dispatch, title, memoryKey, drawing }: { state: VisualState; dispatch: Dispatch<VisualAction>; title: string; memoryKey: string; drawing: ReactNode }) {
  const { methodId: subject, view, targetId } = state;
  const [status, setStatus] = useState<Status>("loading");
  const [attempt, setAttempt] = useState(0);
  const [live, setLive] = useState(false);
  const [engaged, setEngaged] = useState(false);
  const [allLabels, setAllLabels] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const coarse = useMedia("(pointer: coarse)");
  const calm = useMedia("(prefers-reduced-motion: reduce)");
  const commands = useRef<ViewerCommands | null>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const listId = useId();
  const memory = useMemo(() => poseMemory(memoryKey), [memoryKey]);

  // Next keeps pages alive while hidden. A hidden page must not hold a canvas.
  useEffect(() => {
    const drawable = canDraw();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows
    setLive(drawable);
    setStatus(drawable ? "loading" : "failed");
    return () => {
      setLive(false);
      setEngaged(false);
    };
  }, [attempt]);

  // Labels appear with the model, so they need one frame to find their place.
  useEffect(() => {
    if (status === "ready") commands.current?.refresh();
  }, [status]);

  const parts = partsInView(state);
  const chosen = parts.find((p) => p.id === targetId);
  const visual = VISUALS[subject];
  const labelIds = allLabels ? parts.map((p) => p.id) : targetId ? [targetId] : [];

  const onReady = useCallback(() => setStatus("ready"), []);
  const onFail = useCallback(() => {
    setStatus("failed");
    setLive(false);
    setEngaged(false);
  }, []);
  const onPick = useCallback((id: TargetId) => dispatch({ type: "focus", targetId: id }), [dispatch]);
  const onCommands = useCallback((next: ViewerCommands | null) => {
    commands.current = next;
    // Lets browser tests read the camera without exposing Three.js.
    if (process.env.NODE_ENV === "development") (window as { ovaViewer?: unknown }).ovaViewer = next;
  }, []);

  /** Labels follow the model every frame, so they are placed outside React. */
  const onLabels = useCallback((points: LabelPosition[]) => {
    const root = overlay.current;
    if (!root) return;
    const { width, height } = root.getBoundingClientRect();
    const placed = layoutLabels(points, { width, top: 70, bottom: height - 82, gap: LABEL_GAP });
    for (const p of placed) {
      const label = root.querySelector<HTMLElement>(`[data-label="${p.id}"]`);
      const line = root.querySelector<SVGLineElement>(`[data-line="${p.id}"]`);
      const dot = root.querySelector<SVGCircleElement>(`[data-dot="${p.id}"]`);
      if (!label || !line || !dot) continue;
      const w = label.offsetWidth;
      const x = p.side === "left" ? 8 : width - w - 8;
      label.style.transform = `translate(${x}px, ${p.labelY - label.offsetHeight / 2}px)`;
      label.style.visibility = "visible";
      line.setAttribute("x1", String(p.side === "left" ? x + w : x));
      line.setAttribute("y1", String(p.labelY));
      line.setAttribute("x2", String(p.x));
      line.setAttribute("y2", String(p.y));
      dot.setAttribute("cx", String(p.x));
      dot.setAttribute("cy", String(p.y));
    }
  }, []);

  if (!has3d(subject)) return drawing;
  const ready = status === "ready";
  const names = new Map<string, string>(parts.map((p) => [p.id, p.name]));
  const move = (command: CameraCommand) => commands.current?.run(command);

  return (
    <div
      role="group"
      aria-label={`${title}, 3D model`}
      className={`viewer relative aspect-square w-full ${engaged ? "outline-2 outline-action" : ""}`}
      data-status={status}
      data-subject={subject}
      data-view={view}
      data-target={targetId ?? ""}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || (!listOpen && !engaged)) return;
        e.stopPropagation();
        setListOpen(false);
        setEngaged(false);
      }}
    >
      {!ready && <div className="absolute inset-0">{drawing}</div>}
      {live && (
        <div className={`stage-scene absolute inset-0 ${ready ? "opacity-100" : "pointer-events-none opacity-0"}`}>
          <Guard key={attempt} onFail={onFail}>
            <Scene
              subject={subject}
              view={view}
              targetId={targetId}
              thinLining={Boolean(visual.thinLining)}
              request={state.camera}
              engaged={engaged}
              coarse={coarse}
              calm={calm}
              memory={memory}
              onCommands={onCommands}
              labelIds={labelIds}
              onLabels={onLabels}
              onPick={onPick}
              onReady={onReady}
              onFail={onFail}
            />
          </Guard>
        </div>
      )}

      <p role="status" className="sr-only">
        {status === "loading" ? "Loading the 3D model" : ready ? `3D model ready. ${chosen ? `${chosen.name} highlighted.` : ""}` : ""}
      </p>
      {status === "loading" && (
        <p aria-hidden="true" className="absolute top-2 left-1/2 -translate-x-1/2 rounded-full bg-surface/90 px-3 py-1 text-sm font-medium text-ink-soft">
          Loading 3D…
        </p>
      )}
      {status === "failed" && (
        <div role="alert" className="absolute inset-x-2 top-0 flex flex-wrap items-center justify-center gap-x-4 rounded-control bg-surface px-4 py-1 text-center text-[0.9375rem] leading-snug shadow-panel">
          <p>3D isn’t available right now. This is the 2D drawing.</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="link-action">
            Try again
          </button>
        </div>
      )}

      {ready && (
        <>
          <div ref={overlay} aria-hidden="true" className="pointer-events-none absolute inset-0">
            <svg className="absolute inset-0 size-full">
              {labelIds.map((id) => (
                <g key={id} stroke="#23685F" opacity={!targetId || id === targetId ? 1 : 0.45}>
                  <line data-line={id} strokeWidth={id === targetId ? 2 : 1.25} />
                  <circle data-dot={id} r={id === targetId ? 5 : 3.5} fill="#23685F" stroke="#fff" strokeWidth="1.5" />
                </g>
              ))}
            </svg>
            {labelIds.map((id) => (
              <span
                key={id}
                data-label={id}
                style={{ visibility: "hidden" }}
                className={`absolute top-0 left-0 rounded-full border-[1.5px] px-[11px] py-[6px] text-[min(0.875rem,3.8vw)] leading-tight font-semibold whitespace-nowrap ${id === targetId ? "border-action bg-action text-white" : "border-action/40 bg-surface text-action"}`}
              >
                {names.get(id)}
              </span>
            ))}
          </div>

          <div className="absolute top-1 right-1 left-1 flex items-start justify-between gap-2">
            <button type="button" aria-expanded={listOpen} aria-controls={listId} onClick={() => setListOpen((o) => !o)} className="viewer-chip">
              <Icon name="parts" /> Parts
            </button>
            {coarse && (
              <button type="button" aria-pressed={engaged} onClick={() => setEngaged((on) => !on)} className={`viewer-chip ${engaged ? "bg-action! text-white!" : ""}`}>
                <Icon name={engaged ? "check" : "hand"} /> {engaged ? "Done" : "Move"}
                <span className="sr-only">{engaged ? " moving the model" : " the model by touch"}</span>
              </button>
            )}
          </div>
          <ul id={listId} hidden={!listOpen} className="absolute top-[52px] left-1 z-10 max-h-[calc(100%-7rem)] overflow-y-auto rounded-control bg-surface p-1.5 shadow-panel">
            {parts.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  aria-pressed={p.id === targetId}
                  onClick={() => {
                    onPick(p.id);
                    if (coarse) setListOpen(false);
                  }}
                  className={`flex min-h-[44px] w-full items-center gap-2 rounded-[10px] px-3 text-left leading-tight ${p.id === targetId ? "bg-selected font-semibold text-primary" : "hover:bg-canvas"}`}
                >
                  <span className="w-5">{p.id === targetId && <Icon name="check" />}</span>
                  {p.name}
                </button>
              </li>
            ))}
          </ul>

          <div role="toolbar" aria-label="Move the model" className="absolute bottom-0 left-1/2 flex w-max max-w-full -translate-x-1/2 flex-wrap justify-center rounded-[23px] bg-surface/88">
            <Tool icon="back" label="Turn left" onClick={() => move("left")} />
            <Tool icon="arrow" label="Turn right" onClick={() => move("right")} />
            <Tool icon="up" label="Tilt up" onClick={() => move("up")} />
            <Tool icon="down" label="Tilt down" onClick={() => move("down")} />
            <Tool icon="plus" label="Zoom in" onClick={() => move("in")} />
            <Tool icon="minus" label="Zoom out" onClick={() => move("out")} />
            <Tool icon="target" label={chosen ? `Focus on ${chosen.name.toLowerCase()}` : "Focus on the chosen part"} disabled={!chosen} onClick={() => chosen && dispatch({ type: "focus", targetId: chosen.id, camera: true })} />
            <Tool icon="tag" label="Show all labels" pressed={allLabels} onClick={() => setAllLabels((on) => !on)} />
          </div>
        </>
      )}
    </div>
  );
}

function Tool({ icon, label, onClick, disabled, pressed }: { icon: Parameters<typeof Icon>[0]["name"]; label: string; onClick: () => void; disabled?: boolean; pressed?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={`grid size-[44px] shrink-0 place-items-center rounded-full transition-colors disabled:opacity-35 ${pressed ? "bg-action text-white" : "text-primary enabled:hover:bg-selected"}`}
    >
      <Icon name={icon} />
    </button>
  );
}

/** 2D or 3D, in words as well as position. */
export function ModeSwitch({ state, dispatch }: { state: VisualState; dispatch: Dispatch<VisualAction> }) {
  const solid = state.mode === "3d";
  return (
    <div role="group" aria-label="Picture type" className="inline-flex rounded-full bg-primary/8 p-[3px]">
      {(["2d", "3d"] as const).map((mode) => (
        <button
          key={mode}
          type="button"
          aria-pressed={state.mode === mode}
          onClick={() => dispatch({ type: "mode", mode })}
          className={`min-h-[44px] rounded-full px-[14px] text-[0.9375rem] font-semibold whitespace-nowrap transition-colors ${state.mode === mode ? "bg-surface text-primary shadow-panel" : "text-ink-soft hover:text-primary"}`}
        >
          {mode === "3d" ? (solid ? "3D" : "View in 3D") : solid ? "Return to 2D" : "2D"}
        </button>
      ))}
    </div>
  );
}
