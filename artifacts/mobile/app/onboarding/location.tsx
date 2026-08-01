import React, { useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as Location from "expo-location";
import { useProfile } from "@/context/ProfileContext";
import Colors from "@/constants/colors";

export default function OnboardingLocationScreen() {
  const router = useRouter();
  const { updateProfile } = useProfile();
  const [loading, setLoading] = useState(false);

  const proceed = async (extraFields?: object) => {
    await updateProfile({ locationStepCompleted: true, ...extraFields }).catch(() => {});
    router.replace("/onboarding/notifications" as any);
  };

  // Apple-compliant flow:
  // 1. Check current status
  // 2. Already granted → save location and continue
  // 3. canAskAgain → show native dialog; whatever the user picks, continue onboarding
  // 4. Permanently denied → continue onboarding (manual entry offered later at request creation)
  // No custom alerts, no intermediate popups between this button and the native dialog.
  const handleContinue = async () => {
    if (Platform.OS === "web") {
      await proceed();
      return;
    }

    setLoading(true);
    try {
      const current = await Location.getForegroundPermissionsAsync();

      if (current.status === "granted") {
        // Already have permission — try to capture location then proceed
        await saveCurrentLocationAndProceed();
        return;
      }

      if (current.canAskAgain) {
        // Show native iOS/Android permission dialog
        const result = await Location.requestForegroundPermissionsAsync();
        if (result.status === "granted") {
          await saveCurrentLocationAndProceed();
        } else {
          // User denied — respect it and move on without blocking
          await proceed();
        }
        return;
      }

      // Permanently denied — proceed silently; user can grant via Settings later
      await proceed();
    } catch {
      // Any unexpected error — never trap the user here
      await proceed();
    } finally {
      setLoading(false);
    }
  };

  const saveCurrentLocationAndProceed = async () => {
    try {
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      let city: string | undefined;
      let region: string | undefined;
      let country: string | undefined;
      let address: string | undefined;

      try {
        const geo = await Location.reverseGeocodeAsync({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
        if (geo.length > 0) {
          city = geo[0].city ?? geo[0].district ?? undefined;
          region = geo[0].region ?? undefined;
          country = geo[0].country ?? undefined;
          const parts = [geo[0].city, geo[0].region, geo[0].country].filter(Boolean);
          address = parts.join(", ");
        }
      } catch (_) {}

      await proceed({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        locationCity: city,
        locationRegion: region,
        locationCountry: country,
        locationAddress: address,
        locationSource: "device" as const,
        city: city ?? "",
        country: country ?? "",
      });
    } catch {
      // GPS unavailable even though permission was granted — still proceed
      await proceed({ locationSource: "device" as const });
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Top content */}
        <View style={styles.contentContainer}>
          <View style={styles.stepBadge}>
            <Text style={styles.stepText}>Step 2 of 3</Text>
          </View>

          <View style={styles.iconWrap}>
            <View style={styles.iconCircle}>
              <Feather name="map-pin" size={48} color={Colors.light.primary} />
            </View>
            <View style={[styles.ring, { width: 140, height: 140 }]} />
            <View style={[styles.ring, { width: 190, height: 190, opacity: 0.4 }]} />
          </View>

          <View style={styles.textBlock}>
            <Text style={styles.title}>Use your location</Text>
            <Text style={styles.body}>
              Torchy uses your location to find nearby service providers, calculate distance, and attach the correct service location to your requests.
            </Text>
          </View>
        </View>

        {/* Bottom actions — always visible or scrollable-to */}
        <View style={styles.actions}>
          <Pressable
            onPress={handleContinue}
            disabled={loading}
            style={({ pressed }) => [styles.primaryBtn, { opacity: pressed || loading ? 0.85 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel="Continue to location permission"
          >
            {loading ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <>
                <Feather name="map-pin" size={18} color="#fff" />
                <Text style={styles.primaryBtnText}>Continue</Text>
              </>
            )}
          </Pressable>

          <Text style={styles.privacy}>
            Your location is only used to match you with nearby service providers and is never shared without your consent.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingVertical: 24,
    justifyContent: "space-between",
  },
  contentContainer: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    alignItems: "center",
  },
  stepBadge: {
    alignSelf: "flex-start",
    backgroundColor: Colors.light.primary + "15",
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 32,
  },
  stepText: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.primary,
  },
  iconWrap: {
    width: 190,
    height: 190,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 40,
  },
  iconCircle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: Colors.light.primary + "15",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  ring: {
    position: "absolute",
    borderRadius: 9999,
    borderWidth: 1.5,
    borderColor: Colors.light.primary + "20",
  },
  textBlock: {
    gap: 12,
    alignItems: "center",
    marginBottom: 40,
    width: "100%",
  },
  title: {
    fontSize: 26,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
    textAlign: "center",
  },
  body: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    textAlign: "center",
    lineHeight: 24,
    maxWidth: 400,
  },
  actions: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    gap: 16,
    paddingTop: 8,
    paddingBottom: 12,
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Colors.light.primary,
    borderRadius: 14,
    paddingVertical: 16,
    minHeight: 56,
    shadowColor: Colors.light.primary,
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  primaryBtnText: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  privacy: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    textAlign: "center",
    lineHeight: 18,
    paddingHorizontal: 8,
  },
});
