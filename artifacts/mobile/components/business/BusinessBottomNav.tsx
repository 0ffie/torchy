import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useRouter, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBusiness } from "@/context/BusinessContext";
import { useNotifications } from "@/context/NotificationContext";

const DARK = {
  card: "#13213D",
  border: "#1E3055",
  primary: "#FF5A1F",
  muted: "#8A94A6",
};

const TABS = [
  { icon: "grid" as const, label: "Dashboard", path: "/business/dashboard" },
  { icon: "briefcase" as const, label: "Jobs", path: "/business/jobs" },
  { icon: "message-circle" as const, label: "Messages", path: "/business/messages" },
  { icon: "dollar-sign" as const, label: "Earnings", path: "/business/earnings" },
  { icon: "user" as const, label: "Profile", path: "/business/business-profile" },
];

export default function BusinessBottomNav() {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { activeJobCount } = useBusiness();
  const { unreadCount: unreadMsgCount } = useNotifications();

  return (
    <View style={[styles.container, { paddingBottom: insets.bottom > 0 ? insets.bottom : 12 }]}>
      <View style={styles.topLine} />
      <View style={styles.row}>
        {TABS.map((tab) => {
          const active = pathname === tab.path || pathname.startsWith(tab.path + "/");
          const badge =
            tab.label === "Jobs" && activeJobCount > 0
              ? activeJobCount
              : tab.label === "Messages" && unreadMsgCount > 0
              ? unreadMsgCount
              : 0;
          return (
            <Pressable
              key={tab.label}
              style={styles.tab}
              onPress={() => router.replace(tab.path as any)}
            >
              <View style={styles.iconWrap}>
                <Feather name={tab.icon} size={22} color={active ? DARK.primary : DARK.muted} />
                {badge > 0 && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{badge}</Text>
                  </View>
                )}
              </View>
              <Text style={[styles.label, { color: active ? DARK.primary : DARK.muted }]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: DARK.card,
  },
  topLine: { height: 1, backgroundColor: DARK.border },
  row: { flexDirection: "row", paddingTop: 10 },
  tab: { flex: 1, alignItems: "center", gap: 3, paddingVertical: 4 },
  iconWrap: { position: "relative" },
  badge: {
    position: "absolute",
    top: -4,
    right: -8,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: DARK.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 2,
  },
  badgeText: { fontSize: 9, fontFamily: "Inter_700Bold", color: "#fff" },
  label: { fontSize: 10, fontFamily: "Inter_500Medium" },
});
