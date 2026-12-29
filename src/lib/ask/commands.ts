/**
 * Things people say to a picture: "zoom in on that", "go back one step".
 * Read here in the browser, so they work typed or spoken, offline, and with
 * no model. A command is only recognised when it is the whole sentence.
 */
export const COMMAND_IDS = ["pause", "replay", "previous", "next", "focus", "whole", "turn", "front", "reset", "select", "solid", "flat", "simpler", "science", "undo", "back", "return", "read"] as const;
export type CommandId = (typeof COMMAND_IDS)[number];
/** The few a model may suggest when the words are unfamiliar. Always confirmed. */
export const SUGGESTIBLE = ["replay", "previous", "next", "focus", "whole", "turn", "reset", "solid", "flat", "simpler", "science"] as const;
export type Suggestible = (typeof SUGGESTIBLE)[number];

export type Spoken = { id: CommandId; /** Words naming a part, if any were said. */ part: string | null };

/** What a figure tells the assistant about itself. IDs and names only. */
export type ScenePartInfo = { id: string; name: string; /** Visible in the current view. */ here: boolean; /** The guide has a sentence about it. */ told: boolean };
export type SceneInfo = {
  figure: string;
  kind: "motion" | "2d" | "3d";
  view: string;
  part: { id: string; name: string } | null;
  parts: ScenePartInfo[];
  step: { name: string; index: number; count: number; /** Set once the figure has been used and rests on how a method gets in. */ delivery?: boolean } | null;
  can3d: boolean;
  /** Parts that exist in the 3D model, for "zoom in" from a flat picture. */
  solidParts: { id: string; name: string }[];
};

/** Orders a figure understands. Built here from registry IDs, never from text. */
export type FigureOrder =
  | { do: "replay" }
  | { do: "step"; by: 1 | -1 }
  | { do: "select" | "focus"; targetId: string }
  | { do: "turn"; to: "back" | "angled" | "front" }
  | { do: "reset" }
  | { do: "solid"; targetId: string | null }
  | { do: "flat" };

export type Doable = { id: CommandId; /** Exactly what will happen. */ label: string; /** Said once it has. */ done: string; order: FigureOrder | null; /** Stays the same only while the meaning does. */ key: string };
export type Resolved =
  /** Small and still, so it happens on asking. */
  | { state: "run"; act: Doable }
  /** Moves the camera, plays or changes the view, so it is named first. */
  | { state: "confirm"; act: Doable }
  | { state: "choose"; message: string; options: Doable[] }
  | { state: "cannot"; message: string };

