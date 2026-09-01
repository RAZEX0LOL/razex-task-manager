const STORAGE_KEY = "theme";
const THEMES = ["light", "dark"];

const prefersDark = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-color-scheme: dark)").matches;

// Пока пользователь не выбрал тему явно, идём за системной настройкой.
export const getStoredTheme = () => {
  const stored = localStorage.getItem(STORAGE_KEY);

  return THEMES.includes(stored) ? stored : null;
};

export const getInitialTheme = () => getStoredTheme() || (prefersDark() ? "dark" : "light");

export const applyTheme = (theme) => {
  const root = document.documentElement;

  root.classList.toggle("dark", theme === "dark");
  root.dataset.theme = theme;
};

export const storeTheme = (theme) => {
  localStorage.setItem(STORAGE_KEY, theme);
};

export const subscribeToSystemTheme = (callback) => {
  const query = window.matchMedia?.("(prefers-color-scheme: dark)");

  if (!query) return () => {};

  const handler = (event) => {
    // Явный выбор пользователя системную смену не перебивает.
    if (!getStoredTheme()) callback(event.matches ? "dark" : "light");
  };

  query.addEventListener("change", handler);
  return () => query.removeEventListener("change", handler);
};
