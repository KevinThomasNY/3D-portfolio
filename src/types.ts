export type Theme = "dark" | "light";

export interface ThemeProps {
  theme: Theme;
}

// Fields shared by the featured projects and the project cards.
export interface ProjectBase {
  name: string;
  description: string;
  technologies: string[];
  image: string;
  alt: string;
}
