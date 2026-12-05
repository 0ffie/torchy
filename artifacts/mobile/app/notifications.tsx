import React from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useNotifications, type AppNotification } from "@/context/NotificationContext";
import { useAuth } from "@/context/AuthContext";
import { notificationRoute } from "@/lib/notificationRouting";
import { useI18n } from "@/context/I18nContext";
import Colors from "@/constants/colors";

function timeAgo(iso: string, nt: { timeJustNow: string; timeAgoMin: (m: number) => string; timeAgoHour: (h: number) => string; timeAgoDay: (d: number) => string }): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return nt.timeJustNow;
  if (m < 60) return nt.timeAgoMin(m);
  const h = Math.floor(m / 60);
  if (h < 24) return nt.timeAgoHour(h);
  return nt.timeAgoDay(Math.floor(h / 24));
}

const TYPE_CONFIG: Record<
  AppNotification["type"],
  { icon: any; color: string; bg: string }
> = {
  new_offer: {
    icon: "tag",
    color: Colors.light.primary,
    bg: Colors.light.primary + "15",
  },
  offer_accepted: {
    icon: "check-circle",
    color: "#22C55E",
    bg: "#22C55E15",
  },
  new_message: {
    icon: "message-circle",
    color: "#8B5CF6",
    bg: "#8B5CF615",
  },
  provider_arriving: {
    icon: "navigation",
    color: "#246BFD",
    bg: "#246BFD15",
  },
  job_completed: {
    icon: "award",
    color: "#22C55E",
    bg: "#22C55E15",
  },
  payment_received: {
    icon: "dollar-sign",
    color: "#22C55E",
    bg: "#22C55E15",
  },
  job_update: {
    icon: "briefcase",
    color: "#246BFD",
    bg: "#246BFD15",
  },
  offer_rejected: {
    icon: "slash",
    color: "#EF4444",
    bg: "#EF444415",
  },
  job_scheduled: {
    icon: "calendar",
    color: "#8B5CF6",
    bg: "#8B5CF615",
  },
  cancellation_requested: {
    icon: "alert-circle",
    color: "#FFB020",
    bg: "#FFB02015",
  },
  cancellation_approved: {
    icon: "x-circle",
    color: "#EF4444",
    bg: "#EF444415",
  },
  cancellation_rejected: {
    icon: "rotate-ccw",
    color: "#246BFD",
    bg: "#246BFD15",
  },
  request_update: {
    icon: "inbox",
    color: "#8A94A6",
    bg: "#8A94A615",
  },
};

type TimeAgoT = { timeJustNow: string; timeAgoMin: (m: number) => string; timeAgoHour: (h: number) => string; timeAgoDay: (d: number) => string };

interface NotificationCardProps {
  notification: AppNotification;
  onPress: () => void;
  nt: TimeAgoT;
}

function NotificationCard({ notification, onPress, nt }: NotificationCardProps) {
  const cfg = TYPE_CONFIG[notification.type] ?? TYPE_CONFIG.job_update;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        !notification.isRead && styles.cardUnread,
        { opacity: pressed ? 0.82 : 1 },
      ]}
    >
      <View style={[styles.iconWrap, { backgroundColor: cfg.bg }]}>
        <Feather name={cfg.icon} size={18} color={cfg.color} />
      </View>
      <View style={styles.cardBody}>
        <View style={styles.cardHeader}>
          <Text style={[styles.cardTitle, !notification.isRead && styles.cardTitleBold]} numberOfLines={1}>
            {notification.title}
          </Text>
          <Text style={styles.cardTime}>{timeAgo(notification.createdAt, nt)}</Text>
        </View>
        <Text style={styles.cardText} numberOfLines={2}>
          {notification.body}
        </Text>
      </View>
      {!notification.isRead && <View style={styles.unreadDot} />}
    </Pressable>
  );
}

export default function NotificationsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t, isRTL } = useI18n();
  const { notifications, unreadCount, isLoading, markRead, markAllRead } = useNotifications();
  const { user } = useAuth();

  const sorted = [...notifications].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const handlePress = (n: AppNotification) => {
    markRead(n.id);

    const route = notificationRoute(n.type, n.data, user?.role);
    if (route) router.push(route);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name={isRTL ? "arrow-right" : "arrow-left"} size={22} color={Colors.light.navy} />
        </Pressable>
        <Text style={styles.headerTitle}>{t.notifications.title}</Text>
        {unreadCount > 0 ? (
          <Pressable onPress={markAllRead}>
            <Text style={styles.markAll}>{t.notifications.markRead}</Text>
          </Pressable>
        ) : (
          <View style={{ width: 80 }} />
        )}
      </View>

      {isLoading && notifications.length === 0 ? (
        <View style={styles.emptyWrap}>
          <ActivityIndicator size="large" color={Colors.light.primary} />
        </View>
      ) : sorted.length === 0 ? (
        <View style={styles.emptyWrap}>
          <View style={styles.emptyIcon}>
            <Feather name="bell" size={32} color={Colors.light.mutedForeground} />
          </View>
          <Text style={styles.emptyTitle}>{t.notifications.allCaughtUp}</Text>
          <Text style={styles.emptyBody}>{t.notifications.emptySub}</Text>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
        >
          {sorted.map((n) => (
            <NotificationCard key={n.id} notification={n} onPress={() => handlePress(n)} nt={t.notifications} />
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 12,
    paddingTop: 10,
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
  headerTitle: {
    flex: 1,
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
    textAlign: "center",
  },
  markAll: {
    width: 80,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: Colors.light.primary,
    textAlign: "right",
  },
  emptyWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 40,
    gap: 12,
  },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.light.card,
    borderWidth: 1,
    borderColor: Colors.light.border,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  emptyTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
    textAlign: "center",
  },
  emptyBody: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    textAlign: "center",
    lineHeight: 21,
  },
  card: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
    backgroundColor: Colors.light.background,
  },
  cardUnread: {
    backgroundColor: Colors.light.primary + "06",
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    marginTop: 1,
  },
  cardBody: {
    flex: 1,
    gap: 4,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  cardTitle: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: Colors.light.navy,
  },
  cardTitleBold: {
    fontFamily: "Inter_700Bold",
  },
  cardTime: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    flexShrink: 0,
  },
  cardText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    lineHeight: 18,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.light.primary,
    marginTop: 6,
    flexShrink: 0,
  },
});
