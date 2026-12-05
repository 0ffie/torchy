const LOCAL_DEVELOPMENT_API_URL = "http://localhost:80";
const REQUEST_TIMEOUT_MS = 15_000;

type ApiUrlSource =
  | "EXPO_PUBLIC_API_URL"
  | "EXPO_PUBLIC_DOMAIN"
  | "development-default";

export type ApiErrorCode =
  | "AUTH_INVALID_CREDENTIALS"
  | "AUTH_EMAIL_IN_USE"
  | "AUTH_INVALID_EMAIL"
  | "AUTH_WEAK_PASSWORD"
  | "AUTH_RATE_LIMITED"
  | "AUTH_SESSION_EXPIRED"
  | "AUTH_ACCOUNT_DISABLED"
  | "AUTH_SERVER_ERROR"
  | "AUTH_INVALID_REQUEST"
  | "NETWORK_OFFLINE"
  | "REQUEST_TIMEOUT"
  | "REQUEST_UNAVAILABLE"
  | "JOB_CHANGED"
  | "JOB_NOT_SCHEDULABLE"
  | "JOB_NOT_CANCELLABLE"
  | "SCHEDULE_CHANGED"
  | "CANCELLATION_PENDING"
  | "NO_PENDING_CANCELLATION"
  | "UNKNOWN_ERROR";

interface ApiErrorBody {
  code?: ApiErrorCode;
  error?: string;
  message?: string;
}

interface AuthSessionAdapter {
  getAccessToken: () => string | null;
  refreshAccessToken: () => Promise<boolean>;
}

let authSessionAdapter: AuthSessionAdapter | null = null;

export function configureApiAuth(adapter: AuthSessionAdapter | null): void {
  authSessionAdapter = adapter;
}

function toAbsoluteUrl(value: string | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    return new URL(candidate).origin;
  } catch {
    return null;
  }
}

function isUnsafeProductionUrl(url: string): boolean {
  const host = new URL(url).hostname.toLowerCase();
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host.endsWith(".replit.dev") ||
    host.endsWith(".expo.dev")
  );
}

function resolveApiBaseUrl(): { url: string; source: ApiUrlSource } {
  const configuredApiUrl = toAbsoluteUrl(process.env.EXPO_PUBLIC_API_URL);
  const configuredDomainUrl = toAbsoluteUrl(process.env.EXPO_PUBLIC_DOMAIN);
  const isDevelopmentBuild = typeof __DEV__ !== "undefined" && __DEV__;

  if (!isDevelopmentBuild) {
    if (!configuredApiUrl) {
      throw new Error(
        "EXPO_PUBLIC_API_URL must be set to the stable HTTPS backend for production builds.",
      );
    }
    if (
      !configuredApiUrl.startsWith("https://") ||
      isUnsafeProductionUrl(configuredApiUrl)
    ) {
      throw new Error(
        "EXPO_PUBLIC_API_URL must be a stable public HTTPS URL in production.",
      );
    }
    return { url: configuredApiUrl, source: "EXPO_PUBLIC_API_URL" };
  }

  if (configuredApiUrl) {
    return { url: configuredApiUrl, source: "EXPO_PUBLIC_API_URL" };
  }

  if (configuredDomainUrl) {
    return { url: configuredDomainUrl, source: "EXPO_PUBLIC_DOMAIN" };
  }

  return { url: LOCAL_DEVELOPMENT_API_URL, source: "development-default" };
}

const resolvedApi = resolveApiBaseUrl();
export const BASE_URL = resolvedApi.url;
export const API_URL_SOURCE = resolvedApi.source;

export function buildApiUrl(path: string): string {
  return `${BASE_URL}/api${path}`;
}

async function fetchWithTimeout(url: string, options: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new ApiError(
        0,
        "Torchy is taking longer than expected to respond. Please try again.",
        { code: "REQUEST_TIMEOUT" },
        "REQUEST_TIMEOUT",
      );
    }
    throw new ApiError(
      0,
      "You appear to be offline. Check your connection and try again.",
      { code: "NETWORK_OFFLINE" },
      "NETWORK_OFFLINE",
    );
  } finally {
    clearTimeout(timeout);
  }
}

async function parseError(response: Response, fallback: string): Promise<ApiError> {
  const body = (await response.json().catch(() => ({}))) as ApiErrorBody;
  return new ApiError(
    response.status,
    body.error ?? body.message ?? fallback,
    body,
    body.code ?? "UNKNOWN_ERROR",
  );
}

function tokenForRequest(fallbackToken: string | null): string | null {
  return authSessionAdapter?.getAccessToken() ?? fallbackToken;
}

async function authorizedFetch(
  path: string,
  options: RequestInit,
  fallbackToken: string | null,
  allowRefresh = true,
): Promise<Response> {
  const token = tokenForRequest(fallbackToken);
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  let response = await fetchWithTimeout(buildApiUrl(path), { ...options, headers });
  if (
    response.status !== 401 ||
    !allowRefresh ||
    !token ||
    !authSessionAdapter
  ) {
    return response;
  }

  const refreshed = await authSessionAdapter.refreshAccessToken();
  if (!refreshed) return response;

  const refreshedToken = authSessionAdapter.getAccessToken();
  const retryHeaders = { ...headers };
  if (refreshedToken) retryHeaders.Authorization = `Bearer ${refreshedToken}`;
  return fetchWithTimeout(buildApiUrl(path), { ...options, headers: retryHeaders });
}

export async function postPublicApi<T = unknown>(
  path: string,
  body: unknown,
): Promise<T> {
  const response = await fetchWithTimeout(buildApiUrl(path), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw await parseError(response, "Request failed");
  return response.json() as Promise<T>;
}

export function buildApiClient(accessToken: string | null) {
  async function request<T = unknown>(
    path: string,
    options: RequestInit = {},
  ): Promise<T> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(options.headers as Record<string, string>),
    };
    const response = await authorizedFetch(path, { ...options, headers }, accessToken);

    if (!response.ok) {
      throw await parseError(response, "Request failed");
    }

    if (response.status === 204) return undefined as T;
    return response.json() as Promise<T>;
  }

  async function uploadFile<T = unknown>(path: string, formData: FormData): Promise<T> {
    const response = await authorizedFetch(
      path,
      { method: "POST", body: formData },
      accessToken,
    );
    if (!response.ok) {
      throw await parseError(response, "Upload failed");
    }
    return response.json() as Promise<T>;
  }

  return {
    get: <T = unknown>(path: string) => request<T>(path, { method: "GET" }),
    post: <T = unknown>(path: string, body?: unknown) =>
      request<T>(path, { method: "POST", body: JSON.stringify(body) }),
    patch: <T = unknown>(path: string, body?: unknown) =>
      request<T>(path, { method: "PATCH", body: JSON.stringify(body) }),
    delete: <T = unknown>(path: string) => request<T>(path, { method: "DELETE" }),
    uploadFile,
  };
}

export class ApiError extends Error {
  status: number;
  body: unknown;
  code: ApiErrorCode;

  constructor(status: number, message: string, body: unknown, code: ApiErrorCode = "UNKNOWN_ERROR") {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
    this.code = code;
  }
}