/**
 * Admin moderation queue.
 *
 * Accessible only to admin users (those whose email matches ADMIN_EMAILS
 * on the server). Navigate here directly at /admin/moderation — there is no
 * UI link for regular users.
 *
 * Shows reports sorted newest-first with urgency badges. Moderators can
 * dismiss, warn, remove content, suspend, or ban from this screen.
 *
 * Apple Guideline 1.2 requires action within 24 hours of each report.
 */
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Colors from "@/constants/colors";
import { useAuth } from "@/context/AuthContext";
import { buildApiClient } from "@/lib/api";

type Report = {
  id: string;
  reporterName: string;
  reporterEmail: string;
  reportedName: string;
  reportedEmail: string;
  reportedUserId: string;
  messageId: string | null;
  messageBody: string | null;
  reason: string;
  details: string | null;
  status: string;
  source: string;
  urgency: "normal" | "urgent" | "critical";
  ageHours: number;
  priorReportsAgainstUser: number;
  createdAt: string;
};

const URGENCY_COLOR = {
  normal: "#6B7280",
  urgent: "#F59E0B",
  critical: "#EF4444",
};

const ACTIONS = [
  { key: "dismiss", label: "Dismiss", icon: "x", color: "#6B7280" },
  { key: "warn", label: "Warn User", icon: "alert-triangle", color: "#F59E0B" },
  { key: "remove_content", label: "Remove Content", icon: "trash-2", color: "#F97316" },
  { key: "suspend", label: "Suspend User", icon: "user-minus", color: "#EF4444" },
  { key: "ban", label: "Ban User", icon: "slash", color: "#991B1B" },
] as const;

