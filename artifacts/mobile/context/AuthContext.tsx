import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState, type AppStateStatus } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { setAuthTokenGetter } from "@workspace/api-client-react";
import * as storage from "@/lib/secureStorage";
import {
  API_URL_SOURCE,
  ApiError,
  BASE_URL,
  buildApiUrl,
  configureApiAuth,
} from "@/lib/api";
import { classifyRefreshFailure } from "@/lib/authLifecycle";

const ACCESS_TOKEN_KEY = "torchy_access_token";
const REFRESH_TOKEN_KEY = "torchy_refresh_token";
const USER_KEY = "torchy_auth_user";
export const PUSH_TOKEN_KEY = "torchy_push_token";
const REQUEST_TIMEOUT_MS = 15_000;
const FOREGROUND_REFRESH_AGE_MS = 10 * 60 * 1_000;

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: "customer" | "business";
}

export type AuthStatus =
  | "initializing"
  | "authenticated"
  | "recoverable-error"
  | "unauthenticated";

interface AuthState {
  status: AuthStatus;
  user: AuthUser | null;
  accessToken: string | null;
  error: string | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  accessToken: string | null;
  authStatus: AuthStatus;
  sessionError: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string, role: "customer" | "business") => Promise<void>;
  logout: () => Promise<void>;
  refreshAuth: () => Promise<boolean>;
  retrySession: () => Promise<void>;
}

interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

interface AuthApiResponse {
  ok: boolean;
  status: number;
  data: {
    code?: string;
    error?: string;
    accessToken?: string;
    refreshToken?: string;
    user?: AuthUser;
  };
}

function isAuthResponse(data: AuthApiResponse["data"]): data is AuthResponse {
  return (
    typeof data.accessToken === "string" &&
    typeof data.refreshToken === "string" &&
    !!data.user &&
    typeof data.user.id === "number" &&
    typeof data.user.email === "string" &&
    typeof data.user.name === "string" &&
    (data.user.role === "customer" || data.user.role === "business")
  );
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

function dlog(label: string, ...args: unknown[]) {
  if (__DEV__) console.log(`[AUTH] ${label}`, ...args);
}

function authDiagnostic(label: string, details?: Record<string, unknown>) {
  if (details) {
    console.info(`[AUTH_DIAGNOSTIC] ${label}`, details);
    return;
  }
  console.info(`[AUTH_DIAGNOSTIC] ${label}`);
}

async function apiPost(
  path: string,
  body: unknown,
  operation: "LOGIN" | "SIGNUP" | "REFRESH" | "LOGOUT",
): Promise<AuthApiResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    if (operation === "LOGIN") {
      authDiagnostic("AUTH_ENVIRONMENT", {
        environment: __DEV__ ? "development" : "production",
      });
      authDiagnostic("AUTH_API_BASE_URL", {
        baseUrl: BASE_URL,
        source: API_URL_SOURCE,
      });
      authDiagnostic("AUTH_LOGIN_REQUEST_STARTED");
    }
    dlog("AUTH_API_ORIGIN_RESOLVED", { baseUrl: BASE_URL, source: API_URL_SOURCE });
    dlog(`${operation}_REQUEST_STARTED`);
    const response = await fetch(buildApiUrl(path), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (operation === "LOGIN") {
      authDiagnostic("AUTH_LOGIN_REQUEST_REACHED_SERVER");
      authDiagnostic("AUTH_LOGIN_RESPONSE_STATUS", {
        status: response.status,
        ok: response.ok,
      });
      if (response.status >= 500) {
        authDiagnostic("AUTH_LOGIN_SERVER_ERROR", { status: response.status });
      }
    }
    const data = await response.json().catch(() => ({}));
    dlog(`${operation}_RESPONSE`, { status: response.status, ok: response.ok });
    return { ok: response.ok, status: response.status, data };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      if (operation === "LOGIN") authDiagnostic("AUTH_LOGIN_TIMEOUT");
      dlog(`${operation}_ERROR`, { reason: "timeout" });
      throw new ApiError(
        0,
        "Torchy is taking longer than expected to respond. Please try again.",
        { code: "REQUEST_TIMEOUT" },
        "REQUEST_TIMEOUT",
      );
    }
    if (operation === "LOGIN") {
      authDiagnostic("AUTH_LOGIN_SERVER_ERROR", { reason: "network" });
    }
    dlog(`${operation}_ERROR`, { reason: "network" });
    throw new ApiError(
      0,
      "You appear to be offline. Check your connection and try again.",
      { code: "NETWORK_OFFLINE" },
      "NETWORK_OFFLINE",
    );
  } finally {
    clearTimeout(timer);
  }
}

