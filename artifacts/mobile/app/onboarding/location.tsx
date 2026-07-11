import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as Location from "expo-location";
import { useProfile } from "@/context/ProfileContext";
import Colors from "@/constants/colors";

export default function OnboardingLocationScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { updateProfile } = useProfile();
  const [loading, setLoading] = useState(false);

  const proceed = async (extraFields?: object) => {
    await updateProfile({ locationStepCompleted: true, ...extraFields }).catch(() => {});
    router.replace("/onboarding/notifications" as any);
  };

  const handleAllow = async () => {
    if (Platform.OS === "web") {
      await proceed();
      return;
    }

    setLoading(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();

      if (status !== "granted") {
        const canAsk = await Location.getForegroundPermissionsAsync();
        if (!canAsk.canAskAgain) {
          Alert.alert(
            "Location access denied",
            "Open Settings to enable location so Torchy can find nearby businesses.",
            [
              { text: "Open Settings", onPress: () => Linking.openSettings() },
              { text: "Skip", onPress: () => proceed() },
            ]
          );
        } else {
          Alert.alert("Permission needed", "Location access is needed to find nearby businesses.", [
            { text: "OK", onPress: () => proceed() },
          ]);
        }
        setLoading(false);
        return;
      }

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
      Alert.alert("Error", "Could not get your location. You can set it manually later.", [
        { text: "OK", onPress: () => proceed() },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 32 }]}>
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
        <Text style={styles.title}>Allow location access</Text>
        <Text style={styles.body}>
          Torchy uses your location to find nearby businesses, calculate service distance, and attach the correct service area to your requests.
        </Text>
      </View>

      <View style={styles.actions}>
        <Pressable
          onPress={handleAllow}
          disabled={loading}
          style={({ pressed }) => [styles.primaryBtn, { opacity: pressed || loading ? 0.85 : 1 }]}
        >
          {loading ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <>
              <Feather name="map-pin" size={18} color="#fff" />
              <Text style={styles.primaryBtnText}>Allow Location</Text>
            </>
          )}
        </Pressable>

        <Pressable
          onPress={() => proceed()}
          style={({ pressed }) => [styles.secondaryBtn, { opacity: pressed ? 0.7 : 1 }]}
        >
          <Text style={styles.secondaryBtnText}>Not Now</Text>
        </Pressable>
      </View>

      <Text style={styles.privacy}>
        Your location is only used to match you with nearby service providers and is never shared without your consent.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
    paddingHorizontal: 28,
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
    maxWidth: 300,
  },
  actions: {
    width: "100%",
    gap: 12,
    marginBottom: 24,
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Colors.light.primary,
    borderRadius: 14,
    paddingVertical: 16,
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
  secondaryBtn: {
    alignItems: "center",
    paddingVertical: 14,
  },
  secondaryBtnText: {
    fontSize: 15,
    fontFamily: "Inter_500Medium",
    color: Colors.light.mutedForeground,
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
