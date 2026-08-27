import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useAuth } from "@/context/AuthContext";
import { API_URL_SOURCE, BASE_URL, buildApiClient } from "@/lib/api";
import type { Language } from "@/i18n";

export interface UserProfile {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  city: string;
  country: string;
}

export interface AppSettings {
  language: Language;
  notificationsEnabled: boolean;
  newOffersEnabled: boolean;
  providerMessagesEnabled: boolean;
  jobUpdatesEnabled: boolean;
  promotionsEnabled: boolean;
  themePreference: "system" | "light" | "dark";
}

export interface SavedAddress {
  id: string;
  label: string;
  addressLine1: string;
  city: string;
  country: string;
  isDefault: boolean;
  createdAt: string;
}

export interface PaymentMethod {
  id: string;
  type: "card" | "apple_pay" | "google_pay" | "cash";
  brand?: string;
  last4?: string;
  expiryMonth?: number;
  expiryYear?: number;
  isDefault: boolean;
}

export interface ProfileUpdate extends Partial<UserProfile> {
  personalInfoCompleted?: boolean;
  locationStepCompleted?: boolean;
  notificationStepCompleted?: boolean;
  onboardingCompleted?: boolean;
  latitude?: number;
  longitude?: number;
  locationCity?: string;
  locationRegion?: string;
  locationCountry?: string;
  locationAddress?: string;
  locationSource?: "device" | "manual" | "saved_address";
}

interface ApiProfile {
  id: string;
  email: string;
  name: string;
  role: string;
  firstName: string;
  lastName: string;
  phone: string;
  city: string;
  country: string;
  notificationsEnabled: boolean;
  notifNewOffers: boolean;
  notifProviderMessages: boolean;
  notifJobUpdates: boolean;
  notifPromotions: boolean;
  onboardingCompleted: boolean;
  personalInfoCompleted: boolean;
  locationStepCompleted: boolean;
  notificationStepCompleted: boolean;
  addresses: SavedAddress[];
}

const DEFAULT_PROFILE: UserProfile = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  city: "",
  country: "",
};

const DEFAULT_SETTINGS: AppSettings = {
  language: "en",
  notificationsEnabled: true,
  newOffersEnabled: true,
  providerMessagesEnabled: true,
  jobUpdatesEnabled: true,
  promotionsEnabled: false,
  themePreference: "system",
};

const SETTINGS_KEY = "torchy_settings_guest";
const PAYMENT_KEY = "torchy_payment_methods_guest";

function dlog(label: string, ...args: unknown[]) {
  if (__DEV__) console.log(`[PROFILE] ${label}`, ...args);
}

const NOTIF_SETTING_TO_API: Partial<Record<keyof AppSettings, string>> = {
  notificationsEnabled: "notificationsEnabled",
  newOffersEnabled: "notifNewOffers",
  providerMessagesEnabled: "notifProviderMessages",
  jobUpdatesEnabled: "notifJobUpdates",
  promotionsEnabled: "notifPromotions",
};

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

interface ProfileContextValue {
  profile: UserProfile;
  settings: AppSettings;
  addresses: SavedAddress[];
  paymentMethods: PaymentMethod[];
  isLoaded: boolean;
  loadError: string | null;
  onboardingCompleted: boolean | null;
  personalInfoCompleted: boolean | null;
  locationStepCompleted: boolean | null;
  notificationStepCompleted: boolean | null;
  updateProfile: (partial: ProfileUpdate) => Promise<void>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  addAddress: (addr: Omit<SavedAddress, "id" | "createdAt">) => Promise<void>;
  updateAddress: (id: string, partial: Partial<Omit<SavedAddress, "id" | "createdAt">>) => Promise<void>;
  deleteAddress: (id: string) => Promise<void>;
  setDefaultAddress: (id: string) => Promise<void>;
  addPaymentMethod: (pm: Omit<PaymentMethod, "id">) => Promise<void>;
  removePaymentMethod: (id: string) => Promise<void>;
  setDefaultPaymentMethod: (id: string) => Promise<void>;
  clearProfile: () => Promise<void>;
  retryProfile: () => void;
}

const ProfileContext = createContext<ProfileContextValue | null>(null);

function apiProfileToLocal(data: ApiProfile): UserProfile {
  return {
    firstName: data.firstName ?? "",
    lastName: data.lastName ?? "",
    email: data.email ?? "",
    phone: data.phone ?? "",
    city: data.city ?? "",
    country: data.country ?? "",
  };
}

