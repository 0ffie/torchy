import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useBusiness } from "@/context/BusinessContext";
import BusinessBottomNav from "@/components/business/BusinessBottomNav";

const DARK = {
  bg: "#0B132B",
  card: "#13213D",
  border: "#1E3055",
  text: "#FFFFFF",
  muted: "#8A94A6",
  primary: "#FF5A1F",
  success: "#22C55E",
  amber: "#FFB020",
};

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function BarChart({ data, currency }: { data: number[]; currency: string }) {
  const max = Math.max(...data, 1);
  const today = (new Date().getDay() + 6) % 7;
  return (
    <View style={bar.container}>
      {data.map((v, i) => (
        <View key={i} style={bar.col}>
          <View style={bar.barWrap}>
            <View
              style={[
                bar.bar,
                {
                  height: `${Math.max((v / max) * 100, v > 0 ? 4 : 0)}%`,
                  backgroundColor: i === today ? DARK.primary : DARK.primary + "55",
                },
              ]}
            />
          </View>
          <Text style={[bar.label, { color: i === today ? DARK.primary : DARK.muted }]}>
            {DAYS[i]}
          </Text>
        </View>
      ))}
    </View>
  );
}

const bar = StyleSheet.create({
  container: { flexDirection: "row", alignItems: "flex-end", height: 90, gap: 4 },
  col: { flex: 1, alignItems: "center", gap: 6 },
  barWrap: { flex: 1, width: "100%", justifyContent: "flex-end" },
  bar: { width: "100%", borderRadius: 4, minHeight: 2 },
  label: { fontSize: 10, fontFamily: "Inter_500Medium" },
});

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default function EarningsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { jobs, business, getWeeklyEarnings, getMonthlyEarnings, getWeeklyChange } = useBusiness();
  const [view, setView] = useState<"week" | "month">("week");

  const weekly = useMemo(() => getWeeklyEarnings(), [jobs]);
  const monthly = useMemo(() => getMonthlyEarnings(), [jobs]);
  const weeklyChange = useMemo(() => getWeeklyChange(), [jobs]);
  const currency = business?.currency ?? "QAR";

  const completedPaidJobs = useMemo(
    () => jobs.filter((j) => j.status === "completed" && j.isPaid).sort(
      (a, b) => new Date(b.completedAt ?? b.createdAt).getTime() - new Date(a.completedAt ?? a.createdAt).getTime()
    ),
    [jobs]
  );

  const pendingPaymentJobs = useMemo(
    () => jobs.filter((j) => j.status === "completed" && !j.isPaid),
    [jobs]
  );

  const pendingTotal = pendingPaymentJobs.reduce((s, j) => s + j.price, 0);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Earnings</Text>
        <Pressable style={styles.bellBtn} onPress={() => router.push("/business/notifications")}>
          <Feather name="bell" size={20} color={DARK.text} />
        </Pressable>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {/* Toggle */}
        <View style={styles.toggle}>
          <Pressable
            style={[styles.toggleBtn, view === "week" && styles.toggleActive]}
            onPress={() => setView("week")}
          >
            <Text style={[styles.toggleText, view === "week" && styles.toggleTextActive]}>This Week</Text>
          </Pressable>
          <Pressable
            style={[styles.toggleBtn, view === "month" && styles.toggleActive]}
            onPress={() => setView("month")}
          >
            <Text style={[styles.toggleText, view === "month" && styles.toggleTextActive]}>This Month</Text>
          </Pressable>
        </View>

        {/* Summary card */}
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Net Earnings</Text>
          <Text style={styles.summaryAmount}>
            {currency} {(view === "week" ? weekly.total : monthly.total).toFixed(2)}
          </Text>
          {view === "week" && (
            <Text style={styles.summaryChange}>vs last week: {weeklyChange}</Text>
          )}
          <Text style={styles.summaryJobs}>
            {completedPaidJobs.length} completed job{completedPaidJobs.length !== 1 ? "s" : ""}
          </Text>
        </View>

        {/* Weekly chart */}
        {view === "week" && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Daily Breakdown</Text>
            <BarChart data={weekly.byDay} currency={currency} />
          </View>
        )}

        {/* Pending payouts */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Pending Payouts</Text>
            <Text style={[styles.cardAmount, { color: DARK.amber }]}>
              {currency} {pendingTotal.toFixed(2)}
            </Text>
          </View>
          {pendingPaymentJobs.length === 0 ? (
            <Text style={styles.emptyText}>No pending payouts</Text>
          ) : (
            pendingPaymentJobs.map((job, i) => (
              <View key={job.id} style={[styles.txRow, i > 0 && styles.txBorder]}>
                <View style={styles.txIcon}>
                  <Feather name="clock" size={14} color={DARK.amber} />
                </View>
                <View style={styles.txInfo}>
                  <Text style={styles.txTitle} numberOfLines={1}>{job.title}</Text>
                  <Text style={styles.txTime}>{timeAgo(job.completedAt ?? job.createdAt)}</Text>
                </View>
                <Text style={[styles.txAmount, { color: DARK.amber }]}>
                  {currency} {job.price.toFixed(2)}
                </Text>
              </View>
            ))
          )}
        </View>

        {/* Transaction history */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Transaction History</Text>
          {completedPaidJobs.length === 0 ? (
            <Text style={styles.emptyText}>No completed transactions yet</Text>
          ) : (
            completedPaidJobs.map((job, i) => (
              <View key={job.id} style={[styles.txRow, i > 0 && styles.txBorder]}>
                <View style={[styles.txIcon, { backgroundColor: DARK.success + "22" }]}>
                  <Feather name="check-circle" size={14} color={DARK.success} />
                </View>
                <View style={styles.txInfo}>
                  <Text style={styles.txTitle} numberOfLines={1}>{job.title}</Text>
                  <Text style={styles.txTime}>{timeAgo(job.completedAt ?? job.createdAt)}</Text>
                </View>
                <Text style={[styles.txAmount, { color: DARK.success }]}>
                  +{currency} {job.price.toFixed(2)}
                </Text>
              </View>
            ))
          )}
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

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
  scroll: { padding: 16, gap: 14 },
  toggle: {
    flexDirection: "row",
    backgroundColor: DARK.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: DARK.border,
    padding: 4,
    gap: 4,
  },
  toggleBtn: { flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: "center" },
  toggleActive: { backgroundColor: DARK.primary },
  toggleText: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: DARK.muted },
  toggleTextActive: { color: "#fff" },
  summaryCard: {
    backgroundColor: DARK.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: DARK.border,
    padding: 20,
    gap: 6,
    alignItems: "center",
  },
  summaryLabel: { fontSize: 13, fontFamily: "Inter_400Regular", color: DARK.muted },
  summaryAmount: { fontSize: 36, fontFamily: "Inter_700Bold", color: DARK.text },
  summaryChange: { fontSize: 13, fontFamily: "Inter_500Medium", color: DARK.muted },
  summaryJobs: { fontSize: 12, fontFamily: "Inter_400Regular", color: DARK.muted },
  card: {
    backgroundColor: DARK.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: DARK.border,
    padding: 16,
    gap: 12,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  cardTitle: { fontSize: 16, fontFamily: "Inter_700Bold", color: DARK.text },
  cardAmount: { fontSize: 16, fontFamily: "Inter_700Bold" },
  emptyText: { fontSize: 13, fontFamily: "Inter_400Regular", color: DARK.muted },
  txRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 4 },
  txBorder: { borderTopWidth: 1, borderTopColor: DARK.border, paddingTop: 12, marginTop: 4 },
  txIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: DARK.bg,
    alignItems: "center",
    justifyContent: "center",
  },
  txInfo: { flex: 1, gap: 2 },
  txTitle: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: DARK.text },
  txTime: { fontSize: 11, fontFamily: "Inter_400Regular", color: DARK.muted },
  txAmount: { fontSize: 14, fontFamily: "Inter_700Bold" },
});
