import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as storage from "@/lib/secureStorage";

const BASE_URL = process.env.EXPO_PUBLIC_DOMAIN
  ? `https://${process.env.EXPO_PUBLIC_DOMAIN}`
  : "http://localhost:80";

const ACCESS_TOKEN_KEY = "torchy_access_token";
const REFRESH_TOKEN_KEY = "torchy_refresh_token";
export const PUSH_TOKEN_KEY = "torchy_push_token";

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: "customer" | "business";
}

interface AuthContextValue {
  user: AuthUser | null;
  accessToken: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string, role: "customer" | "business") => Promise<void>;
  logout: () => Promise<void>;
  refreshAuth: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

const REQUEST_TIMEOUT_MS = 15_000;

function dlog(label: string, ...args: unknown[]) {
  if (__DEV__) console.log(`[AUTH] ${label}`, ...args);
}

/** Fetch with a hard 15-second timeout so a hung server never leaves the app
 *  in an infinite loading state. Returns { ok, status, data }. */
async function apiPost(path: string, body: unknown): Promise<{ ok: boolean; status: number; data: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${BASE_URL}/api${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await res.json();
    return { ok: res.ok, status: res.status, data };
  } catch (err: unknown) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("Request timed out. Please check your connection and try again.");
    }
    throw new Error("Network error. Please check your connection and try again.");
  } finally {
    clearTimeout(timer);
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const storeTokens = async (access: string, refresh: string) => {
    await storage.setItem(ACCESS_TOKEN_KEY, access);
    await storage.setItem(REFRESH_TOKEN_KEY, refresh);
  };

  const clearTokens = async () => {
    await storage.deleteItem(ACCESS_TOKEN_KEY);
    await storage.deleteItem(REFRESH_TOKEN_KEY);
  };

  const refreshAuth = useCallback(async (): Promise<boolean> => {
    try {
      const stored = await storage.getItem(REFRESH_TOKEN_KEY);
      if (!stored) return false;
      const { ok, data } = await apiPost("/auth/refresh", { refreshToken: stored });
      if (!ok) {
        await clearTokens();
        return false;
      }
      const { accessToken: newAccess, refreshToken: newRefresh, user: newUser } = data as { accessToken: string; refreshToken: string; user: AuthUser };
      await storeTokens(newAccess, newRefresh);
      setAccessToken(newAccess);
      setUser(newUser);
      return true;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    (async () => {
      await refreshAuth();
      setIsLoading(false);
    })();
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    dlog("LOGIN_STARTED");
    const { ok, status, data } = await apiPost("/auth/login", { email, password });
    if (!ok) {
      // Surface distinct messages for "no account" vs "wrong password" vs server error
      const serverMsg = (data as { error?: string }).error;
      const msg =
        status === 404 ? (serverMsg ?? "No account found with this email address.") :
        status === 401 ? (serverMsg ?? "Incorrect password. Please try again.") :
        status >= 500  ? "Server error. Please try again in a moment." :
                         (serverMsg ?? "Login failed. Please try again.");
      dlog("LOGIN_FAILED", { status, msg });
      throw new Error(msg);
    }
    const { accessToken: access, refreshToken: refresh, user: u } = data as { accessToken: string; refreshToken: string; user: AuthUser };
    await storeTokens(access, refresh);
    setAccessToken(access);
    setUser(u);
    dlog("LOGIN_SUCCESS", { userId: u.id, role: u.role });
  }, []);

  const register = useCallback(async (email: string, password: string, name: string, role: "customer" | "business") => {
    dlog("SIGNUP_STARTED");
    const { ok, status, data } = await apiPost("/auth/register", { email, password, name, role });
    if (!ok) {
      const serverMsg = (data as { error?: string }).error;
      const msg =
        status === 409 ? (serverMsg ?? "An account with this email already exists.") :
        status >= 500  ? "Server error during signup. Please try again." :
                         (serverMsg ?? "Registration failed. Please try again.");
      dlog("SIGNUP_FAILED", { status, msg });
      throw new Error(msg);
    }
    dlog("AUTH_ACCOUNT_CREATED");
    const { accessToken: access, refreshToken: refresh, user: u } = data as { accessToken: string; refreshToken: string; user: AuthUser };
    await storeTokens(access, refresh);
    setAccessToken(access);
    setUser(u);
    dlog("PROFILE_CREATION_SUCCESS", { userId: u.id, role: u.role });
  }, []);

  const logout = useCallback(async () => {
    try {
      const stored = await storage.getItem(REFRESH_TOKEN_KEY);
      if (stored) await apiPost("/auth/logout", { refreshToken: stored });
    } catch {}
    try {
      const pushToken = await AsyncStorage.getItem(PUSH_TOKEN_KEY);
      if (pushToken && accessToken) {
        await fetch(`${BASE_URL}/api/devices/${encodeURIComponent(pushToken)}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        await AsyncStorage.removeItem(PUSH_TOKEN_KEY);
      }
    } catch {}
    await clearTokens();
    setAccessToken(null);
    setUser(null);
  }, [accessToken]);

  return (
    <AuthContext.Provider value={{ user, accessToken, isLoading, login, register, logout, refreshAuth }}>
      {children}
    </AuthContext.Provider>
  );
}
