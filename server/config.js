const DEFAULT_ORIGIN = 'http://localhost:3000';

export function parseAllowedOrigins(value) {
  if (!value) return [DEFAULT_ORIGIN];

  const origins = value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return [...new Set(origins)];
}

export function getServerConfig(env) {
  const missing = ['MONGODB_URI', 'JWT_SECRET'].filter((name) => !env[name]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }

  const port = Number(env.PORT || 8800);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }

  return {
    allowedOrigins: parseAllowedOrigins(env.CLIENT_URL || env.CLIENT_ORIGINS),
    mongodbUri: env.MONGODB_URI,
    port,
  };
}
