import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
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
import { useTorchy } from "@/context/TorchyContext";
import { useAuth } from "@/context/AuthContext";
import { buildApiClient } from "@/lib/api";
import { MapPlaceholder } from "@/components/maps/MapPlaceholder";
import { PaymentStatusBadge } from "@/components/common/PaymentStatusBadge";
import Colors from "@/constants/colors";
import { useI18n } from "@/context/I18nContext";
import { ApiError } from "@/lib/api";
import {
  FREE_CANCEL_STATUSES,
  customerStatusLabel,
  customerStatusStyle,
  jobReachedStatus,
} from "@/constants/customerStatus";
import { CustomerStatusTimeline } from "@/components/feedback/CustomerStatusTimeline";
import type { ChatEntry, CustomerStatus } from "@/types";

const JOB_STATUS_TO_STEP: Record<string, number> = {
  waiting: 0,
  pending: 0,
  accepted: 0,
  provider_on_the_way: 1,
  on_the_way: 1,
  arrived: 2,
  in_progress: 3,
  completed: 4,
  cancelled: -1,
};

interface JobData {
  id: string;
  status: string;
  displayStatus?: CustomerStatus;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  scheduleConfirmedAt?: string | null;
  cancellationStatus?: "none" | "requested" | "approved" | "rejected";
  price: number;
  currency: string;
  category: string;
  title: string;
  businessName?: string;
}

interface PaymentData {
  id: string;
  status: "pending" | "paid" | "refunded" | "failed";
  method?: string | null;
  amount: number;
  currency: string;
  paidAt?: string | null;
}

interface ContactData {
  name: string;
  phone: string | null;
}

interface RatingData {
  score: number;
  review: string | null;
}

const STAR_LABELS = ["Poor", "Fair", "Good", "Very Good", "Excellent"];

function StarPicker({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <View style={ratingStyles.starRow}>
      {[1, 2, 3, 4, 5].map((s) => (
        <Pressable key={s} onPress={() => onChange(s)} hitSlop={6}>
          <Feather
            name="star"
            size={32}
            color={s <= value ? "#FFB020" : Colors.light.border}
          />
        </Pressable>
      ))}
    </View>
  );
}

const ratingStyles = StyleSheet.create({
  starRow: { flexDirection: "row", gap: 8, justifyContent: "center" },
});

