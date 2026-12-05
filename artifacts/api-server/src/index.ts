import app from "./app";
import { logger } from "./lib/logger";
import { expireOverdueRequests } from "./lib/requestLifecycle";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});

// Requests also expire lazily on read; this sweep makes expiry (and its notifications) arrive on time.
const EXPIRY_SWEEP_MS = 60_000;
setInterval(() => {
  expireOverdueRequests().catch((err) => logger.error({ err }, "Request expiry sweep failed"));
}, EXPIRY_SWEEP_MS).unref();
