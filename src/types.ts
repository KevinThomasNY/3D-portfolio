import type { Theme } from "./theme";

export interface ThemeProps {
  theme: Theme;
}

// Fields shared by the featured projects and the project cards.
export interface ProjectBase {
  name: string;
  description: string;
}

export interface ProjectImage {
  image: string;
  alt: string;
}