function apiProfileToSettings(data: ApiProfile, prev: AppSettings): AppSettings {
  return {
    ...prev,
    notificationsEnabled: data.notificationsEnabled,
    newOffersEnabled: data.notifNewOffers,
    providerMessagesEnabled: data.notifProviderMessages,
    jobUpdatesEnabled: data.notifJobUpdates,
    promotionsEnabled: data.notifPromotions,
  };
}

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const { accessToken, isLoading: authLoading } = useAuth();
  const accessTokenRef = useRef(accessToken);
  accessTokenRef.current = accessToken;

  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [onboardingCompleted, setOnboardingCompleted] = useState<boolean | null>(null);
  const [personalInfoCompleted, setPersonalInfoCompleted] = useState<boolean | null>(null);
  const [locationStepCompleted, setLocationStepCompleted] = useState<boolean | null>(null);
  const [notificationStepCompleted, setNotificationStepCompleted] = useState<boolean | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadVersion, setReloadVersion] = useState(0);

  useEffect(() => {
    (async () => {
      try {
        const [s, pm] = await Promise.all([
          AsyncStorage.getItem(SETTINGS_KEY),
          AsyncStorage.getItem(PAYMENT_KEY),
        ]);
        if (s) setSettings((prev) => ({ ...prev, ...JSON.parse(s) }));
        if (pm) setPaymentMethods(JSON.parse(pm));
      } catch (_) {}
    })();
  }, []);

  useEffect(() => {
    let cancelled = false;

    if (authLoading) return;

    if (!accessToken) {
      setProfile(DEFAULT_PROFILE);
      setAddresses([]);
      setOnboardingCompleted(null);
      setPersonalInfoCompleted(null);
      setLocationStepCompleted(null);
      setNotificationStepCompleted(null);
      setLoadError(null);
      setIsLoaded(true);
      return;
    }

    // A new authenticated session must wait for its profile result before the
    // auth gate decides whether to send the user to onboarding or terms.
    setIsLoaded(false);
    setLoadError(null);
    dlog("PROFILE_LOAD_STARTED", { baseUrl: BASE_URL, source: API_URL_SOURCE });
    const api = buildApiClient(accessToken);
    api
      .get<ApiProfile>("/profile")
      .then((data) => {
        if (cancelled) return;
        setProfile(apiProfileToLocal(data));
        setSettings((prev) => apiProfileToSettings(data, prev));
        setOnboardingCompleted(data.onboardingCompleted);
        setPersonalInfoCompleted(data.personalInfoCompleted);
        setLocationStepCompleted(data.locationStepCompleted);
        setNotificationStepCompleted(data.notificationStepCompleted);
        setAddresses(data.addresses ?? []);
        dlog("PROFILE_LOAD_SUCCESS");
      })
      .catch((error) => {
        if (cancelled) return;
        setLoadError("We’re having trouble loading your account. Tap to retry.");
        dlog("PROFILE_LOAD_FAILED", {
          message: error instanceof Error ? error.message : "unknown",
        });
      })
      .finally(() => {
        if (cancelled) return;
        setIsLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, [accessToken, authLoading, reloadVersion]);

  const retryProfile = useCallback(() => {
    setReloadVersion((value) => value + 1);
  }, []);

  const patchProfile = useCallback(async (updates: {
    addresses?: SavedAddress[];
  }) => {
    const token = accessTokenRef.current;
    if (!token) return;
    const api = buildApiClient(token);
    const data = await api.patch<ApiProfile>("/profile", updates);
    setProfile(apiProfileToLocal(data));
    setOnboardingCompleted(data.onboardingCompleted);
    setAddresses(data.addresses ?? []);
  }, []);

  const updateProfile = useCallback(
    async (partial: ProfileUpdate) => {
      if (!accessToken) {
        const {
          personalInfoCompleted: _p, locationStepCompleted: _l,
          notificationStepCompleted: _n, onboardingCompleted: _o,
          latitude: _lat, longitude: _lng, locationCity: _lc,
          locationRegion: _lr, locationCountry: _lco,
          locationAddress: _la, locationSource: _ls,
          ...profileFields
        } = partial;
        setProfile((prev) => ({ ...prev, ...profileFields }));
        return;
      }

      const api = buildApiClient(accessToken);
      const updated = await api.patch<ApiProfile>("/profile", partial);
      setProfile(apiProfileToLocal(updated));
      setSettings((prev) => apiProfileToSettings(updated, prev));
      setOnboardingCompleted(updated.onboardingCompleted);
      setPersonalInfoCompleted(updated.personalInfoCompleted);
      setLocationStepCompleted(updated.locationStepCompleted);
      setNotificationStepCompleted(updated.notificationStepCompleted);
      setAddresses(updated.addresses ?? []);
    },
    [accessToken]
  );

  const updateSettings = useCallback(
    async (partial: Partial<AppSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...partial };
        const { language: _l, themePreference: _t, ...rest } = next;
        AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify({ language: _l, themePreference: _t, ...rest })).catch(() => {});
        return next;
      });

      if (accessToken) {
        const apiUpdate: Record<string, boolean> = {};
        for (const [key, value] of Object.entries(partial)) {
          const apiField = NOTIF_SETTING_TO_API[key as keyof AppSettings];
          if (apiField !== undefined && typeof value === "boolean") {
            apiUpdate[apiField] = value;
          }
        }
        if (Object.keys(apiUpdate).length > 0) {
          buildApiClient(accessToken).patch("/profile", apiUpdate).catch(() => {});
        }
      }
    },
    [accessToken]
  );

  const addAddress = useCallback(async (addr: Omit<SavedAddress, "id" | "createdAt">) => {
    const newAddr: SavedAddress = { ...addr, id: genId(), createdAt: new Date().toISOString() };
    const updated = addr.isDefault
      ? [newAddr, ...addresses.map((a) => ({ ...a, isDefault: false }))]
      : [...addresses, newAddr];
    setAddresses(updated);
    const token = accessTokenRef.current;
    if (token) {
      try {
        await patchProfile({ addresses: updated });
      } catch (_) {}
    }
  }, [addresses, patchProfile]);

  const updateAddress = useCallback(async (id: string, partial: Partial<Omit<SavedAddress, "id" | "createdAt">>) => {
    const updated = addresses.map((a) => (a.id === id ? { ...a, ...partial } : a));
    setAddresses(updated);
    const token = accessTokenRef.current;
    if (token) {
      try {
        await patchProfile({ addresses: updated });
      } catch (_) {}
    }
  }, [addresses, patchProfile]);

  const deleteAddress = useCallback(async (id: string) => {
    const updated = addresses.filter((a) => a.id !== id);
    setAddresses(updated);
    const token = accessTokenRef.current;
    if (token) {
      try {
        await patchProfile({ addresses: updated });
      } catch (_) {}
    }
  }, [addresses, patchProfile]);

  const setDefaultAddress = useCallback(async (id: string) => {
    const updated = addresses.map((a) => ({ ...a, isDefault: a.id === id }));
    setAddresses(updated);
    const token = accessTokenRef.current;
    if (token) {
      try {
        await patchProfile({ addresses: updated });
      } catch (_) {}
    }
  }, [addresses, patchProfile]);

  const addPaymentMethod = useCallback(async (pm: Omit<PaymentMethod, "id">) => {
    setPaymentMethods((prev) => {
      const newPm: PaymentMethod = { ...pm, id: genId() };
      const updated = pm.isDefault
        ? [newPm, ...prev.map((p) => ({ ...p, isDefault: false }))]
        : [...prev, newPm];
      AsyncStorage.setItem(PAYMENT_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
  }, []);

  const removePaymentMethod = useCallback(async (id: string) => {
    setPaymentMethods((prev) => {
      const updated = prev.filter((p) => p.id !== id);
      AsyncStorage.setItem(PAYMENT_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
  }, []);

  const setDefaultPaymentMethod = useCallback(async (id: string) => {
    setPaymentMethods((prev) => {
      const updated = prev.map((p) => ({ ...p, isDefault: p.id === id }));
      AsyncStorage.setItem(PAYMENT_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
  }, []);

  const clearProfile = useCallback(async () => {
    setProfile(DEFAULT_PROFILE);
    setSettings(DEFAULT_SETTINGS);
    setAddresses([]);
    setPaymentMethods([]);
    setOnboardingCompleted(null);
    setPersonalInfoCompleted(null);
    setLocationStepCompleted(null);
    setNotificationStepCompleted(null);
    setLoadError(null);
    await Promise.all([
      AsyncStorage.removeItem(SETTINGS_KEY),
      AsyncStorage.removeItem(PAYMENT_KEY),
    ]).catch(() => {});
  }, []);

  return (
    <ProfileContext.Provider
      value={{
        profile,
        settings,
        addresses,
        paymentMethods,
        isLoaded,
        loadError,
        onboardingCompleted,
        personalInfoCompleted,
        locationStepCompleted,
        notificationStepCompleted,
        updateProfile,
        updateSettings,
        addAddress,
        updateAddress,
        deleteAddress,
        setDefaultAddress,
        addPaymentMethod,
        removePaymentMethod,
        setDefaultPaymentMethod,
        clearProfile,
        retryProfile,
      }}
    >
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile() {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error("useProfile must be used inside ProfileProvider");
  return ctx;
}
