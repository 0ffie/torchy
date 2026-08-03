import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { Platform } from "react-native";

export interface UserLocation {
  latitude: number;
  longitude: number;
  accuracy?: number;
  city?: string;
  region?: string;
  country?: string;
  formattedAddress?: string;
  source: "device" | "saved_address" | "manual";
  updatedAt: string;
}

type PermissionStatus = "undetermined" | "granted" | "denied";

interface LocationContextValue {
  location: UserLocation | null;
  permissionStatus: PermissionStatus;
  isLoading: boolean;
  error: string | null;
  showIntro: boolean;
  dismissIntro: () => void;
  requestPermission: () => Promise<void>;
  refreshLocation: () => Promise<void>;
  locationLabel: string | null;
}

const LocationContext = createContext<LocationContextValue | null>(null);

const INTRO_SEEN_KEY = "torchy_location_intro_seen";
const LAST_LOCATION_KEY = "torchy_last_location";

function buildLabel(loc: UserLocation): string | null {
  const parts = [loc.city, loc.region, loc.country].filter(Boolean);
  return parts.length > 0 ? parts.slice(0, 2).join(", ") : "Current location";
}

export function LocationProvider({ children }: { children: React.ReactNode }) {
  const [location, setLocation] = useState<UserLocation | null>(null);
  const [permissionStatus, setPermissionStatus] = useState<PermissionStatus>("undetermined");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showIntro, setShowIntro] = useState(false);

  // On mount: load persisted location and check permission
  useEffect(() => {
    (async () => {
      try {
        const [storedLoc, introSeen] = await Promise.all([
          AsyncStorage.getItem(LAST_LOCATION_KEY),
          AsyncStorage.getItem(INTRO_SEEN_KEY),
        ]);

        if (storedLoc) {
          setLocation(JSON.parse(storedLoc));
        }

        // Check existing OS permission
        const { status } = await Location.getForegroundPermissionsAsync();

        if (status === "granted") {
          setPermissionStatus("granted");
          await fetchLocation();
        } else if (status === "denied") {
          setPermissionStatus("denied");
        } else {
          // undetermined — do not show any modal or request permission automatically.
          // The onboarding Step 2 screen is the sole entry point for first-time location permission.
          setPermissionStatus("undetermined");
        }
      } catch (_) {}
    })();
  }, []);

  const fetchLocation = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      let city: string | undefined;
      let region: string | undefined;
      let country: string | undefined;

      try {
        const geo = await Location.reverseGeocodeAsync({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
        if (geo.length > 0) {
          city = geo[0].city ?? geo[0].district ?? undefined;
          region = geo[0].region ?? undefined;
          country = geo[0].country ?? undefined;
        }
      } catch (_) {}

      const loc: UserLocation = {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: pos.coords.accuracy ?? undefined,
        city,
        region,
        country,
        source: "device",
        updatedAt: new Date().toISOString(),
      };

      setLocation(loc);
      await AsyncStorage.setItem(LAST_LOCATION_KEY, JSON.stringify(loc));
    } catch (err: any) {
      setError("Unable to get your location. Check your location settings and try again.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  const requestPermission = useCallback(async () => {
    await AsyncStorage.setItem(INTRO_SEEN_KEY, "true");
    setShowIntro(false);

    if (Platform.OS === "web") {
      // Web uses browser geolocation directly
      await fetchLocation();
      return;
    }

    const { status } = await Location.requestForegroundPermissionsAsync();
    setPermissionStatus(status === "granted" ? "granted" : "denied");

    if (status === "granted") {
      await fetchLocation();
    }
  }, [fetchLocation]);

  const dismissIntro = useCallback(async () => {
    await AsyncStorage.setItem(INTRO_SEEN_KEY, "true");
    setShowIntro(false);
  }, []);

  const refreshLocation = useCallback(async () => {
    if (permissionStatus !== "granted") return;
    await fetchLocation();
  }, [permissionStatus, fetchLocation]);

  const locationLabel = location ? buildLabel(location) : null;

  return (
    <LocationContext.Provider
      value={{
        location,
        permissionStatus,
        isLoading,
        error,
        showIntro,
        dismissIntro,
        requestPermission,
        refreshLocation,
        locationLabel,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
}

export function useLocation() {
  const ctx = useContext(LocationContext);
  if (!ctx) throw new Error("useLocation must be used within LocationProvider");
  return ctx;
}
