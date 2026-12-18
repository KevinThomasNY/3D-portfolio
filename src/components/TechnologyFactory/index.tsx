import {
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from "react";
import {
  HiArrowLeft,
  HiArrowRight,
  HiOutlineExternalLink,
  HiPause,
  HiPlay,
  HiX,
} from "react-icons/hi";
import useMediaQuery from "../../hooks/useMediaQuery";
import { MEDIA_QUERY } from "../../constants";
import { THEME } from "../../theme";
import ExternalLink from "../ExternalLink";
import { jobs, wrap } from "./jobs";
import {
  ASSET_VERSION,
  BAKED_SIZE,
  FACTORY_ASSET_DIR,
  HD_BAKED_WIDTH,
  HIT_PAD,
} from "./constants";
import type { Player } from "./player";
import type { Channel, QrBox, StagePoint } from "./types";
import type { ThemeProps } from "../../types";

// An active drag on the dial, started by one pointer.
interface DialDrag {
  id: number;
  x: number;
  width: number;
  direction: number;
}

// Dial direction for each key that steps through the showcase.
const DIAL_KEYS: Partial<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowDown: -1,
  ArrowRight: 1,
  ArrowUp: 1,
  Enter: 1,
  " ": 1,
};

// Keys that jump straight to the first or last showcase.
const DIAL_JUMPS: Partial<Record<string, { job: number; direction: number }>> =
  {
    Home: { job: 0, direction: -1 },
    End: { job: jobs.length - 1, direction: 1 },
  };

// Dial drag, in fractions of the dial's width unless noted.
const DIAL_DRAG = {
  // A tap left of this point steps back, anywhere else steps forward.
  backZone: 0.38,
  // Turn per width dragged, and the furthest the dial turns.
  gain: 1.4,
  maxTurn: 0.58,
  // A drag shorter than this, in pixels, counts as a tap.
  tapSlopPx: 8,
} as const;

// Distances from the viewport, in pixels, at which the poster appears and
// the live player starts loading.
const APPROACH_PX = { poster: 600, player: 200 } as const;

const POINTER_CURSOR = "pointer";
// The QR outline sits this far outside the code.
const OUTLINE_INSET_PX = 3;

const POSTER_DIR = `${FACTORY_ASSET_DIR}/posters`;
// Where the pause key sits in the poster, in poster pixels.
const POSTER_KEY = { left: 172, top: 510, width: 136, height: 54 } as const;

function percentOf(part: number, whole: number): string {
  return `${(part / whole) * 100}%`;
}

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-green";
const hit =
  "absolute top-[81.5%] h-[10%] min-h-[44px] -translate-x-1/2 -translate-y-1/2 rounded-lg " +
  focus;
const arrow =
  "inline-flex h-11 min-w-[44px] items-center justify-center gap-2 rounded-full border border-gray-300 text-sm font-medium motion-safe:transition motion-safe:duration-150 motion-safe:ease-out motion-safe:active:scale-95 hover:border-accent-green hover:bg-white dark:border-gray-600 dark:hover:border-accent-green dark:hover:bg-dark-card sm:px-4 " +
  focus;

// Latch each threshold once. Scrolling out of view suspends the player but
// keeps its exact pose, avoiding a second model load on return.
function useApproach(stage: RefObject<HTMLElement>, distance: number) {
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!window.IntersectionObserver) {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect();
          setNear(true);
        }
      },
      { rootMargin: distance + "px 0px" }
    );
    observer.observe(stage.current!);
    return () => observer.disconnect();
  }, [stage, distance]);
  return near;
}

