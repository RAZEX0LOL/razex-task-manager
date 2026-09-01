const getApiOrigin = () => {
  const base = import.meta.env.VITE_APP_BASE_URL || `${window.location.protocol}//${window.location.hostname}:8800/api`;

  try {
    return new URL(base, window.location.href).origin;
  } catch {
    return window.location.origin;
  }
};

const API_ORIGIN = getApiOrigin();

// Вложения хранятся на сервере и приходят как /uploads/<файл>.
// Внешние ссылки (например, старые) отдаём как есть.
export const resolveAssetUrl = (asset) => {
  if (!asset) return "";
  if (/^https?:\/\//i.test(asset)) return asset;

  return `${API_ORIGIN}${asset.startsWith("/") ? "" : "/"}${asset}`;
};

export const isImageAsset = (asset) =>
  /\.(png|jpe?g|gif|webp)(\?|$)/i.test(asset || "");

export const getAssetName = (asset) => {
  if (!asset) return "";

  const withoutQuery = asset.split("?")[0];
  return withoutQuery.slice(withoutQuery.lastIndexOf("/") + 1);
};

export const uploadFiles = async (files) => {
  const list = Array.from(files || []);

  if (!list.length) return [];

  const form = new FormData();
  list.forEach((file) => form.append("files", file));

  const response = await fetch(`${API_ORIGIN}/api/upload`, {
    method: "POST",
    body: form,
    credentials: "include",
  });
  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(payload?.message || "Не удалось загрузить файлы");
  }

  return payload.files;
};

// Абсолютный адрес API нужен для ссылок, которые открывает браузер напрямую
// (выгрузки, файлы) — там RTK Query не участвует.
export const buildApiUrl = (path) =>
  `${API_ORIGIN}/api${path.startsWith("/") ? path : `/${path}`}`;
