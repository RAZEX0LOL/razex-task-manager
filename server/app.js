import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { errorHandler, routeNotFound } from "./middleware/errorMiddleware.js";
import routes from "./routes/index.js";
import { ensureUploadsDir } from "./utils/uploads.js";
import { aiContext } from "./utils/aiGateway.js";

const getAllowedOrigins = () =>
  (
    process.env.CLIENT_URL ||
    "http://localhost:5173,http://localhost:3000,http://localhost:3001,http://127.0.0.1:5173,http://127.0.0.1:3000,http://127.0.0.1:3001"
  )
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

const createApp = ({ allowedOrigins = getAllowedOrigins() } = {}) => {
  const app = express();
  app.set("trust proxy", 1);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }

        callback(new Error("Origin is not allowed by CORS"));
      },
      methods: ["GET", "POST", "DELETE", "PUT"],
      credentials: true,
    })
  );

  // API отдает только JSON, поэтому запрещаем встраивание и любую загрузку
  // ресурсов, а HSTS включаем лишь там, где реально есть HTTPS.
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: "same-site" },
      frameguard: { action: "deny" },
      hsts: process.env.NODE_ENV === "production",
      referrerPolicy: { policy: "no-referrer" },
    })
  );

  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));
  app.use(cookieParser());
  app.use((req, res, next) => aiContext.run(req, next));

  if (process.env.NODE_ENV !== "test") {
    app.use(morgan("dev"));
  }

  // Вложения задач. Каталог отдаётся только на чтение, без листинга и с
  // Content-Disposition: attachment для файлов, которые иначе исполнялись бы
  // в контексте нашего домена.
  app.use(
    "/uploads",
    (req, res, next) => {
      // helmet ставит same-site, из-за чего картинки не грузятся, когда
      // фронт и API живут на разных доменах.
      res.set("Cross-Origin-Resource-Policy", "cross-origin");
      res.set("X-Content-Type-Options", "nosniff");
      next();
    },
    express.static(ensureUploadsDir(), {
      index: false,
      dotfiles: "deny",
      maxAge: "7d",
      setHeaders: (res, filePath) => {
        if (!/\.(png|jpe?g|gif|webp|pdf)$/i.test(filePath)) {
          res.set("Content-Disposition", "attachment");
        }
      },
    })
  );

  app.get("/api/health", (_req, res) => {
    res.status(200).json({ status: "ok" });
  });
  app.use("/api", routes);

  app.use(routeNotFound);
  app.use(errorHandler);

  return app;
};

export { createApp };
export default createApp;
