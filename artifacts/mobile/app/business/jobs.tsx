import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  useBusiness,
  BusinessJob,
  JobStatus,
  JOB_STATUS_LABELS,
  VALID_NEXT_STATUSES,
} from "@/context/BusinessContext";
import BusinessBottomNav from "@/components/business/BusinessBottomNav";
import { useI18n } from "@/context/I18nContext";
import type { Translations } from "@/i18n/en";
import { customerStatusLabel } from "@/constants/customerStatus";

const DARK = {
  bg: "#0B132B",
  card: "#13213D",
  border: "#1E3055",
  text: "#FFFFFF",
  muted: "#8A94A6",
  primary: "#FF5A1F",
  amber: "#FFB020",
  success: "#22C55E",
  blue: "#246BFD",
  danger: "#EF4444",
};

const STATUS_TAB_KEYS: Array<"active" | "completed" | "cancelled" | "all"> = ["active", "completed", "cancelled", "all"];

const STATUS_COLORS: Record<JobStatus, string> = {
  pending: DARK.amber,
  on_the_way: DARK.primary,
  arrived: DARK.primary,
  in_progress: DARK.success,
  completed: DARK.success,
  cancelled: DARK.danger,
};

function timeAgo(iso: string, nt: Translations["notifications"]): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return nt.timeJustNow;
  if (m < 60) return nt.timeAgoMin(m);
  const h = Math.floor(m / 60);
  if (h < 24) return nt.timeAgoHour(h);
  return nt.timeAgoDay(Math.floor(h / 24));
}

