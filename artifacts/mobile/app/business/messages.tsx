import React, { useCallback, useEffect, useRef, useState } from "react";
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
import { useRouter, useFocusEffect } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { buildApiClient } from "@/lib/api";
import BusinessBottomNav from "@/components/business/BusinessBottomNav";
import { useI18n } from "@/context/I18nContext";
import { LOCALE_CODES } from "@/i18n";
import type { Translations } from "@/i18n/en";

const DARK = {
  bg: "#0B132B",
  card: "#13213D",
  border: "#1E3055",
  text: "#FFFFFF",
  muted: "#8A94A6",
  primary: "#FF5A1F",
  success: "#22C55E",
};

interface ConversationItem {
  id: string;
  jobId: string | null;
  offerId: string | null;
  requestId: string | null;
  otherPartyId: string;
  otherPartyName: string;
  otherPartyInitials: string;
  serviceCategory: string;
  lastMessage: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
  isVerified: boolean;
  createdAt: string;
}

function relativeTime(
  isoString: string,
  mt: Translations["messages"],
  locale: string
): string {
  const now = Date.now();
  const then = new Date(isoString).getTime();
  const diffSec = Math.floor((now - then) / 1000);
  if (diffSec < 60) return mt.timeNow;
  if (diffSec < 3600) return mt.timeAgoMin(Math.floor(diffSec / 60));
  if (diffSec < 86400) return mt.timeAgoHour(Math.floor(diffSec / 3600));
  if (diffSec < 172800) return mt.timeYesterday;
  return new Date(isoString).toLocaleDateString(locale, { day: "numeric", month: "short" });
}

function ConversationRow({
  conv,
  onPress,
}: {
  conv: ConversationItem;
  onPress: () => void;
}) {
  const { t, language } = useI18n();
  const locale = LOCALE_CODES[language];
  const timeLabel = conv.lastMessageAt
    ? relativeTime(conv.lastMessageAt, t.messages, locale)
    : relativeTime(conv.createdAt, t.messages, locale);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.85 : 1 }]}
    >
      <View style={styles.avatarWrap}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{conv.otherPartyInitials}</Text>
        </View>
      </View>

      <View style={styles.content}>
        <View style={styles.topRow}>
          <Text style={styles.customerName}>{conv.otherPartyName}</Text>
          <Text style={styles.timestamp}>{timeLabel}</Text>
        </View>
        <Text style={styles.categoryLabel}>{conv.serviceCategory}</Text>
        <Text
          style={[styles.lastMessage, conv.unreadCount > 0 && styles.lastMessageUnread]}
          numberOfLines={1}
        >
          {conv.lastMessage ?? t.business.messagesNoMessages}
        </Text>
      </View>

      {conv.unreadCount > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{conv.unreadCount}</Text>
        </View>
      )}
    </Pressable>
  );
}

export default function BusinessMessagesScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { accessToken } = useAuth();
  const { t } = useI18n();
  const accessTokenRef = useRef(accessToken);
  accessTokenRef.current = accessToken;

  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const fetchConversations = useCallback(async (token: string) => {
    const api = buildApiClient(token);
    try {
      const data = await api.get<ConversationItem[]>("/conversations");
      setConversations(data);
    } catch (_) {}
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (accessToken) {
        setIsLoading(true);
        fetchConversations(accessToken).finally(() => setIsLoading(false));
      }
    }, [accessToken, fetchConversations])
  );

  useEffect(() => {
    if (!accessToken) return;
    const interval = setInterval(() => {
      if (accessTokenRef.current) fetchConversations(accessTokenRef.current);
    }, 5000);
    return () => clearInterval(interval);
  }, [accessToken, fetchConversations]);

  const totalUnread = conversations.reduce((sum, c) => sum + c.unreadCount, 0);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>{t.business.messagesTitle}</Text>
        {totalUnread > 0 && (
          <View style={styles.unreadPill}>
            <Text style={styles.unreadPillText}>{totalUnread} {t.business.messagesNew}</Text>
          </View>
        )}
      </View>

      {isLoading && conversations.length === 0 ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={DARK.primary} />
        </View>
      ) : conversations.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyIcon}>
            <Feather name="message-circle" size={30} color={DARK.primary} />
          </View>
          <Text style={styles.emptyTitle}>{t.business.messagesEmpty}</Text>
          <Text style={styles.emptyText}>{t.business.messagesEmptySub}</Text>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 100 }]}
        >
          {conversations.map((conv) => (
            <ConversationRow
              key={conv.id}
              conv={conv}
              onPress={() =>
                router.push({
                  pathname: "/chat",
                  params: {
                    ...(conv.jobId ? { jobId: conv.jobId } : {}),
                    ...(conv.offerId && !conv.jobId ? { offerId: conv.offerId } : {}),
                    otherPartyName: conv.otherPartyName,
                  },
                } as any)
              }
            />
          ))}
        </ScrollView>
      )}

      <BusinessBottomNav />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: DARK.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 20,
    paddingBottom: 14,
    paddingTop: 16,
    borderBottomWidth: 1,
    borderBottomColor: DARK.border,
  },
  headerTitle: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    color: DARK.text,
  },
  unreadPill: {
    backgroundColor: DARK.primary,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 100,
  },
  unreadPillText: {
    color: "#fff",
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  loadingWrap: { flex: 1, alignItems: "center", justifyContent: "center" },
  scroll: { padding: 16 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: DARK.card,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: DARK.border,
  },
  avatarWrap: {},
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: DARK.primary + "22",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: DARK.primary,
  },
  content: { flex: 1, gap: 2 },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  customerName: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: DARK.text,
  },
  timestamp: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: DARK.muted,
  },
  categoryLabel: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    color: DARK.primary,
  },
  lastMessage: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: DARK.muted,
  },
  lastMessageUnread: {
    fontFamily: "Inter_500Medium",
    color: DARK.text,
  },
  badge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: DARK.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    color: "#fff",
    fontSize: 11,
    fontFamily: "Inter_700Bold",
  },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
    paddingHorizontal: 40,
  },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: DARK.primary + "15",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    color: DARK.text,
    textAlign: "center",
  },
  emptyText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: DARK.muted,
    textAlign: "center",
    lineHeight: 22,
  },
});
