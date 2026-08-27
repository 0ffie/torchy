import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useAuth } from "@/context/AuthContext";
import { buildApiClient } from "@/lib/api";

interface TermsStatus {
  accepted: boolean;
  currentVersion: string;
  acceptedAt: string | null;
}

interface TermsContextValue {
  termsAccepted: boolean | null;
  isLoaded: boolean;
  loadError: string | null;
  acceptTerms: () => Promise<void>;
  retryTerms: () => void;
}

const TermsContext = createContext<TermsContextValue | null>(null);

export function TermsProvider({ children }: { children: React.ReactNode }) {
  const { accessToken, isLoading: authLoading } = useAuth();
  const [termsAccepted, setTermsAccepted] = useState<boolean | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadVersion, setReloadVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (authLoading) return;

    if (!accessToken) {
      setTermsAccepted(null);
      setLoadError(null);
      setIsLoaded(true);
      return;
    }

    setIsLoaded(false);
    setLoadError(null);
    buildApiClient(accessToken)
      .get<TermsStatus>("/terms/status")
      .then((status) => {
        if (!cancelled) setTermsAccepted(status.accepted);
      })
      .catch(() => {
        if (cancelled) return;
        setLoadError("We’re having trouble checking your account agreement. Tap to retry.");
      })
      .finally(() => {
        if (!cancelled) setIsLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, [accessToken, authLoading, reloadVersion]);

  const acceptTerms = useCallback(async () => {
    if (!accessToken) throw new Error("Your session is not ready. Please sign in again.");
    const result = await buildApiClient(accessToken).post<{ accepted: boolean }>(
      "/terms/accept",
      {},
    );
    if (!result.accepted) throw new Error("Terms acceptance was not saved.");
    setTermsAccepted(true);
    setLoadError(null);
  }, [accessToken]);

  const retryTerms = useCallback(() => {
    setReloadVersion((value) => value + 1);
  }, []);

  const value = useMemo(
    () => ({ termsAccepted, isLoaded, loadError, acceptTerms, retryTerms }),
    [termsAccepted, isLoaded, loadError, acceptTerms, retryTerms],
  );

  return <TermsContext.Provider value={value}>{children}</TermsContext.Provider>;
}

export function useTermsAcceptance(): TermsContextValue {
  const context = useContext(TermsContext);
  if (!context) throw new Error("useTermsAcceptance must be used inside TermsProvider");
  return context;
}