export default function TrackingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { offerId, requestId, jobId } = useLocalSearchParams<{
    offerId: string;
    requestId: string;
    jobId: string;
  }>();
  const { requests, updateConversationMessage } = useTorchy();
  const { accessToken, user } = useAuth();
  const { t } = useI18n();
  const tj = t.jobFlow;

  const [jobData, setJobData] = useState<JobData | null>(null);
  const [paymentData, setPaymentData] = useState<PaymentData | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatEntry[]>([]);
  const [inputText, setInputText] = useState("");
  const scrollRef = useRef<ScrollView>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [callingLoading, setCallingLoading] = useState(false);

  const [showRatingSheet, setShowRatingSheet] = useState(false);
  const [ratingScore, setRatingScore] = useState(0);
  const [ratingReview, setRatingReview] = useState("");
  const [ratingSubmitting, setRatingSubmitting] = useState(false);
  const [existingRating, setExistingRating] = useState<RatingData | null>(null);
  const [ratingChecked, setRatingChecked] = useState(false);
  const [jobActionLoading, setJobActionLoading] = useState(false);

  const liveRequest = requests.find((r) => r.id === requestId);
  const liveOffer = liveRequest?.offers.find((o) => o.id === offerId);
  const providerName = jobData?.businessName ?? liveOffer?.businessName ?? "Provider";
  const etaMinutes = liveOffer?.etaMinutes ?? 0;

  const isCompleted = jobData?.status === "completed";
  const isCancelled = jobData?.status === "cancelled";
  const isCustomer = user?.role === "customer";
  const currentStep = jobData ? (JOB_STATUS_TO_STEP[jobData.status] ?? 0) : 0;
  const isPreService = jobData?.status === "pending";
  const cancellationRequested = jobData?.cancellationStatus === "requested";
  // Until the provider sets off, the customer cancels without needing approval.
  const cancelsFreely = !!jobData?.displayStatus && FREE_CANCEL_STATUSES.includes(jobData.displayStatus);
  const statusStyle = customerStatusStyle(jobData?.displayStatus);

  const fetchJob = useCallback(async () => {
    if (!accessToken || !jobId) return;
    const api = buildApiClient(accessToken);
    try {
      const job = await api.get<JobData>(`/jobs/${jobId}`);
      setJobData(job);
    } catch (_) {}
  }, [accessToken, jobId]);

  const fetchPayment = useCallback(async () => {
    if (!accessToken || !jobId) return;
    const api = buildApiClient(accessToken);
    try {
      const payment = await api.get<PaymentData>(`/payments/${jobId}`);
      setPaymentData(payment);
    } catch (_) {
      setPaymentData(null);
    }
  }, [accessToken, jobId]);

  const fetchExistingRating = useCallback(async () => {
    if (!accessToken || !jobId || user?.role !== "customer") return;
    const api = buildApiClient(accessToken);
    try {
      const rating = await api.get<RatingData>(`/jobs/${jobId}/rating`);
      setExistingRating(rating);
    } catch (_) {
      setExistingRating(null);
    } finally {
      setRatingChecked(true);
    }
  }, [accessToken, jobId, user?.role]);

  useEffect(() => {
    if (!jobId) return;
    fetchJob();
    fetchPayment();
    intervalRef.current = setInterval(() => {
      fetchJob();
      fetchPayment();
    }, 5000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [jobId, fetchJob, fetchPayment]);

  useEffect(() => {
    if (jobData?.status === "completed" || jobData?.status === "cancelled") {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    if (jobData?.status === "completed" && user?.role === "customer" && !ratingChecked) {
      fetchExistingRating();
    }
  }, [jobData?.status, user?.role, ratingChecked, fetchExistingRating]);

  async function openPhoneDialer() {
    if (!accessToken || !jobId) return;
    setCallingLoading(true);
    try {
      const api = buildApiClient(accessToken);
      const contact = await api.get<ContactData>(`/jobs/${jobId}/contact`);
      const { name, phone } = contact;

      if (!phone) {
        Alert.alert(
          "Phone number unavailable",
          `${name || "This user"} has not added a phone number to their profile.`,
          [
            { text: "Send Message", onPress: () => router.push({ pathname: "/chat" as any, params: { jobId } }) },
            { text: "OK", style: "cancel" },
          ]
        );
        return;
      }

      const cleaned = phone.replace(/[^\d+]/g, "");
      const phoneUrl = `tel:${cleaned}`;
      const supported = await Linking.canOpenURL(phoneUrl);

      if (!supported) {
        Alert.alert(
          "Calling unavailable",
          "Phone calls are not supported on this device. Try sending a message instead.",
          [
            { text: "Send Message", onPress: () => router.push({ pathname: "/chat" as any, params: { jobId } }) },
            { text: "OK", style: "cancel" },
          ]
        );
        return;
      }

      Alert.alert(
        `Call ${name}?`,
        "This will open your phone app.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Call", onPress: () => Linking.openURL(phoneUrl) },
        ]
      );
    } catch {
      Alert.alert("Error", "Could not retrieve contact information. Please try again.");
    } finally {
      setCallingLoading(false);
    }
  }

  async function runJobAction(path: string, body?: object) {
    if (!accessToken || !jobId) return;
    setJobActionLoading(true);
    try {
      const updated = await buildApiClient(accessToken).post<JobData>(`/jobs/${jobId}/${path}`, body ?? {});
      setJobData(updated);
    } catch (err) {
      if (err instanceof ApiError && err.code === "SCHEDULE_CHANGED") {
        Alert.alert(tj.proposedTime, tj.scheduleChanged);
      } else {
        Alert.alert(t.common.error, err instanceof Error && err.message ? err.message : tj.actionFailed);
      }
      fetchJob();
    } finally {
      setJobActionLoading(false);
    }
  }

  function confirmRequestCancellation() {
    Alert.alert(
      cancelsFreely ? tj.cancelFreeTitle : tj.cancelJobTitle,
      cancelsFreely ? tj.cancelFreeBody : tj.cancelJobBody,
      [
        { text: tj.keepJob, style: "cancel" },
        {
          text: cancelsFreely ? tj.cancelNow : tj.requestCancellation,
          style: "destructive",
          onPress: () => runJobAction("cancellation"),
        },
      ],
    );
  }

  function confirmSchedule() {
    if (!jobData?.scheduledDate || !jobData.scheduledTime) return;
    runJobAction("schedule/confirm", { date: jobData.scheduledDate, time: jobData.scheduledTime });
  }

  async function submitRating() {
    if (!accessToken || !jobId || ratingScore === 0) return;
    setRatingSubmitting(true);
    try {
      const api = buildApiClient(accessToken);
      const result = await api.post<{ rating: RatingData }>(`/jobs/${jobId}/rating`, {
        score: ratingScore,
        review: ratingReview.trim() || undefined,
      });
      setExistingRating(result.rating);
      setShowRatingSheet(false);
      Alert.alert("Thank you!", "Your review has been submitted.");
    } catch (err: any) {
      const msg = err?.message ?? "Failed to submit rating. Please try again.";
      Alert.alert("Error", msg);
    } finally {
      setRatingSubmitting(false);
    }
  }

  const sendMessage = () => {
    const text = inputText.trim();
    if (!text) return;
    const newMsg: ChatEntry = {
      id: Date.now().toString(),
      role: "user",
      content: text,
      timestamp: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };
    setChatMessages((prev) => [...prev, newMsg]);
    setInputText("");
    if (requestId) updateConversationMessage(requestId, text);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
  };

  const showPayNow = jobId && !isCancelled && (!paymentData || paymentData.status === "pending");
  const canRequestCancellation =
    isCustomer && !!jobData && !isCompleted && !isCancelled && !cancellationRequested;

  return (
    <KeyboardAvoidingView
      style={[styles.container, { paddingTop: insets.top }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={0}
    >
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={22} color={Colors.light.navy} />
        </Pressable>
        <View style={styles.headerInfo}>
          <Text style={styles.headerTitle}>
            {jobData?.displayStatus ? customerStatusLabel(t, jobData.displayStatus) : "Job in Progress"}
          </Text>
          <Text style={styles.headerSub}>
            {providerName}
            {(jobData?.category || liveRequest?.serviceType)
              ? ` · ${jobData?.category ?? liveRequest?.serviceType}`
              : ""}
          </Text>
        </View>
        <Pressable
          style={[styles.callBtn, { backgroundColor: Colors.light.primary + "15", opacity: callingLoading ? 0.5 : 1 }]}
          onPress={openPhoneDialer}
          disabled={callingLoading}
        >
          <Feather name="phone" size={18} color={Colors.light.primary} />
        </Pressable>
      </View>

      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + 140 },
        ]}
      >
        {/* ETA card */}
        <View style={styles.etaCard}>
          <View style={styles.etaLeft}>
            <Text style={styles.etaLabel}>Estimated arrival</Text>
            <Text style={styles.etaValue}>
              {etaMinutes > 0 ? `${etaMinutes} min` : "Arrived"}
            </Text>
          </View>
          <View
            style={[
              styles.etaStatusBadge,
              { backgroundColor: Colors.light.primary + "15" },
            ]}
          >
            <View style={[styles.dot, { backgroundColor: Colors.light.primary }]} />
            <Text style={[styles.etaStatus, { color: Colors.light.primary }]}>
              {currentStep >= 2
                ? tj.etaArrived
                : currentStep >= 1
                  ? tj.etaEnRoute
                  : jobData?.displayStatus === "pending"
                    ? customerStatusLabel(t, "pending")
                    : tj.etaAccepted}
            </Text>
          </View>
        </View>

        {/* Customer-facing status */}
        {jobData?.displayStatus && (
          <View style={[styles.statusChip, { backgroundColor: statusStyle.bg }]}>
            <Feather name={statusStyle.icon} size={13} color={statusStyle.color} />
            <Text style={[styles.statusChipText, { color: statusStyle.color }]}>
              {customerStatusLabel(t, jobData.displayStatus)}
            </Text>
          </View>
        )}

        {isCancelled && (
          <View style={[styles.noticeCard, { borderColor: Colors.light.destructive }]}>
            <Feather name="x-circle" size={16} color={Colors.light.destructive} />
            <Text style={styles.noticeText}>{tj.jobCancelled}</Text>
          </View>
        )}

        {!isCancelled && !isCompleted && cancellationRequested && (
          <View style={[styles.noticeCard, { borderColor: Colors.light.warning }]}>
            <Feather name="clock" size={16} color={Colors.light.warning} />
            <Text style={styles.noticeText}>{tj.cancellationPending}</Text>
          </View>
        )}

        {!isCancelled && !isCompleted && jobData?.cancellationStatus === "rejected" && (
          <View style={[styles.noticeCard, { borderColor: Colors.light.blue }]}>
            <Feather name="info" size={16} color={Colors.light.blue} />
            <Text style={styles.noticeText}>{tj.cancellationRejected}</Text>
          </View>
        )}

        {/* Service schedule: proposed by the provider, confirmed by the customer */}
        {isPreService && jobData?.scheduledDate && jobData.scheduledTime && (
          <View style={styles.scheduleCard}>
            <Feather name="calendar" size={18} color="#8B5CF6" />
            <View style={{ flex: 1, gap: 2 }}>
              {jobData.scheduleConfirmedAt ? (
                <Text style={styles.scheduleTitle}>
                  {tj.scheduledFor(jobData.scheduledDate, jobData.scheduledTime)}
                </Text>
              ) : (
                <>
                  <Text style={styles.scheduleLabel}>{tj.proposedTime}</Text>
                  <Text style={styles.scheduleTitle}>
                    {tj.proposedFor(jobData.scheduledDate, jobData.scheduledTime)}
                  </Text>
                </>
              )}
            </View>
            {!jobData.scheduleConfirmedAt && isCustomer && (
              <Pressable
                onPress={confirmSchedule}
                disabled={jobActionLoading}
                style={({ pressed }) => [styles.scheduleBtn, { opacity: pressed || jobActionLoading ? 0.7 : 1 }]}
              >
                <Text style={styles.scheduleBtnText}>{tj.confirmTime}</Text>
              </Pressable>
            )}
          </View>
        )}

        {/* Payment status */}
        {paymentData && (
          <View style={styles.paymentRow}>
            <PaymentStatusBadge status={paymentData.status} />
            {paymentData.paidAt && (
              <Text style={styles.paidAtText}>
                Paid {new Date(paymentData.paidAt).toLocaleDateString()}
              </Text>
            )}
          </View>
        )}

        {/* Location */}
        <MapPlaceholder
          label={`${providerName} is on the way`}
          address={providerName !== "Provider" ? providerName : undefined}
        />

        {/* Status timeline */}
        <CustomerStatusTimeline
          status={jobData?.displayStatus}
          reached={jobData ? jobReachedStatus(jobData) : undefined}
          wasScheduled={!!jobData?.scheduleConfirmedAt}
        />

        {/* Rating section — visible to customers after completion */}
        {isCompleted && user?.role === "customer" && ratingChecked && (
          <View style={styles.ratingCard}>
            {existingRating ? (
              <>
                <Text style={styles.ratingTitle}>Your Review</Text>
                <View style={styles.ratingStarRow}>
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Feather
                      key={s}
                      name="star"
                      size={20}
                      color={s <= existingRating.score ? "#FFB020" : Colors.light.border}
                    />
                  ))}
                  <Text style={styles.ratingScoreText}>
                    {STAR_LABELS[(existingRating.score - 1)]}
                  </Text>
                </View>
                {existingRating.review ? (
                  <Text style={styles.ratingReviewText}>{existingRating.review}</Text>
                ) : null}
              </>
            ) : (
              <>
                <Text style={styles.ratingTitle}>How was your service?</Text>
                <Text style={styles.ratingSubtitle}>Rate your experience with {providerName}</Text>
                <Pressable
                  style={({ pressed }) => [styles.rateBtn, { opacity: pressed ? 0.85 : 1 }]}
                  onPress={() => setShowRatingSheet(true)}
                >
                  <Feather name="star" size={15} color="#fff" />
                  <Text style={styles.rateBtnText}>Rate Service</Text>
                </Pressable>
              </>
            )}
          </View>
        )}

        {/* Chat */}
        <View style={styles.chatSection}>
          <Text style={styles.chatTitle}>Chat with {providerName}</Text>
          {chatMessages.map((msg) => (
            <View
              key={msg.id}
              style={[
                styles.bubble,
                msg.role === "user" ? styles.bubbleUser : styles.bubbleProvider,
              ]}
            >
              <Text
                style={[
                  styles.bubbleText,
                  msg.role === "user"
                    ? styles.bubbleTextUser
                    : styles.bubbleTextProvider,
                ]}
              >
                {msg.content}
              </Text>
              <Text style={styles.bubbleTime}>{msg.timestamp}</Text>
            </View>
          ))}
        </View>
      </ScrollView>

      {/* Bottom bar */}
      <View
        style={[
          styles.inputBar,
          { paddingBottom: insets.bottom > 0 ? insets.bottom : 12 },
        ]}
      >
        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            value={inputText}
            onChangeText={setInputText}
            placeholder="Send a message…"
            placeholderTextColor={Colors.light.mutedForeground}
            onSubmitEditing={sendMessage}
            returnKeyType="send"
          />
          <Pressable
            onPress={sendMessage}
            disabled={!inputText.trim()}
            style={[
              styles.sendBtn,
              {
                backgroundColor: inputText.trim()
                  ? Colors.light.primary
                  : Colors.light.border,
              },
            ]}
          >
            <Feather name="arrow-up" size={16} color="#fff" />
          </Pressable>
        </View>

        {!isCompleted && !isCancelled && (
          <View style={styles.bottomActions}>
            {showPayNow && (
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: "/payment" as any,
                    params: { jobId },
                  })
                }
                style={({ pressed }) => [styles.payNowBtn, { opacity: pressed ? 0.85 : 1 }]}
              >
                <Feather name="credit-card" size={15} color="#fff" />
                <Text style={styles.payNowBtnText}>Pay Now</Text>
              </Pressable>
            )}
            <Pressable
              onPress={() =>
                router.push({
                  pathname: "/review",
                  params: { requestId, offerId, jobId },
                })
              }
              style={({ pressed }) => [styles.completeBtn, { opacity: pressed ? 0.85 : 1 }]}
            >
              <Feather name="check-circle" size={16} color={Colors.light.success} />
              <Text style={[styles.completeBtnText, { color: Colors.light.success }]}>
                Mark Job Complete
              </Text>
            </Pressable>
            {canRequestCancellation && (
              <Pressable
                onPress={confirmRequestCancellation}
                disabled={jobActionLoading}
                style={({ pressed }) => [styles.completeBtn, { opacity: pressed || jobActionLoading ? 0.7 : 1 }]}
              >
                <Feather name="x-circle" size={16} color={Colors.light.destructive} />
                <Text style={[styles.completeBtnText, { color: Colors.light.destructive }]}>
                  {cancelsFreely ? tj.cancelNow : tj.requestCancellation}
                </Text>
              </Pressable>
            )}
          </View>
        )}
      </View>

      {/* Rating Sheet Modal */}
      {showRatingSheet && (
        <View style={styles.ratingSheetOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowRatingSheet(false)} />
          <View style={[styles.ratingSheet, { paddingBottom: insets.bottom + 20 }]}>
            <View style={styles.ratingSheetHandle} />
            <Text style={styles.ratingSheetTitle}>How was your service?</Text>
            <Text style={styles.ratingSheetSub}>Rate your experience with {providerName}</Text>

            <StarPicker value={ratingScore} onChange={setRatingScore} />
            {ratingScore > 0 && (
              <Text style={styles.starLabel}>{STAR_LABELS[ratingScore - 1]}</Text>
            )}

            <TextInput
              style={styles.reviewInput}
              value={ratingReview}
              onChangeText={setRatingReview}
              placeholder="Leave an optional written review…"
              placeholderTextColor={Colors.light.mutedForeground}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
              maxLength={500}
            />
            <Text style={styles.charCount}>{ratingReview.length}/500</Text>

            <Pressable
              style={({ pressed }) => [
                styles.submitRatingBtn,
                {
                  backgroundColor: ratingScore > 0 ? Colors.light.primary : Colors.light.border,
                  opacity: pressed || ratingSubmitting ? 0.85 : 1,
                },
              ]}
              onPress={submitRating}
              disabled={ratingScore === 0 || ratingSubmitting}
            >
              <Text style={styles.submitRatingBtnText}>
                {ratingSubmitting ? "Submitting…" : "Submit Review"}
              </Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [styles.notNowBtn, { opacity: pressed ? 0.7 : 1 }]}
              onPress={() => setShowRatingSheet(false)}
            >
              <Text style={styles.notNowText}>Not Now</Text>
            </Pressable>
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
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
  headerTitle: {
    fontSize: 17,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  headerSub: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  callBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollContent: { padding: 16, gap: 16 },
  etaCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.light.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  etaLeft: { gap: 2 },
  etaLabel: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  etaValue: {
    fontSize: 26,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  etaStatusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 100,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  etaStatus: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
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
    padding: 14,
  },
  noticeText: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: Colors.light.navy,
    lineHeight: 18,
  },
  scheduleCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: Colors.light.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.light.border,
    padding: 14,
  },
  scheduleLabel: { fontSize: 12, fontFamily: "Inter_400Regular", color: Colors.light.mutedForeground },
  scheduleTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: Colors.light.navy },
  scheduleBtn: {
    backgroundColor: "#8B5CF6",
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  scheduleBtnText: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: "#fff" },
  paymentRow: {
    alignItems: "flex-start",
    gap: 4,
  },
  paidAtText: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  ratingCard: {
    backgroundColor: Colors.light.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.light.border,
    padding: 16,
    gap: 8,
  },
  ratingTitle: {
    fontSize: 15,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  ratingSubtitle: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  ratingStarRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  ratingScoreText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: Colors.light.mutedForeground,
    marginLeft: 6,
  },
  ratingReviewText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: Colors.light.navy,
    fontStyle: "italic",
    lineHeight: 18,
  },
  rateBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: Colors.light.primary,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignSelf: "flex-start",
    marginTop: 4,
  },
  rateBtnText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },
  chatSection: { gap: 10 },
  chatTitle: {
    fontSize: 15,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
    marginBottom: 4,
  },
  bubble: {
    maxWidth: "80%",
    borderRadius: 16,
    padding: 12,
    gap: 4,
  },
  bubbleProvider: {
    alignSelf: "flex-start",
    backgroundColor: Colors.light.card,
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderTopLeftRadius: 4,
  },
  bubbleUser: {
    alignSelf: "flex-end",
    backgroundColor: Colors.light.primary,
    borderTopRightRadius: 4,
  },
  bubbleText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    lineHeight: 20,
  },
  bubbleTextProvider: { color: Colors.light.navy },
  bubbleTextUser: { color: "#fff" },
  bubbleTime: {
    fontSize: 10,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    alignSelf: "flex-end",
  },
  inputBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.light.card,
    borderTopWidth: 1,
    borderTopColor: Colors.light.border,
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 8,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: Colors.light.input,
    borderRadius: 24,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
  },
  input: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.navy,
    maxHeight: 80,
  },
  sendBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  bottomActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
  },
  payNowBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: Colors.light.primary,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  payNowBtnText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },
  completeBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
  },
  completeBtnText: { fontSize: 13, fontFamily: "Inter_500Medium" },
  ratingSheetOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
    zIndex: 100,
  },
  ratingSheet: {
    backgroundColor: Colors.light.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    gap: 12,
  },
  ratingSheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.light.border,
    alignSelf: "center",
    marginBottom: 4,
  },
  ratingSheetTitle: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
    textAlign: "center",
  },
  ratingSheetSub: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    textAlign: "center",
  },
  starLabel: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: "#FFB020",
    textAlign: "center",
    marginTop: -4,
  },
  reviewInput: {
    backgroundColor: Colors.light.input,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.light.border,
    padding: 14,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.navy,
    minHeight: 80,
    lineHeight: 20,
  },
  charCount: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    textAlign: "right",
    marginTop: -8,
  },
  submitRatingBtn: {
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: "center",
  },
  submitRatingBtnText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },
  notNowBtn: {
    alignItems: "center",
    paddingVertical: 10,
  },
  notNowText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
});
