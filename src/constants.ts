import type { Theme } from "./theme";

// Values shared across the page. Factory-only values live in
// components/TechnologyFactory/constants.ts.

export const ROUTE = {
  Home: "/",
  NotFound: "*",
} as const;

// Each theme has a full-screen panorama route, shown inside the laptop screen.
export function backgroundRoute(theme: Theme): string {
  return `/${theme}`;
}

// In-page anchors used by both the sections and the navbar.
export const SECTION_ID = {
  Projects: "projects",
  Technologies: "tech",
} as const;

export const MEDIA_QUERY = {
  ReducedMotion: "(prefers-reduced-motion: reduce)",
  // Tailwind's lg breakpoint.
  Large: "(min-width: 1024px)",
} as const;

// How early a below-the-fold 3D scene starts loading.
export const LAZY_SCENE_ROOT_MARGIN = "300px";

// Device pixel ratio range for the react-three-fiber canvases.
export const CANVAS_DPR: [min: number, max: number] = [1, 1.5];

// Image-based lighting shared by the laptop and the homelab.
export const STUDIO_HDRI = {
  path: "/hdri/",
  files: "potsdamer_platz_1k.hdr",
} as const;

const IMAGE_DIR = "./images";

export function imageUrl(file: string): string {
  return `${IMAGE_DIR}/${file}`;
}
