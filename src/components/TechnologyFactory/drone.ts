import {
  Euler,
  MathUtils,
  Quaternion,
  Vector3,
  type AnimationMixer,
  type Object3D,
} from "three";
import type { Pose } from "./types";
import { EYE_REACH, MODEL_NODE, TAKE_FPS } from "./constants";

// Drone personality, enabled by features.droneLife. Everything here is layered
// on top of the authored take each draw and undone right after the render, so
// the timeline, the badges and every other part of the machine stay as baked.
//
// Two kinds of motion:
// - Frame-driven (lean, hover bob, intent glances, expressions). Precomputed
//   once from the take, so pausing, scrubbing and switching jobs stay exact.
// - Time-driven (blinks, the poke reaction, dozing on pause). These need a
//   few extra draws and then settle, so a settled pause still draws nothing.

const { clamp, lerp, smoothstep } = MathUtils;
// Spec: body pitch ≤3° in travel, zero at grip and release.
const PITCH = (3 * Math.PI) / 180;
const EYE_X = EYE_REACH.x,
  EYE_Y = EYE_REACH.y;
const HOP = 0.0028;
// Durations, in milliseconds.
const POKE = 1600;
const POKE_COOLDOWN = 700;
const WAKE = 450;
const DOZE = 2700;
const BLINK = 180;
const DOUBLE_BLINK = 430;
// Second blink of a double blink starts this long after the first.
const DOUBLE_BLINK_GAP = 250;
const DOUBLE_BLINK_CHANCE = 0.18;
// Start time for a move that has not happened yet.
const NEVER = -1e9;
// How far a full blink squashes the eyes, as a fraction of their height.
const BLINK_SQUASH = 0.9;
// The happy squint: eyes up and to the side, narrowed.
const SQUINT = { x: 0.0028, y: 0.0007, scale: 0.42 } as const;
// Pads closer than this to a grip are holding that payload.
const GRIP_DISTANCE = 0.0015;

// Time of the next blink: a base delay after now, plus a random spread.
function blinkTime(now: number, base: number, spread: number): number {
  return now + base + Math.random() * spread;
}
// The first blink, at load and once the drone is first drawn.
function firstBlinkTime(now: number): number {
  return blinkTime(now, 1800, 2500);
}

// Trailing weighted average: gives the body a little inertia.
function trail(values: Float32Array, taps: number): Float32Array {
  const out = new Float32Array(values.length);
  for (let f = 0; f < values.length; f++) {
    let sum = 0,
      weight = 0;
    for (let k = 0; k < taps; k++) {
      const w = taps - k;
      sum += values[Math.max(0, f - k)] * w;
      weight += w;
    }
    out[f] = sum / weight;
  }
  return out;
}
// Closedness of one blink, 0 open to 1 shut, at ms since it began.
function blinkAt(ms: number): number {
  if (ms < 0) return 0;
  if (ms < 60) return ms / 60;
  if (ms < 100) return 1;
  if (ms < BLINK) return 1 - (ms - 100) / 80;
  return 0;
}
// Startled hop height at ms since the poke.
function hopAt(ms: number): number {
  if (ms < 0 || ms > 480) return 0;
  if (ms < 150) {
    const k = ms / 150;
    return HOP * (1 - (1 - k) * (1 - k));
  }
  if (ms < 330) {
    const k = (ms - 150) / 180;
    return HOP * (1 - k * k);
  }
  return HOP * 0.18 * Math.sin((Math.PI * (ms - 330)) / 150);
}

