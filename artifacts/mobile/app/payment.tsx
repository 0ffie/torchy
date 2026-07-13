import React, { useCallback, useEffect, useState } from "react";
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
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import { buildApiClient } from "@/lib/api";
import Colors from "@/constants/colors";
import { PaymentUnavailableSheet } from "@/components/common/PaymentUnavailableSheet";

type PaymentMethod = "cash" | "tap" | "apple_pay" | "card" | "google_pay";

interface JobSummary {
  id: string;
  status: string;
  price: number;
  currency: string;
  category: string;
  title: string;
  businessName?: string;
}

interface MethodCard {
  id: PaymentMethod;
  label: string;
  subtitle: string;
  icon: string;
  available: boolean;
}

const METHODS: MethodCard[] = [
  {
    id: "cash",
    label: "Cash after completion",
    subtitle: "Pay the provider directly when the job is done",
    icon: "dollar-sign",
    available: true,
  },
  {
    id: "apple_pay",
    label: "Apple Pay",
    subtitle: "Pay instantly with Face ID or Touch ID",
    icon: "smartphone",
    available: false,
  },
  {
    id: "card",
    label: "Card / Tap Payments",
    subtitle: "Visa, Mastercard via Tap gateway",
    icon: "credit-card",
    available: false,
  },
  {
    id: "google_pay",
    label: "Google Pay",
    subtitle: "Pay with your Google account",
    icon: "smartphone",
    available: false,
  },
];

export default function PaymentScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { jobId } = useLocalSearchParams<{ jobId: string }>();
  const { accessToken } = useAuth();

  const [job, setJob] = useState<JobSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [unavailableVisible, setUnavailableVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const fetchJob = useCallback(async () => {
    if (!accessToken || !jobId) return;
    const api = buildApiClient(accessToken);
    try {
      const data = await api.get<JobSummary>(`/jobs/${jobId}`);
      setJob(data);
    } catch {
      setError("Could not load job details.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, jobId]);

  useEffect(() => {
    fetchJob();
  }, [fetchJob]);

  const handleSelect = async (method: MethodCard) => {
    if (!method.available) {
      setUnavailableVisible(true);
      return;
    }
    if (!accessToken || !jobId || submitting) return;

    setSubmitting(true);
    try {
      const api = buildApiClient(accessToken);
      await api.post("/payments", { jobId, method: method.id });
      setSuccess(true);
    } catch (err: any) {
      const msg = err?.response?.data?.error ?? err?.message ?? "Failed to create payment";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.centered, { paddingTop: insets.top }]}>
        <ActivityIndicator color={Colors.light.primary} size="large" />
      </View>
    );
  }

  if (success) {
    return (
      <View style={[styles.centered, { paddingTop: insets.top }]}>
        <View style={styles.successIcon}>
          <Feather name="check-circle" size={48} color={Colors.light.success} />
        </View>
        <Text style={styles.successTitle}>Payment Recorded</Text>
        <Text style={styles.successBody}>
          Your cash payment has been registered. The provider will confirm once received.
        </Text>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [styles.successBtn, { opacity: pressed ? 0.85 : 1 }]}
        >
          <Text style={styles.successBtnText}>Back to Tracking</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={22} color={Colors.light.navy} />
        </Pressable>
        <Text style={styles.headerTitle}>Select Payment Method</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}
      >
        {job && (
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Job Summary</Text>
            <Text style={styles.summaryService}>{job.category ?? job.title}</Text>
            {job.businessName && (
              <Text style={styles.summaryBiz}>{job.businessName}</Text>
            )}
            <View style={styles.summaryDivider} />
            <View style={styles.summaryRow}>
              <Text style={styles.summaryKey}>Total amount</Text>
              <Text style={styles.summaryAmount}>
                {job.currency ?? "QAR"} {job.price ?? "—"}
              </Text>
            </View>
          </View>
        )}

        {error && (
          <View style={styles.errorBanner}>
            <Feather name="alert-circle" size={15} color="#DC2626" />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <Text style={styles.sectionTitle}>How would you like to pay?</Text>

        {METHODS.map((m) => (
          <Pressable
            key={m.id}
            onPress={() => handleSelect(m)}
            disabled={submitting}
            style={({ pressed }) => [
              styles.methodCard,
              m.available && styles.methodCardAvailable,
              !m.available && styles.methodCardDisabled,
              pressed && m.available && { opacity: 0.85 },
            ]}
          >
            <View
              style={[
                styles.methodIconWrap,
                {
                  backgroundColor: m.available
                    ? Colors.light.primary + "15"
                    : Colors.light.card,
                },
              ]}
            >
              <Feather
                name={m.icon as any}
                size={20}
                color={m.available ? Colors.light.primary : Colors.light.mutedForeground}
              />
            </View>

            <View style={styles.methodInfo}>
              <Text
                style={[
                  styles.methodLabel,
                  !m.available && { color: Colors.light.mutedForeground },
                ]}
              >
                {m.label}
              </Text>
              <Text style={styles.methodSubtitle}>{m.subtitle}</Text>
            </View>

            {m.available ? (
              <View style={styles.methodBadgeAvailable}>
                <Feather name="check" size={13} color={Colors.light.success} />
              </View>
            ) : (
              <View style={styles.methodBadgeSoon}>
                <Text style={styles.methodBadgeSoonText}>Soon</Text>
              </View>
            )}
          </Pressable>
        ))}

        {submitting && (
          <View style={styles.submittingRow}>
            <ActivityIndicator size="small" color={Colors.light.primary} />
            <Text style={styles.submittingText}>Processing…</Text>
          </View>
        )}
      </ScrollView>

      <PaymentUnavailableSheet
        visible={unavailableVisible}
        onDismiss={() => setUnavailableVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.light.background },
  centered: {
    flex: 1,
    backgroundColor: Colors.light.background,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
    gap: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 14,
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
    fontSize: 17,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
    flex: 1,
  },
  scroll: {
    padding: 20,
    gap: 14,
  },
  summaryCard: {
    backgroundColor: Colors.light.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 6,
    marginBottom: 4,
  },
  summaryLabel: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    color: Colors.light.mutedForeground,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  summaryService: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  summaryBiz: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  summaryDivider: {
    height: 1,
    backgroundColor: Colors.light.border,
    marginVertical: 4,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  summaryKey: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  summaryAmount: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FEE2E2",
    borderRadius: 10,
    padding: 12,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "#DC2626",
  },
  sectionTitle: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.mutedForeground,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginTop: 4,
  },
  methodCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: Colors.light.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
  },
  methodCardAvailable: {
    borderColor: Colors.light.primary + "40",
  },
  methodCardDisabled: {
    borderColor: Colors.light.border,
    opacity: 0.65,
  },
  methodIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  methodInfo: {
    flex: 1,
    gap: 3,
  },
  methodLabel: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.navy,
  },
  methodSubtitle: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  methodBadgeAvailable: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#DCFCE7",
    alignItems: "center",
    justifyContent: "center",
  },
  methodBadgeSoon: {
    backgroundColor: Colors.light.border,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  methodBadgeSoonText: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.mutedForeground,
  },
  submittingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 8,
  },
  submittingText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  successIcon: {
    marginBottom: 8,
  },
  successTitle: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
    textAlign: "center",
  },
  successBody: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    textAlign: "center",
    lineHeight: 22,
  },
  successBtn: {
    marginTop: 8,
    backgroundColor: Colors.light.primary,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 40,
  },
  successBtnText: {
    fontSize: 15,
    fontFamily: "Inter_700Bold",
    color: "#fff",
  },
});
