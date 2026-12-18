import type { WebGLRenderer } from "three";
import { HD_BAKED_WIDTH } from "./constants";

// Highest device pixel ratio the renderer starts at, and the steps it drops
// through when the browser cannot keep up.
const MAX_PIXEL_RATIO = 2;
const REDUCED_PIXEL_RATIO = 1.5;
const MIN_PIXEL_RATIO = 1;
// Playback is measured in windows of this many milliseconds.
const SAMPLE_WINDOW_MS = 3000;
// A window is slow when it delivers less than this share of target updates.
const ON_TIME_SHARE = 0.85;
// Slow windows at the lowest ratio before giving up on live rendering.
const SLOW_WINDOWS_BEFORE_FALLBACK = 2;
const MS_PER_SECOND = 1000;

export interface Resolution {
  fit(): boolean;
  sample(delta: number): void;
  reset(): void;
}

// Keep the drawing buffer aligned with device pixels, independent of page width.
// The largest baked shell is 2240 px across (HD_BAKED_WIDTH). Above that we
// only magnify it.
export function createResolution(
  renderer: WebGLRenderer,
  stage: Element,
  fps: number,
  onSlow: () => void
): Resolution {
  let limit = MAX_PIXEL_RATIO,
    slowWindows = 0,
    elapsed = 0,
    frames = 0;
  function fit() {
    const css = stage.getBoundingClientRect();
    if (!css.width) return false;
    const ratio = Math.min(
      window.devicePixelRatio,
      limit,
      HD_BAKED_WIDTH / css.width
    );
    const w = Math.round(css.width * ratio);
    const h = Math.round(css.height * ratio);
    const canvas = renderer.domElement;
    if (canvas.width === w && canvas.height === h) return false;
    renderer.setSize(w, h, false);
    return true;
  }

  function reset() {
    frames = elapsed = 0;
  }

  // Only measure continuous playback. Lower resolution one step at a time
  // if the browser misses more than 15% of its target updates for 3 seconds.
  function sample(delta: number) {
    elapsed += delta;
    frames++;
    if (elapsed < SAMPLE_WINDOW_MS) return;
    const slow = frames * MS_PER_SECOND < ON_TIME_SHARE * elapsed * fps;
    reset();
    if (!slow) {
      slowWindows = 0;
      return;
    }
    const current = Math.min(window.devicePixelRatio, limit);
    if (current > MIN_PIXEL_RATIO) {
      limit =
        current > REDUCED_PIXEL_RATIO ? REDUCED_PIXEL_RATIO : MIN_PIXEL_RATIO;
      fit();
    } else if (++slowWindows >= SLOW_WINDOWS_BEFORE_FALLBACK) onSlow();
  }
  return { fit, sample, reset };
}
