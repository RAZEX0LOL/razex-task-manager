const buckets = new Map();
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;

// Без периодической уборки Map растет бесконечно: каждый новый IP оставляет
// в памяти запись, которая уже никогда не будет прочитана.
const cleanupTimer = setInterval(() => {
  const now = Date.now();

  buckets.forEach((bucket, key) => {
    if (bucket.resetAt <= now) {
      buckets.delete(key);
    }
  });
}, CLEANUP_INTERVAL_MS);

cleanupTimer.unref?.();

const getClientKey = (req, keyPrefix) => {
  // req.ip уже учитывает trust proxy; читать X-Forwarded-For напрямую опасно -
  // заголовок подделывается клиентом и позволяет обходить лимит.
  const ip = req.ip || req.socket?.remoteAddress || "unknown";
  const userId = req.user?.userId;

  return `${keyPrefix}:${userId || ip}`;
};

const createRateLimit = ({
  keyPrefix,
  limit = 60,
  windowMs = 60 * 1000,
  message = "Слишком много запросов, повторите позже",
}) => {
  return (req, res, next) => {
    const now = Date.now();
    const key = getClientKey(req, keyPrefix);
    const bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      buckets.set(key, {
        count: 1,
        resetAt: now + windowMs,
      });
      return next();
    }

    bucket.count += 1;

    if (bucket.count > limit) {
      const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
      res.set("Retry-After", retryAfter.toString());
      return res.status(429).json({ status: false, message });
    }

    return next();
  };
};

export default createRateLimit;
