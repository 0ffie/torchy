type GlobalErrorHandler = (error: unknown, isFatal?: boolean) => void;

type ErrorUtilsApi = {
  getGlobalHandler?: () => GlobalErrorHandler;
  setGlobalHandler?: (handler: GlobalErrorHandler) => void;
};

let latestCheckpoint = "ENTRY_INITIALIZED";
let handlerInstalled = false;

function sanitize(value: unknown): string {
  const text = value instanceof Error ? value.message : String(value ?? "");
  return text
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [REDACTED]")
    .replace(
      /([?&](?:access_token|refresh_token|token|password)=)[^&\s]+/gi,
      "$1[REDACTED]",
    )
    .replace(
      /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g,
      "[REDACTED_JWT]",
    );
}

function safeStack(error: unknown): string | null {
  if (!(error instanceof Error) || !error.stack) return null;
  return sanitize(error.stack);
}

export function recordStartupCheckpoint(checkpoint: string): void {
  latestCheckpoint = checkpoint;
  console.info(`[STARTUP] ${checkpoint}`);
}

export function reportReactBoundaryError(
  error: Error,
  componentStack: string,
): void {
  console.error("[REACT_BOUNDARY_EXCEPTION]", {
    name: sanitize(error.name),
    message: sanitize(error.message),
    stack: safeStack(error),
    componentStack: sanitize(componentStack),
    startupCheckpoint: latestCheckpoint,
  });
}

export function installGlobalErrorHandler(): void {
  if (handlerInstalled) return;
  handlerInstalled = true;

  const errorUtils = (
    globalThis as typeof globalThis & { ErrorUtils?: ErrorUtilsApi }
  ).ErrorUtils;

  if (!errorUtils?.setGlobalHandler) {
    console.warn("[STARTUP] GLOBAL_ERROR_HANDLER_UNAVAILABLE");
    return;
  }

  const previousHandler = errorUtils.getGlobalHandler?.();
  errorUtils.setGlobalHandler((error, isFatal) => {
    console.error("[GLOBAL_JS_EXCEPTION]", {
      fatal: Boolean(isFatal),
      name: error instanceof Error ? sanitize(error.name) : "UnknownError",
      message: sanitize(error),
      stack: safeStack(error),
      startupCheckpoint: latestCheckpoint,
    });
    previousHandler?.(error, isFatal);
  });

  recordStartupCheckpoint("GLOBAL_ERROR_HANDLER_INSTALLED");
}