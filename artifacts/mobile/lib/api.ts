const LOCAL_DEVELOPMENT_API_URL = "http://localhost:80";
const PRODUCTION_API_URL = "https://gettorchy.com";
const REQUEST_TIMEOUT_MS = 15_000;

type ApiUrlSource =
  | "EXPO_PUBLIC_API_URL"
  | "EXPO_PUBLIC_DOMAIN"
  | "production-default"
  | "development-default";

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

  if (configuredApiUrl && (isDevelopmentBuild || !isUnsafeProductionUrl(configuredApiUrl))) {
    return { url: configuredApiUrl, source: "EXPO_PUBLIC_API_URL" };
  }

  if (configuredDomainUrl && (isDevelopmentBuild || !isUnsafeProductionUrl(configuredDomainUrl))) {
    return { url: configuredDomainUrl, source: "EXPO_PUBLIC_DOMAIN" };
  }

  // A native release must never fall back to a device-local API server.
  // The EAS production profile supplies this same public URL explicitly.
  if (!isDevelopmentBuild) {
    return { url: PRODUCTION_API_URL, source: "production-default" };
  }

  return { url: LOCAL_DEVELOPMENT_API_URL, source: "development-default" };
}

const resolvedApi = resolveApiBaseUrl();
export const BASE_URL = resolvedApi.url;
export const API_URL_SOURCE = resolvedApi.source;

export function buildApiUrl(path: string): string {
  return `${BASE_URL}/api${path}`;
}

export function buildApiClient(accessToken: string | null) {
  async function request<T = unknown>(
    path: string,
    options: RequestInit = {}
  ): Promise<T> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(options.headers as Record<string, string>),
    };
    if (accessToken) {
      headers["Authorization"] = `Bearer ${accessToken}`;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch(buildApiUrl(path), {
        ...options,
        headers,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!res.ok) {
      const body = await res.json().catch(() => ({ error: "Unknown error" }));
      throw new ApiError(res.status, (body as { error?: string }).error ?? "Request failed", body);
    }

    return res.json() as Promise<T>;
  }

  async function uploadFile<T = unknown>(path: string, formData: FormData): Promise<T> {
    const headers: Record<string, string> = {};
    if (accessToken) {
      headers["Authorization"] = `Bearer ${accessToken}`;
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch(buildApiUrl(path), {
        method: "POST",
        headers,
        body: formData,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }
    if (!res.ok) {
      const body = await res.json().catch(() => ({ error: "Unknown error" }));
      throw new ApiError(res.status, (body as { error?: string }).error ?? "Upload failed", body);
    }
    return res.json() as Promise<T>;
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
  constructor(status: number, message: string, body: unknown) {
    super(message);
    this.status = status;
    this.body = body;
  }
}
