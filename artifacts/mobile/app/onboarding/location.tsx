import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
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
  const [showManual, setShowManual] = useState(false);
  const [manualCity, setManualCity] = useState("");
  const [manualCountry, setManualCountry] = useState("");
  const [manualErrors, setManualErrors] = useState<{ city?: string; country?: string }>({});

  const proceed = async (extraFields?: object) => {
    await updateProfile({ locationStepCompleted: true, ...extraFields }).catch(() => {});
    router.replace("/onboarding/notifications" as any);
  };

  // Apple-compliant permission flow:
  // 1. Check current status first
  // 2. If already granted → proceed directly
  // 3. If canAskAgain → request native dialog, then handle result
  // 4. If permanently denied → guide to Settings, offer manual entry
  const handleContinue = async () => {
    if (Platform.OS === "web") {
      await proceed();
      return;
    }

    setLoading(true);
    try {
      const current = await Location.getForegroundPermissionsAsync();

      if (current.status === "granted") {
        // Already have permission — get location and continue
        await fetchAndProceed();
        return;
      }

      if (!current.canAskAgain) {
        // Permanently denied — offer Settings or manual entry
        setLoading(false);
        Alert.alert(
          "Location access is needed",
          "Turn on location access in Settings to use your current location. You can also enter the service address manually.",
          [
            { text: "Enter Address Manually", onPress: () => setShowManual(true) },
            { text: "Open Settings", onPress: () => Linking.openSettings() },
            { text: "Cancel", style: "cancel", onPress: () => proceed() },
          ]
        );
        return;
      }

      // canAskAgain — show native iOS permission dialog
      const result = await Location.requestForegroundPermissionsAsync();

      if (result.status === "granted") {
        await fetchAndProceed();
      } else {
        // Denied — don't block, allow manual entry or skip
        setLoading(false);
        Alert.alert(
          "Location not available",
          "You can enter your location manually or continue without it.",
          [
            { text: "Enter Manually", onPress: () => setShowManual(true) },
            { text: "Skip for now", style: "cancel", onPress: () => proceed() },
          ]
        );
      }
    } catch {
      setLoading(false);
      Alert.alert("Error", "Could not get your location. You can set it manually.", [
        { text: "Enter Manually", onPress: () => setShowManual(true) },
        { text: "Skip", onPress: () => proceed() },
      ]);
    }
  };

  const fetchAndProceed = async () => {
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
      // GPS timed out but permission was granted — still proceed
      await proceed({ locationSource: "device" as const });
    } finally {
      setLoading(false);
    }
  };

  const handleManualSave = async () => {
    const errs: typeof manualErrors = {};
    if (!manualCity.trim()) errs.city = "Required";
    if (!manualCountry.trim()) errs.country = "Required";
    if (Object.keys(errs).length > 0) { setManualErrors(errs); return; }
    Keyboard.dismiss();
    setLoading(true);
    try {
      await proceed({
        city: manualCity.trim(),
        country: manualCountry.trim(),
        locationCity: manualCity.trim(),
        locationCountry: manualCountry.trim(),
        locationSource: "manual" as const,
      });
    } finally {
      setLoading(false);
    }
  };

  if (showManual) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView
          style={styles.keyboardView}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.contentContainer}>
              <Pressable
                onPress={() => setShowManual(false)}
                style={styles.backBtn}
                accessibilityRole="button"
                accessibilityLabel="Go back to location explanation"
              >
                <Feather name="arrow-left" size={20} color={Colors.light.navy} />
              </Pressable>

              <View style={styles.textBlock}>
                <Text style={styles.title}>Enter your location</Text>
                <Text style={styles.body}>We'll use this to find service providers near you.</Text>
              </View>

              <View style={styles.manualCard}>
                <View style={styles.fieldWrap}>
                  <Text style={styles.fieldLabel}>City</Text>
                  <TextInput
                    style={[styles.fieldInput, manualErrors.city && styles.fieldInputError]}
                    value={manualCity}
                    onChangeText={(v) => { setManualCity(v); setManualErrors((p) => ({ ...p, city: undefined })); }}
                    placeholder="e.g. New York"
                    placeholderTextColor={Colors.light.mutedForeground}
                    autoCapitalize="words"
                    autoCorrect={false}
                  />
                  {manualErrors.city && <Text style={styles.errorText}>{manualErrors.city}</Text>}
                </View>
                <View style={[styles.fieldWrap, { borderTopWidth: 1, borderTopColor: Colors.light.border }]}>
                  <Text style={styles.fieldLabel}>Country</Text>
                  <TextInput
                    style={[styles.fieldInput, manualErrors.country && styles.fieldInputError]}
                    value={manualCountry}
                    onChangeText={(v) => { setManualCountry(v); setManualErrors((p) => ({ ...p, country: undefined })); }}
                    placeholder="e.g. United States"
                    placeholderTextColor={Colors.light.mutedForeground}
                    autoCapitalize="words"
                    autoCorrect={false}
                  />
                  {manualErrors.country && <Text style={styles.errorText}>{manualErrors.country}</Text>}
                </View>
              </View>
            </View>

            <View style={styles.actions}>
              <Pressable
                onPress={handleManualSave}
                disabled={loading}
                style={({ pressed }) => [styles.primaryBtn, { opacity: pressed || loading ? 0.85 : 1 }]}
                accessibilityRole="button"
                accessibilityLabel="Confirm manual location"
              >
                {loading ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <>
                    <Feather name="check" size={18} color="#fff" />
                    <Text style={styles.primaryBtnText}>Confirm Location</Text>
                  </>
                )}
              </Pressable>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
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

        <View style={styles.actions}>
          {/* Primary action — neutral label, triggers native permission dialog */}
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

          {/* Enter address manually — never blocked */}
          <Pressable
            onPress={() => setShowManual(true)}
            style={({ pressed }) => [styles.outlineBtn, { opacity: pressed ? 0.7 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel="Enter location manually"
          >
            <Feather name="edit-2" size={16} color={Colors.light.navy} />
            <Text style={styles.outlineBtnText}>Enter Location Manually</Text>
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
  keyboardView: {
    flex: 1,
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
  backBtn: {
    alignSelf: "flex-start",
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: Colors.light.card,
    borderWidth: 1,
    borderColor: Colors.light.border,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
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
  manualCard: {
    width: "100%",
    backgroundColor: Colors.light.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.light.border,
    overflow: "hidden",
    marginBottom: 20,
  },
  fieldWrap: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 4,
  },
  fieldLabel: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.mutedForeground,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  fieldInput: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: Colors.light.navy,
    paddingVertical: 4,
    minHeight: 28,
  },
  fieldInputError: { color: "#EF4444" },
  errorText: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: "#EF4444",
  },
  actions: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    gap: 12,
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
  outlineBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 14,
    paddingVertical: 15,
    minHeight: 52,
    borderWidth: 1.5,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.card,
  },
  outlineBtnText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.navy,
  },
  privacy: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    textAlign: "center",
    lineHeight: 18,
    paddingHorizontal: 8,
    paddingTop: 4,
  },
});
