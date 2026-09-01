import { useEffect, useState } from "react";
import { FiMoon, FiSun } from "react-icons/fi";
import {
  applyTheme,
  getInitialTheme,
  storeTheme,
  subscribeToSystemTheme,
} from "../utils/theme";

const ThemeToggle = () => {
  const [theme, setTheme] = useState(getInitialTheme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => subscribeToSystemTheme(setTheme), []);

  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";

    storeTheme(next);
    setTheme(next);
  };

  return (
    <button
      aria-label={theme === "dark" ? "Включить светлую тему" : "Включить тёмную тему"}
      className='flex h-8 w-8 items-center justify-center rounded-full text-content-secondary transition hover:bg-surface-raised hover:text-content'
      onClick={toggle}
      title={theme === "dark" ? "Светлая тема" : "Тёмная тема"}
      type='button'
    >
      {theme === "dark" ? <FiSun size={18} /> : <FiMoon size={18} />}
    </button>
  );
};

export default ThemeToggle;
