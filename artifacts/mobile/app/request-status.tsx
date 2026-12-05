import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useTorchy } from "@/context/TorchyContext";
import { useAuth } from "@/context/AuthContext";
import { useI18n } from "@/context/I18nContext";
import { buildApiClient } from "@/lib/api";
import Colors from "@/constants/colors";
import {
  FREE_CANCEL_STATUSES,
  customerStatusLabel,
  customerStatusStyle,
  jobReachedStatus,
} from "@/constants/customerStatus";
import { CustomerStatusTimeline } from "@/components/feedback/CustomerStatusTimeline";
import type { CustomerStatus } from "@/types";

interface RequestJob {
  id: string;
  displayStatus?: CustomerStatus;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  scheduleConfirmedAt?: string | null;
  cancellationStatus?: "none" | "requested" | "approved" | "rejected";
  businessName?: string;
}

const TERMINAL_STATUSES: CustomerStatus[] = ["completed", "cancelled", "rejected"];
const POLL_MS = 10_000;

/** The customer's dedicated status page for one request, from Pending through to its outcome. */
export default function RequestStatusScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { requestId } = useLocalSearchParams<{ requestId: string }>();
  const { requests, refreshRequests, cancelRequest } = useTorchy();
  const { accessToken } = useAuth();
  const { t } = useI18n();
  const tj = t.jobFlow;

  const request = requests.find((r) => r.id === requestId);
  const jobId = request?.jobId ?? null;
  const [job, setJob] = useState<RequestJob | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Once a job exists its status is the most up to date; the request mirrors it.
  const status = job?.displayStatus ?? request?.displayStatus;
  const statusStyle = customerStatusStyle(status);
  const isTerminal = !!status && TERMINAL_STATUSES.includes(status);
  const cancellationRequested = job?.cancellationStatus === "requested";
  const cancelsFreely = !!status && FREE_CANCEL_STATUSES.includes(status);
  const canCancel = !!status && !isTerminal && !cancellationRequested;

  const fetchJob = useCallback(async () => {
    if (!accessToken || !jobId) return;
    try {
      setJob(await buildApiClient(accessToken).get<RequestJob>(`/jobs/${jobId}`));
    } catch (_) {}
  }, [accessToken, jobId]);

  useEffect(() => {
    fetchJob();
  }, [fetchJob]);

  useEffect(() => {
    if (isTerminal) return;
    const interval = setInterval(() => {
      refreshRequests();
      fetchJob();
    }, POLL_MS);
    return () => clearInterval(interval);
  }, [isTerminal, refreshRequests, fetchJob]);

  async function runCancel() {
    if (!requestId) return;
    setActionLoading(true);
    try {
      if (jobId && accessToken) {
        setJob(await buildApiClient(accessToken).post<RequestJob>(`/jobs/${jobId}/cancellation`, {}));
      } else {
        await cancelRequest(requestId);
      }
      await refreshRequests();
    } catch (err) {
      Alert.alert(t.common.error, err instanceof Error && err.message ? err.message : tj.actionFailed);
    } finally {
      setActionLoading(false);
    }
  }

  function confirmCancel() {
    const [title, body, action] = !jobId
      ? [tj.cancelRequestTitle, tj.cancelRequestBody, tj.cancelRequestNow]
      : cancelsFreely
        ? [tj.cancelFreeTitle, tj.cancelFreeBody, tj.cancelNow]
        : [tj.cancelJobTitle, tj.cancelJobBody, tj.requestCancellation];
    Alert.alert(title, body, [
      { text: tj.keepJob, style: "cancel" },
      { text: action, style: "destructive", onPress: runCancel },
    ]);
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={22} color={Colors.light.navy} />
        </Pressable>
        <View style={styles.headerInfo}>
          <Text style={styles.headerTitle}>{tj.requestStatusTitle}</Text>
          {request?.summary ? (
            <Text style={styles.headerSub} numberOfLines={1}>
              {request.summary}
            </Text>
          ) : null}
        </View>
      </View>

      {!request ? (
        <View style={styles.loading}>
          <ActivityIndicator color={Colors.light.primary} />
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 40 }]}
        >
          {status && (
            <View style={[styles.statusChip, { backgroundColor: statusStyle.bg }]}>
              <Feather name={statusStyle.icon} size={13} color={statusStyle.color} />
              <Text style={[styles.statusChipText, { color: statusStyle.color }]}>
                {customerStatusLabel(t, status)}
              </Text>
            </View>
          )}

          {status === "pending" && jobId && (
            <View style={[styles.noticeCard, { borderColor: Colors.light.warning }]}>
              <Feather name="clock" size={16} color={Colors.light.warning} />
              <Text style={styles.noticeText}>{tj.awaitingProvider}</Text>
            </View>
          )}

          {!isTerminal && cancellationRequested && (
            <View style={[styles.noticeCard, { borderColor: Colors.light.warning }]}>
              <Feather name="clock" size={16} color={Colors.light.warning} />
              <Text style={styles.noticeText}>{tj.cancellationPending}</Text>
            </View>
          )}

          {!isTerminal && job?.cancellationStatus === "rejected" && (
            <View style={[styles.noticeCard, { borderColor: Colors.light.blue }]}>
              <Feather name="info" size={16} color={Colors.light.blue} />
              <Text style={styles.noticeText}>{tj.cancellationRejected}</Text>
            </View>
          )}

          {status === "scheduled" && job?.scheduledDate && job.scheduledTime && (
            <View style={styles.noticeCard}>
              <Feather name="calendar" size={16} color="#8B5CF6" />
              <Text style={styles.noticeText}>{tj.scheduledFor(job.scheduledDate, job.scheduledTime)}</Text>
            </View>
          )}

          <CustomerStatusTimeline
            status={status}
            reached={job ? jobReachedStatus(job) : "pending"}
            wasScheduled={!!job?.scheduleConfirmedAt}
          />

          <View style={styles.actions}>
            <Pressable
              onPress={() => router.push({ pathname: "/offers", params: { requestId: request.id } })}
              style={({ pressed }) => [styles.actionBtn, { opacity: pressed ? 0.8 : 1 }]}
            >
              <Feather name="list" size={16} color={Colors.light.navy} />
              <Text style={styles.actionText}>{tj.viewOffers}</Text>
            </Pressable>
            {jobId && (
              <Pressable
                onPress={() =>
                  router.push({ pathname: "/tracking", params: { requestId: request.id, jobId, offerId: "" } })
                }
                style={({ pressed }) => [styles.actionBtn, { opacity: pressed ? 0.8 : 1 }]}
              >
                <Feather name="map-pin" size={16} color={Colors.light.navy} />
                <Text style={styles.actionText}>{tj.trackJob}</Text>
              </Pressable>
            )}
            {canCancel && (
              <Pressable
                onPress={confirmCancel}
                disabled={actionLoading}
                style={({ pressed }) => [
                  styles.actionBtn,
                  { borderColor: Colors.light.destructive, opacity: pressed || actionLoading ? 0.7 : 1 },
                ]}
              >
                {actionLoading ? (
                  <ActivityIndicator size="small" color={Colors.light.destructive} />
                ) : (
                  <Feather name="x-circle" size={16} color={Colors.light.destructive} />
                )}
                <Text style={[styles.actionText, { color: Colors.light.destructive }]}>
                  {!jobId ? tj.cancelRequestNow : cancelsFreely ? tj.cancelNow : tj.requestCancellation}
                </Text>
              </Pressable>
            )}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.light.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: 14,
    paddingTop: 12,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
    backgroundColor: Colors.light.background,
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
  headerInfo: { flex: 1, gap: 2 },
  headerTitle: { fontSize: 17, fontFamily: "Inter_700Bold", color: Colors.light.navy },
  headerSub: { fontSize: 12, fontFamily: "Inter_400Regular", color: Colors.light.mutedForeground },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  scrollContent: { padding: 16, gap: 16 },
  statusChip: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 100,
  },
  statusChipText: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  noticeCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: Colors.light.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.light.border,
    padding: 14,
  },
  noticeText: { flex: 1, fontSize: 13, fontFamily: "Inter_500Medium", color: Colors.light.navy, lineHeight: 18 },
  actions: { gap: 10 },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.card,
  },
  actionText: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: Colors.light.navy },
});
