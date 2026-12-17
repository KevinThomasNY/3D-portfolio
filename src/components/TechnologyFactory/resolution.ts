import type { WebGLRenderer } from "three";

export interface Resolution {
  fit(): boolean;
  sample(delta: number): void;
  reset(): void;
}

// Keep the drawing buffer aligned with device pixels, independent of page width.
// The largest baked shell is 2240 px across. Above that we only magnify it.
export function createResolution(
  renderer: WebGLRenderer,
  stage: Element,
  fps: number,
  onSlow: () => void
): Resolution {
  let limit = 2,
    slowWindows = 0,
    elapsed = 0,
    frames = 0;
  function fit() {
    const css = stage.getBoundingClientRect();
    if (!css.width) return false;
    const ratio = Math.min(window.devicePixelRatio, limit, 2240 / css.width);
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
    if (elapsed < 3000) return;
    const slow = frames * 1000 < 0.85 * elapsed * fps;
    reset();
    if (!slow) {
      slowWindows = 0;
      return;
    }
    const current = Math.min(window.devicePixelRatio, limit);
    if (current > 1) {
      limit = current > 1.5 ? 1.5 : 1;
      fit();
    } else if (++slowWindows >= 2) onSlow();
  }
  return { fit, sample, reset };
}
