import AsyncStorage from "@react-native-async-storage/async-storage";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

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

const PROFILE_KEY = "torchy_profile_guest";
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
  updateProfile: (partial: Partial<UserProfile>) => Promise<void>;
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

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const [p, s, a, pm] = await Promise.all([
          AsyncStorage.getItem(PROFILE_KEY),
          AsyncStorage.getItem(SETTINGS_KEY),
          AsyncStorage.getItem(ADDRESSES_KEY),
          AsyncStorage.getItem(PAYMENT_KEY),
        ]);
        if (p) setProfile({ ...DEFAULT_PROFILE, ...JSON.parse(p) });
        if (s) setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(s) });
        if (a) setAddresses(JSON.parse(a));
        if (pm) setPaymentMethods(JSON.parse(pm));
      } catch (_) {}
      setIsLoaded(true);
    })();
  }, []);

  const updateProfile = useCallback(async (partial: Partial<UserProfile>) => {
    setProfile((prev) => {
      const next = { ...prev, ...partial };
      AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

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
    await Promise.all([
      AsyncStorage.removeItem(PROFILE_KEY),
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
