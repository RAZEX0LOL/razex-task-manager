const WEAK_SECRETS = new Set([
  "change_me",
  "secret",
  "jwt_secret",
  "changeme",
  "replace-with-at-least-32-random-characters",
]);
const MIN_SECRET_LENGTH = 32;

// Раньше сервер спокойно стартовал без JWT_SECRET и падал только на первом
// логине, а с секретом вида "change_me" - работал и подписывал токены.
const validateEnv = () => {
  const errors = [];
  const secret = process.env.JWT_SECRET?.trim();

  if (!secret) {
    errors.push("JWT_SECRET is not set");
  } else if (WEAK_SECRETS.has(secret.toLowerCase())) {
    errors.push("JWT_SECRET still uses the example value, generate a real one");
  } else if (secret.length < MIN_SECRET_LENGTH) {
    errors.push(`JWT_SECRET must be at least ${MIN_SECRET_LENGTH} characters long`);
  }

  if (!process.env.MONGODB_URI?.trim()) {
    errors.push("MONGODB_URI is not set");
  }

  if (errors.length) {
    throw new Error(`Invalid server configuration:\n- ${errors.join("\n- ")}`);
  }
};

export default validateEnv;
