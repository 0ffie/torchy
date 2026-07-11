import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { useAuth } from "@/context/AuthContext";
import { buildApiClient } from "@/lib/api";

export interface UserProfile {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  city: string;
  country: string;
}

export interface AppSettings {
  language: "en" | "ar" | "es" | "fr";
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
  onboardingCompleted: boolean;
  personalInfoCompleted: boolean;
  locationStepCompleted: boolean;
  notificationStepCompleted: boolean;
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
const ADDRESSES_KEY = "torchy_addresses_guest";
const PAYMENT_KEY = "torchy_payment_methods_guest";

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

interface ProfileContextValue {
  profile: UserProfile;
  settings: AppSettings;
  addresses: SavedAddress[];
  paymentMethods: PaymentMethod[];
  isLoaded: boolean;
  onboardingCompleted: boolean | null;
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

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const { accessToken, isLoading: authLoading } = useAuth();
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [onboardingCompleted, setOnboardingCompleted] = useState<boolean | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [s, a, pm] = await Promise.all([
          AsyncStorage.getItem(SETTINGS_KEY),
          AsyncStorage.getItem(ADDRESSES_KEY),
          AsyncStorage.getItem(PAYMENT_KEY),
        ]);
        if (s) setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(s) });
        if (a) setAddresses(JSON.parse(a));
        if (pm) setPaymentMethods(JSON.parse(pm));
      } catch (_) {}
    })();
  }, []);

  useEffect(() => {
    if (authLoading) return;

    if (!accessToken) {
      setProfile(DEFAULT_PROFILE);
      setOnboardingCompleted(null);
      setIsLoaded(true);
      return;
    }

    const api = buildApiClient(accessToken);
    api
      .get<ApiProfile>("/profile")
      .then((data) => {
        setProfile(apiProfileToLocal(data));
        setOnboardingCompleted(data.onboardingCompleted);
      })
      .catch(() => {
        setOnboardingCompleted(false);
      })
      .finally(() => {
        setIsLoaded(true);
      });
  }, [accessToken, authLoading]);

  const updateProfile = useCallback(
    async (partial: ProfileUpdate) => {
      if (!accessToken) {
        const { personalInfoCompleted: _p, locationStepCompleted: _l, notificationStepCompleted: _n, onboardingCompleted: _o, latitude: _lat, longitude: _lng, locationCity: _lc, locationRegion: _lr, locationCountry: _lco, locationAddress: _la, locationSource: _ls, ...profileFields } = partial;
        setProfile((prev) => ({ ...prev, ...profileFields }));
        return;
      }

      const api = buildApiClient(accessToken);
      const updated = await api.patch<ApiProfile>("/profile", partial);
      setProfile(apiProfileToLocal(updated));
      setOnboardingCompleted(updated.onboardingCompleted);
    },
    [accessToken]
  );

  const updateSettings = useCallback(async (partial: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const addAddress = useCallback(async (addr: Omit<SavedAddress, "id" | "createdAt">) => {
    setAddresses((prev) => {
      const newAddr: SavedAddress = { ...addr, id: genId(), createdAt: new Date().toISOString() };
      const updated = addr.isDefault
        ? [newAddr, ...prev.map((a) => ({ ...a, isDefault: false }))]
        : [...prev, newAddr];
      AsyncStorage.setItem(ADDRESSES_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
  }, []);

  const updateAddress = useCallback(async (id: string, partial: Partial<Omit<SavedAddress, "id" | "createdAt">>) => {
    setAddresses((prev) => {
      const updated = prev.map((a) => (a.id === id ? { ...a, ...partial } : a));
      AsyncStorage.setItem(ADDRESSES_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
  }, []);

  const deleteAddress = useCallback(async (id: string) => {
    setAddresses((prev) => {
      const updated = prev.filter((a) => a.id !== id);
      AsyncStorage.setItem(ADDRESSES_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
  }, []);

  const setDefaultAddress = useCallback(async (id: string) => {
    setAddresses((prev) => {
      const updated = prev.map((a) => ({ ...a, isDefault: a.id === id }));
      AsyncStorage.setItem(ADDRESSES_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
  }, []);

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
    await Promise.all([
      AsyncStorage.removeItem(SETTINGS_KEY),
      AsyncStorage.removeItem(ADDRESSES_KEY),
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
        onboardingCompleted,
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
