import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";

const accountModeKey = (userId: number) => `@torchy_account_mode:${userId}`;
type AccountMode = "customer" | "business";

interface AccountModeContextValue {
  accountMode: AccountMode;
  isLoaded: boolean;
  setAccountMode: (mode: AccountMode) => Promise<void>;
}

const AccountModeContext = createContext<AccountModeContextValue | null>(null);

export function AccountModeProvider({ children }: { children: React.ReactNode }) {
  const { user, isLoading: authLoading } = useAuth();
  const [accountMode, setAccountModeState] = useState<AccountMode>("customer");
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (authLoading) return;

    if (!user) {
      setAccountModeState("customer");
      setIsLoaded(true);
      return;
    }

    setIsLoaded(false);
    const defaultMode: AccountMode = user.role === "business" ? "business" : "customer";
    AsyncStorage.getItem(accountModeKey(user.id))
      .then((val) => {
        if (cancelled) return;
        const savedMode =
          val === "business" && user.role === "business"
            ? "business"
            : val === "customer"
              ? "customer"
              : defaultMode;
        setAccountModeState(savedMode);
      })
      .catch(() => {
        if (!cancelled) setAccountModeState(defaultMode);
      })
      .finally(() => {
        if (!cancelled) setIsLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, [authLoading, user]);

  const setAccountMode = useCallback(async (mode: AccountMode) => {
    if (!user) return;
    const allowedMode = mode === "business" && user.role !== "business" ? "customer" : mode;
    setAccountModeState(allowedMode);
    await AsyncStorage.setItem(accountModeKey(user.id), allowedMode);
  }, [user]);

  return (
    <AccountModeContext.Provider value={{ accountMode, isLoaded, setAccountMode }}>
      {children}
    </AccountModeContext.Provider>
  );
}

export function useAccountMode(): AccountModeContextValue {
  const ctx = useContext(AccountModeContext);
  if (!ctx) throw new Error("useAccountMode must be used inside AccountModeProvider");
  return ctx;
}
