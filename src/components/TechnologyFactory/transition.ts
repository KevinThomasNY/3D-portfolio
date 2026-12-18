import {
  FramebufferTexture,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  type IUniform,
  type Scene,
  type WebGLRenderer,
} from "three";
import type { Pose } from "./types";

const BLEND_MS = 420;
const TURN_MS = 250;
const RETURN_MS = 410;
// How far the dial swings during a change, and how far the caption slides in.
const DIAL_SWING = 0.48;
const CAPTION_SLIDE_PX = 7;
const CAPTION_START_OPACITY = 0.25;
const CAPTION_EASING = "cubic-bezier(.22,.61,.36,1)";
// Draw the blend over everything else in the scene.
const OVERLAY_RENDER_ORDER = 100;
const ease = (t: number) => t * t * (3 - 2 * t);

// Manual changes share the player's clock. Keep one frozen GPU frame just
// for the blend, with the key and dial left live for input during the change.
export function createTransition(scene: Scene, renderer: WebGLRenderer) {
  const uniforms: {
    outgoing: IUniform<FramebufferTexture | null>;
    progress: IUniform<number>;
    direction: IUniform<number>;
  } = {
    outgoing: { value: null },
    progress: { value: 0 },
    direction: { value: 1 },
  };
  const layer = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms,
      vertexShader: `
        varying vec2 screen;
        void main() {
          screen = uv;
          gl_Position = vec4(position.xy, 0., 1.);
        }`,
      fragmentShader: `
        varying vec2 screen;
        uniform sampler2D outgoing;
        uniform float progress, direction;
        void main() {
          if (screen.y < .26 && abs(screen.x - .5) > .16) discard;
          float x = direction > 0. ? screen.x : 1. - screen.x;
          float fade = smoothstep(0., 1., 1.6 * progress - .6 * x);
          // The snapshot already contains display colors.
          vec3 color = texture2D(outgoing, screen).rgb;
          // Let the old OLED lettering go dark before the new name lights up.
          if (screen.y < .26) {
            vec2 d = abs(screen - vec2(.5, .186));
            float glass = (1. - smoothstep(.112, .128, d.x))
                        * (1. - smoothstep(.016, .023, d.y));
            color = mix(color, vec3(.04, .06, .066), glass * smoothstep(.08, .46, progress));
            fade = mix(fade, smoothstep(.46, .91, progress), glass);
          }
          gl_FragColor = vec4(color, 1. - fade);
        }`,
    })
  );
  layer.frustumCulled = false;
  layer.renderOrder = OVERLAY_RENDER_ORDER;
  // Include the blend shader in the player's initial compileAsync pass.
  layer.visible = false;
  scene.add(layer);
  let start: number, from: number, peak: number;
  let captionMotion: Animation | undefined;
  let turning = false;

  function clearFrame() {
    if (!uniforms.outgoing.value) return;
    layer.visible = false;
    uniforms.outgoing.value.dispose();
    uniforms.outgoing.value = null;
  }

  return {
    get active() {
      return turning || !!uniforms.outgoing.value;
    },
    // Call immediately after drawing the old pose. On repeated input this
    // captures the partly blended image, so each click starts where we are.
    begin(direction: number, turn: number, caption?: HTMLElement | null) {
      clearFrame();
      const { width, height } = renderer.domElement;
      const snapshot = new FramebufferTexture(width, height);
      snapshot.minFilter = snapshot.magFilter = LinearFilter;
      renderer.copyFramebufferToTexture(new Vector2(), snapshot);
      uniforms.outgoing.value = snapshot;
      uniforms.progress.value = 0;
      uniforms.direction.value = direction;
      layer.visible = true;
      start = performance.now();
      from = turn;
      peak = direction * DIAL_SWING;
      turning = true;
      captionMotion?.cancel();
      captionMotion = caption?.animate?.(
        [
          {
            opacity: CAPTION_START_OPACITY,
            transform: `translateX(${direction * CAPTION_SLIDE_PX}px)`,
          },
          { opacity: 1, transform: "translateX(0)" },
        ],
        { duration: BLEND_MS, easing: CAPTION_EASING }
      );
    },
    update(time: number, pose: Pick<Pose, "turn">) {
      const ms = Math.max(0, time - start);
      if (ms >= BLEND_MS) clearFrame();
      else uniforms.progress.value = ms / BLEND_MS;
      if (!turning) return;
      if (ms < TURN_MS) {
        pose.turn = from + (peak - from) * ease(ms / TURN_MS);
      } else {
        const t = Math.min(1, (ms - TURN_MS) / RETURN_MS);
        pose.turn = peak * (1 - ease(t));
        turning = t < 1;
      }
    },
    get turning() {
      return turning;
    },
    takeDial() {
      turning = false;
    },
    clearFrame,
    dispose() {
      clearFrame();
      captionMotion?.cancel();
      scene.remove(layer);
      layer.material.dispose();
      layer.geometry.dispose();
    },
  };
}

export type Transition = ReturnType<typeof createTransition>;
