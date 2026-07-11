import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

const ACCOUNT_MODE_KEY = "@torchy_account_mode";
type AccountMode = "customer" | "business";

interface AccountModeContextValue {
  accountMode: AccountMode;
  isLoaded: boolean;
  setAccountMode: (mode: AccountMode) => Promise<void>;
}

const AccountModeContext = createContext<AccountModeContextValue | null>(null);

export function AccountModeProvider({ children }: { children: React.ReactNode }) {
  const [accountMode, setAccountModeState] = useState<AccountMode>("customer");
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(ACCOUNT_MODE_KEY)
      .then((val) => {
        if (val === "business") setAccountModeState("business");
        setIsLoaded(true);
      })
      .catch(() => setIsLoaded(true));
  }, []);

  const setAccountMode = useCallback(async (mode: AccountMode) => {
    setAccountModeState(mode);
    await AsyncStorage.setItem(ACCOUNT_MODE_KEY, mode);
  }, []);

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
