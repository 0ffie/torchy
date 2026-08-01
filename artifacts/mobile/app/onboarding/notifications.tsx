import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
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
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { useProfile } from "@/context/ProfileContext";
import { useAuth } from "@/context/AuthContext";
import { buildApiClient } from "@/lib/api";
import Colors from "@/constants/colors";
import { useI18n } from "@/context/I18nContext";

export const PUSH_TOKEN_KEY = "torchy_push_token";

export default function OnboardingNotificationsScreen() {
  const router = useRouter();
  const { updateProfile } = useProfile();
  const { accessToken } = useAuth();
  const { t } = useI18n();
  const [loading, setLoading] = useState(false);

  const finishOnboarding = async () => {
    await updateProfile({ notificationStepCompleted: true, onboardingCompleted: true }).catch(() => {});
    router.replace("/" as any);
  };

  const handleContinue = async () => {
    if (Platform.OS === "web") {
      await finishOnboarding();
      return;
    }

    setLoading(true);
    try {
      const Notifications = await import("expo-notifications");
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;

      if (existingStatus !== "granted") {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      if (finalStatus !== "granted") {
        // Notification denial is non-blocking — user can enable later in Settings
        Alert.alert(
          t.onboarding.notificationsDisabled,
          t.onboarding.notificationsDisabledBody,
          [
            { text: t.onboarding.openSettings, onPress: () => Linking.openSettings() },
            { text: t.common.continue, onPress: () => finishOnboarding() },
          ]
        );
        setLoading(false);
        return;
      }

      try {
        const projectId =
          Constants.expoConfig?.extra?.eas?.projectId ??
          (Constants as any).easConfig?.projectId;

        if (projectId && accessToken) {
          const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
          await AsyncStorage.setItem(PUSH_TOKEN_KEY, tokenData.data);
          const api = buildApiClient(accessToken);
          await api.post("/devices", {
            pushToken: tokenData.data,
            platform: Platform.OS === "ios" ? "ios" : "android",
          });
        }
      } catch (_) {}

      await finishOnboarding();
    } catch (_) {
      await finishOnboarding();
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.contentContainer}>
          <View style={styles.stepBadge}>
            <Text style={styles.stepText}>{t.onboarding.step3of3}</Text>
          </View>

          <View style={styles.iconWrap}>
            <View style={styles.iconCircle}>
              <Feather name="bell" size={48} color={Colors.light.primary} />
            </View>
            <View style={[styles.ring, { width: 140, height: 140 }]} />
            <View style={[styles.ring, { width: 190, height: 190, opacity: 0.4 }]} />
          </View>

          <View style={styles.textBlock}>
            <Text style={styles.title}>{t.onboarding.stayUpdatedTitle}</Text>
            <Text style={styles.body}>{t.onboarding.stayUpdatedBody}</Text>
          </View>

          <View style={styles.exampleList}>
            {([
              { icon: "tag", text: t.onboarding.exOfferReceived },
              { icon: "message-circle", text: t.onboarding.exProviderMessage },
              { icon: "check-circle", text: t.onboarding.exServiceComplete },
            ] as { icon: string; text: string }[]).map((item, i) => (
              <View
                key={item.icon}
                style={[styles.exampleRow, i < 2 && styles.exampleRowBorder]}
              >
                <View style={styles.exampleIcon}>
                  <Feather name={item.icon as any} size={16} color={Colors.light.primary} />
                </View>
                <Text style={styles.exampleText}>{item.text}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Buttons pinned to bottom of scroll — always reachable on any screen size */}
        <View style={styles.actions}>
          <Pressable
            onPress={handleContinue}
            disabled={loading}
            style={({ pressed }) => [styles.primaryBtn, { opacity: pressed || loading ? 0.85 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel="Continue to enable notifications"
          >
            {loading ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <>
                <Feather name="bell" size={18} color="#fff" />
                <Text style={styles.primaryBtnText}>{t.common.continue}</Text>
              </>
            )}
          </Pressable>

          <Pressable
            onPress={finishOnboarding}
            style={({ pressed }) => [styles.secondaryBtn, { opacity: pressed ? 0.7 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel="Skip notification permission"
          >
            <Text style={styles.secondaryBtnText}>{t.onboarding.notNow}</Text>
          </Pressable>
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
    marginBottom: 24,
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
  exampleList: {
    width: "100%",
    backgroundColor: Colors.light.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.light.border,
    overflow: "hidden",
    marginBottom: 16,
  },
  exampleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  exampleRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border + "80",
  },
  exampleIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: Colors.light.primary + "15",
    alignItems: "center",
    justifyContent: "center",
  },
  exampleText: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: Colors.light.navy,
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
  secondaryBtn: {
    alignItems: "center",
    paddingVertical: 14,
    minHeight: 48,
    justifyContent: "center",
  },
  secondaryBtnText: {
    fontSize: 15,
    fontFamily: "Inter_500Medium",
    color: Colors.light.mutedForeground,
  },
});
