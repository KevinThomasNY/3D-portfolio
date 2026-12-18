import {
  AnimationMixer,
  LoopOnce,
  MathUtils,
  OrthographicCamera,
  Scene,
  Vector3,
  WebGLRenderer,
  type Box3,
  type Group,
  type Material,
  type Object3D,
  type Source,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { createResolution, type Resolution } from "./resolution";
import { createStudio, type Studio } from "./studio";
import { createTransition, type Transition } from "./transition";
import { createDroneLife, type DroneLife } from "./drone";
import { features } from "./features";
import { jobs, wrap } from "./jobs";
import {
  ASSET_VERSION,
  FACTORY_ASSET_DIR,
  HIT_PAD,
  MODEL_NODE,
  TAKE_FPS,
  TAKE_FRAMES_PER_MS,
} from "./constants";
import type { Channel, Pose, QrBox, StagePoint } from "./types";
import type { Theme } from "../../theme";
import { isMesh, isSkinnedMesh } from "../../utils/sceneGraph";

export interface PlayerOptions {
  job: number;
  paused: boolean;
  theme: Theme;
  onJob: (job: number) => void;
  onReady: () => void;
  onFailure: () => void;
  onQr?: (box: QrBox | null) => void;
  onDrone?: (over: boolean) => void;
}

// Anything releaseModel frees: geometries, materials, skeletons and textures.
interface Releasable {
  dispose(): void;
  source?: Source;
}

interface Point3 {
  x: number;
  y: number;
  z: number;
}

// Stage-fraction rectangle that a box covers on screen.
interface ScreenBounds {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

// Frames into each job: where a selected job starts (seven seconds in), and
// the still hold during which the drone watches the visitor.
const SHOWCASE_SECONDS = 7;
const SHOWCASE = SHOWCASE_SECONDS * TAKE_FPS;
const HOLD_START = 196;
const HOLD_END = 270;

// Narrow screens draw fewer frames per second.
const MOBILE_MAX_WIDTH = 640;
const RENDER_FPS = { mobile: 24, desktop: 30 } as const;
const MS_PER_SECOND = 1000;
// A frame may run this many milliseconds early and still be drawn.
const FRAME_SLACK_MS = 1;
// Keep the mixer just inside the clip, so its last frame never clamps.
const LAST_FRAME_MARGIN = 1.001;

const CAMERA = {
  left: -0.416,
  right: 0.416,
  top: 0.22,
  bottom: -0.22,
  near: 0.05,
  far: 4,
  position: [0.376, 0.613638, 1.931852],
  tilt: -Math.PI / 12,
} as const;

// The pause key sinks this far when pressed.
const KEY = { restZ: 0.087, travel: 0.0026 } as const;
// Below this depth the carton sits inside the dark recess.
const CARTON_HIDDEN_Z = -0.023;
// Vertical hit padding scales with the stage's aspect ratio (about 1.9),
// so the margin around the QR is even on screen.
const QR_PAD_ASPECT = 1.9;
// The drone's body and fans, in its local space.
const DRONE_BOUNDS = {
  min: { x: -0.046, y: -0.014, z: -0.018 },
  max: { x: 0.046, y: 0.034, z: 0.024 },
} as const;
// Eye offset toward the pointer, from where the drone sits on the stage.
const GAZE = {
  centerX: 0.325,
  centerY: 0.42,
  gainX: 0.014,
  gainY: 0.006,
  maxX: 0.0038,
  maxY: 0.0017,
} as const;
// With drone life, it watches the visitor while this much on its dock.
const PERCH_WATCH_THRESHOLD = 0.01;
// Each frame the pose moves this fraction of the way to its target, and
// snaps once within tolerance.
const POSE_EASING = {
  rate: 0.48,
  turnRate: 0.33,
  eyeTolerance: 0.00008,
  controlTolerance: 0.012,
} as const;

function isHolding(local: number): boolean {
  return local >= HOLD_START && local < HOLD_END;
}

function releaseModel(root: Object3D) {
  const resources = new Set<Releasable>();
  root.traverse((part) => {
    if (!isMesh(part)) return;
    resources.add(part.geometry);
    resources.add(part.material as Material);
    if (isSkinnedMesh(part) && part.skeleton) resources.add(part.skeleton);
    for (const value of Object.values(part.material)) {
      if (value?.isTexture) resources.add(value);
    }
  });
  for (const resource of resources) {
    resource.dispose();
    resource.source?.data?.close?.();
  }
}

// A player owns exactly one canvas. React only receives changes to the caption
// and loading state. Animation and hover do not update the component tree.
export function createPlayer(
  canvas: HTMLCanvasElement,
  {
    job,
    paused,
    theme,
    onJob,
    onReady,
    onFailure,
    onQr,
    onDrone,
  }: PlayerOptions
) {
  const mobile = window.innerWidth < MOBILE_MAX_WIDTH;
  const fps = mobile ? RENDER_FPS.mobile : RENDER_FPS.desktop;
  const interval = MS_PER_SECOND / fps;
  // These are assigned in open() and only used once the model is ready.
  let resolution: Resolution;
  const scene = new Scene();
  const camera = new OrthographicCamera(
    CAMERA.left,
    CAMERA.right,
    CAMERA.top,
    CAMERA.bottom,
    CAMERA.near,
    CAMERA.far
  );
  camera.position.set(...CAMERA.position);
  camera.rotation.x = CAMERA.tilt;

  let renderer: WebGLRenderer,
    mixer: AnimationMixer,
    root: Group,
    studio: Studio,
    transition: Transition,
    eyes: Object3D,
    key: Object3D;
  let ready = false,
    presented = false,
    disposed = false,
    visible = false;
  let endFrame: number;
  let frame = jobs[job].start + SHOWCASE;
  let raf = 0,
    previous = 0,
    due = 0,
    wake = 0,
    holdStart = 0;
  let pointer: StagePoint | null = null;
  // The carton QR is a small easter egg. Track it against the last drawn frame.
  let probe: StagePoint | null = null,
    hovered: QrBox | null = null,
    carton: Object3D | undefined;
  const labels: Object3D[] = [];
  const corner = new Vector3();
  // Drone personality (features.droneLife). Null keeps the original drone.
  let life: DroneLife | null = null,
    lifeTimer = 0,
    droneOver = false;
  const pose: Pose = { x: 0, y: 0, key: 0, wheel: 0, turn: 0, press: 0 };
  const target: Pose = { ...pose };
  const channels = Object.keys(target) as Channel[];
  const controller = new AbortController();
  const { signal } = controller;

  function canDraw() {
    return ready && visible && !document.hidden && !disposed;
  }
  // Frames since the current job started.
  function localFrame() {
    return frame - jobs[job].start;
  }
  function draw() {
    mixer.setTime(Math.min(frame, endFrame - LAST_FRAME_MARGIN) / TAKE_FPS);
    const x = eyes.position.x,
      y = eyes.position.y;
    const local = localFrame();
    if (life) life.apply(frame, performance.now(), pose, paused);
    else if (isHolding(local)) {
      eyes.position.x += pose.x;
      eyes.position.y += pose.y;
    }
    key.position.z = KEY.restZ - pose.press * KEY.travel;
    studio.update(frame, local, paused, pose.key, pose.wheel, pose.turn);
    renderer.render(scene, camera);
    if (life) life.restore();
    eyes.position.x = x;
    eyes.position.y = y;
    report();
  }

  // Project the eight corners of a local box and return the stage-fraction
  // rectangle they cover in the last drawn frame.
  function screenBounds(
    min: Point3,
    max: Point3,
    object: Object3D
  ): ScreenBounds {
    let x0 = 1,
      x1 = 0,
      y0 = 1,
      y1 = 0;
    for (let i = 0; i < 8; i++) {
      corner
        .set(
          i & 1 ? max.x : min.x,
          i & 2 ? max.y : min.y,
          i & 4 ? max.z : min.z
        )
        .applyMatrix4(object.matrixWorld)
        .project(camera);
      const x = (corner.x + 1) / 2,
        y = (1 - corner.y) / 2;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    return { x0, x1, y0, y1 };
  }
  // Screen box of the visible QR in stage fractions, or null while the carton
  // is away, inside the dark recess or not yet drawn.
  function qrBox(): QrBox | null {
    if (!presented || !carton || carton.position.z < CARTON_HIDDEN_Z)
      return null;
    const label = labels.find((m) => m.visible);
    if (!label) return null;
    const { min, max }: Box3 = label.userData.qr;
    const { x0, x1, y0, y1 } = screenBounds(min, max, label);
    if (x1 <= 0 || x0 >= 1 || y1 <= 0 || y0 >= 1) return null;
    return {
      x: x0,
      y: y0,
      width: x1 - x0,
      height: y1 - y0,
      job: label.userData.job,
    };
  }
  function qrAt(
    position: StagePoint | null,
    pad: number = HIT_PAD.qr.mouse
  ): QrBox | null {
    if (!position) return null;
    const box = qrBox();
    if (!box) return null;
    const inside =
      position.x >= box.x - pad &&
      position.x <= box.x + box.width + pad &&
      position.y >= box.y - pad * QR_PAD_ASPECT &&
      position.y <= box.y + box.height + pad * QR_PAD_ASPECT;
    return inside ? box : null;
  }
  // Screen box of the drone's body and fans, like qrBox.
  function droneAt(position: StagePoint | null, pad = 0): boolean {
    if (!life || !presented || !position) return false;
    const { x0, x1, y0, y1 } = screenBounds(
      DRONE_BOUNDS.min,
      DRONE_BOUNDS.max,
      life.drone
    );
    return (
      position.x >= x0 - pad &&
      position.x <= x1 + pad &&
      position.y >= y0 - pad &&
      position.y <= y1 + pad
    );
  }
  function report() {
    if (life && onDrone) {
      const over = droneAt(probe);
      if (over !== droneOver) {
        droneOver = over;
        onDrone(over);
      }
    }
    if (!onQr || (!probe && !hovered)) return;
    const box = qrAt(probe);
    if (!box && !hovered) return;
    hovered = box;
    onQr(box);
  }
  function resize() {
    if (!resolution.fit()) return false;
    studio.upgrade(theme, () => {
      if (canDraw() && presented) draw();
    });
    return true;
  }

  // The timeline does not advance during a pause, tab switch or scroll away.
  // During the still showcase one timeout replaces the animation loop.
  function stop() {
    if (wake)
      frame = Math.min(
        jobs[job].start + HOLD_END,
        frame + (performance.now() - holdStart) * TAKE_FRAMES_PER_MS
      );
    clearTimeout(wake);
    clearTimeout(lifeTimer);
    cancelAnimationFrame(raf);
    raf = wake = due = previous = 0;
    resolution?.reset();
  }
  function schedule() {
    if (canDraw() && !raf) raf = requestAnimationFrame(tick);
  }
  // While the loop is idle in the showcase hold, wake it for the next blink.
  function rest() {
    clearTimeout(lifeTimer);
    if (!life || !wake || paused || !canDraw()) return;
    const now = performance.now();
    lifeTimer = setTimeout(schedule, Math.max(0, life.nextBlink() - now));
  }
  function hold(local: number) {
    previous = 0;
    holdStart = performance.now();
    wake = setTimeout(() => {
      wake = 0;
      frame = jobs[job].start + HOLD_END;
      due = 0;
      if (!life) pose.x = pose.y = target.x = target.y = 0;
      schedule();
    }, (HOLD_END - local) / TAKE_FRAMES_PER_MS);
  }
  function sync() {
    stop();
    if (!canDraw() || (!presented && paused)) return;
    resize();
    draw();
    if (!presented) {
      presented = true;
      onReady();
    }
    const local = localFrame();
    if (!paused && isHolding(local)) hold(local);
    if (
      transition.active ||
      (!paused && !wake) ||
      channels.some((k) => pose[k] !== target[k]) ||
      life?.busy(performance.now())
    )
      schedule();
    else rest();
  }

  function gaze() {
    // With drone life it watches the visitor whenever it sits on its dock.
    const watching = life
      ? life.perch(frame) > PERCH_WATCH_THRESHOLD
      : isHolding(localFrame());
    if (pointer && !paused && watching) {
      target.x = MathUtils.clamp(
        (pointer.x - GAZE.centerX) * GAZE.gainX,
        -GAZE.maxX,
        GAZE.maxX
      );
      target.y = MathUtils.clamp(
        (GAZE.centerY - pointer.y) * GAZE.gainY,
        -GAZE.maxY,
        GAZE.maxY
      );
    } else target.x = target.y = 0;
  }
  function tick(t: number) {
    raf = 0;
    if (!canDraw()) return;
    if (t + FRAME_SLACK_MS < due) {
      schedule();
      return;
    }
    due = due ? Math.max(t + FRAME_SLACK_MS, due + interval) : t + interval;
    if (!paused && !wake) {
      if (previous) {
        const delta = t - previous;
        resolution.sample(delta);
        if (disposed) return;
        frame += delta * TAKE_FRAMES_PER_MS;
      }
      previous = t;
      if (frame >= (jobs[job + 1]?.start ?? endFrame)) {
        job = wrap(job + 1);
        frame = jobs[job].start;
        onJob(job);
      }
      const local = localFrame();
      if (isHolding(local)) hold(local);
    }
    gaze();
    if (transition.active) transition.update(t, pose);
    let settling = transition.active;
    for (const channel of channels) {
      if (channel === "turn" && transition.turning) continue;
      const delta = target[channel] - pose[channel];
      const tolerance =
        channel === "x" || channel === "y"
          ? POSE_EASING.eyeTolerance
          : POSE_EASING.controlTolerance;
      if (Math.abs(delta) > tolerance) {
        pose[channel] +=
          delta *
          (channel === "turn" ? POSE_EASING.turnRate : POSE_EASING.rate);
        settling = true;
      } else pose[channel] = target[channel];
    }
    if (life?.busy(t)) settling = true;
    draw();
    if (settling || (!paused && !wake)) schedule();
    else rest();
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    stop();
    controller.abort();
    intersection?.disconnect();
    size?.disconnect();
    mixer?.stopAllAction();
    if (mixer) mixer.uncacheRoot(root);
    transition?.dispose();
    studio?.dispose();
    if (root) releaseModel(root);
    if (renderer) {
      renderer.dispose();
      renderer.forceContextLoss();
    }
  }
  function fail() {
    if (disposed) return;
    dispose();
    onFailure();
  }
  const intersection =
    window.IntersectionObserver &&
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
  if (intersection) intersection.observe(canvas);
  else visible = true;
  function resizeVisible() {
    if (canDraw() && presented && resize()) draw();
  }
  const size = new ResizeObserver(resizeVisible);
  size.observe(canvas);
  window.addEventListener("resize", resizeVisible, { signal });
  document.addEventListener("visibilitychange", sync, { signal });
  canvas.addEventListener("webglcontextlost", fail, { signal });

  async function open() {
    const context = canvas.getContext("webgl2", {
      antialias: true,
      // FramebufferTexture snapshots require an RGBA drawing buffer.
      alpha: true,
      powerPreference: "low-power",
    });
    if (!context) throw new Error("WebGL2 unavailable");
    renderer = new WebGLRenderer({ canvas, context, antialias: true });
    resolution = createResolution(renderer, canvas, fps, fail);
    resolution.fit();
    const tier = mobile ? "mobile" : "desktop";
    const response = await fetch(
      `${FACTORY_ASSET_DIR}/${tier}.glb?v=${ASSET_VERSION.model}`,
      { signal }
    );
    if (!response.ok) throw new Error("Failed to load factory model");
    const model = await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .parseAsync(await response.arrayBuffer(), "");
    if (disposed) {
      releaseModel(model.scene);
      return;
    }
    root = model.scene;
    scene.add(root);
    carton = root.getObjectByName(MODEL_NODE.Carton);
    eyes = root.getObjectByName(MODEL_NODE.Eyes)!;
    key = root.getObjectByName(MODEL_NODE.PauseKey)!;
    mixer = new AnimationMixer(root);
    const clip = model.animations[0];
    endFrame = Math.round(clip.duration * TAKE_FPS) + 1;
    const action = mixer.clipAction(clip);
    action.setLoop(LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    if (features.droneLife) {
      // Optional. Any problem here leaves the original drone in place.
      try {
        life = createDroneLife(root, mixer, endFrame);
      } catch {
        life = null;
      }
    }
    studio = createStudio(scene, root, canvas);
    root.traverse((m) => {
      if (!m.userData.qr) return;
      // Parts_<first frame>_<end frame>_Carton belongs to the job at that frame.
      const start = +m.name.split("_")[1];
      m.userData.job = jobs.findIndex((j) => j.start === start);
      labels.push(m);
    });
    transition = createTransition(scene, renderer);
    let current = theme;
    await studio.theme(current);
    if (disposed) return;
    await renderer.compileAsync(scene, camera);
    while (!disposed && theme !== current) {
      current = theme;
      await studio.theme(current);
    }
    if (disposed) return;
    ready = true;
    sync();
  }
  open().catch(fail);
  return {
    dispose,
    async setTheme(next: Theme) {
      if (theme === next) return;
      theme = next;
      if (!ready || disposed) return;
      try {
        if ((await studio.theme(theme)) && canDraw() && presented) {
          transition.clearFrame();
          draw();
        }
      } catch {
        if (next === theme) fail();
      }
    },
    select(index: number, direction: number, caption?: HTMLElement | null) {
      if (canDraw() && presented) {
        draw();
        transition.begin(direction, pose.turn, caption);
      }
      stop();
      job = index;
      frame = jobs[index].start + SHOWCASE;
      target.turn = 0;
      sync();
    },
    setPaused(value: boolean) {
      paused = value;
      pose.x = pose.y = target.x = target.y = 0;
      life?.pause(value, performance.now());
      pose.press = 1;
      target.press = 0;
      sync();
    },
    effect(channel: Channel, value: number) {
      if (!presented) return;
      if (channel === "turn" && value) transition.takeDial();
      target[channel] = value;
      schedule();
    },
    look(position: StagePoint | null) {
      pointer = position;
      if (wake) schedule();
    },
    // Hover tracking for the QR. Works while paused because it reads the
    // last drawn frame instead of requesting a new one.
    probe(position: StagePoint | null) {
      probe = position;
      report();
    },
    qrAt,
    droneAt,
    // Easter egg: a click on the drone makes it hop and grin.
    poke(position: StagePoint, pad: number) {
      // droneAt is only true while drone life is on.
      if (!droneAt(position, pad)) return false;
      if (life?.poke(performance.now())) schedule();
      return true;
    },
  };
}

export type Player = ReturnType<typeof createPlayer>;
