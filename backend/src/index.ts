import { createApp } from './app';
import { describeLlmSetup, parseEnv } from './env';
import { createLogger } from './logger';

// Local development reads backend/.env if present; hosting platforms set real environment variables.
// Tests run with their own settings (mock AI, in-memory share links), never the developer's keys.
if (process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test') {
  try {
    process.loadEnvFile();
  } catch {
    // No .env file: defaults apply (mock LLM, localhost origins).
  }
}

const env = parseEnv();
const logger = createLogger(env);
const app = createApp(env, logger);

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, 'BriefReady API listening');
  logger.info(describeLlmSetup(env));
});

function shutdown(signal: string): void {
  logger.info({ signal }, 'shutting down');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
