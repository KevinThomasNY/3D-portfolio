// The site's two color themes. `erasableSyntaxOnly` rules out TypeScript
// enums, so this const object plus its derived union serves as the enum.
export const THEME = {
  Dark: "dark",
  Light: "light",
} as const;

export type Theme = (typeof THEME)[keyof typeof THEME];

export const THEMES: readonly Theme[] = Object.values(THEME);

export const DEFAULT_THEME: Theme = THEME.Dark;

// localStorage key that remembers the visitor's choice.
export const THEME_STORAGE_KEY = "theme";

// Tailwind's class-based dark mode reads this class on <html>.
const DARK_MODE_CLASS = "dark";

export function oppositeTheme(theme: Theme): Theme {
  return theme === THEME.Dark ? THEME.Light : THEME.Dark;
}

export function applyDarkModeClass(theme: string) {
  document.documentElement.classList.toggle(
    DARK_MODE_CLASS,
    theme === THEME.Dark
  );
}
