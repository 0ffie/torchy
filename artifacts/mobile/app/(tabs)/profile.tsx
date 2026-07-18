import React, { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import Constants from "expo-constants";
import { useTorchy } from "@/context/TorchyContext";
import { useProfile } from "@/context/ProfileContext";
import { useAuth } from "@/context/AuthContext";
import { useI18n } from "@/context/I18nContext";
import { LANGUAGE_LABELS } from "@/i18n";
import { useBusiness } from "@/context/BusinessContext";
import { useAccountMode } from "@/context/AccountModeContext";
import Logo from "@/components/common/Logo";
import Colors from "@/constants/colors";

const APP_VERSION =
  Constants.expoConfig?.version ??
  (Constants as any).manifest2?.extra?.expoClient?.version ??
  "1.0.0";

interface SettingRowProps {
  icon: string;
  label: string;
  value?: string;
  onPress?: () => void;
  isLast?: boolean;
  iconColor?: string;
  iconBg?: string;
}

function SettingRow({
  icon,
  label,
  value,
  onPress,
  isLast,
  iconColor = Colors.light.navy,
  iconBg = Colors.light.input,
}: SettingRowProps) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.settingRow,
        !isLast && styles.settingBorder,
        { opacity: pressed && onPress ? 0.75 : 1 },
      ]}
    >
      <View style={[styles.settingIcon, { backgroundColor: iconBg }]}>
        <Feather name={icon as any} size={16} color={iconColor} />
      </View>
      <Text style={styles.settingLabel}>{label}</Text>
      <View style={styles.settingRight}>
        {value ? <Text style={styles.settingValue}>{value}</Text> : null}
        <Feather name="chevron-right" size={16} color={Colors.light.mutedForeground} />
      </View>
    </Pressable>
  );
}

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { requests, clearMessages, clearConversations } = useTorchy();
  const { profile, settings, addresses } = useProfile();
  const { user, logout } = useAuth();
  const { business, isLoading: bizLoading, refreshBusiness } = useBusiness();
  const { setAccountMode } = useAccountMode();
  const { t, language } = useI18n();
  const [showClearModal, setShowClearModal] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const completedCount = requests.filter(
    (r) => r.status === "completed" || r.status === "accepted"
  ).length;

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  };

  const displayName = user?.name
    ?? (profile.firstName || profile.lastName
      ? [profile.firstName, profile.lastName].filter(Boolean).join(" ")
      : null);

  const initials = displayName
    ? displayName
        .split(" ")
        .map((w) => w[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : null;

  const locationLabel =
    profile.city || profile.country
      ? [profile.city, profile.country].filter(Boolean).join(", ")
      : null;

  const notifLabel = settings.notificationsEnabled ? t.settings.on : t.settings.off;
  const langLabel = LANGUAGE_LABELS[settings.language]?.native ?? settings.language;
  const themeLabel =
    settings.themePreference === "system"
      ? t.settings.system
      : settings.themePreference === "dark"
      ? t.settings.on
      : t.settings.off;

  const handleClearHistory = () => {
    clearMessages();
    clearConversations();
    setShowClearModal(false);
  };

  return (
    <>
      <ScrollView
        style={[styles.container, { backgroundColor: Colors.light.background }]}
        contentContainerStyle={{ paddingTop: topPad + 16, paddingBottom: insets.bottom + 100 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>{t.profile.title}</Text>
        </View>

        {/* Profile card */}
        <Pressable
          onPress={() => router.push("/profile/personal-info")}
          style={styles.profileCard}
        >
          <View style={styles.avatarWrap}>
            <View style={styles.avatar}>
              {initials ? (
                <Text style={styles.avatarText}>{initials}</Text>
              ) : (
                <Feather name="user" size={24} color="#fff" />
              )}
            </View>
            <View style={styles.editDot}>
              <Feather name="edit-2" size={10} color="#fff" />
            </View>
          </View>
          <View style={styles.profileInfo}>
            <Text style={[styles.profileName, !displayName && styles.profileNameEmpty]}>
              {displayName ?? t.profile.setName}
            </Text>
            <View style={styles.locationRow}>
              <Feather name="map-pin" size={12} color={Colors.light.mutedForeground} />
              <Text style={styles.profileLocation}>
                {locationLabel ?? t.profile.setLocation}
              </Text>
            </View>
          </View>
        </Pressable>

        {/* Stats */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{requests.length}</Text>
            <Text style={styles.statLabel}>{t.profile.stats.requests}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{completedCount}</Text>
            <Text style={styles.statLabel}>{t.profile.stats.completed}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{addresses.length}</Text>
            <Text style={styles.statLabel}>{t.profile.stats.saved}</Text>
          </View>
        </View>

        {/* ACCOUNT */}
        <View style={styles.sectionGroup}>
          <Text style={styles.sectionTitle}>{t.profile.account}</Text>
          <View style={styles.sectionCard}>
            <SettingRow
              icon="user"
              label={t.profile.personalInfo}
              onPress={() => router.push("/profile/personal-info")}
            />
            <SettingRow
              icon="map-pin"
              label={t.profile.savedAddresses}
              value={addresses.length === 0 ? undefined : `${addresses.length}`}
              onPress={() => router.push("/profile/saved-addresses")}
            />
            <SettingRow
              icon="credit-card"
              label={t.profile.paymentMethods}
              onPress={() => router.push("/profile/payment-methods")}
            />
            <SettingRow
              icon="bell"
              label={t.profile.notifications}
              value={notifLabel}
              onPress={() => router.push("/profile/notifications-settings")}
              isLast
            />
          </View>
        </View>

        {/* PREFERENCES */}
        <View style={styles.sectionGroup}>
          <Text style={styles.sectionTitle}>{t.profile.preferences}</Text>
          <View style={styles.sectionCard}>
            <SettingRow
              icon="globe"
              label={t.profile.language}
              value={langLabel}
              onPress={() => router.push("/profile/language-settings")}
            />
            <SettingRow
              icon="moon"
              label={t.profile.darkMode}
              value={themeLabel}
              onPress={() => router.push("/profile/appearance")}
              isLast
            />
          </View>
        </View>

        {/* SUPPORT */}
        <View style={styles.sectionGroup}>
          <Text style={styles.sectionTitle}>{t.profile.support}</Text>
          <View style={styles.sectionCard}>
            <SettingRow
              icon="help-circle"
              label={t.profile.helpSupport}
              onPress={() => router.push("/profile/help-support")}
            />
            <SettingRow
              icon="shield"
              label={t.profile.privacyPolicy}
              onPress={() => router.push("/profile/privacy-security")}
              isLast
            />
          </View>
        </View>

        {user?.role === "business" && (
        <View style={styles.sectionGroup}>
          <View style={styles.sectionCard}>
            <SettingRow
              icon="briefcase"
              label={t.profile.switchBusiness}
              iconColor="#246BFD"
              iconBg="#EEF4FF"
              onPress={async () => {
                if (bizLoading) return;
                const freshBusiness = await refreshBusiness();
                await setAccountMode("business");
                if (freshBusiness) {
                  router.replace("/business/dashboard" as any);
                } else {
                  router.replace("/business/create-business" as any);
                }
              }}
              isLast
            />
          </View>
        </View>
        )}
        <View style={styles.sectionGroup}>
          <View style={styles.sectionCard}>
            <SettingRow
              icon="trash-2"
              label={t.profile.clearHistory}
              iconColor="#EF4444"
              iconBg="#EF444415"
              onPress={() => setShowClearModal(true)}
            />
            <Pressable
              onPress={handleLogout}
              disabled={loggingOut}
              style={({ pressed }) => [
                styles.settingRow,
                { opacity: pressed || loggingOut ? 0.7 : 1 },
              ]}
            >
              <View style={[styles.settingIcon, { backgroundColor: "#EF444415" }]}>
                {loggingOut ? (
                  <ActivityIndicator size={16} color="#EF4444" />
                ) : (
                  <Feather name="log-out" size={16} color="#EF4444" />
                )}
              </View>
              <Text style={[styles.settingLabel, { color: "#EF4444" }]}>{t.profile.signOut}</Text>
            </Pressable>
          </View>
        </View>

        {/* App info */}
        <View style={styles.appInfo}>
          <Logo size={44} style={styles.appLogo} />
          <Text style={styles.appName}>Torchy</Text>
          <Text style={styles.appTagline}>{t.profile.tagline}</Text>
          <Text style={styles.appVersion}>v{APP_VERSION}</Text>
        </View>
      </ScrollView>

      {/* Clear history confirmation */}
      <Modal visible={showClearModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowClearModal(false)} />
          <View style={[styles.modalSheet, { paddingBottom: insets.bottom + 20 }]}>
            <View style={styles.modalHandle} />
            <View style={styles.modalIconWrap}>
              <Feather name="message-square" size={26} color="#EF4444" />
            </View>
            <Text style={styles.modalTitle}>{t.profile.clearHistoryTitle}</Text>
            <Text style={styles.modalBody}>{t.profile.clearHistoryBody}</Text>
            <Pressable
              onPress={handleClearHistory}
              style={({ pressed }) => [styles.clearBtn, { opacity: pressed ? 0.85 : 1 }]}
            >
              <Text style={styles.clearBtnText}>{t.profile.clearHistoryBtn}</Text>
            </Pressable>
            <Pressable
              onPress={() => setShowClearModal(false)}
              style={({ pressed }) => [styles.cancelBtn, { opacity: pressed ? 0.8 : 1 }]}
            >
              <Text style={styles.cancelBtnText}>{t.common.cancel}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 20, paddingBottom: 8 },
  title: { fontSize: 24, fontFamily: "Inter_700Bold", color: Colors.light.navy },
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 16,
    padding: 18,
    backgroundColor: Colors.light.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 14,
  },
  avatarWrap: { position: "relative" },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.light.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 24, fontFamily: "Inter_700Bold", color: "#fff" },
  editDot: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.light.navy,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: Colors.light.card,
  },
  profileInfo: { flex: 1, gap: 5 },
  profileName: { fontSize: 18, fontFamily: "Inter_700Bold", color: Colors.light.navy },
  profileNameEmpty: { color: Colors.light.mutedForeground, fontFamily: "Inter_400Regular" },
  locationRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  profileLocation: { fontSize: 13, fontFamily: "Inter_400Regular", color: Colors.light.mutedForeground },
  statsRow: {
    flexDirection: "row",
    marginHorizontal: 16,
    gap: 10,
    marginBottom: 24,
  },
  statCard: {
    flex: 1,
    backgroundColor: Colors.light.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.light.border,
    alignItems: "center",
    gap: 4,
  },
  statValue: { fontSize: 22, fontFamily: "Inter_700Bold", color: Colors.light.navy },
  statLabel: { fontSize: 11, fontFamily: "Inter_400Regular", color: Colors.light.mutedForeground },
  sectionGroup: { marginHorizontal: 16, marginBottom: 16, gap: 8 },
  sectionTitle: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.mutedForeground,
    letterSpacing: 1,
  },
  sectionCard: {
    backgroundColor: Colors.light.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.light.border,
    overflow: "hidden",
  },
  settingRow: { flexDirection: "row", alignItems: "center", padding: 14, gap: 12 },
  settingBorder: { borderBottomWidth: 1, borderBottomColor: Colors.light.border },
  settingIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  settingLabel: { flex: 1, fontSize: 15, fontFamily: "Inter_400Regular", color: Colors.light.navy },
  settingRight: { flexDirection: "row", alignItems: "center", gap: 6 },
  settingValue: { fontSize: 13, fontFamily: "Inter_400Regular", color: Colors.light.mutedForeground },
  appInfo: {
    alignItems: "center",
    paddingTop: 24,
    paddingBottom: 12,
    gap: 6,
    marginHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: Colors.light.border,
    marginTop: 8,
  },
  appLogo: {
    borderRadius: 10,
    overflow: "hidden",
  },
  appName: { fontSize: 17, fontFamily: "Inter_700Bold", color: Colors.light.navy },
  appTagline: { fontSize: 12, fontFamily: "Inter_400Regular", color: Colors.light.mutedForeground },
  appVersion: { fontSize: 11, fontFamily: "Inter_400Regular", color: Colors.light.mutedForeground },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalSheet: {
    backgroundColor: Colors.light.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    alignItems: "center",
    gap: 12,
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.light.border,
    marginBottom: 8,
  },
  modalIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#EF444415",
    alignItems: "center",
    justifyContent: "center",
  },
  modalTitle: { fontSize: 20, fontFamily: "Inter_700Bold", color: Colors.light.navy },
  modalBody: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    textAlign: "center",
    lineHeight: 22,
  },
  clearBtn: {
    width: "100%",
    backgroundColor: "#EF4444",
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 8,
  },
  clearBtnText: { color: "#fff", fontSize: 16, fontFamily: "Inter_600SemiBold" },
  cancelBtn: {
    width: "100%",
    backgroundColor: Colors.light.input,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
  },
  cancelBtnText: { fontSize: 16, fontFamily: "Inter_500Medium", color: Colors.light.navy },
});
