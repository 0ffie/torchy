import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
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
import { useI18n } from "@/context/I18nContext";
import type { Translations } from "@/i18n/en";
import { type Language, LOCALE_CODES } from "@/i18n";
import { buildApiClient } from "@/lib/api";
import Colors from "@/constants/colors";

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

type MessagesTimeT = {
  timeNow: string;
  timeYesterday: string;
  timeAgoMin: (m: number) => string;
  timeAgoHour: (h: number) => string;
};

function relativeTime(isoString: string, mt: MessagesTimeT, language: Language): string {
  const now = Date.now();
  const then = new Date(isoString).getTime();
  const diffSec = Math.floor((now - then) / 1000);
  if (diffSec < 60) return mt.timeNow;
  if (diffSec < 3600) return mt.timeAgoMin(Math.floor(diffSec / 60));
  if (diffSec < 86400) return mt.timeAgoHour(Math.floor(diffSec / 3600));
  if (diffSec < 172800) return mt.timeYesterday;
  return new Date(isoString).toLocaleDateString(LOCALE_CODES[language], { day: "numeric", month: "short" });
}

function ConversationRow({
  conv,
  onPress,
  t,
  language,
}: {
  conv: ConversationItem;
  onPress: () => void;
  t: Translations;
  language: Language;
}) {
  const timeLabel = conv.lastMessageAt
    ? relativeTime(conv.lastMessageAt, t.messages, language)
    : relativeTime(conv.createdAt, t.messages, language);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.85 : 1 }]}
    >
      <View style={styles.avatarWrap}>
        <View style={[styles.avatar, { backgroundColor: Colors.light.primary + "18" }]}>
          <Text style={[styles.avatarText, { color: Colors.light.primary }]}>
            {conv.otherPartyInitials}
          </Text>
        </View>
        {conv.isVerified && (
          <View style={styles.verifiedDot}>
            <Feather name="check" size={8} color="#fff" />
          </View>
        )}
      </View>

      <View style={styles.content}>
        <View style={styles.topRow}>
          <Text style={styles.providerName}>{conv.otherPartyName}</Text>
          <Text style={styles.timestamp}>{timeLabel}</Text>
        </View>
        <Text style={styles.categoryLabel}>{conv.serviceCategory}</Text>
        <Text
          style={[styles.lastMessage, conv.unreadCount > 0 && styles.lastMessageUnread]}
          numberOfLines={1}
        >
          {conv.lastMessage ?? t.messages.startConversation}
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

export default function MessagesScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t, language } = useI18n();
  const { accessToken } = useAuth();
  const topPad = Platform.OS === "web" ? 67 : insets.top;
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

  const handleOpen = (conv: ConversationItem) => {
    router.push({
      pathname: "/chat",
      params: {
        conversationId: conv.id,
        otherPartyName: conv.otherPartyName,
      },
    } as any);
  };

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.header}>
        <Text style={styles.title}>{t.messages.title}</Text>
        {totalUnread > 0 && (
          <View style={styles.unreadBadge}>
            <Text style={styles.unreadText}>{t.messages.newCount(totalUnread)}</Text>
          </View>
        )}
      </View>

      {isLoading && conversations.length === 0 ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={Colors.light.primary} />
        </View>
      ) : conversations.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyIcon}>
            <Feather name="message-circle" size={30} color={Colors.light.primary} />
          </View>
          <Text style={styles.emptyTitle}>{t.messages.emptyTitle}</Text>
          <Text style={styles.emptyText}>{t.messages.emptyText}</Text>
          <Pressable
            onPress={() => router.push("/" as any)}
            style={({ pressed }) => [styles.createBtn, { opacity: pressed ? 0.85 : 1 }]}
          >
            <Feather name="plus" size={16} color="#fff" />
            <Text style={styles.createBtnText}>{t.messages.createRequest}</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 100 }]}
        >
          {conversations.map((conv) => (
            <ConversationRow key={conv.id} conv={conv} onPress={() => handleOpen(conv)} t={t} language={language} />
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
    gap: 10,
    paddingHorizontal: 20,
    paddingBottom: 14,
    paddingTop: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  title: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  unreadBadge: {
    backgroundColor: Colors.light.primary,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 100,
  },
  unreadText: {
    color: "#fff",
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  loadingWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: {
    padding: 16,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: Colors.light.card,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  avatarWrap: {
    position: "relative",
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
  },
  verifiedDot: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: Colors.light.success,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: Colors.light.card,
  },
  content: {
    flex: 1,
    gap: 2,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  providerName: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.navy,
  },
  timestamp: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  categoryLabel: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    color: Colors.light.primary,
  },
  lastMessage: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  lastMessageUnread: {
    fontFamily: "Inter_500Medium",
    color: Colors.light.navy,
  },
  badge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.light.primary,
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
    backgroundColor: Colors.light.primary + "15",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
    textAlign: "center",
  },
  emptyText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    textAlign: "center",
    lineHeight: 22,
  },
  createBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: Colors.light.primary,
    borderRadius: 14,
    paddingHorizontal: 22,
    paddingVertical: 13,
    marginTop: 8,
    shadowColor: Colors.light.primary,
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  createBtnText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },
});
