import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  KeyboardAvoidingView,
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
import type { ChatEntry } from "@/types";

const STATUS_STEPS = [
  "Offer accepted",
  "Provider on the way",
  "Provider arrived",
  "Work started",
  "Job completed",
];

const JOB_STATUS_TO_STEP: Record<string, number> = {
  waiting: 0,
  pending: 0,
  accepted: 0,
  provider_on_the_way: 1,
  on_the_way: 1,
  arrived: 2,
  in_progress: 3,
  completed: 4,
  cancelled: 0,
};

interface JobData {
  id: string;
  status: string;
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
}

export default function TrackingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { offerId, requestId, jobId } = useLocalSearchParams<{
    offerId: string;
    requestId: string;
    jobId: string;
  }>();
  const { requests, updateConversationMessage } = useTorchy();
  const { accessToken } = useAuth();

  const [jobData, setJobData] = useState<JobData | null>(null);
  const [paymentData, setPaymentData] = useState<PaymentData | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatEntry[]>([]);
  const [inputText, setInputText] = useState("");
  const scrollRef = useRef<ScrollView>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const liveRequest = requests.find((r) => r.id === requestId);
  const liveOffer = liveRequest?.offers.find((o) => o.id === offerId);
  const providerName = jobData?.businessName ?? liveOffer?.businessName ?? "Provider";
  const etaMinutes = liveOffer?.etaMinutes ?? 0;

  const currentStep = jobData
    ? (JOB_STATUS_TO_STEP[jobData.status] ?? 0)
    : 0;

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
  }, [jobData?.status]);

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

  const showPayNow = jobId && (!paymentData || paymentData.status === "pending");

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
          <Text style={styles.headerTitle}>Job in Progress</Text>
          <Text style={styles.headerSub}>
            {providerName}
            {(jobData?.category || liveRequest?.serviceType)
              ? ` · ${jobData?.category ?? liveRequest?.serviceType}`
              : ""}
          </Text>
        </View>
        <Pressable
          style={[styles.callBtn, { backgroundColor: Colors.light.primary + "15" }]}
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
              {currentStep >= 2 ? "Arrived" : currentStep >= 1 ? "En Route" : "Accepted"}
            </Text>
          </View>
        </View>

        {/* Payment status */}
        {paymentData && (
          <View style={styles.paymentRow}>
            <PaymentStatusBadge status={paymentData.status} />
          </View>
        )}

        {/* Location */}
        <MapPlaceholder
          label={`${providerName} is on the way`}
          address={providerName !== "Provider" ? providerName : undefined}
        />

        {/* Status timeline */}
        <View style={styles.timeline}>
          <Text style={styles.timelineTitle}>Status</Text>
          {STATUS_STEPS.map((s, i) => (
            <View key={i} style={styles.timelineRow}>
              <View style={styles.timelineLeft}>
                <View
                  style={[
                    styles.timelineDot,
                    i < currentStep && { backgroundColor: Colors.light.success },
                    i === currentStep && { backgroundColor: Colors.light.primary },
                    i > currentStep && { backgroundColor: Colors.light.border },
                  ]}
                />
                {i < STATUS_STEPS.length - 1 && (
                  <View
                    style={[
                      styles.timelineLine,
                      {
                        backgroundColor:
                          i < currentStep
                            ? Colors.light.success
                            : Colors.light.border,
                      },
                    ]}
                  />
                )}
              </View>
              <Text
                style={[
                  styles.timelineLabel,
                  i < currentStep && { color: Colors.light.success },
                  i === currentStep && {
                    color: Colors.light.primary,
                    fontFamily: "Inter_600SemiBold",
                  },
                ]}
              >
                {s}
              </Text>
            </View>
          ))}
        </View>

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
                params: { requestId, offerId },
              })
            }
            style={({ pressed }) => [styles.completeBtn, { opacity: pressed ? 0.85 : 1 }]}
          >
            <Feather name="check-circle" size={16} color={Colors.light.success} />
            <Text style={[styles.completeBtnText, { color: Colors.light.success }]}>
              Mark Job Complete
            </Text>
          </Pressable>
        </View>
      </View>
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
  paymentRow: {
    alignItems: "flex-start",
  },
  timeline: {
    backgroundColor: Colors.light.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 0,
  },
  timelineTitle: {
    fontSize: 15,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
    marginBottom: 12,
  },
  timelineRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  timelineLeft: { alignItems: "center", width: 16 },
  timelineDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    marginTop: 2,
  },
  timelineLine: {
    width: 2,
    height: 24,
    marginVertical: 2,
  },
  timelineLabel: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    paddingTop: 1,
    paddingBottom: 16,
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
});
