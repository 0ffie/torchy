import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import Colors from "@/constants/colors";

const C = Colors.light;

function dlog(label: string, ...args: unknown[]) {
  if (__DEV__) console.log(`[BLOCKED_USERS] ${label}`, ...args);
}

interface BlockedUser {
  blockedUserId: string;
  name: string;
  role: "customer" | "business";
  createdAt: string;
}

function buildApiUrl(path: string) {
  const base = process.env.EXPO_PUBLIC_API_URL ?? "";
  return `${base}${path}`;
}

function initials(name: string) {
  return name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function BlockedUsersScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { accessToken } = useAuth();

  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unblockingId, setUnblockingId] = useState<string | null>(null);

  const fetchBlocked = useCallback(async () => {
    if (!accessToken) return;
    try {
      setError(null);
      const res = await fetch(buildApiUrl("/api/blocks"), {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: BlockedUser[] = await res.json();
      // Most-recently-blocked first
      data.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setBlockedUsers(data);
      dlog("BLOCK_STATE_REFRESHED", { count: data.length });
    } catch (err) {
      dlog("FETCH_ERROR", err);
      setError("Could not load blocked users.");
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    dlog("BLOCKED_USERS_SCREEN_OPENED");
    void fetchBlocked();
  }, [fetchBlocked]);

  const handleUnblock = useCallback(
    (user: BlockedUser) => {
      dlog("UNBLOCK_USER_PRESSED", { userId: user.blockedUserId });

      Alert.alert(
        "Unblock this user?",
        "They will be able to contact you again if messaging is otherwise allowed.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Unblock",
            style: "default",
            onPress: async () => {
              dlog("UNBLOCK_CONFIRMATION_SHOWN");
              dlog("UNBLOCK_REQUEST_STARTED", { userId: user.blockedUserId });
              setUnblockingId(user.blockedUserId);
              try {
                const res = await fetch(
                  buildApiUrl(`/api/blocks/${user.blockedUserId}`),
                  {
                    method: "DELETE",
                    headers: { Authorization: `Bearer ${accessToken}` },
                  }
                );
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                // Remove from list immediately — no restart needed
                setBlockedUsers((prev) =>
                  prev.filter((u) => u.blockedUserId !== user.blockedUserId)
                );
                dlog("UNBLOCK_REQUEST_SUCCESS", { userId: user.blockedUserId });
                dlog("BLOCK_STATE_REFRESHED", { removedUserId: user.blockedUserId });
              } catch (err) {
                dlog("UNBLOCK_REQUEST_ERROR", err);
                Alert.alert("Error", "Failed to unblock this user. Please try again.");
              } finally {
                setUnblockingId(null);
              }
            },
          },
        ]
      );
    },
    [accessToken]
  );

  const renderItem = useCallback(
    ({ item }: { item: BlockedUser }) => {
      const isUnblocking = unblockingId === item.blockedUserId;
      const avatarInitials = initials(item.name || "?");
      const roleLabel = item.role === "business" ? "Business" : "Customer";

      return (
        <View style={styles.row}>
          {/* Avatar */}
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{avatarInitials}</Text>
          </View>

          {/* Info */}
          <View style={styles.info}>
            <Text style={styles.name} numberOfLines={1}>
              {item.name || "Unknown user"}
            </Text>
            <Text style={styles.meta}>
              {roleLabel} · Blocked {formatDate(item.createdAt)}
            </Text>
          </View>

          {/* Unblock button */}
          <Pressable
            onPress={() => handleUnblock(item)}
            disabled={isUnblocking}
            style={({ pressed }) => [
              styles.unblockBtn,
              { opacity: isUnblocking || pressed ? 0.6 : 1 },
            ]}
          >
            {isUnblocking ? (
              <ActivityIndicator size="small" color={C.primary} />
            ) : (
              <Text style={styles.unblockText}>Unblock</Text>
            )}
          </Pressable>
        </View>
      );
    },
    [unblockingId, handleUnblock]
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={22} color={C.navy} />
        </Pressable>
        <Text style={styles.headerTitle}>Blocked Users</Text>
      </View>

      {/* Content */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={C.primary} />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Feather name="alert-circle" size={32} color={C.mutedForeground} />
          <Text style={styles.emptyText}>{error}</Text>
          <Pressable
            onPress={() => { setLoading(true); void fetchBlocked(); }}
            style={({ pressed }) => [styles.retryBtn, { opacity: pressed ? 0.7 : 1 }]}
          >
            <Text style={styles.retryText}>Try again</Text>
          </Pressable>
        </View>
      ) : blockedUsers.length === 0 ? (
        <View style={styles.center}>
          <Feather name="user-x" size={40} color={C.mutedForeground} style={{ marginBottom: 12 }} />
          <Text style={styles.emptyText}>You haven't blocked anyone.</Text>
        </View>
      ) : (
        <FlatList
          data={blockedUsers}
          keyExtractor={(item) => item.blockedUserId}
          renderItem={renderItem}
          contentContainerStyle={[
            styles.list,
            { paddingBottom: insets.bottom + 32 },
          ]}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.background },

  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: 14,
    paddingTop: 12,
    gap: 14,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: C.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: C.border,
  },
  headerTitle: { fontSize: 17, fontFamily: "Inter_700Bold", color: C.navy },

  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, padding: 32 },
  emptyText: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: C.mutedForeground,
    textAlign: "center",
  },
  retryBtn: {
    marginTop: 4,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: C.input,
  },
  retryText: { fontSize: 14, fontFamily: "Inter_500Medium", color: C.navy },

  list: { padding: 20 },
  separator: { height: 1, backgroundColor: C.border },

  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    backgroundColor: C.card,
  },

  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: C.primary + "20",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  avatarText: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: C.primary },

  info: { flex: 1, gap: 2 },
  name: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: C.navy },
  meta: { fontSize: 12, fontFamily: "Inter_400Regular", color: C.mutedForeground },

  unblockBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: C.primary,
    minWidth: 78,
    alignItems: "center",
    justifyContent: "center",
  },
  unblockText: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: C.primary },
});
