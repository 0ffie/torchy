import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useBusiness, BusinessNotification } from "@/context/BusinessContext";

const DARK = {
  bg: "#0B132B",
  card: "#13213D",
  border: "#1E3055",
  text: "#FFFFFF",
  muted: "#8A94A6",
  primary: "#FF5A1F",
  success: "#22C55E",
  amber: "#FFB020",
  blue: "#246BFD",
};

const TYPE_CONFIG: Record<
  BusinessNotification["type"],
  { icon: any; color: string; label: string }
> = {
  new_request: { icon: "inbox", color: DARK.primary, label: "New Request" },
  offer_accepted: { icon: "check-circle", color: DARK.success, label: "Offer Accepted" },
  new_message: { icon: "message-circle", color: DARK.blue, label: "New Message" },
  payment_received: { icon: "dollar-sign", color: DARK.success, label: "Payment Received" },
  verification: { icon: "shield", color: DARK.amber, label: "Verification" },
};

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default function NotificationsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { notifications, markNotificationRead, markAllNotificationsRead, unreadNotificationCount } =
    useBusiness();

  const sorted = [...notifications].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Feather name="arrow-left" size={20} color={DARK.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Notifications</Text>
        {unreadNotificationCount > 0 ? (
          <Pressable onPress={markAllNotificationsRead}>
            <Text style={styles.markAll}>Mark all read</Text>
          </Pressable>
        ) : (
          <View style={{ width: 80 }} />
        )}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {sorted.length === 0 ? (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Feather name="bell-off" size={36} color={DARK.muted} />
            </View>
            <Text style={styles.emptyTitle}>No notifications yet</Text>
            <Text style={styles.emptyBody}>
              You'll receive notifications about new requests, accepted offers, messages, and payments.
            </Text>
          </View>
        ) : (
          sorted.map((n) => {
            const cfg = TYPE_CONFIG[n.type];
            return (
              <Pressable
                key={n.id}
                style={[styles.notifCard, !n.isRead && styles.notifUnread]}
                onPress={() => markNotificationRead(n.id)}
              >
                <View style={[styles.notifIcon, { backgroundColor: cfg.color + "22" }]}>
                  <Feather name={cfg.icon} size={18} color={cfg.color} />
                </View>
                <View style={styles.notifContent}>
                  <View style={styles.notifTopRow}>
                    <Text style={styles.notifType}>{cfg.label}</Text>
                    <Text style={styles.notifTime}>{timeAgo(n.createdAt)}</Text>
                  </View>
                  <Text style={styles.notifTitle}>{n.title}</Text>
                  <Text style={styles.notifBody} numberOfLines={2}>{n.body}</Text>
                </View>
                {!n.isRead && <View style={styles.unreadDot} />}
              </Pressable>
            );
          })
        )}
        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: DARK.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 14,
    paddingTop: 8,
  },
  backBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: DARK.text,
  },
  markAll: { fontSize: 13, fontFamily: "Inter_500Medium", color: DARK.primary, width: 80, textAlign: "right" },
  scroll: { padding: 16, gap: 10 },
  empty: { alignItems: "center", paddingTop: 80, gap: 12, paddingHorizontal: 32 },
  emptyIcon: {
    width: 80,
    height: 80,
    borderRadius: 20,
    backgroundColor: DARK.card,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 18, fontFamily: "Inter_700Bold", color: DARK.muted },
  emptyBody: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: DARK.muted,
    textAlign: "center",
    lineHeight: 20,
  },
  notifCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    backgroundColor: DARK.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: DARK.border,
    padding: 14,
  },
  notifUnread: { borderColor: DARK.primary + "44", backgroundColor: DARK.primary + "08" },
  notifIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  notifContent: { flex: 1, gap: 3 },
  notifTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  notifType: { fontSize: 11, fontFamily: "Inter_600SemiBold", color: DARK.muted },
  notifTime: { fontSize: 11, fontFamily: "Inter_400Regular", color: DARK.muted },
  notifTitle: { fontSize: 14, fontFamily: "Inter_700Bold", color: DARK.text },
  notifBody: { fontSize: 12, fontFamily: "Inter_400Regular", color: DARK.muted, lineHeight: 18 },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: DARK.primary,
    marginTop: 4,
    flexShrink: 0,
  },
});
