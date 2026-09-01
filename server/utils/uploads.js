import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const currentDir = path.dirname(fileURLToPath(import.meta.url));

const UPLOADS_ROOT = path.resolve(
  process.env.UPLOADS_DIR || path.join(currentDir, "..", "uploads")
);
const PUBLIC_PREFIX = "/uploads";

const ALLOWED_MIME_TYPES = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/gif", ".gif"],
  ["image/webp", ".webp"],
  ["application/pdf", ".pdf"],
  ["text/plain", ".txt"],
  [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".docx",
  ],
  [
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".xlsx",
  ],
]);

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_FILES = 10;

const ensureUploadsDir = () => {
  fs.mkdirSync(UPLOADS_ROOT, { recursive: true });
  return UPLOADS_ROOT;
};

// Имя приходит от клиента, поэтому в файловую систему оно не попадает:
// генерируем случайное, расширение берём из белого списка MIME-типов.
const buildStoredName = (mimeType) =>
  `${crypto.randomUUID()}${ALLOWED_MIME_TYPES.get(mimeType) || ""}`;

const toPublicUrl = (storedName) => `${PUBLIC_PREFIX}/${storedName}`;

const isLocalUpload = (value) =>
  typeof value === "string" && value.startsWith(`${PUBLIC_PREFIX}/`);

// Защита от выхода за пределы каталога через ../ в имени.
const resolveLocalUpload = (value) => {
  if (!isLocalUpload(value)) return null;

  const name = value.slice(PUBLIC_PREFIX.length + 1);
  const resolved = path.resolve(UPLOADS_ROOT, name);

  if (!resolved.startsWith(UPLOADS_ROOT + path.sep)) return null;

  return resolved;
};

const removeLocalUpload = async (value) => {
  const filePath = resolveLocalUpload(value);

  if (!filePath) return false;

  try {
    await fs.promises.unlink(filePath);
    return true;
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.warn("Не удалось удалить файл вложения:", value, error.message);
    }
    return false;
  }
};

const MAX_ATTACHMENT_NAME_LENGTH = 200;

// Клиент присылает описание уже загруженных файлов, поэтому доверять ему нельзя:
// ссылка должна вести в наш каталог загрузок, а тип — быть из белого списка.
// Иначе через API можно прицепить к сообщению произвольный адрес.
const normalizeAttachments = (attachments) => {
  if (attachments === undefined) return { attachments: [] };

  if (!Array.isArray(attachments)) {
    return { error: "Вложения должны быть списком файлов" };
  }

  if (attachments.length > MAX_FILES) {
    return { error: `За раз можно приложить не больше ${MAX_FILES} файлов` };
  }

  const normalized = [];

  for (const attachment of attachments) {
    const url = attachment?.url?.toString?.().trim();

    if (!isLocalUpload(url) || !resolveLocalUpload(url)) {
      return { error: "Вложение должно быть загружено через форму" };
    }

    const mimeType = attachment?.mimeType?.toString?.().trim() || "";

    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return { error: `Недопустимый тип файла: ${mimeType || "неизвестный"}` };
    }

    const size = Number(attachment?.size) || 0;

    if (size < 0 || size > MAX_FILE_SIZE) {
      return {
        error: `Файл больше ${Math.round(MAX_FILE_SIZE / (1024 * 1024))} МБ`,
      };
    }

    const name =
      attachment?.name?.toString?.().trim().slice(0, MAX_ATTACHMENT_NAME_LENGTH) ||
      "Файл";

    normalized.push({ name, url, size, mimeType });
  }

  return { attachments: normalized };
};

export {
  ALLOWED_MIME_TYPES,
  MAX_FILES,
  MAX_FILE_SIZE,
  PUBLIC_PREFIX,
  UPLOADS_ROOT,
  buildStoredName,
  ensureUploadsDir,
  isLocalUpload,
  normalizeAttachments,
  removeLocalUpload,
  resolveLocalUpload,
  toPublicUrl,
};
