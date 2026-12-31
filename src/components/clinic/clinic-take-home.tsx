"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { HandoffReply } from "@/app/api/handoff/route";
import type { Effects } from "@/lib/content/effectiveness";
import type { MethodId } from "@/lib/content/ids";
import type { Library } from "@/lib/content/schema";
import { getMethod } from "@/lib/content/selectors";
import { guidePath } from "@/lib/handoff/links";
import type { Blocker } from "@/lib/handoff/release";
import { SAMPLE, SAMPLE_URL } from "@/lib/handoff/sample";
import { buildTakeHome, type PlainGuides } from "@/lib/handoff/take-home";
import { Icon } from "../icons";
import { QrCode } from "./qr-code";
import { TakeHomeGuide } from "./take-home-guide";

/** Where a handout leads, once it is allowed to lead anywhere. */
type Ready = { url: string; library: string; printPath: string };

/** Local development only: the bundler drops this from a public build. */
const canSample = process.env.NODE_ENV === "development";

export function ClinicTakeHome({ library, effects, ids, plain }: { library: Library; effects: Effects; ids: MethodId[]; plain: PlainGuides | null }) {
  const [reply, setReply] = useState<HandoffReply | "checking" | "failed">("checking");
  const [sample, setSample] = useState(false);
  const flight = useRef<AbortController | null>(null);

  /** Asked on opening, and again just before anything is copied, shown or printed. */
  const check = useCallback(async (): Promise<Ready | null> => {
    flight.current?.abort();
    const abort = new AbortController();
    flight.current = abort;
    try {
      const response = await fetch("/api/handoff", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids }), signal: abort.signal, cache: "no-store" });
      const next = (await response.json()) as HandoffReply;
      if (abort.signal.aborted) return null;
      if (!response.ok) throw new Error();
      setReply(next);
      return readyFrom(next, ids);
    } catch {
      if (!abort.signal.aborted) setReply("failed");
      return null;
    }
  }, [ids]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the answer comes from the server
    void check();
    return () => flight.current?.abort();
  }, [check]);

  const draft = useMemo(() => buildTakeHome(library, ids, null, plain, effects), [library, ids, plain, effects]);
  const ready = typeof reply === "object" ? readyFrom(reply, ids) : null;
  // Once allowed, the preview is the very guide the patient would open.
  const shown = sample ? SAMPLE : ready && typeof reply === "object" ? reply.guide : draft;
  if (!shown) return null;

  return (
    <div className="clinic-page clinic-handoff">
      <div className="clinic-share">
        <h1 className="title-display">Take-home guide</h1>
        <p className="mt-2">Look it over together first. It holds only the guide, never anything about this visit.</p>
        {sample ? (
          <>
            <p className="mt-4 border-l-[4px] border-warning pl-4 font-medium">Sample for testing. This address is made up and leads nowhere.</p>
            <Share key="sample" ready={{ url: SAMPLE_URL, library: "https://ova-sample.example/", printPath: "/take-home/sample" }} recheck={null} />
            <button type="button" onClick={() => setSample(false)} className="link-action mt-2">
              <Icon name="back" /> Back to the real guide
            </button>
          </>
        ) : ready ? (
          <Share key={ready.url} ready={ready} recheck={check} />
        ) : (
          <Locked reply={reply} library={library} onRetry={() => (setReply("checking"), void check())} onSample={canSample ? () => setSample(true) : null} />
        )}
      </div>
      <div className="clinic-paper" aria-label="Preview" role="region">
        <TakeHomeGuide guide={shown} preview />
      </div>
    </div>
  );
}

/** The public address has to be the one this page is running at, or it is unproven. */
function readyFrom(reply: HandoffReply, ids: MethodId[]): Ready | null {
  const printPath = guidePath(ids);
  if (!reply.url || !reply.origin || !printPath || reply.blockers.length > 0) return null;
  return reply.origin === window.location.origin && reply.url === reply.origin + printPath ? { url: reply.url, library: `${reply.origin}/birth-controls`, printPath } : null;
}

