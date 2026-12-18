import { useState, useEffect } from "react";
import Navbar from "./components/Navbar";
import Hero from "./components/Hero";
import Projects from "./components/Projects";
import Cards from "./components/Cards";
import Contact from "./components/Contact";
import Technologies from "./components/Technologies";
import TechnologyFactory from "./components/TechnologyFactory";
import Footer from "./components/Footer";
import {
  DEFAULT_THEME,
  THEME,
  THEME_STORAGE_KEY,
  applyDarkModeClass,
  oppositeTheme,
  type Theme,
} from "./theme";

// Page background behind the scrollbar track, per theme.
const SCROLLBAR_TRACK_COLOR: Record<Theme, string> = {
  [THEME.Dark]: "#1C1C1C",
  [THEME.Light]: "#F8F9FA",
};

export default function HomePage() {
  const [theme, setTheme] = useState<Theme>(() => {
    return (
      (localStorage.getItem(THEME_STORAGE_KEY) as Theme | null) ?? DEFAULT_THEME
    );
  });

  useEffect(() => {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.style.setProperty(
      "--scrollbar-track-background",
      SCROLLBAR_TRACK_COLOR[theme]
    );
    applyDarkModeClass(theme);
  }, [theme]);

  const handleThemeSwitch = () => {
    setTheme(oppositeTheme);
  };
  return (
    <>
      <Navbar theme={theme} toggleTheme={handleThemeSwitch} />
      <div className="bg-off-white dark:bg-dark-bg dark:text-white">
        <Hero theme={theme} />
        <Projects theme={theme} />
        <Cards />
        <Technologies />
        <TechnologyFactory theme={theme} />
        <Contact theme={theme} />
        <Footer />
      </div>
    </>
  );
}