export default function TechnologyFactory({ theme }: ThemeProps) {
  const stage = useRef<HTMLDivElement>(null);
  const caption = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<Player | null>(null);
  const drag = useRef<DialDrag | null>(null);
  const outline = useRef<HTMLSpanElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const droneOver = useRef(false);
  const [qrJob, setQrJob] = useState<number | null>(null);
  const [job, setJob] = useState(0);
  const [paused, setPaused] = useState(false);
  const [live, setLive] = useState(false);
  const [failed, setFailed] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const reduced = useMediaQuery(MEDIA_QUERY.ReducedMotion);
  const near = useApproach(stage, APPROACH_PX.poster);
  const load = useApproach(stage, APPROACH_PX.player);
  const still = reduced || failed;
  const enabled = load && !still;
  const active = enabled && live;
  const current = jobs[job];
  const intent = useRef({ job, paused, theme });
  useEffect(() => {
    intent.current = { job, paused, theme };
    player.current?.setTheme(theme);
  }, [job, paused, theme]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const fail = () => {
      if (!cancelled) setFailed(true);
    };
    import("./player")
      .then(({ createPlayer }) => {
        if (cancelled) return;
        player.current = createPlayer(canvas.current!, {
          ...intent.current,
          onJob: setJob,
          onQr: showOutline,
          onDrone: showDrone,
          onReady: () => setLive(true),
          onFailure: fail,
        });
      })
      .catch(fail);
    return () => {
      cancelled = true;
      player.current?.dispose();
      player.current = null;
      setLive(false);
    };
  }, [enabled]);

  function toggle() {
    setPaused(!paused);
    player.current?.setPaused(!paused);
  }
  function select(index: number, direction: number) {
    const next = wrap(index);
    setJob(next);
    setAnnouncement(jobs[next].title + ", " + jobs[next].stack);
    player.current?.select(next, direction, caption.current);
  }
  function step(direction: number) {
    select(job + direction, direction);
  }
  function effect(channel: Channel, value: number) {
    player.current?.effect(channel, value);
  }
  function highlight(channel: Channel) {
    return {
      onPointerEnter: (e: PointerEvent<HTMLElement>) => {
        if (e.pointerType === "mouse") effect(channel, 1);
      },
      onPointerLeave: () => effect(channel, 0),
      onFocus: (e: FocusEvent<HTMLElement>) => {
        if (e.currentTarget.matches(":focus-visible")) effect(channel, 1);
      },
      onBlur: () => effect(channel, 0),
    };
  }
  function startDrag(e: PointerEvent<HTMLElement>) {
    if (drag.current || e.button !== 0 || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { left, width } = e.currentTarget.getBoundingClientRect();
    drag.current = {
      id: e.pointerId,
      x: e.clientX,
      width,
      direction: e.clientX < left + width * DIAL_DRAG.backZone ? -1 : 1,
    };
    effect("wheel", 1);
  }
  function moveDrag(e: PointerEvent<HTMLElement>) {
    const grip = drag.current;
    if (grip?.id !== e.pointerId) return;
    const turn = ((e.clientX - grip.x) * DIAL_DRAG.gain) / grip.width;
    effect(
      "turn",
      Math.max(-DIAL_DRAG.maxTurn, Math.min(DIAL_DRAG.maxTurn, turn))
    );
  }
  function endDrag(e: PointerEvent<HTMLElement>) {
    const grip = drag.current;
    if (grip?.id !== e.pointerId) return;
    const dx = e.clientX - grip.x;
    drag.current = null;
    step(Math.abs(dx) > DIAL_DRAG.tapSlopPx ? Math.sign(dx) : grip.direction);
  }
  function resetDrag() {
    drag.current = null;
    effect("turn", 0);
    effect("wheel", 0);
  }
  function onDialKey(e: KeyboardEvent<HTMLElement>) {
    const direction = DIAL_KEYS[e.key];
    const jump = DIAL_JUMPS[e.key];
    if (!direction && !jump) return;
    e.preventDefault();
    if (direction) step(direction);
    else if (jump) select(jump.job, jump.direction);
  }
  // Easter egg: the tiny carton QR outlines on hover and opens a scannable copy.
  function showOutline(box: QrBox | null) {
    const el = outline.current;
    if (!el || !stage.current) return;
    stage.current.style.cursor = box || droneOver.current ? POINTER_CURSOR : "";
    el.style.opacity = box ? "1" : "0";
    if (!box) return;
    el.style.left = `calc(${box.x * 100}% - ${OUTLINE_INSET_PX}px)`;
    el.style.top = `calc(${box.y * 100}% - ${OUTLINE_INSET_PX}px)`;
    el.style.width = `calc(${box.width * 100}% + ${OUTLINE_INSET_PX * 2}px)`;
    el.style.height = `calc(${box.height * 100}% + ${OUTLINE_INSET_PX * 2}px)`;
  }
  // Easter egg: the drone reacts to a click. Only reported with drone life on.
  function showDrone(over: boolean) {
    droneOver.current = over;
    if (!stage.current) return;
    const qr = outline.current?.style.opacity === "1";
    stage.current.style.cursor = over || qr ? POINTER_CURSOR : "";
  }
  function stagePoint(e: MouseEvent<HTMLElement>): StagePoint {
    const rect = stage.current!.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    };
  }
  function probe(e: PointerEvent<HTMLElement>) {
    if (!active || drag.current || e.pointerType !== "mouse") return;
    player.current?.probe(stagePoint(e));
  }
  function openQr(e: MouseEvent<HTMLElement>) {
    if (!active) return;
    // Touch has no hover, so allow a slightly larger tap target there.
    const mouse = stage.current!.style.cursor === POINTER_CURSOR;
    const box = player.current?.qrAt(
      stagePoint(e),
      mouse ? HIT_PAD.qr.mouse : HIT_PAD.qr.touch
    );
    if (!box || box.job < 0) {
      player.current?.poke?.(
        stagePoint(e),
        mouse ? HIT_PAD.drone.mouse : HIT_PAD.drone.touch
      );
      return;
    }
    setQrJob(box.job);
    dialog.current?.showModal();
  }
  function glance(e: PointerEvent<HTMLElement>) {
    if (!active || paused || drag.current || e.pointerType !== "mouse") return;
    player.current?.look(stagePoint(e));
  }
  const poster = `${POSTER_DIR}/${job}-${theme}`;
  const posterVersion = `?v=${ASSET_VERSION.poster}`;
  const PlayIcon = paused ? HiPlay : HiPause;
  const label = paused ? "Resume" : "Pause";
  return (
    <section
      aria-label="Technology showcase"
      className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-4 px-4 pb-24 text-gray-900 dark:text-white sm:grid-cols-[minmax(0,1fr)_auto]"
    >
      <div
        ref={caption}
        className="md:grid md:grid-cols-[auto_1fr] md:items-center md:gap-x-5"
      >
        <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-widest text-gray-600 dark:text-gray-300 md:row-span-2 md:w-24 md:flex-col md:items-start md:gap-1 md:border-r md:border-accent-green">
          <span>{current.href ? "Project" : "Skills"}</span>
          <span className="h-px w-8 bg-accent-green md:hidden" />
          <span className="tabular-nums">
            0{job + 1} / 0{jobs.length}
          </span>
        </div>
        <h2 className="-my-1 flex min-h-[44px] items-center text-lg font-semibold leading-6 md:text-xl">
          {current.href ? (
            <ExternalLink
              className={
                "inline-flex min-h-[44px] items-center gap-2 rounded hover:underline " +
                focus
              }
              href={current.href}
              aria-label={current.title + " on GitHub (opens in a new tab)"}
            >
              {current.title}
              <HiOutlineExternalLink
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-green-700 dark:text-accent-green"
              />
            </ExternalLink>
          ) : (
            current.title
          )}
        </h2>
        <p className="text-sm text-gray-600 dark:text-gray-300">
          {current.stack}
        </p>
        <span role="status" className="sr-only">
          {announcement}
        </span>
      </div>

      <div
        ref={stage}
        className="relative isolate aspect-[832/440] w-full overflow-hidden rounded-xl bg-gray-200 dark:bg-dark-card sm:col-span-2 sm:row-start-2"
        onPointerMove={(e) => {
          glance(e);
          probe(e);
        }}
        onPointerLeave={() => {
          player.current?.look(null);
          player.current?.probe(null);
        }}
        onClick={openQr}
      >
        {enabled && (
          <canvas
            ref={canvas}
            aria-hidden="true"
            className={
              "absolute inset-0 h-full w-full " +
              (active ? "opacity-100" : "opacity-0")
            }
          />
        )}
        {near && !active && (
          <img
            key={job + theme}
            alt={current.title + " technology assembly line"}
            sizes="(min-width: 1152px) 1120px, calc(100vw - 32px)"
            srcSet={`${poster}.webp${posterVersion} ${BAKED_SIZE.width}w, ${poster}-hd.webp${posterVersion} ${HD_BAKED_WIDTH}w`}
            src={`${poster}.webp${posterVersion}`}
            width={BAKED_SIZE.width}
            height={BAKED_SIZE.height}
            className="absolute inset-0 h-full w-full"
          />
        )}
        {/* The poster's original key says Pause. Match its state even when
            there is no renderer, using the same crop from the studio render. */}
        {near && !active && (still || paused) && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute"
            style={{
              left: percentOf(POSTER_KEY.left, BAKED_SIZE.width),
              top: percentOf(POSTER_KEY.top, BAKED_SIZE.height),
              width: percentOf(POSTER_KEY.width, BAKED_SIZE.width),
              height: percentOf(POSTER_KEY.height, BAKED_SIZE.height),
              backgroundImage: `url(${POSTER_DIR}/keys.webp?v=${ASSET_VERSION.posterKeys})`,
              backgroundSize: "200% 200%",
              backgroundPosition: `${still ? "right" : "left"} ${
                theme === THEME.Dark ? "top" : "bottom"
              }`,
            }}
          />
        )}
        {active && (
          <span
            ref={outline}
            aria-hidden="true"
            className="pointer-events-none absolute rounded-[3px] border border-accent-green/70 opacity-0 shadow-[0_0_6px_rgba(63,207,142,0.35)] motion-safe:transition-opacity motion-safe:duration-150"
          />
        )}
        {!still && (
          <button
            type="button"
            aria-label={label + " conveyor"}
            title={label}
            className={hit + " left-[19.23%] w-[11.2%] min-w-[44px]"}
            {...highlight("key")}
            onPointerDown={() => effect("press", 1)}
            onPointerUp={() => effect("press", 0)}
            onPointerCancel={() => effect("press", 0)}
            onPointerLeave={() => {
              effect("press", 0);
              effect("key", 0);
            }}
            onClick={toggle}
          />
        )}
        <div
          role="slider"
          tabIndex={0}
          aria-label="Showcase selector"
          aria-valuemin={1}
          aria-valuemax={jobs.length}
          aria-valuenow={job + 1}
          aria-valuetext={current.title}
          title="Drag or tap to switch technologies"
          className={
            hit +
            " left-[82.93%] w-[16%] min-w-[74px] cursor-grab touch-pan-y select-none active:cursor-grabbing"
          }
          {...highlight("wheel")}
          onKeyDown={onDialKey}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={resetDrag}
          onLostPointerCapture={resetDrag}
          onClick={(e) => {
            if (e.detail === 0) step(1);
          }}
        />
      </div>

      <div className="flex items-center justify-between gap-2 sm:col-start-2 sm:row-start-1">
        {still ? (
          <span className="text-sm text-gray-600 dark:text-gray-300">
            Still preview
          </span>
        ) : (
          <button
            type="button"
            onClick={toggle}
            className={
              "inline-flex h-11 min-w-[108px] items-center justify-center gap-2 rounded-full bg-accent-green px-4 text-sm font-semibold text-gray-900 hover:bg-dark-green " +
              focus
            }
          >
            <PlayIcon aria-hidden="true" className="h-5 w-5" />
            {label}
          </button>
        )}
        <div className="flex gap-2">
          <button
            className={arrow}
            aria-label="Previous showcase"
            type="button"
            onClick={() => step(-1)}
          >
            <HiArrowLeft aria-hidden="true" className="h-4 w-4" />
            <span className="hidden lg:inline">Previous</span>
          </button>
          <button
            className={arrow}
            aria-label="Next showcase"
            type="button"
            onClick={() => step(1)}
          >
            <span className="hidden lg:inline">Next</span>
            <HiArrowRight aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      </div>

      <dialog
        ref={dialog}
        aria-label="Scan QR code"
        onClose={() => setQrJob(null)}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current!.close();
        }}
        className="m-auto rounded-2xl outline-none border border-gray-200 bg-white p-0 text-gray-900 shadow-xl backdrop:bg-black/50 dark:border-gray-700 dark:bg-dark-card dark:text-white"
      >
        {qrJob !== null && (
          <div className="relative flex w-64 flex-col items-center gap-3 px-6 pb-6 pt-14">
            <button
              type="button"
              aria-label="Close"
              onClick={() => dialog.current!.close()}
              className={
                "absolute right-2 top-2 inline-flex h-9 w-9 items-center justify-center rounded-full text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white " +
                focus
              }
            >
              <HiX aria-hidden="true" className="h-5 w-5" />
            </button>
            <img
              src={`${FACTORY_ASSET_DIR}/qr/${qrJob}.svg`}
              alt={"QR code for " + jobs[qrJob].title}
              width="200"
              height="200"
              className="h-[200px] w-[200px] rounded-lg bg-white"
            />
            <p className="text-sm font-semibold">{jobs[qrJob].title}</p>
            <ExternalLink
              href={jobs[qrJob].labelHref ?? jobs[qrJob].href}
              className={
                "-mt-2 rounded text-xs text-gray-500 hover:text-green-700 hover:underline dark:text-gray-400 dark:hover:text-accent-green " +
                focus
              }
            >
              Open on {jobs[qrJob].href ? "GitHub" : "LinkedIn"}
            </ExternalLink>
          </div>
        )}
      </dialog>
    </section>
  );
}
