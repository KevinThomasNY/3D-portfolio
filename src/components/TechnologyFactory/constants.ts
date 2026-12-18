// Values shared by the factory's React component and its lazily loaded
// three.js player. Keep this module free of three.js imports so the main
// bundle can use it without pulling the player chunk in.

// The GLB is one take at this frame rate.
export const TAKE_FPS = 30;
export const TAKE_FRAMES_PER_MS = TAKE_FPS / 1000;

// Pixel size of the baked posters and studio renders.
export const BAKED_SIZE = { width: 1248, height: 660 } as const;
// Width of the high-density poster and studio render.
export const HD_BAKED_WIDTH = 2240;

export const FACTORY_ASSET_DIR = "/factory";

// Cache-busting query values. Bump one when its files change.
export const ASSET_VERSION = {
  model: "kt4",
  poster: "warm1",
  posterKeys: "kt4",
  studio: "dock1",
  relief: "seated",
} as const;

// How far outside a hit box a click still counts, in stage fractions. Touch
// has no hover outline, so it gets a slightly larger target.
export const HIT_PAD = {
  qr: { mouse: 0.004, touch: 0.012 },
  drone: { mouse: 0, touch: 0.01 },
} as const;

// Furthest the drone's eyes travel sideways on its face screen.
export const EYE_REACH = { x: 0.0036, y: 0.0017 } as const;

// Named nodes in the factory GLB.
export const MODEL_NODE = {
  Belt: "Belt_Phase",
  Carton: "Carton",
  Drone: "Drone",
  DronePad: "GEO_Pad_L",
  Eyes: "Eyes",
  Housing: "Housing",
  PauseKey: "GEO_Pause_Button",
  PrintHead: "Print_Z",
  Spool: "GEO_Spool",
  Stands: ["Puck_L", "Puck_C", "Puck_R"],
  Payloads: ["Payload_L", "Payload_C", "Payload_R"],
} as const;
