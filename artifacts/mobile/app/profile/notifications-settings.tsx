import React, { useEffect, useState } from "react";
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useProfile } from "@/context/ProfileContext";
import Colors from "@/constants/colors";

interface ToggleRow {
  key: keyof import("@/context/ProfileContext").AppSettings;
  label: string;
  sub?: string;
}

const TOGGLES: ToggleRow[] = [
  { key: "newOffersEnabled", label: "New offers", sub: "Get notified when businesses respond to your request" },
  { key: "providerMessagesEnabled", label: "Provider messages", sub: "Chat messages from your service provider" },
  { key: "jobUpdatesEnabled", label: "Job status updates", sub: "Arrival, started, and completed notifications" },
  { key: "promotionsEnabled", label: "Promotions & tips", sub: "Occasional offers and service tips" },
];

type OsPermission = "granted" | "denied" | "undetermined" | "unavailable";

export default function NotificationsSettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { settings, updateSettings } = useProfile();
  const [osPermission, setOsPermission] = useState<OsPermission>("undetermined");

  useEffect(() => {
    (async () => {
      if (Platform.OS === "web") {
        setOsPermission("unavailable");
        return;
      }
      try {
        const Notifications = await import("expo-notifications");
        const { status } = await Notifications.getPermissionsAsync();
        setOsPermission(status as OsPermission);
      } catch (_) {
        setOsPermission("unavailable");
      }
    })();
  }, []);

  const toggle = (key: keyof import("@/context/ProfileContext").AppSettings) => {
    updateSettings({ [key]: !settings[key] } as any);
  };

  const isOsDenied = osPermission === "denied";

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={22} color={Colors.light.navy} />
        </Pressable>
        <Text style={styles.headerTitle}>Notifications</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 }]}
      >
        {isOsDenied && (
          <View style={styles.warningCard}>
            <View style={styles.warningIcon}>
              <Feather name="alert-circle" size={20} color="#F59E0B" />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.warningTitle}>Notifications are disabled</Text>
              <Text style={styles.warningSub}>
                Push notifications are turned off in your device settings. Torchy can't alert you when you receive offers or messages.
              </Text>
              <Pressable
                onPress={() => Linking.openSettings()}
                style={({ pressed }) => [styles.openSettingsBtn, { opacity: pressed ? 0.8 : 1 }]}
              >
                <Text style={styles.openSettingsBtnText}>Open Settings</Text>
              </Pressable>
            </View>
          </View>
        )}

        <View style={styles.sectionGroup}>
          <Text style={styles.sectionLabel}>MASTER TOGGLE</Text>
          <View style={styles.card}>
            <View style={styles.row}>
              <View style={[styles.iconWrap, { backgroundColor: Colors.light.primary + "15" }]}>
                <Feather name="bell" size={18} color={Colors.light.primary} />
              </View>
              <View style={styles.rowContent}>
                <Text style={styles.rowLabel}>All notifications</Text>
                <Text style={styles.rowSub}>Enable or disable all push notifications</Text>
              </View>
              <Switch
                value={settings.notificationsEnabled && !isOsDenied}
                onValueChange={() => toggle("notificationsEnabled")}
                disabled={isOsDenied}
                trackColor={{ true: Colors.light.primary, false: Colors.light.border }}
                thumbColor="#fff"
              />
            </View>
          </View>
        </View>

        <View style={styles.sectionGroup}>
          <Text style={styles.sectionLabel}>NOTIFICATION TYPES</Text>
          <View style={styles.card}>
            {TOGGLES.map((t, i) => (
              <View key={t.key} style={[styles.row, i < TOGGLES.length - 1 && styles.rowBorder]}>
                <View style={styles.rowContent}>
                  <Text style={[styles.rowLabel, (!settings.notificationsEnabled || isOsDenied) && styles.dimmed]}>{t.label}</Text>
                  {t.sub && <Text style={styles.rowSub}>{t.sub}</Text>}
                </View>
                <Switch
                  value={settings.notificationsEnabled && !isOsDenied && (settings[t.key] as boolean)}
                  onValueChange={() => toggle(t.key)}
                  disabled={!settings.notificationsEnabled || isOsDenied}
                  trackColor={{ true: Colors.light.primary, false: Colors.light.border }}
                  thumbColor="#fff"
                />
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.light.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: 14,
    paddingTop: 12,
    gap: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.light.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  headerTitle: { fontSize: 17, fontFamily: "Inter_700Bold", color: Colors.light.navy },
  scroll: { padding: 20, gap: 8 },
  warningCard: {
    flexDirection: "row",
    gap: 12,
    backgroundColor: "#FEF3C7",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#F59E0B40",
    padding: 14,
    marginBottom: 8,
    alignItems: "flex-start",
  },
  warningIcon: {
    marginTop: 2,
  },
  warningTitle: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: "#92400E",
  },
  warningSub: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "#92400E",
    lineHeight: 18,
  },
  openSettingsBtn: {
    marginTop: 8,
    alignSelf: "flex-start",
  },
  openSettingsBtnText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: "#D97706",
    textDecorationLine: "underline",
  },
  sectionGroup: { gap: 8 },
  sectionLabel: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.mutedForeground,
    letterSpacing: 1,
    paddingLeft: 4,
  },
  card: {
    backgroundColor: Colors.light.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.light.border,
    overflow: "hidden",
    marginBottom: 8,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: Colors.light.border },
  rowContent: { flex: 1, gap: 2 },
  rowLabel: { fontSize: 15, fontFamily: "Inter_500Medium", color: Colors.light.navy },
  rowSub: { fontSize: 12, fontFamily: "Inter_400Regular", color: Colors.light.mutedForeground },
  dimmed: { opacity: 0.4 },
});
