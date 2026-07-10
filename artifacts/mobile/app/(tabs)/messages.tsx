import React from "react";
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
import { MOCK_MESSAGES } from "@/data/messages";
import Colors from "@/constants/colors";

export default function MessagesScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const totalUnread = MOCK_MESSAGES.reduce((sum, m) => sum + m.unreadCount, 0);

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Messages</Text>
        {totalUnread > 0 && (
          <View style={styles.unreadBadge}>
            <Text style={styles.unreadText}>{totalUnread} new</Text>
          </View>
        )}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 100 }]}>
        {MOCK_MESSAGES.map((msg, i) => (
          <Pressable
            key={msg.id}
            onPress={() => router.push({ pathname: "/tracking", params: { requestId: "demo", offerId: msg.provider.id } })}
            style={({ pressed }) => [styles.row, { opacity: pressed ? 0.85 : 1 }]}
          >
            {/* Avatar */}
            <View style={styles.avatarWrap}>
              <View style={[styles.avatar, { backgroundColor: Colors.light.primary + "18" }]}>
                <Text style={[styles.avatarText, { color: Colors.light.primary }]}>
                  {msg.provider.initials}
                </Text>
              </View>
              {msg.provider.isVerified && (
                <View style={styles.verifiedDot}>
                  <Feather name="check" size={8} color="#fff" />
                </View>
              )}
            </View>

            {/* Content */}
            <View style={styles.content}>
              <View style={styles.topRow}>
                <Text style={styles.providerName}>{msg.provider.name}</Text>
                <Text style={styles.timestamp}>{msg.timestamp}</Text>
              </View>
              <Text style={styles.categoryLabel}>{msg.serviceCategory}</Text>
              <Text style={[styles.lastMessage, msg.unreadCount > 0 && styles.lastMessageUnread]} numberOfLines={1}>
                {msg.lastMessage}
              </Text>
            </View>

            {/* Unread badge */}
            {msg.unreadCount > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{msg.unreadCount}</Text>
              </View>
            )}
          </Pressable>
        ))}

        {MOCK_MESSAGES.length === 0 && (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Feather name="message-circle" size={28} color={Colors.light.mutedForeground} />
            </View>
            <Text style={styles.emptyTitle}>No messages yet</Text>
            <Text style={styles.emptyText}>When you accept a provider offer, you'll be able to chat with them here.</Text>
          </View>
        )}
      </ScrollView>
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
    paddingTop: 80,
    gap: 12,
    paddingHorizontal: 40,
  },
  emptyIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.light.input,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: 17,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.navy,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    textAlign: "center",
    lineHeight: 22,
  },
});
