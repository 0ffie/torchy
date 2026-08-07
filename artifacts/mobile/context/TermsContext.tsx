/**
 * TermsContext — lets terms.tsx update the in-memory termsAccepted flag that
 * lives in RootLayout so that AuthGate sees the new value synchronously,
 * before router.replace() fires its segment-change effect.
 *
 * Without this, the acceptance is written to AsyncStorage but RootLayout's
 * useState never updates, causing an infinite redirect loop back to /terms.
 */
import React, { createContext, useContext } from "react";

interface TermsContextValue {
  setTermsAccepted: (accepted: boolean) => void;
}

const TermsContext = createContext<TermsContextValue>({
  setTermsAccepted: () => {},
});

export function TermsProvider({
  children,
  setTermsAccepted,
}: {
  children: React.ReactNode;
  setTermsAccepted: (accepted: boolean) => void;
}) {
  return (
    <TermsContext.Provider value={{ setTermsAccepted }}>
      {children}
    </TermsContext.Provider>
  );
}

export function useTermsAcceptance(): TermsContextValue {
  return useContext(TermsContext);
}
