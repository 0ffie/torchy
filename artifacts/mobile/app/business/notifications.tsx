import React from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useNotifications, type AppNotification } from "@/context/NotificationContext";
import { useI18n } from "@/context/I18nContext";
import type { Translations } from "@/i18n/en";
import { notificationRoute } from "@/lib/notificationRouting";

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

type TypeConfig = Record<AppNotification["type"], { icon: any; color: string; label: string }>;

function buildTypeConfig(tb: Translations["business"], tj: Translations["jobFlow"]): TypeConfig {
  return {
    new_offer: { icon: "tag", color: DARK.primary, label: tb.notifTypeNewOffer },
    offer_accepted: { icon: "check-circle", color: DARK.success, label: tb.notifTypeOfferAccepted },
    new_message: { icon: "message-circle", color: DARK.blue, label: tb.notifTypeNewMessage },
    provider_arriving: { icon: "navigation", color: DARK.blue, label: tb.notifTypeProviderArriving },
    job_completed: { icon: "award", color: DARK.success, label: tb.notifTypeJobCompleted },
    payment_received: { icon: "dollar-sign", color: DARK.success, label: tb.notifTypePaymentReceived },
    job_update: { icon: "briefcase", color: DARK.amber, label: tb.notifTypeJobUpdate },
    offer_rejected: { icon: "slash", color: DARK.muted, label: tj.notifTypeOfferRejected },
    job_scheduled: { icon: "calendar", color: DARK.blue, label: tj.notifTypeJobScheduled },
    cancellation_requested: { icon: "alert-circle", color: DARK.amber, label: tj.notifTypeCancellationRequested },
    cancellation_approved: { icon: "x-circle", color: DARK.muted, label: tj.notifTypeCancellationApproved },
    cancellation_rejected: { icon: "rotate-ccw", color: DARK.blue, label: tj.notifTypeCancellationRejected },
    request_update: { icon: "inbox", color: DARK.muted, label: tj.notifTypeRequestUpdate },
  };
}

function timeAgo(iso: string, nt: Translations["notifications"]): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return nt.timeJustNow;
  if (m < 60) return nt.timeAgoMin(m);
  const h = Math.floor(m / 60);
  if (h < 24) return nt.timeAgoHour(h);
  return nt.timeAgoDay(Math.floor(h / 24));
}

export default function NotificationsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { notifications, unreadCount, isLoading, markRead, markAllRead } = useNotifications();
  const { t, isRTL } = useI18n();
  const typeConfig = buildTypeConfig(t.business, t.jobFlow);

  const sorted = [...notifications].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const handlePress = (n: AppNotification) => {
    markRead(n.id);
    const route = notificationRoute(n.type, n.data, "business");
    if (route) router.push(route);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Feather name={isRTL ? "arrow-right" : "arrow-left"} size={20} color={DARK.text} />
        </Pressable>
        <Text style={styles.headerTitle}>{t.business.notificationsTitle}</Text>
        {unreadCount > 0 ? (
          <Pressable onPress={markAllRead}>
            <Text style={styles.markAll}>{t.business.notificationsMarkRead}</Text>
          </Pressable>
        ) : (
          <View style={{ width: 80 }} />
        )}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {isLoading && notifications.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={DARK.primary} />
          </View>
        ) : sorted.length === 0 ? (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Feather name="bell-off" size={36} color={DARK.muted} />
            </View>
            <Text style={styles.emptyTitle}>{t.business.notificationsEmpty}</Text>
            <Text style={styles.emptyBody}>{t.business.notificationsEmptySub}</Text>
          </View>
        ) : (
          sorted.map((n) => {
            const cfg = typeConfig[n.type] ?? typeConfig.job_update;
            return (
              <Pressable
                key={n.id}
                style={[styles.notifCard, !n.isRead && styles.notifUnread]}
                onPress={() => handlePress(n)}
              >
                <View style={[styles.notifIcon, { backgroundColor: cfg.color + "22" }]}>
                  <Feather name={cfg.icon} size={18} color={cfg.color} />
                </View>
                <View style={styles.notifContent}>
                  <View style={styles.notifTopRow}>
                    <Text style={styles.notifType}>{cfg.label}</Text>
                    <Text style={styles.notifTime}>{timeAgo(n.createdAt, t.notifications)}</Text>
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
  loadingWrap: { alignItems: "center", paddingTop: 80 },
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