const THAT = "(?:it|that|this|there|here)";
const PATTERNS: [CommandId, RegExp][] = [
  ["pause", /^(?:pause|stop|freeze|hold on|wait|stop (?:talking|speaking|reading))(?: (?:it|that|this|there|here|playing|the (?:animation|video|picture)))?$/],
  ["previous", /^(?:(?:go |move )?back(?:wards?)? (?:one|a|1) step|(?:go (?:back )?to |show me )?(?:the )?(?:previous|last|earlier) step|step back)$/],
  ["next", /^(?:(?:go |move )?forwards? (?:one|a|1) step|(?:go to |show me )?(?:the )?next(?: step)?|step forwards?|what happens next)$/],
  ["replay", new RegExp(`^(?:(?:play|show|run|watch)(?: me)? (?:${THAT}|the (?:step|animation))(?: step)?(?: (?:again|one more time|over))?|(?:replay|repeat)(?: (?:${THAT}|the))?(?: (?:step|animation))?|play(?: again)?|again|one more time)$`)],
  ["whole", /^(?:(?:zoom|move) (?:back )?out|(?:show|see)(?: me)? (?:the whole|all of) (?:thing|it|model|device|picture|iud))$/],
  ["focus", /^(?:(?:zoom|move|go|get|come|look)(?: me)? (?:in|closer|in closer)(?: (?:on|to|at|into) (.+))?|(?:zoom|focus)(?: in)?(?: (?:on|to) (.+))?|(?:take |have |get )?a closer look(?: at (.+))?)$/],
  ["turn", /^(?:(?:turn|rotate|spin|flip)(?: (?:it|that|this|the (?:model|device|iud)))?(?: (?:around|round|over|a bit))?|(?:show|see)(?: me)? (?:the back|the other side|it from (?:behind|the back|the side|an angle))(?: of (?:it|that))?)$/],
  ["front", /^(?:(?:show|see)(?: me)? (?:it from )?the front|turn (?:it )?to the front)$/],
  ["reset", /^(?:reset|start over)(?: (?:the )?(?:view|camera|picture|model|it))?$/],
  ["solid", /^(?:(?:show|open|see|view)(?: me)?(?: it| that| this)?(?: in| the)? (?:3d|three d)(?: model| view)?)$/],
  ["flat", /^(?:(?:show|open|see|view|go back to|return to)(?: me)?(?: it| that| this)?(?: in| the)? (?:2d|two d)(?: drawing| diagram| view)?)$/],
  ["simpler", new RegExp(`^(?:(?:explain|say|put|describe|tell me)(?: ${THAT})?(?: again)?(?: (?:more|in|a bit|a little|using))*(?: ?(?:simpler|simply|plainly|simple (?:words|terms|english)|plain (?:words|english|language)))|(?:simpler|simplify(?: ${THAT})?|in (?:simple|plain) (?:words|terms|english)|make (?:it|that) simpler)|i (?:don't|do not) (?:get|understand)(?: ${THAT})?)$`)],
  ["science", new RegExp(`^(?:(?:show|give|tell)(?: me)? (?:the |more )(?:science|scientific (?:version|details?|explanation)|details?)(?: behind ${THAT})?|(?:go )?deeper|more (?:details?|science)|explain (?:it|that) (?:scientifically|in (?:more )?detail))$`)],
  ["undo", new RegExp(`^(?:undo(?: (?:${THAT}|the last (?:change|step|one)))?|put (?:it|that) back)$`)],
  ["return", /^(?:(?:go |take me )?back to (?:the |my )?(?:comparison|reading|page|text|guide))$/],
  ["back", /^(?:(?:go |take me )?back)$/],
  ["read", /^(?:read(?: (?:it|that|this|the answer))?(?: (?:out loud|aloud|to me))?|say (?:it|that) out loud)$/],
];
const NAMED = /^(?:show(?: me)?|find|highlight|point (?:to|at)|where is|where's|where are) (?:the |my )?(.+)$/;

const tidy = (text: string) => {
  let t = text.toLowerCase().replace(/[’‘]/g, "'").replace(/[.!?,;:"“”]+/g, " ").replace(/\s+/g, " ").trim();
  for (let was = ""; was !== t; ) {
    was = t;
    t = t.replace(/^(?:ok|okay|hey|hi|please|ova|now|and|then|so|just|actually|can you|could you|would you|can i|let's|let me|i want to|i'd like to) /, "").replace(/ (?:please|now|for me|thanks|thank you)$/, "");
  }
  return t;
};

export function parseCommand(text: string): Spoken | null {
  const said = tidy(text);
  for (const [id, pattern] of PATTERNS) {
    const match = pattern.exec(said);
    if (!match) continue;
    const named = match.slice(1).find(Boolean) ?? null;
    return { id, part: named && !new RegExp(`^${THAT}(?: (?:part|one|bit))?$`).test(named) ? named : null };
  }
  const part = NAMED.exec(said)?.[1];
  return part ? { id: "select", part } : null;
}

/** Other words for the same part. */
const ALSO: Record<string, string> = {
  coil: "copper wire winding coil",
  reservoir: "hormone reservoir sleeve cylinder",
  frame: "t-shaped t shaped frame arms",
  threads: "threads strings string thread",
  stem: "stem middle",
  lining: "uterine lining endometrium",
  uterus: "uterus womb",
  cervix: "cervix cervical mucus",
  "cervix-wall": "cervix",
  device: "patch pill ring rod injection pack device",
};
const NOISE = new Set(["the", "a", "my", "part", "of", "on", "in", "it", "that", "this", "one", "bit", "iud", "device", "model"]);

/** Every part the words could mean. More than one is a question, not a guess. */
export function matchParts<P extends { id: string; name: string }>(words: string, parts: P[]): P[] {
  const wanted = words.toLowerCase().split(/[^a-z]+/).filter((w) => w && !NOISE.has(w)).map((w) => w.replace(/ies$/, "y").replace(/s$/, ""));
  if (wanted.length === 0) return [];
  return parts.filter((p) => {
    const known = `${p.name} ${ALSO[p.id] ?? ""}`.toLowerCase().split(/[^a-z]+/).map((w) => w.replace(/ies$/, "y").replace(/s$/, ""));
    return wanted.every((w) => known.includes(w));
  });
}

const lower = (name: string) => (/^[A-Z][a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name);
const act = (scene: SceneInfo | null, id: CommandId, label: string, done: string, order: FigureOrder | null): Doable => ({ id, label, done, order, key: JSON.stringify([scene?.figure, scene?.kind, scene?.view, scene?.step?.index, id, order]) });

export type Situation = { scene: SceneInfo | null; answered: boolean; canUndo: boolean; canLeave: boolean; /** "Back to comparison" */ back: string; calm: boolean; canRead: boolean };

/** Works out what a command means here and now, or says why it cannot. */
export function resolveCommand({ id, part }: Spoken, now: Situation): Resolved | null {
  const { scene } = now;
  const cannot = (message: string): Resolved => ({ state: "cannot", message });
  const run = (label: string, done: string, order: FigureOrder | null = null): Resolved => ({ state: "run", act: act(scene, id, label, done, order) });
  const confirm = (label: string, done: string, order: FigureOrder | null = null): Resolved => ({ state: "confirm", act: act(scene, id, label, done, order) });
  const noPicture = "There’s no picture here to move. Open a guide or a comparison first.";

  switch (id) {
    case "pause":
      return run("Stop", "Stopped.");
    case "undo":
      return now.canUndo ? run("Undo", "Undone.") : cannot("There’s nothing to undo yet.");
    case "return":
      return run(now.back, "");
    case "read":
      return !now.answered ? cannot("Ask something first, then Ova can read the answer aloud.") : now.canRead ? run("Read aloud", "") : cannot("This device has no built-in voice Ova can use. The answer stays on screen.");
    case "back": {
      const undo = act(scene, "undo", "Undo the last change", "Undone.", null), leave = act(scene, "return", now.back, "", null);
      const page = act(scene, "back", "Go to the previous page", "", null);
      const options = [...(now.canUndo ? [undo] : []), leave, ...(now.canLeave ? [page] : [])];
      return options.length > 1 ? { state: "choose", message: "Back to what?", options } : { state: "run", act: leave };
    }
    case "simpler":
      return now.answered ? run("Say it more simply", "") : cannot("Ask something first, then Ova can put it more simply.");
    case "science":
      return now.answered ? run("Show the science", "") : cannot("Ask something first, then Ova can show the science.");
    case "select": {
      if (!scene || !part) return null;
      const found = matchParts(part, scene.parts);
      // The guide explains these, so they go to the library for an answer too.
      if (found.length === 0 || found.some((p) => p.told)) return null;
      if (found.length > 1) return { state: "choose", message: "Which one?", options: found.map((p) => act(scene, id, p.name, `${p.name}, marked.`, { do: "select", targetId: p.id })) };
      const [one] = found;
      const order: FigureOrder = { do: "select", targetId: one.id };
      return one.here ? run(`Show ${lower(one.name)}`, `${one.name}, marked.`, order) : confirm(`Open the view that shows ${lower(one.name)}`, `${one.name}, marked.`, order);
    }
  }

  if (!scene) return cannot(noPicture);
  switch (id) {
    case "previous":
    case "next": {
      if (!scene.step || scene.kind !== "motion") return cannot("Steps belong to the animation, and it isn’t open here.");
      const by = id === "next" ? 1 : -1, to = scene.step.index + by;
      if (to < 0) return cannot(`“${scene.step.name}” is the first step.`);
      if (to >= scene.step.count) return cannot(`“${scene.step.name}” is the last step.`);
      return run(id === "next" ? "Next step" : "Previous step", "", { do: "step", by });
    }
    case "replay":
      if (!scene.step) return cannot("There’s no animation here to play.");
      return now.calm ? cannot("Your device asks for less motion, so Ova keeps to still steps.") : confirm(`Play “${scene.step.name}”`, "", { do: "replay" });
    case "whole":
    case "reset":
      return scene.kind === "motion" ? cannot("The animation already shows its full picture.") : confirm(id === "whole" ? "Show the whole picture" : "Reset the view", "Back to the first view.", { do: "reset" });
    case "front":
      return scene.kind === "3d" ? confirm("See it from the front", "From the front.", { do: "turn", to: "front" }) : cannot("Only the 3D model can turn.");
    case "turn": {
      if (scene.kind !== "3d") return scene.can3d ? confirm("Open the 3D model, which can turn", "This is the 3D model. Say “turn it around” again to turn it.", { do: "solid", targetId: null }) : cannot("This picture is flat, so it can’t turn. Only the IUDs and the anatomy model are in 3D.");
      // The back of a cut-open body shows nothing useful, so it turns part way.
      const to = scene.view === "object" ? "back" : "angled";
      return confirm(to === "back" ? "See it from the back" : "See it at an angle", to === "back" ? "From the back." : "At an angle.", { do: "turn", to });
    }
    case "solid":
      return scene.kind === "3d" ? cannot("The 3D model is already open.") : scene.can3d ? confirm("Open the 3D model", "This is the 3D model.", { do: "solid", targetId: scene.part && scene.solidParts.some((p) => p.id === scene.part!.id) ? scene.part.id : null }) : cannot("There’s no 3D model for this one. Only the IUDs and the anatomy model are in 3D.");
    case "flat":
      return scene.kind === "2d" ? cannot("This is already the 2D drawing.") : confirm("Show the 2D drawing", "This is the 2D drawing.", { do: "flat" });
    case "focus": {
      if (scene.kind !== "3d" && !scene.can3d) return cannot("This picture stays at one size. Your browser’s zoom still works.");
      const pool = scene.kind === "3d" ? scene.parts : scene.solidParts.map((p) => ({ ...p, here: true, told: false }));
      const found = part ? matchParts(part, pool) : pool.filter((p) => p.id === scene.part?.id);
      const focus = (p: ScenePartInfo) => (scene.kind === "3d" ? act(scene, id, `Focus ${lower(p.name)}`, `${p.name}, closer up.`, { do: "focus", targetId: p.id }) : act(scene, id, `Show ${lower(p.name)} in 3D`, `${p.name}, in 3D.`, { do: "solid", targetId: p.id }));
      if (found.length === 1) return { state: "confirm", act: focus(found[0]) };
      const options = (found.length ? found : pool.filter((p) => p.here)).map(focus);
      return { state: "choose", message: part && !found.length ? `This model has no part called “${part.slice(0, 40)}”. Which of these?` : "Which part?", options };
    }
  }
  return null;
}