function ReportCard({
  report,
  onAction,
}: {
  report: Report;
  onAction: (reportId: string, action: string) => void;
}) {
  const C = Colors.dark;
  const urgencyColor = URGENCY_COLOR[report.urgency];
  const isOpen = report.status === "open";

  return (
    <View style={[styles.card, { backgroundColor: C.card, borderColor: C.border }]}>
      {/* Urgency badge */}
      <View style={styles.cardHeader}>
        <View style={[styles.badge, { backgroundColor: urgencyColor + "20", borderColor: urgencyColor + "40" }]}>
          <Text style={[styles.badgeText, { color: urgencyColor }]}>
            {report.urgency.toUpperCase()} · {report.ageHours}h old
          </Text>
        </View>
        <View style={[styles.badge, { backgroundColor: isOpen ? "#EF444420" : "#22C55E20", borderColor: isOpen ? "#EF444440" : "#22C55E40" }]}>
          <Text style={[styles.badgeText, { color: isOpen ? "#EF4444" : "#22C55E" }]}>
            {report.status.toUpperCase()}
          </Text>
        </View>
      </View>

      {/* Report details */}
      <View style={styles.detailRow}>
        <Text style={[styles.label, { color: C.mutedForeground }]}>Reporter</Text>
        <Text style={[styles.value, { color: C.text }]}>{report.reporterName}</Text>
      </View>
      <View style={styles.detailRow}>
        <Text style={[styles.label, { color: C.mutedForeground }]}>Reported</Text>
        <Text style={[styles.value, { color: C.text }]}>
          {report.reportedName}
          {report.priorReportsAgainstUser > 1 && (
            <Text style={{ color: URGENCY_COLOR.urgent }}> ({report.priorReportsAgainstUser} prior reports)</Text>
          )}
        </Text>
      </View>
      <View style={styles.detailRow}>
        <Text style={[styles.label, { color: C.mutedForeground }]}>Reason</Text>
        <Text style={[styles.value, { color: C.text }]}>{report.reason}</Text>
      </View>
      {report.source === "user_block" && (
        <View style={styles.detailRow}>
          <Text style={[styles.label, { color: C.mutedForeground }]}>Source</Text>
          <Text style={[styles.value, { color: C.mutedForeground }]}>Auto-created from user block</Text>
        </View>
      )}
      {report.messageBody && (
        <View style={[styles.messageBox, { backgroundColor: C.input, borderColor: C.border }]}>
          <Text style={[styles.messageText, { color: C.text }]}>{report.messageBody}</Text>
        </View>
      )}
      {report.details && (
        <Text style={[styles.details, { color: C.mutedForeground }]}>"{report.details}"</Text>
      )}

      {/* Actions */}
      {isOpen && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.actionsScroll}>
          {ACTIONS.map((a) => (
            <Pressable
              key={a.key}
              style={[styles.actionBtn, { backgroundColor: a.color + "18", borderColor: a.color + "40" }]}
              onPress={() => onAction(report.id, a.key)}
            >
              <Feather name={a.icon as any} size={13} color={a.color} />
              <Text style={[styles.actionBtnText, { color: a.color }]}>{a.label}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

export default function ModerationScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { accessToken } = useAuth();
  const queryClient = useQueryClient();
  const C = Colors.dark;

  const { data: reports, isLoading, error, refetch } = useQuery<Report[]>({
    queryKey: ["admin-reports"],
    queryFn: async () => {
      const api = buildApiClient(accessToken!);
      return api.get<Report[]>("/admin/reports");
    },
    enabled: !!accessToken,
  });

  const actionMutation = useMutation({
    mutationFn: async ({ reportId, action, notes }: { reportId: string; action: string; notes?: string }) => {
      const api = buildApiClient(accessToken!);
      return api.post(`/admin/reports/${reportId}/action`, { action, notes });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-reports"] });
    },
    onError: () => {
      Alert.alert("Error", "Failed to take action. Please try again.");
    },
  });

  const handleAction = useCallback((reportId: string, action: string) => {
    const actionLabel = ACTIONS.find((a) => a.key === action)?.label ?? action;
    Alert.prompt
      ? Alert.prompt(
          `${actionLabel}?`,
          "Optional notes for your moderation record:",
          [
            { text: "Cancel", style: "cancel" },
            {
              text: "Confirm",
              style: action === "ban" || action === "suspend" ? "destructive" : "default",
              onPress: (notes?: string) => actionMutation.mutate({ reportId, action, notes }),
            },
          ]
        )
      : Alert.alert(
          `${actionLabel}?`,
          "This action will be recorded in the moderation log.",
          [
            { text: "Cancel", style: "cancel" },
            {
              text: "Confirm",
              style: action === "ban" || action === "suspend" ? "destructive" : "default",
              onPress: () => actionMutation.mutate({ reportId, action }),
            },
          ]
        );
  }, [actionMutation]);

  const openReports = reports?.filter((r) => r.status === "open") ?? [];
  const resolvedReports = reports?.filter((r) => r.status !== "open") ?? [];

  return (
    <View style={[styles.root, { backgroundColor: C.background, paddingTop: insets.top }]}>
      <View style={[styles.header, { borderBottomColor: C.border }]}>
        <Pressable onPress={() => router.back()} style={[styles.backBtn, { backgroundColor: C.card, borderColor: C.border }]}>
          <Feather name="arrow-left" size={20} color={C.text} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: C.text }]}>Moderation Queue</Text>
        {openReports.length > 0 && (
          <View style={styles.countBadge}>
            <Text style={styles.countText}>{openReports.length}</Text>
          </View>
        )}
      </View>

      {isLoading && (
        <View style={styles.center}>
          <ActivityIndicator color={C.primary} />
          <Text style={[styles.loadingText, { color: C.mutedForeground }]}>Loading reports…</Text>
        </View>
      )}

      {error && (
        <View style={styles.center}>
          <Feather name="lock" size={32} color={C.mutedForeground} />
          <Text style={[styles.errorText, { color: C.mutedForeground }]}>
            {(error as any)?.message?.includes("403") ? "Admin access required." : "Failed to load reports."}
          </Text>
        </View>
      )}

      {!isLoading && !error && (
        <FlatList
          data={[...openReports, ...resolvedReports]}
          keyExtractor={(r) => r.id}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 32 }]}
          refreshControl={<RefreshControl refreshing={isLoading} onRefresh={refetch} tintColor={C.primary} />}
          ListHeaderComponent={
            <View style={styles.statsRow}>
              <View style={[styles.statBox, { backgroundColor: C.card, borderColor: C.border }]}>
                <Text style={[styles.statNum, { color: "#EF4444" }]}>{openReports.length}</Text>
                <Text style={[styles.statLabel, { color: C.mutedForeground }]}>Open</Text>
              </View>
              <View style={[styles.statBox, { backgroundColor: C.card, borderColor: C.border }]}>
                <Text style={[styles.statNum, { color: "#F59E0B" }]}>
                  {openReports.filter((r) => r.urgency === "urgent" || r.urgency === "critical").length}
                </Text>
                <Text style={[styles.statLabel, { color: C.mutedForeground }]}>Urgent</Text>
              </View>
              <View style={[styles.statBox, { backgroundColor: C.card, borderColor: C.border }]}>
                <Text style={[styles.statNum, { color: C.text }]}>{resolvedReports.length}</Text>
                <Text style={[styles.statLabel, { color: C.mutedForeground }]}>Resolved</Text>
              </View>
            </View>
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Feather name="check-circle" size={40} color={C.mutedForeground} />
              <Text style={[styles.emptyText, { color: C.mutedForeground }]}>No reports. All clear!</Text>
            </View>
          }
          renderItem={({ item }) => (
            <ReportCard report={item} onAction={handleAction} />
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 14,
  },
  backBtn: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", borderWidth: 1 },
  headerTitle: { flex: 1, fontSize: 17, fontFamily: "Inter_700Bold" },
  countBadge: { backgroundColor: "#EF4444", borderRadius: 12, minWidth: 24, height: 24, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" },
  countText: { color: "#fff", fontSize: 12, fontFamily: "Inter_700Bold" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 40 },
  loadingText: { fontSize: 14, fontFamily: "Inter_400Regular" },
  errorText: { fontSize: 15, fontFamily: "Inter_400Regular", textAlign: "center" },
  list: { padding: 16, gap: 12 },
  statsRow: { flexDirection: "row", gap: 10, marginBottom: 4 },
  statBox: { flex: 1, borderRadius: 12, borderWidth: 1, padding: 14, alignItems: "center", gap: 4 },
  statNum: { fontSize: 24, fontFamily: "Inter_700Bold" },
  statLabel: { fontSize: 12, fontFamily: "Inter_500Medium" },
  empty: { paddingTop: 60, alignItems: "center", gap: 12 },
  emptyText: { fontSize: 15, fontFamily: "Inter_400Regular" },
  card: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 10 },
  cardHeader: { flexDirection: "row", gap: 8 },
  badge: { borderRadius: 6, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { fontSize: 10, fontFamily: "Inter_700Bold", letterSpacing: 0.5 },
  detailRow: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  label: { fontSize: 12, fontFamily: "Inter_500Medium", width: 72 },
  value: { flex: 1, fontSize: 14, fontFamily: "Inter_400Regular" },
  messageBox: { borderRadius: 8, borderWidth: 1, padding: 10 },
  messageText: { fontSize: 13, fontFamily: "Inter_400Regular", fontStyle: "italic" },
  details: { fontSize: 13, fontFamily: "Inter_400Regular", fontStyle: "italic" },
  actionsScroll: { marginTop: 4 },
  actionBtn: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 8, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8, marginRight: 8 },
  actionBtnText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
});