function Locked({ reply, library, onRetry, onSample }: { reply: HandoffReply | "checking" | "failed"; library: Library; onRetry: () => void; onSample: (() => void) | null }) {
  if (reply === "checking") return <p className="mt-4 text-ink-soft">Checking whether this can be shared…</p>;
  const name = (b: Blocker) => (b.methodId ? getMethod(library, b.methodId)?.displayDraft.title : "This guide");
  const why: Record<Blocker["code"], (b: Blocker) => string> = {
    "no-release": () => "No take-home guide has been approved yet. A licensed clinician has to review the guides first.",
    changed: () => "The guides have changed since they were approved, so they need approving again.",
    "not-published": (b) => `${name(b)}: not approved for taking home.`,
    withdrawn: (b) => `${name(b)}: withdrawn.`,
    expired: (b) => `${name(b)}: its approval has run out.`,
    "not-yet": (b) => `${name(b)}: its approval has not started yet.`,
    "no-origin": () => "No public web address is set up for patients to open.",
  };
  const reasons = reply === "failed" ? ["Ova couldn’t check this guide just now."] : reply.blockers.length ? reply.blockers.map((b) => why[b.code](b)) : ["This copy of Ova isn’t running at its public address, so a link can’t be confirmed."];
  return (
    <div data-handoff="locked" className="mt-4">
      <div className="border-l-[4px] border-warning pl-4">
        <h2 className="font-semibold">This can’t be shared yet</h2>
        <ul className="mt-1 space-y-1">
          {reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        {["Show QR code", "Copy link", "Print or save as PDF"].map((label) => (
          <button key={label} type="button" disabled className="btn btn-quiet cursor-not-allowed! opacity-55">
            {label}
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-6">
        <button type="button" onClick={onRetry} className="link-action">
          Check again
        </button>
        {onSample && (
          <button type="button" onClick={onSample} className="link-action">
            Try the handoff with a sample
          </button>
        )}
      </div>
    </div>
  );
}

function Share({ ready, recheck }: { ready: Ready; recheck: (() => Promise<Ready | null>) | null }) {
  const [plain, setPlain] = useState(false);
  const [code, setCode] = useState(false);
  const [said, setSaid] = useState("");
  const url = plain ? ready.library : ready.url;
  const picture = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (code) picture.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [code]);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);
  /** Approval can be withdrawn while the screen is open, so ask once more. */
  const allowed = async () => !recheck || ((await recheck()) !== null && alive.current);

  const copy = async () => {
    if (!(await allowed())) return;
    try {
      await navigator.clipboard.writeText(url);
      if (alive.current) setSaid("Link copied. Ova can’t clear it from this device’s clipboard later.");
    } catch {
      if (alive.current) setSaid("Copying isn’t allowed here. The address is written above.");
    }
  };
  const print = async () => {
    if (!(await allowed())) return;
    document.querySelectorAll("[data-print-frame]").forEach((f) => f.remove());
    // Prints the patient's own page, which checks its approval again.
    const frame = document.createElement("iframe");
    frame.dataset.printFrame = "";
    frame.title = "Take-home guide for printing";
    frame.className = "clinic-print-frame";
    frame.src = ready.printPath;
    frame.onload = () => {
      const page = frame.contentWindow;
      const look = (tries: number) => {
        if (!frame.isConnected || !page) return;
        const found = page.document.querySelector("[data-handout]")?.getAttribute("data-handout");
        if (!found) return tries > 0 ? void window.setTimeout(() => look(tries - 1), 100) : setSaid("The guide didn’t open for printing. Try again.");
        if (found === "none") {
          frame.remove();
          return setSaid("This guide is no longer available to print.");
        }
        page.addEventListener("afterprint", () => frame.remove());
        page.focus();
        page.print();
      };
      look(80);
    };
    document.body.append(frame);
  };

  return (
    <div data-handoff="ready" className="mt-4">
      <fieldset>
        <legend className="font-semibold">Which link?</legend>
        {(
          [
            [false, "This guide", "The address names the method."],
            [true, "All of Ova’s guides", "The address doesn’t name a method, if they’d rather keep that private."],
          ] as const
        ).map(([value, label, note]) => (
          <label key={label} className="mt-2 flex min-h-[48px] cursor-pointer items-start gap-3 rounded-control border-[1.5px] border-control px-4 py-2.5 has-checked:border-action has-checked:bg-action/8">
            <input type="radio" name="handoff-link" checked={plain === value} onChange={() => (setPlain(value), setCode(false), setSaid(""))} className="mt-1 size-5 shrink-0 accent-action" />
            <span>
              <span className="block font-semibold">{label}</span>
              <span className="text-base text-ink-soft">{note}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <p className="mt-3">
        Opens: <span data-handoff-url className="font-semibold">
          {/* Lines may break after a slash or a hyphen, never inside a word. */}
          {url.split(/(?<=[/-])/).map((part, i) => (
            <Fragment key={i}>
              {part}
              <wbr />
            </Fragment>
          ))}
        </span>
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button type="button" aria-expanded={code} onClick={async () => (code ? setCode(false) : (await allowed()) && setCode(true))} className="btn btn-primary">
          {code ? "Hide QR code" : "Show QR code"}
        </button>
        <button type="button" onClick={copy} className="btn btn-quiet">
          Copy link
        </button>
        {!plain && (
          <button type="button" onClick={print} className="btn btn-quiet">
            <Icon name="print" /> Print or save as PDF
          </button>
        )}
      </div>
      <p role="status" className="mt-2 min-h-[1.6em]">
        {said}
      </p>
      {code && (
        <div ref={picture} className="scroll-mb-6 scroll-mt-40">
          <QrCode url={url} className="mt-2 w-full max-w-[min(20rem,60dvh)] rounded-control" />
        </div>
      )}
    </div>
  );
}
