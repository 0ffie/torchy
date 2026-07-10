import React, { useEffect, useState } from "react";
import {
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
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useTorchy } from "@/context/TorchyContext";
import Colors from "@/constants/colors";
import { USER_NAME_KEY } from "@/app/(tabs)/index";

interface SettingRowProps {
  icon: keyof typeof Feather.glyphMap;
  label: string;
  value?: string;
  onPress?: () => void;
  isLast?: boolean;
  iconColor?: string;
  iconBg?: string;
}

function SettingRow({ icon, label, value, onPress, isLast, iconColor = Colors.light.primary, iconBg = Colors.light.primary + "15" }: SettingRowProps) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.settingRow, !isLast && styles.settingBorder, { opacity: pressed ? 0.7 : 1 }]}
    >
      <View style={[styles.settingIcon, { backgroundColor: iconBg }]}>
        <Feather name={icon} size={16} color={iconColor} />
      </View>
      <Text style={styles.settingLabel}>{label}</Text>
      <View style={styles.settingRight}>
        {value && <Text style={styles.settingValue}>{value}</Text>}
        <Feather name="chevron-right" size={16} color={Colors.light.mutedForeground} />
      </View>
    </Pressable>
  );
}

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { requests, clearMessages } = useTorchy();
  const [firstName, setFirstName] = useState<string | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(USER_NAME_KEY).then((name) => {
      if (name?.trim()) setFirstName(name.trim());
    });
  }, []);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const completedCount = requests.filter((r) => r.status === "completed" || r.status === "accepted").length;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: Colors.light.background }]}
      contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}
      showsVerticalScrollIndicator={false}
    >
      <View style={[styles.header, { paddingTop: topPad + 16 }]}>
        <Text style={styles.title}>Profile</Text>
      </View>

      {/* Profile card */}
      <View style={styles.profileCard}>
        <View style={styles.avatarWrap}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {firstName ? firstName[0].toUpperCase() : "?"}
            </Text>
          </View>
          <View style={styles.editDot}>
            <Feather name="edit-2" size={10} color="#fff" />
          </View>
        </View>
        <View style={styles.profileInfo}>
          <Text style={styles.profileName}>{firstName ?? "Set your name"}</Text>
          <View style={styles.locationRow}>
            <Feather name="map-pin" size={12} color={Colors.light.mutedForeground} />
            <Text style={styles.profileLocation}>Doha, Qatar</Text>
          </View>
        </View>
        <View style={styles.ratingBadge}>
          <Feather name="star" size={12} color="#FFB020" />
          <Text style={styles.ratingText}>4.9</Text>
        </View>
      </View>

      {/* Stats */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{requests.length}</Text>
          <Text style={styles.statLabel}>Requests</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{completedCount}</Text>
          <Text style={styles.statLabel}>Completed</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>4.9</Text>
          <View style={styles.statRating}>
            <Feather name="star" size={10} color="#FFB020" />
            <Text style={styles.statLabel}> Rating</Text>
          </View>
        </View>
      </View>

      {/* Sections */}
      <View style={styles.sectionGroup}>
        <Text style={styles.sectionTitle}>ACCOUNT</Text>
        <View style={styles.sectionCard}>
          <SettingRow icon="user" label="Personal information" />
          <SettingRow icon="map-pin" label="Saved addresses" value="1 saved" />
          <SettingRow icon="credit-card" label="Payment methods" />
          <SettingRow icon="bell" label="Notifications" value="On" isLast />
        </View>
      </View>

      <View style={styles.sectionGroup}>
        <Text style={styles.sectionTitle}>PREFERENCES</Text>
        <View style={styles.sectionCard}>
          <SettingRow icon="globe" label="Language" value="English" />
          <SettingRow icon="moon" label="Dark mode" value="Off" isLast />
        </View>
      </View>

      <View style={styles.sectionGroup}>
        <Text style={styles.sectionTitle}>SUPPORT</Text>
        <View style={styles.sectionCard}>
          <SettingRow icon="help-circle" label="Help and support" />
          <SettingRow icon="shield" label="Privacy and security" isLast />
        </View>
      </View>

      <View style={styles.sectionGroup}>
        <View style={styles.sectionCard}>
          <SettingRow
            icon="briefcase"
            label="Switch to Business Preview"
            iconColor="#246BFD"
            iconBg="#EEF4FF"
            onPress={() => router.push("/business/dashboard")}
          />
          <SettingRow
            icon="trash-2"
            label="Clear chat history"
            iconColor="#EF4444"
            iconBg="#EF444415"
            onPress={clearMessages}
            isLast
          />
        </View>
      </View>

      {/* App info */}
      <View style={styles.appInfo}>
        <View style={[styles.appLogo, { backgroundColor: Colors.light.primary }]}>
          <Feather name="zap" size={14} color="#fff" />
        </View>
        <Text style={styles.appName}>Torchy</Text>
        <Text style={styles.appTagline}>Tell us. We'll handle the rest.</Text>
        <Text style={styles.appVersion}>v1.0.0</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  title: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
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
  avatarWrap: {
    position: "relative",
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.light.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    color: "#fff",
  },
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
  profileInfo: {
    flex: 1,
    gap: 5,
  },
  profileName: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  profileLocation: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  ratingBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 100,
    backgroundColor: "#FFF8EC",
  },
  ratingText: {
    fontSize: 14,
    fontFamily: "Inter_700Bold",
    color: "#FFB020",
  },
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
  statValue: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  statLabel: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  statRating: {
    flexDirection: "row",
    alignItems: "center",
  },
  sectionGroup: {
    marginHorizontal: 16,
    marginBottom: 16,
    gap: 8,
  },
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
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    gap: 12,
  },
  settingBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  settingIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  settingLabel: {
    flex: 1,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: Colors.light.navy,
  },
  settingRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  settingValue: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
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
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  appName: {
    fontSize: 17,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  appTagline: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  appVersion: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
});
