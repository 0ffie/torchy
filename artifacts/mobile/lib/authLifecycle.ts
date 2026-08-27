export type RefreshFailureDisposition = "clear-session" | "preserve-session";

const INVALID_SESSION_CODES = new Set([
  "AUTH_SESSION_EXPIRED",
  "AUTH_ACCOUNT_DISABLED",
  "AUTH_INVALID_REQUEST",
]);

export function classifyRefreshFailure(
  status: number,
  code: string | undefined,
): RefreshFailureDisposition {
  if ([400, 401, 403].includes(status) && code && INVALID_SESSION_CODES.has(code)) {
    return "clear-session";
  }
  return "preserve-session";
}