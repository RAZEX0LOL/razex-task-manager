import express from "express";
import multer from "multer";
import { protectRoute } from "../middleware/authMiddleware.js";
import createRateLimit from "../middleware/rateLimitMiddleware.js";
import {
  ALLOWED_MIME_TYPES,
  MAX_FILES,
  MAX_FILE_SIZE,
  buildStoredName,
  ensureUploadsDir,
  toPublicUrl,
} from "../utils/uploads.js";

const router = express.Router();

const uploadRateLimit = createRateLimit({
  keyPrefix: "upload",
  limit: 60,
  windowMs: 10 * 60 * 1000,
  message: "Слишком много загрузок, повторите позже",
});

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    try {
      cb(null, ensureUploadsDir());
    } catch (error) {
      cb(error);
    }
  },
  filename: (req, file, cb) => cb(null, buildStoredName(file.mimetype)),
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE, files: MAX_FILES },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new Error(`Недопустимый тип файла: ${file.mimetype}`));
      return;
    }

    cb(null, true);
  },
});

router.post("/", protectRoute, uploadRateLimit, (req, res) => {
  upload.array("files", MAX_FILES)(req, res, (error) => {
    if (error) {
      const message =
        error.code === "LIMIT_FILE_SIZE"
          ? `Файл больше ${Math.round(MAX_FILE_SIZE / (1024 * 1024))} МБ`
          : error.code === "LIMIT_FILE_COUNT"
            ? `За раз можно загрузить не больше ${MAX_FILES} файлов`
            : error.message || "Не удалось загрузить файлы";

      return res.status(400).json({ status: false, message });
    }

    if (!req.files?.length) {
      return res.status(400).json({ status: false, message: "Файлы не выбраны" });
    }

    res.status(201).json({
      status: true,
      files: req.files.map((file) => ({
        // originalname показываем пользователю, но на диске лежит безопасное имя.
        // multer отдаёт имя в latin1, поэтому кириллица без перекодировки
        // превращается в «Ð¼Ð¾Ð¹ ÑÐºÑÐ¸Ð½.png».
        name: Buffer.from(file.originalname, "latin1").toString("utf8"),
        size: file.size,
        mimeType: file.mimetype,
        url: toPublicUrl(file.filename),
      })),
    });
  });
});

export default router;
