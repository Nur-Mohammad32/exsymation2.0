import { useEffect, useState } from "react";

import Icon from "./icons.jsx";
import { iconButtonClass } from "./classes.js";

const KEY = "theme";
const system = matchMedia("(prefers-color-scheme: dark)");

function saved() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

// The theme is first applied by the script in index.html. It follows the device until the
// person chooses one here, and that choice is kept for the next visit.
export default function ThemeToggle() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme);
  const next = theme === "dark" ? "light" : "dark";
  const label = `Switch to ${next} mode`;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    const follow = () => setTheme(saved() || (system.matches ? "dark" : "light"));
    system.addEventListener("change", follow);
    // Another tab of the site changed it.
    window.addEventListener("storage", follow);
    return () => {
      system.removeEventListener("change", follow);
      window.removeEventListener("storage", follow);
    };
  }, []);

  function choose() {
    setTheme(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // The choice still applies until the page is closed.
    }
  }

  return (
    <button type="button" onClick={choose} aria-label={label} title={label} className={iconButtonClass}>
      <Icon name={theme === "dark" ? "sun" : "moon"} />
    </button>
  );
}
