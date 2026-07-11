import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import * as SecureStore from "expo-secure-store";

const BASE_URL = process.env.EXPO_PUBLIC_DOMAIN
  ? `https://${process.env.EXPO_PUBLIC_DOMAIN}`
  : "http://localhost:80";

const ACCESS_TOKEN_KEY = "torchy_access_token";
const REFRESH_TOKEN_KEY = "torchy_refresh_token";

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

async function apiPost(path: string, body: unknown): Promise<{ ok: boolean; data: unknown }> {
  const res = await fetch(`${BASE_URL}/api${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  return { ok: res.ok, data };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const storeTokens = async (access: string, refresh: string) => {
    await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, access);
    await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, refresh);
  };

  const clearTokens = async () => {
    await SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY);
    await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
  };

  const refreshAuth = useCallback(async (): Promise<boolean> => {
    try {
      const stored = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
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
    const { ok, data } = await apiPost("/auth/login", { email, password });
    if (!ok) {
      const err = (data as { error?: string }).error ?? "Login failed";
      throw new Error(err);
    }
    const { accessToken: access, refreshToken: refresh, user: u } = data as { accessToken: string; refreshToken: string; user: AuthUser };
    await storeTokens(access, refresh);
    setAccessToken(access);
    setUser(u);
  }, []);

  const register = useCallback(async (email: string, password: string, name: string, role: "customer" | "business") => {
    const { ok, data } = await apiPost("/auth/register", { email, password, name, role });
    if (!ok) {
      const err = (data as { error?: string }).error ?? "Registration failed";
      throw new Error(err);
    }
    const { accessToken: access, refreshToken: refresh, user: u } = data as { accessToken: string; refreshToken: string; user: AuthUser };
    await storeTokens(access, refresh);
    setAccessToken(access);
    setUser(u);
  }, []);

  const logout = useCallback(async () => {
    try {
      const stored = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
      if (stored) await apiPost("/auth/logout", { refreshToken: stored });
    } catch {}
    await clearTokens();
    setAccessToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, accessToken, isLoading, login, register, logout, refreshAuth }}>
      {children}
    </AuthContext.Provider>
  );
}
