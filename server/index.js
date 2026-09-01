import 'dotenv/config';

import { createApp } from './app.js';
import { getServerConfig } from './config.js';
import dbConnection from './utils/connectDB.js';

const config = getServerConfig(process.env);

await dbConnection(config.mongodbUri);

const app = createApp({ allowedOrigins: config.allowedOrigins });
const server = app.listen(config.port, () => {
  console.log(`Server listening on ${config.port}`);
});

const shutdown = (signal) => {
  console.log(`${signal} received, shutting down`);
  server.close(() => process.exit(0));
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