function JobDetailModal({
  job,
  visible,
  onClose,
}: {
  job: BusinessJob | null;
  visible: boolean;
  onClose: () => void;
}) {
  const { updateJobStatus, proposeJobSchedule, respondToCancellation, respondToJob, markJobPaid } = useBusiness();
  const { t } = useI18n();
  const tj = t.jobFlow;
  const [paidLoading, setPaidLoading] = useState(false);
  const [paidSuccess, setPaidSuccess] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleTime, setScheduleTime] = useState("");

  useEffect(() => {
    setScheduleDate(job?.scheduledDate ?? "");
    setScheduleTime(job?.scheduledTime ?? "");
  }, [job?.id, job?.scheduledDate, job?.scheduledTime]);

  if (!job) return null;

  const cancellationRequested = job.cancellationStatus === "requested";
  // A job is Pending until the provider accepts or declines the customer's choice.
  const awaitingResponse = job.displayStatus === "pending";
  // While the customer's cancellation request is open, the provider must answer it first.
  const nextStatuses = cancellationRequested || awaitingResponse ? [] : VALID_NEXT_STATUSES[job.status];
  const canMarkPaid = job.status === "completed" && !job.isPaid && !paidSuccess;
  const canSchedule = job.status === "pending" && !awaitingResponse && !cancellationRequested;

  async function runAction(action: () => Promise<void>, closeAfter = false) {
    setActionLoading(true);
    try {
      await action();
      if (closeAfter) onClose();
    } catch (err) {
      Alert.alert(t.common.error, err instanceof Error && err.message ? err.message : tj.actionFailed);
    } finally {
      setActionLoading(false);
    }
  }

  function submitSchedule() {
    const date = scheduleDate.trim();
    const time = scheduleTime.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      Alert.alert(tj.proposeSchedule, tj.invalidSchedule);
      return;
    }
    runAction(() => proposeJobSchedule(job!.id, date, time));
  }

  function confirmApproveCancellation() {
    Alert.alert(tj.approveCancellationTitle, tj.approveCancellationBody, [
      { text: t.common.cancel, style: "cancel" },
      {
        text: tj.approveCancellation,
        style: "destructive",
        onPress: () => runAction(() => respondToCancellation(job!.id, true), true),
      },
    ]);
  }

  function confirmDeclineJob() {
    Alert.alert(tj.declineJobTitle, tj.declineJobBody, [
      { text: t.common.cancel, style: "cancel" },
      {
        text: tj.declineJob,
        style: "destructive",
        onPress: () => runAction(() => respondToJob(job!.id, false), true),
      },
    ]);
  }

  function confirmMarkPaid() {
    Alert.alert(
      "Mark payment as received?",
      `Confirm that you received ${job!.currency} ${job!.price.toFixed(2)} from the customer.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Confirm Payment",
          onPress: async () => {
            setPaidLoading(true);
            try {
              await markJobPaid(job!.id);
              setPaidSuccess(true);
              setTimeout(onClose, 800);
            } catch {
              Alert.alert("Error", "We couldn't update the payment. Please try again.");
            } finally {
              setPaidLoading(false);
            }
          },
        },
      ]
    );
  }

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={modal.overlay}>
        <View style={modal.sheet}>
          <View style={modal.handle} />

          <View style={modal.header}>
            <Text style={modal.title}>{t.business.jobDetails}</Text>
            <Pressable onPress={onClose}>
              <Feather name="x" size={20} color={DARK.muted} />
            </Pressable>
          </View>

          <Text style={modal.jobTitle}>{job.title}</Text>
          <Text style={modal.jobCategory}>{job.category}</Text>

          <View style={modal.row}>
            <View style={modal.infoItem}>
              <Text style={modal.infoLabel}>{t.business.price}</Text>
              <Text style={modal.infoValue}>
                {job.currency} {job.price.toFixed(2)}
              </Text>
            </View>
            <View style={modal.infoItem}>
              <Text style={modal.infoLabel}>{t.business.statusLabel}</Text>
              <Text style={[modal.infoValue, { color: STATUS_COLORS[job.status] }]}>
                {job.displayStatus === "scheduled" || job.displayStatus === "rejected"
                  ? customerStatusLabel(t, job.displayStatus)
                  : JOB_STATUS_LABELS[job.status]}
              </Text>
            </View>
            <View style={modal.infoItem}>
              <Text style={modal.infoLabel}>{t.business.payment}</Text>
              <Text style={[modal.infoValue, { color: (job.isPaid || paidSuccess) ? DARK.success : DARK.amber }]}>
                {(job.isPaid || paidSuccess) ? t.business.paid : t.business.pendingPayment}
              </Text>
            </View>
          </View>

          {awaitingResponse && (
            <View style={modal.cancelBox}>
              <Text style={modal.cancelTitle}>{tj.respondToJobPrompt}</Text>
              <View style={modal.cancelActions}>
                <Pressable
                  style={[modal.actionBtn, modal.flex1, { borderColor: DARK.danger }, actionLoading && { opacity: 0.6 }]}
                  onPress={confirmDeclineJob}
                  disabled={actionLoading}
                >
                  <Text style={[modal.actionBtnText, { color: DARK.danger }]}>{tj.declineJob}</Text>
                </Pressable>
                <Pressable
                  style={[modal.actionBtn, modal.flex1, { borderColor: DARK.success }, actionLoading && { opacity: 0.6 }]}
                  onPress={() => runAction(() => respondToJob(job.id, true))}
                  disabled={actionLoading}
                >
                  <Text style={[modal.actionBtnText, { color: DARK.success }]}>{tj.acceptJob}</Text>
                </Pressable>
              </View>
            </View>
          )}

          {cancellationRequested && (
            <View style={modal.cancelBox}>
              <Text style={modal.cancelTitle}>{tj.customerRequestedCancellation}</Text>
              {job.cancellationReason ? (
                <Text style={modal.cancelReason}>"{job.cancellationReason}"</Text>
              ) : null}
              <View style={modal.cancelActions}>
                <Pressable
                  style={[modal.actionBtn, modal.flex1, { borderColor: DARK.danger }, actionLoading && { opacity: 0.6 }]}
                  onPress={confirmApproveCancellation}
                  disabled={actionLoading}
                >
                  <Text style={[modal.actionBtnText, { color: DARK.danger }]}>{tj.approveCancellation}</Text>
                </Pressable>
                <Pressable
                  style={[modal.actionBtn, modal.flex1, { borderColor: DARK.success }, actionLoading && { opacity: 0.6 }]}
                  onPress={() => runAction(() => respondToCancellation(job.id, false))}
                  disabled={actionLoading}
                >
                  <Text style={[modal.actionBtnText, { color: DARK.success }]}>{tj.rejectCancellation}</Text>
                </Pressable>
              </View>
            </View>
          )}

          {canSchedule && (
            <View style={modal.scheduleBox}>
              <Text style={modal.sectionLabel}>{tj.proposeSchedule}</Text>
              {job.scheduledDate && job.scheduledTime ? (
                <Text style={modal.scheduleState}>
                  {job.scheduleConfirmedAt
                    ? tj.scheduledFor(job.scheduledDate, job.scheduledTime)
                    : `${tj.proposedFor(job.scheduledDate, job.scheduledTime)} · ${tj.awaitingConfirmation}`}
                </Text>
              ) : null}
              <View style={modal.scheduleRow}>
                <TextInput
                  style={[modal.input, modal.flex1]}
                  value={scheduleDate}
                  onChangeText={setScheduleDate}
                  placeholder={tj.dateLabel}
                  placeholderTextColor={DARK.muted}
                  autoCapitalize="none"
                  maxLength={10}
                />
                <TextInput
                  style={[modal.input, modal.timeInput]}
                  value={scheduleTime}
                  onChangeText={setScheduleTime}
                  placeholder={tj.timeLabel}
                  placeholderTextColor={DARK.muted}
                  autoCapitalize="none"
                  maxLength={5}
                />
              </View>
              <Pressable
                style={[modal.actionBtn, { borderColor: DARK.blue }, actionLoading && { opacity: 0.6 }]}
                onPress={submitSchedule}
                disabled={actionLoading}
              >
                <Text style={[modal.actionBtnText, { color: DARK.blue }]}>{tj.sendProposal}</Text>
              </Pressable>
            </View>
          )}

          <Text style={modal.sectionLabel}>{t.business.updateStatus}</Text>
          {nextStatuses.length === 0 ? (
            <Text style={modal.noActions}>
              {cancellationRequested ? tj.customerRequestedCancellation : t.business.noFurtherStatus}
            </Text>
          ) : (
            <View style={modal.actionsCol}>
              {nextStatuses.map((s) => (
                <Pressable
                  key={s}
                  style={[modal.actionBtn, { borderColor: STATUS_COLORS[s] }, actionLoading && { opacity: 0.6 }]}
                  disabled={actionLoading}
                  onPress={() => runAction(() => updateJobStatus(job.id, s), true)}
                >
                  <Text style={[modal.actionBtnText, { color: STATUS_COLORS[s] }]}>
                    {t.business.markAs(JOB_STATUS_LABELS[s])}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}

          {canMarkPaid && (
            <Pressable
              style={[modal.paidBtn, (paidLoading) && { opacity: 0.7 }]}
              onPress={confirmMarkPaid}
              disabled={paidLoading}
            >
              {paidLoading ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Feather name="check-circle" size={16} color="#fff" />
              )}
              <Text style={modal.paidBtnText}>
                {paidLoading ? "Updating Payment..." : t.business.markAsPaid}
              </Text>
            </Pressable>
          )}

          {paidSuccess && (
            <View style={modal.paidSuccessRow}>
              <Feather name="check-circle" size={16} color={DARK.success} />
              <Text style={modal.paidSuccessText}>Payment marked as paid.</Text>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const modal = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: DARK.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 40,
    gap: 12,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: DARK.border,
    alignSelf: "center",
    marginBottom: 4,
  },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontSize: 18, fontFamily: "Inter_700Bold", color: DARK.text },
  jobTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: DARK.text },
  jobCategory: { fontSize: 13, fontFamily: "Inter_400Regular", color: DARK.muted, marginTop: -6 },
  row: { flexDirection: "row", gap: 12 },
  infoItem: {
    flex: 1,
    backgroundColor: DARK.bg,
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  infoLabel: { fontSize: 11, fontFamily: "Inter_400Regular", color: DARK.muted },
  infoValue: { fontSize: 14, fontFamily: "Inter_700Bold", color: DARK.text },
  sectionLabel: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: DARK.muted },
  noActions: { fontSize: 13, fontFamily: "Inter_400Regular", color: DARK.muted },
  actionsCol: { gap: 8 },
  actionBtn: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  actionBtnText: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  flex1: { flex: 1 },
  cancelBox: {
    backgroundColor: DARK.danger + "18",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: DARK.danger + "55",
    padding: 12,
    gap: 8,
  },
  cancelTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: DARK.text },
  cancelReason: { fontSize: 13, fontFamily: "Inter_400Regular", color: DARK.muted, fontStyle: "italic" },
  cancelActions: { flexDirection: "row", gap: 8 },
  scheduleBox: { gap: 8 },
  scheduleState: { fontSize: 13, fontFamily: "Inter_500Medium", color: DARK.text },
  scheduleRow: { flexDirection: "row", gap: 8 },
  input: {
    backgroundColor: DARK.bg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: DARK.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: DARK.text,
  },
  timeInput: { width: 130 },
  paidBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: DARK.success,
    borderRadius: 14,
    paddingVertical: 14,
  },
  paidBtnText: { fontSize: 15, fontFamily: "Inter_700Bold", color: "#fff" },
  paidSuccessRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: DARK.success + "22",
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  paidSuccessText: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: DARK.success },
});

export default function JobsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { jobs, business } = useBusiness();
  const { t } = useI18n();
  const { jobId: focusJobId } = useLocalSearchParams<{ jobId?: string }>();
  const [activeTab, setActiveTab] = useState<"active" | "completed" | "cancelled" | "all">("active");
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  // Always render the latest server copy so actions and polling refresh the open sheet.
  const selectedJob = jobs.find((j) => j.id === selectedJobId) ?? null;

  // Opened from a notification: show that job's details once jobs have loaded.
  useEffect(() => {
    if (focusJobId && jobs.some((j) => j.id === focusJobId)) {
      setSelectedJobId(focusJobId);
      router.setParams({ jobId: undefined });
    }
  }, [focusJobId, jobs, router]);

  const filtered = jobs.filter((j) => {
    if (activeTab === "all") return true;
    if (activeTab === "active") return !["completed", "cancelled"].includes(j.status);
    return j.status === activeTab;
  });

  if (!business) {
    return (
      <View style={[styles.container, { paddingTop: insets.top, alignItems: "center", justifyContent: "center" }]}>
        <Text style={{ color: DARK.muted, fontFamily: "Inter_400Regular" }}>{t.business.noBusiness}</Text>
        <Pressable onPress={() => router.replace("/business/dashboard")} style={{ marginTop: 16 }}>
          <Text style={{ color: DARK.primary, fontFamily: "Inter_500Medium" }}>{t.business.goToDashboard}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>{t.business.jobsTitle}</Text>
        <Pressable style={styles.bellBtn} onPress={() => router.push("/business/notifications")}>
          <Feather name="bell" size={20} color={DARK.text} />
        </Pressable>
      </View>

      {/* Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabsRow}
        contentContainerStyle={styles.tabsContent}
      >
        {STATUS_TAB_KEYS.map((key) => (
          <Pressable
            key={key}
            style={[styles.tab, activeTab === key && styles.tabActive]}
            onPress={() => setActiveTab(key)}
          >
            <Text style={[styles.tabText, activeTab === key && styles.tabTextActive]}>
              {t.business.jobTabs[key]}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {filtered.length === 0 ? (
          <View style={styles.empty}>
            <Feather name="briefcase" size={40} color={DARK.muted} />
            <Text style={styles.emptyTitle}>{t.business.noJobsInTab(activeTab === "all" ? "" : activeTab)}</Text>
            <Text style={styles.emptyBody}>
              {activeTab === "active" ? t.business.jobsEmptySub : t.business.jobsEmptyTabSub}
            </Text>
          </View>
        ) : (
          filtered.map((job) => (
            <Pressable
              key={job.id}
              style={styles.jobCard}
              onPress={() => setSelectedJobId(job.id)}
            >
              <View style={styles.jobCardTop}>
                <View style={[styles.jobIcon, { backgroundColor: STATUS_COLORS[job.status] + "22" }]}>
                  <Feather name="briefcase" size={18} color={STATUS_COLORS[job.status]} />
                </View>
                <View style={styles.jobInfo}>
                  <Text style={styles.jobTitle} numberOfLines={1}>{job.title}</Text>
                  <Text style={styles.jobCategory}>{job.category}</Text>
                </View>
                <View style={styles.jobRight}>
                  <Text style={styles.jobPrice}>
                    {job.currency} {job.price.toFixed(0)}
                  </Text>
                  <View style={[styles.statusPill, { backgroundColor: STATUS_COLORS[job.status] + "22" }]}>
                    <Text style={[styles.statusText, { color: STATUS_COLORS[job.status] }]}>
                      {job.displayStatus === "scheduled"
                        ? customerStatusLabel(t, "scheduled")
                        : JOB_STATUS_LABELS[job.status]}
                    </Text>
                  </View>
                </View>
              </View>
              <View style={styles.jobCardBottom}>
                <Text style={styles.jobTime}>{timeAgo(job.createdAt, t.notifications)}</Text>
                {job.displayStatus === "pending" && (
                  <View style={styles.paidTag}>
                    <Feather name="alert-circle" size={10} color={DARK.amber} />
                    <Text style={[styles.paidTagText, { color: DARK.amber }]}>{t.jobFlow.awaitingYourResponse}</Text>
                  </View>
                )}
                {job.cancellationStatus === "requested" && (
                  <View style={styles.paidTag}>
                    <Feather name="alert-circle" size={10} color={DARK.danger} />
                    <Text style={[styles.paidTagText, { color: DARK.danger }]}>
                      {t.jobFlow.notifTypeCancellationRequested}
                    </Text>
                  </View>
                )}
                {job.isPaid ? (
                  <View style={styles.paidTag}>
                    <Feather name="check-circle" size={10} color={DARK.success} />
                    <Text style={[styles.paidTagText, { color: DARK.success }]}>{t.business.paid}</Text>
                  </View>
                ) : job.status === "completed" ? (
                  <View style={styles.paidTag}>
                    <Feather name="clock" size={10} color={DARK.amber} />
                    <Text style={[styles.paidTagText, { color: DARK.amber }]}>{t.business.paymentPending}</Text>
                  </View>
                ) : null}
              </View>
            </Pressable>
          ))
        )}
        <View style={{ height: 100 }} />
      </ScrollView>

      <JobDetailModal
        job={selectedJob}
        visible={!!selectedJob}
        onClose={() => setSelectedJobId(null)}
      />

      <BusinessBottomNav />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: DARK.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 14,
    paddingTop: 10,
  },
  headerTitle: { fontSize: 22, fontFamily: "Inter_700Bold", color: DARK.text },
  bellBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: DARK.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: DARK.border,
  },
  tabsRow: { flexGrow: 0, flexShrink: 0 },
  tabsContent: { paddingHorizontal: 16, paddingVertical: 8, gap: 8, alignItems: "center" },
  tab: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: DARK.border,
  },
  tabActive: { backgroundColor: DARK.primary, borderColor: DARK.primary },
  tabText: { fontSize: 13, fontFamily: "Inter_500Medium", color: DARK.muted },
  tabTextActive: { color: "#fff" },
  scroll: { padding: 16, gap: 12 },
  empty: { alignItems: "center", paddingTop: 60, gap: 12, paddingHorizontal: 32 },
  emptyTitle: { fontSize: 16, fontFamily: "Inter_600SemiBold", color: DARK.muted },
  emptyBody: { fontSize: 13, fontFamily: "Inter_400Regular", color: DARK.muted, textAlign: "center", lineHeight: 20 },
  jobCard: {
    backgroundColor: DARK.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: DARK.border,
    padding: 14,
    gap: 10,
  },
  jobCardTop: { flexDirection: "row", alignItems: "center", gap: 12 },
  jobIcon: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  jobInfo: { flex: 1, gap: 3 },
  jobTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: DARK.text },
  jobCategory: { fontSize: 12, fontFamily: "Inter_400Regular", color: DARK.muted },
  jobRight: { alignItems: "flex-end", gap: 6 },
  jobPrice: { fontSize: 14, fontFamily: "Inter_700Bold", color: DARK.text },
  statusPill: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  statusText: { fontSize: 10, fontFamily: "Inter_600SemiBold" },
  jobCardBottom: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  jobTime: { fontSize: 11, fontFamily: "Inter_400Regular", color: DARK.muted },
  paidTag: { flexDirection: "row", alignItems: "center", gap: 4 },
  paidTagText: { fontSize: 11, fontFamily: "Inter_500Medium" },
});