function parseCachedUser(value: string | null): AuthUser | null {
  if (!value) return null;
  try {
    const user = JSON.parse(value) as AuthUser;
    if (
      typeof user.id === "number" &&
      typeof user.email === "string" &&
      typeof user.name === "string" &&
      (user.role === "customer" || user.role === "business")
    ) {
      return user;
    }
  } catch {}
  return null;
}

function loginMessage(response: AuthApiResponse): string {
  if (response.status === 401 || response.status === 404) {
    return "Invalid email or password.";
  }
  if (response.status === 429 || response.data.code === "AUTH_RATE_LIMITED") {
    return "Too many sign-in attempts. Please wait a moment and try again.";
  }
  if (response.data.code === "AUTH_ACCOUNT_DISABLED") {
    return "Your account is currently unavailable. Contact Torchy Support.";
  }
  return response.status >= 500
    ? "We couldn’t sign you in right now. Please try again."
    : "Invalid email or password.";
}

function signupMessage(response: AuthApiResponse): string {
  switch (response.data.code) {
    case "AUTH_EMAIL_IN_USE":
      return "An account already exists with this email. Try signing in instead.";
    case "AUTH_INVALID_EMAIL":
      return "Enter a valid email address.";
    case "AUTH_WEAK_PASSWORD":
      return "Choose a stronger password.";
    case "AUTH_RATE_LIMITED":
      return "Too many account creation attempts. Please wait a moment and try again.";
    default:
      return response.status >= 500
        ? "We couldn’t create your account right now. Please try again."
        : "We couldn’t create your account. Check your details and try again.";
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authState, setAuthStateValue] = useState<AuthState>({
    status: "initializing",
    user: null,
    accessToken: null,
    error: null,
  });
  const stateRef = useRef(authState);
  const refreshPromiseRef = useRef<Promise<boolean> | null>(null);
  const sessionGenerationRef = useRef(0);
  const sessionMutationRef = useRef<Promise<void>>(Promise.resolve());
  const lastRefreshAtRef = useRef(0);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);

  const setAuthState = useCallback((next: AuthState) => {
    stateRef.current = next;
    setAuthStateValue(next);
  }, []);

  const runSessionMutation = useCallback(async <T,>(
    action: () => Promise<T>,
  ): Promise<T> => {
    const previous = sessionMutationRef.current;
    let release!: () => void;
    sessionMutationRef.current = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return await action();
    } finally {
      release();
    }
  }, []);

  const storeSession = useCallback(async (session: AuthResponse) => {
    try {
      await Promise.all([
        storage.setItem(ACCESS_TOKEN_KEY, session.accessToken),
        storage.setItem(REFRESH_TOKEN_KEY, session.refreshToken),
        storage.setItem(USER_KEY, JSON.stringify(session.user)),
      ]);
    } catch (error) {
      await Promise.allSettled([
        storage.deleteItem(ACCESS_TOKEN_KEY),
        storage.deleteItem(REFRESH_TOKEN_KEY),
        storage.deleteItem(USER_KEY),
      ]);
      throw error;
    }
  }, []);

  const clearSession = useCallback(async () => {
    await Promise.all([
      storage.deleteItem(ACCESS_TOKEN_KEY),
      storage.deleteItem(REFRESH_TOKEN_KEY),
      storage.deleteItem(USER_KEY),
    ]);
  }, []);

  const performRefresh = useCallback(async (): Promise<boolean> => {
    const generation = sessionGenerationRef.current;
    dlog("AUTH_REFRESH_STARTED");
    authDiagnostic("SECURE_STORE_READ_STARTED");
    let refreshToken: string | null;
    let cachedAccessToken: string | null;
    let cachedUserValue: string | null;
    try {
      [refreshToken, cachedAccessToken, cachedUserValue] = await Promise.all([
        storage.getItem(REFRESH_TOKEN_KEY),
        storage.getItem(ACCESS_TOKEN_KEY),
        storage.getItem(USER_KEY),
      ]);
      authDiagnostic("SECURE_STORE_READ_SUCCESS");
    } catch (error) {
      authDiagnostic("SECURE_STORE_READ_ERROR", {
        reason: error instanceof Error ? error.name : "unknown",
      });
      if (generation !== sessionGenerationRef.current) return false;
      setAuthState({
        status: "recoverable-error",
        user: stateRef.current.user,
        accessToken: stateRef.current.accessToken,
        error: "We couldn’t restore your saved session. Please try again.",
      });
      return false;
    }
    const cachedUser = parseCachedUser(cachedUserValue);

    if (!refreshToken) {
      if (generation !== sessionGenerationRef.current) return false;
      dlog("AUTH_SECURE_SESSION_NOT_FOUND");
      setAuthState({
        status: "unauthenticated",
        user: null,
        accessToken: null,
        error: null,
      });
      return false;
    }

    dlog("AUTH_SECURE_SESSION_FOUND", { hasCachedUser: !!cachedUser });
    try {
      const response = await apiPost("/auth/refresh", { refreshToken }, "REFRESH");
      if (!response.ok) {
        if (
          classifyRefreshFailure(response.status, response.data.code) ===
          "clear-session"
        ) {
          dlog("AUTH_FORCED_LOGOUT", { reason: response.data.code ?? "invalid_refresh" });
          await runSessionMutation(async () => {
            if (generation !== sessionGenerationRef.current) return;
            await clearSession();
            if (generation !== sessionGenerationRef.current) return;
            setAuthState({
              status: "unauthenticated",
              user: null,
              accessToken: null,
              error: null,
            });
          });
          return false;
        }

        if (generation !== sessionGenerationRef.current) return false;
        dlog("AUTH_REFRESH_FAILED", { reason: "recoverable_server_error", status: response.status });
        setAuthState({
          status: "recoverable-error",
          user: cachedUser ?? stateRef.current.user,
          accessToken: cachedAccessToken ?? stateRef.current.accessToken,
          error: "We’re having trouble reconnecting. Check your connection and try again.",
        });
        return false;
      }

      const session = response.data as AuthResponse;
      const stored = await runSessionMutation(async () => {
        if (generation !== sessionGenerationRef.current) return false;
        await storeSession(session);
        if (generation !== sessionGenerationRef.current) return false;
        return true;
      });
      if (!stored) {
        if (generation !== sessionGenerationRef.current) {
          void apiPost(
            "/auth/logout",
            { refreshToken: session.refreshToken },
            "LOGOUT",
          ).catch(() => undefined);
        }
        return false;
      }
      if (generation !== sessionGenerationRef.current) {
        void apiPost(
          "/auth/logout",
          { refreshToken: session.refreshToken },
          "LOGOUT",
        ).catch(() => undefined);
        return false;
      }
      lastRefreshAtRef.current = Date.now();
      setAuthState({
        status: "authenticated",
        user: session.user,
        accessToken: session.accessToken,
        error: null,
      });
      dlog("AUTH_REFRESH_SUCCESS");
      dlog("AUTH_USER_RESTORED", { userId: session.user.id, role: session.user.role });
      return true;
    } catch (error) {
      if (generation !== sessionGenerationRef.current) return false;
      dlog("AUTH_REFRESH_FAILED", {
        reason: error instanceof ApiError ? error.code : "unknown",
      });
      setAuthState({
        status: "recoverable-error",
        user: cachedUser ?? stateRef.current.user,
        accessToken: cachedAccessToken ?? stateRef.current.accessToken,
        error: "We’re having trouble reconnecting. Check your connection and try again.",
      });
      return false;
    }
  }, [clearSession, runSessionMutation, setAuthState, storeSession]);

  const refreshAuth = useCallback(async (): Promise<boolean> => {
    if (!refreshPromiseRef.current) {
      refreshPromiseRef.current = performRefresh().finally(() => {
        refreshPromiseRef.current = null;
      });
    }
    return refreshPromiseRef.current;
  }, [performRefresh]);

  useEffect(() => {
    authDiagnostic("AUTH_INIT_STARTED");
    dlog("AUTH_INIT_STARTED");
    void refreshAuth();
  }, [refreshAuth]);

  useEffect(() => {
    configureApiAuth({
      getAccessToken: () => stateRef.current.accessToken,
      refreshAccessToken: refreshAuth,
    });
    setAuthTokenGetter(() => stateRef.current.accessToken);
    return () => {
      configureApiAuth(null);
      setAuthTokenGetter(null);
    };
  }, [refreshAuth]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      const wasInactive = /inactive|background/.test(appStateRef.current);
      appStateRef.current = nextState;
      if (
        wasInactive &&
        nextState === "active" &&
        stateRef.current.user &&
        Date.now() - lastRefreshAtRef.current >= FOREGROUND_REFRESH_AGE_MS
      ) {
        dlog("AUTH_SESSION_VALIDATE_STARTED", { reason: "foreground" });
        void refreshAuth();
      }
    });
    return () => subscription.remove();
  }, [refreshAuth]);

  const login = useCallback(async (email: string, password: string) => {
    dlog("LOGIN_STARTED");
    const response = await apiPost("/auth/login", { email, password }, "LOGIN");
    if (!response.ok) {
      const message = loginMessage(response);
      dlog("LOGIN_ERROR", { status: response.status, code: response.data.code });
      throw new Error(message);
    }
    if (!isAuthResponse(response.data)) {
      dlog("LOGIN_ERROR", { reason: "invalid_auth_response" });
      throw new Error("We couldn’t sign you in right now. Please try again.");
    }
    const session = response.data;
    const generation = ++sessionGenerationRef.current;
    let sessionPersisted = false;
    for (let attempt = 1; attempt <= 2 && !sessionPersisted; attempt += 1) {
      try {
        await runSessionMutation(async () => {
          if (generation === sessionGenerationRef.current) await storeSession(session);
        });
        sessionPersisted = generation === sessionGenerationRef.current;
      } catch (error) {
        dlog("LOGIN_SESSION_STORE_FAILED", {
          attempt,
          reason: error instanceof Error ? error.name : "unknown",
        });
      }
    }
    if (generation !== sessionGenerationRef.current) return;
    lastRefreshAtRef.current = Date.now();
    setAuthState({
      status: "authenticated",
      user: session.user,
      accessToken: session.accessToken,
      error: null,
    });
    dlog("LOGIN_SUCCESS", { userId: session.user.id, role: session.user.role });
  }, [runSessionMutation, setAuthState, storeSession]);

  const register = useCallback(async (
    email: string,
    password: string,
    name: string,
    role: "customer" | "business",
  ) => {
    dlog("SIGNUP_STARTED");
    dlog("SIGNUP_AUTH_REQUEST_STARTED");
    const response = await apiPost("/auth/register", { email, password, name, role }, "SIGNUP");
    if (!response.ok) {
      const message = signupMessage(response);
      dlog("SIGNUP_AUTH_FAILED", { status: response.status, code: response.data.code });
      dlog("SIGNUP_ERROR", { status: response.status, code: response.data.code });
      throw new Error(message);
    }
    if (!isAuthResponse(response.data)) {
      dlog("SIGNUP_AUTH_FAILED", { reason: "invalid_auth_response" });
      throw new Error("We couldn’t create your account right now. Please try again.");
    }
    const session = response.data;
    dlog("SIGNUP_AUTH_SUCCESS", { userId: session.user?.id, role: session.user?.role });
    const generation = ++sessionGenerationRef.current;
    let sessionPersisted = false;
    for (let attempt = 1; attempt <= 2 && !sessionPersisted; attempt += 1) {
      try {
        await runSessionMutation(async () => {
          if (generation === sessionGenerationRef.current) await storeSession(session);
        });
        sessionPersisted = generation === sessionGenerationRef.current;
      } catch (error) {
        dlog("SIGNUP_SESSION_STORE_FAILED", {
          attempt,
          reason: error instanceof Error ? error.name : "unknown",
        });
      }
    }
    if (generation !== sessionGenerationRef.current) return;
    lastRefreshAtRef.current = Date.now();
    setAuthState({
      status: "authenticated",
      user: session.user,
      accessToken: session.accessToken,
      error: null,
    });
    dlog("SIGNUP_SESSION_READY", { userId: session.user.id, persisted: sessionPersisted });
    dlog("SIGNUP_SUCCESS", { userId: session.user.id, role: session.user.role });
  }, [runSessionMutation, setAuthState, storeSession]);

  const logout = useCallback(async () => {
    dlog("AUTH_LOGOUT_REQUESTED");
    const generation = ++sessionGenerationRef.current;
    const [refreshToken, pushToken] = await Promise.all([
      storage.getItem(REFRESH_TOKEN_KEY),
      AsyncStorage.getItem(PUSH_TOKEN_KEY),
    ]);
    const accessToken = stateRef.current.accessToken;

    await runSessionMutation(async () => {
      if (generation === sessionGenerationRef.current) await clearSession();
    });
    if (generation !== sessionGenerationRef.current) return;
    setAuthState({
      status: "unauthenticated",
      user: null,
      accessToken: null,
      error: null,
    });

    const cleanup: Promise<unknown>[] = [];
    if (refreshToken) {
      cleanup.push(apiPost("/auth/logout", { refreshToken }, "LOGOUT").catch(() => undefined));
    }
    if (pushToken && accessToken) {
      cleanup.push(
        fetch(`${BASE_URL}/api/devices/${encodeURIComponent(pushToken)}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${accessToken}` },
        })
          .then(() => AsyncStorage.removeItem(PUSH_TOKEN_KEY))
          .catch(() => undefined),
      );
    }
    await Promise.all(cleanup);
  }, [clearSession, runSessionMutation, setAuthState]);

  const retrySession = useCallback(async () => {
    setAuthState({
      ...stateRef.current,
      status: "initializing",
      error: null,
    });
    await refreshAuth();
  }, [refreshAuth, setAuthState]);

  const value = useMemo<AuthContextValue>(() => ({
    user: authState.user,
    accessToken: authState.accessToken,
    authStatus: authState.status,
    sessionError: authState.error,
    isLoading: authState.status === "initializing",
    login,
    register,
    logout,
    refreshAuth,
    retrySession,
  }), [authState, login, logout, refreshAuth, register, retrySession]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}