export function createDroneLife(
  root: Object3D,
  mixer: AnimationMixer,
  frames: number
) {
  // The take always contains these nodes. A missing one throws, and the
  // player then falls back to the original drone.
  const drone = root.getObjectByName(MODEL_NODE.Drone)!;
  const eyes = root.getObjectByName(MODEL_NODE.Eyes)!;
  const pad = root.getObjectByName(MODEL_NODE.DronePad)!;
  const carton = root.getObjectByName(MODEL_NODE.Carton)!;
  const payloads = MODEL_NODE.Payloads.map(
    (name) => root.getObjectByName(name)!
  );
  const grips: { node: Object3D; payload: number }[] = [];
  root.traverse((node) => {
    if (!/^ANC_.*_Grip_L$/.test(node.name)) return;
    let up = node.parent;
    while (up && !payloads.includes(up)) up = up.parent;
    if (up) grips.push({ node, payload: payloads.indexOf(up) });
  });

  // Sample the take once. About 30 ms for the full 76 s.
  const n = frames;
  const px = new Float32Array(n),
    py = new Float32Array(n),
    pz = new Float32Array(n),
    reach = new Float32Array(n),
    shipZ = new Float32Array(n);
  const carry = new Int8Array(n);
  const a = new Vector3(),
    b = new Vector3();
  for (let f = 0; f < n; f++) {
    mixer.setTime(f / TAKE_FPS);
    px[f] = drone.position.x;
    py[f] = drone.position.y;
    pz[f] = drone.position.z;
    pad.updateWorldMatrix(true, false);
    a.setFromMatrixPosition(pad.matrixWorld);
    let best = Infinity,
      held = -1;
    for (const grip of grips) {
      grip.node.updateWorldMatrix(true, false);
      const d = a.distanceTo(b.setFromMatrixPosition(grip.node.matrixWorld));
      if (d < best) {
        best = d;
        held = grip.payload;
      }
    }
    reach[f] = best;
    carry[f] = best < GRIP_DISTANCE ? held : -1;
    shipZ[f] = carton.position.z;
  }
  const at = (array: ArrayLike<number>, f: number) => array[clamp(f, 0, n - 1)];

  // Perched on the charging dock, where it rests between deliveries.
  const perch = new Float32Array(n);
  for (let f = 0; f < n; f++) {
    const d = Math.hypot(px[f] - px[0], py[f] - py[0], pz[f] - pz[0]);
    perch[f] = 1 - smoothstep(d, 0.0005, 0.012);
  }
  // Frames to the nearest grip, release, take-off or landing. Weight fades
  // to nothing around them, keeping the pads and fans level at contact.
  const quiet = new Float32Array(n).fill(1e3);
  for (let f = 1; f < n; f++) {
    const event =
      carry[f] !== carry[f - 1] || (perch[f] === 1) !== (perch[f - 1] === 1);
    if (event) quiet[f] = 0;
  }
  for (let f = 1; f < n; f++) quiet[f] = Math.min(quiet[f], quiet[f - 1] + 1);
  for (let f = n - 2; f >= 0; f--)
    quiet[f] = Math.min(quiet[f], quiet[f + 1] + 1);

  // Lean into travel and tip back while braking, from the authored path.
  const KV = 1.3,
    KA = 7;
  const rawX = new Float32Array(n),
    rawZ = new Float32Array(n);
  for (let f = 0; f < n; f++) {
    const vx = (at(px, f + 3) - at(px, f - 3)) / 6,
      vz = (at(pz, f + 3) - at(pz, f - 3)) / 6;
    const ax = (at(px, f + 3) - 2 * px[f] + at(px, f - 3)) / 9,
      az = (at(pz, f + 3) - 2 * pz[f] + at(pz, f - 3)) / 9;
    rawZ[f] = -(KV * vx + KA * ax);
    rawX[f] = KV * vz + KA * az;
  }
  const leanX = trail(rawX, 5),
    leanZ = trail(rawZ, 5),
    bob = new Float32Array(n);
  for (let f = 0; f < n; f++) {
    const gate = smoothstep(quiet[f], 2, 10) * (1 - perch[f]);
    leanX[f] = clamp(leanX[f], -PITCH, PITCH) * gate;
    leanZ[f] = clamp(leanZ[f], -PITCH, PITCH) * gate;
    bob[f] = carry[f] < 0 ? gate : 0;
  }

  // Eyes lead the body toward where it is going, look down while lining up
  // a pickup, open wide at take-off and squint happily as the box ships.
  const lookX = new Float32Array(n),
    lookY = new Float32Array(n),
    shape = new Float32Array(n),
    happy = new Float32Array(n);
  for (let f = 0; f < n; f++) {
    const dx = at(px, f + 8) - px[f],
      dy = at(py, f + 8) - py[f];
    // Only while closing in on a pickup, not while backing off after a drop.
    const closing = at(reach, f + 4) < reach[f] - 1e-4;
    const focus =
      carry[f] < 0 && closing
        ? (1 - smoothstep(reach[f], GRIP_DISTANCE, 0.03)) * (1 - perch[f])
        : 0;
    lookX[f] = EYE_X * Math.tanh(dx / 0.05);
    lookY[f] = lerp(EYE_Y * Math.tanh(dy / 0.025), -EYE_Y, focus);
    shape[f] = 1 - 0.25 * focus;
  }
  for (let f = 1; f < n; f++) {
    if (perch[f - 1] === 1 && perch[f] < 1)
      for (let k = -3; k < 15; k++)
        if (f + k >= 0 && f + k < n)
          shape[f + k] *= 1 + 0.14 * Math.sin((Math.PI * (k + 3)) / 18);
    if (shipZ[f] < shipZ[f - 1] - 1e-5 && shipZ[f - 1] > -0.0005)
      for (let k = 0; k < 56 && f + k < n; k++)
        happy[f + k] = Math.max(
          happy[f + k],
          smoothstep(k, 0, 6) * (1 - smoothstep(k, 44, 56))
        );
  }
  const eyeX = trail(lookX, 6),
    eyeY = trail(lookY, 6),
    shapeY = trail(shape, 4);
  // Keep the pupils on the face screen whatever the take is doing.
  mixer.setTime(0);
  const rest = eyes.position.clone();

  // Time-driven state, in performance.now() milliseconds.
  let nextBlink = firstBlinkTime(performance.now()),
    blinkStart = NEVER,
    blinkEnd = NEVER,
    twice = false,
    pokeAt = NEVER,
    dozeAt = NEVER,
    wakeAt = NEVER,
    dozing = false,
    started = false;

  const euler = new Euler(),
    turn = new Quaternion(),
    lift = new Vector3();
  const saved: {
    position: Vector3;
    quaternion: Quaternion;
    eyes: Vector3;
    scale: Vector3;
    payload: Object3D | null;
    payloadPosition: Vector3;
    payloadQuaternion: Quaternion;
  } = {
    position: new Vector3(),
    quaternion: new Quaternion(),
    eyes: new Vector3(),
    scale: new Vector3(),
    payload: null,
    payloadPosition: new Vector3(),
    payloadQuaternion: new Quaternion(),
  };
  const sample = (array: Float32Array, frame: number) => {
    const i = clamp(Math.floor(frame), 0, n - 1),
      j = Math.min(i + 1, n - 1);
    return lerp(array[i], array[j], frame - Math.floor(frame));
  };

  function apply(
    frame: number,
    now: number,
    gaze: Pick<Pose, "x" | "y">,
    paused: boolean
  ) {
    saved.position.copy(drone.position);
    saved.quaternion.copy(drone.quaternion);
    saved.eyes.copy(eyes.position);
    saved.scale.copy(eyes.scale);
    saved.payload = null;

    // Loading can outlast the first blink delay. Never blink at the handoff.
    if (!started) {
      started = true;
      nextBlink = Math.max(nextBlink, firstBlinkTime(now));
    }
    const poke = now - pokeAt;
    const poking = poke < POKE;
    if (!paused && !poking && now >= nextBlink) {
      blinkStart = now;
      twice = Math.random() < DOUBLE_BLINK_CHANCE;
      blinkEnd = now + (twice ? DOUBLE_BLINK : BLINK);
      nextBlink = blinkTime(now, 2400, 3600);
    }

    // Body: lean about the drone's own centre, bob while hovering free, hop
    // when poked. A held badge moves with the body so the grip never slips.
    const sway =
      Math.sin((frame / TAKE_FPS) * ((2 * Math.PI) / 2.6)) *
      0.0006 *
      sample(bob, frame);
    lift.set(0, sway + hopAt(poke), 0);
    euler.set(sample(leanX, frame), 0, sample(leanZ, frame));
    turn.setFromEuler(euler);
    drone.quaternion.premultiply(turn);
    drone.position.add(lift);
    const held = carry[clamp(Math.round(frame), 0, n - 1)];
    if (held >= 0) {
      const payload = payloads[held];
      saved.payload = payload;
      saved.payloadPosition.copy(payload.position);
      saved.payloadQuaternion.copy(payload.quaternion);
      payload.position
        .sub(saved.position)
        .applyQuaternion(turn)
        .add(saved.position)
        .add(lift);
      payload.quaternion.premultiply(turn);
    }

    // Eyes: follow the visitor while perched, otherwise look where it works.
    const p = sample(perch, frame);
    let x = p * gaze.x + (1 - p) * sample(eyeX, frame),
      y = p * gaze.y + (1 - p) * sample(eyeY, frame),
      sy = sample(shapeY, frame),
      sx = 1;
    const h = sample(happy, frame);
    x = lerp(x, SQUINT.x, h);
    y = lerp(y, SQUINT.y, h);
    sy *= lerp(1, SQUINT.scale, h);

    // Pause: glance at the key, then doze off. Resume: wake with a pop.
    let sleepy = 0;
    if (dozing) {
      const d = now - dozeAt;
      const glance = smoothstep(d, 0, 250) * (1 - smoothstep(d, 900, 1500));
      x = lerp(x, -EYE_X * 0.8, glance);
      y = lerp(y, -EYE_Y, glance);
      sleepy = smoothstep(d, 1000, 2600);
    } else {
      const w = now - wakeAt;
      if (w < WAKE) {
        sleepy = 1 - smoothstep(w, 0, 180);
        sy *= 1 + 0.12 * Math.sin(Math.PI * clamp((w - 120) / 330, 0, 1));
      }
    }

    // Poke: wide eyes, a blink, then a happy squint.
    if (poking) {
      sleepy *=
        1 - smoothstep(poke, 0, 80) * (1 - smoothstep(poke, 1300, POKE));
      const wide = Math.sin(Math.PI * clamp(poke / 140, 0, 1));
      sy *= 1 + 0.22 * wide;
      sx *= 1 + 0.06 * wide;
      const closed = blinkAt(poke - 170);
      sy *= 1 - BLINK_SQUASH * closed;
      const grin =
        smoothstep(poke, 380, 480) * (1 - smoothstep(poke, 1150, 1450));
      x = lerp(x, 0, grin);
      y = lerp(y, SQUINT.y, grin);
      sy *= lerp(1, SQUINT.scale, grin);
    }
    sy *= lerp(1, 0.3, sleepy);

    const closed = Math.max(
      blinkAt(now - blinkStart),
      twice ? blinkAt(now - blinkStart - DOUBLE_BLINK_GAP) : 0
    );
    sy *= 1 - BLINK_SQUASH * closed;
    sx *= 1 + 0.05 * closed;

    eyes.position.x = clamp(
      eyes.position.x + x,
      rest.x - 0.0044,
      rest.x + 0.0044
    );
    eyes.position.y = clamp(
      eyes.position.y + y,
      rest.y - 0.0025,
      rest.y + 0.0018
    );
    eyes.scale.set(saved.scale.x * sx, saved.scale.y * sy, saved.scale.z);
  }

  function restore() {
    drone.position.copy(saved.position);
    drone.quaternion.copy(saved.quaternion);
    eyes.position.copy(saved.eyes);
    eyes.scale.copy(saved.scale);
    if (saved.payload) {
      saved.payload.position.copy(saved.payloadPosition);
      saved.payload.quaternion.copy(saved.payloadQuaternion);
      saved.payload = null;
    }
  }

  return {
    drone,
    apply,
    restore,
    perch: (frame: number) => sample(perch, frame),
    // True while a time-driven move still needs draws.
    busy(now: number) {
      return (
        now < blinkEnd ||
        now - pokeAt < POKE ||
        (dozing && now - dozeAt < DOZE) ||
        (!dozing && now - wakeAt < WAKE)
      );
    },
    nextBlink: () => nextBlink,
    pause(on: boolean, now: number) {
      if (on === dozing) return;
      dozing = on;
      if (on) dozeAt = now;
      else {
        wakeAt = now;
        nextBlink = blinkTime(now, 1500, 2000);
      }
    },
    poke(now: number) {
      if (now - pokeAt < POKE_COOLDOWN) return false;
      pokeAt = now;
      blinkStart = blinkEnd = NEVER;
      return true;
    },
  };
}

export type DroneLife = ReturnType<typeof createDroneLife>;
