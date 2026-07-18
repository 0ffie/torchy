import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useBusiness } from "@/context/BusinessContext";
import BusinessBottomNav from "@/components/business/BusinessBottomNav";
import { useI18n } from "@/context/I18nContext";
import { LOCALE_CODES } from "@/i18n";
import type { Translations } from "@/i18n/en";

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

function BarChart({ data, currency, days }: { data: number[]; currency: string; days: string[] }) {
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
            {days[i]}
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

function timeAgo(iso: string, nt: Translations["notifications"]): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return nt.timeJustNow;
  if (m < 60) return nt.timeAgoMin(m);
  const h = Math.floor(m / 60);
  if (h < 24) return nt.timeAgoHour(h);
  return nt.timeAgoDay(Math.floor(h / 24));
}

export default function EarningsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { jobs, business, earnings, getWeeklyEarnings, getMonthlyEarnings, getWeeklyChange } = useBusiness();
  const { t, language } = useI18n();
  const [view, setView] = useState<"week" | "month">("week");

  const weekly = useMemo(() => getWeeklyEarnings(), [jobs]);
  const monthly = useMemo(() => getMonthlyEarnings(), [jobs]);
  const weeklyChange = useMemo(() => getWeeklyChange(), [jobs]);
  const currency = business?.currency ?? earnings[0]?.currency ?? "USD";

  const days = useMemo(() => {
    const monday = new Date(2024, 0, 1);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(d.getDate() + i);
      return d.toLocaleDateString(LOCALE_CODES[language], { weekday: "short" });
    });
  }, [language]);

  const paidEarnings = useMemo(
    () => earnings.filter((e) => e.paymentStatus === "paid"),
    [earnings]
  );

  const pendingEarnings = useMemo(
    () => earnings.filter((e) => e.paymentStatus === "pending"),
    [earnings]
  );

  const totalEarnings = useMemo(
    () => paidEarnings.reduce((s, e) => s + e.amount, 0),
    [paidEarnings]
  );

  const pendingTotal = pendingEarnings.reduce((s, e) => s + e.amount, 0);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>{t.business.earningsTitle}</Text>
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
            <Text style={[styles.toggleText, view === "week" && styles.toggleTextActive]}>{t.business.thisWeek}</Text>
          </Pressable>
          <Pressable
            style={[styles.toggleBtn, view === "month" && styles.toggleActive]}
            onPress={() => setView("month")}
          >
            <Text style={[styles.toggleText, view === "month" && styles.toggleTextActive]}>{t.business.thisMonth}</Text>
          </Pressable>
        </View>

        {/* Summary card */}
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>{t.business.netEarnings}</Text>
          <Text style={styles.summaryAmount}>
            {currency} {totalEarnings.toFixed(2)}
          </Text>
          {view === "week" && (
            <Text style={styles.summaryChange}>{t.business.vsLastWeek} {weeklyChange}</Text>
          )}
          <Text style={styles.summaryJobs}>
            {earnings.length} {t.business.completedJob}{earnings.length !== 1 ? "s" : ""}
          </Text>
        </View>

        {/* Weekly chart */}
        {view === "week" && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t.business.dailyBreakdown}</Text>
            <BarChart data={weekly.byDay} currency={currency} days={days} />
          </View>
        )}

        {/* Pending payouts */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>{t.business.pendingPayouts}</Text>
            <Text style={[styles.cardAmount, { color: DARK.amber }]}>
              {currency} {pendingTotal.toFixed(2)}
            </Text>
          </View>
          {pendingEarnings.length === 0 ? (
            <Text style={styles.emptyText}>{t.business.noPendingPayouts}</Text>
          ) : (
            pendingEarnings.map((entry, i) => (
              <View key={entry.jobId} style={[styles.txRow, i > 0 && styles.txBorder]}>
                <View style={styles.txIcon}>
                  <Feather name="clock" size={14} color={DARK.amber} />
                </View>
                <View style={styles.txInfo}>
                  <Text style={styles.txTitle} numberOfLines={1}>{entry.serviceType}</Text>
                  <Text style={styles.txSub} numberOfLines={1}>{entry.customerName}</Text>
                  <View style={styles.txMeta}>
                    <Text style={styles.txTime}>{timeAgo(entry.completedAt, t.notifications)}</Text>
                    {entry.paymentMethod && (
                      <View style={styles.methodBadge}>
                        <Feather name={entry.paymentMethod === "cash" ? "dollar-sign" : "credit-card"} size={10} color={DARK.muted} />
                        <Text style={styles.methodBadgeText}>
                          {entry.paymentMethod === "cash" ? "Cash" : "Online"}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>
                <Text style={[styles.txAmount, { color: DARK.amber }]}>
                  {entry.currency} {entry.amount.toFixed(2)}
                </Text>
              </View>
            ))
          )}
        </View>

        {/* Transaction history */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t.business.transactionHistory}</Text>
          {paidEarnings.length === 0 ? (
            <Text style={styles.emptyText}>{t.business.noTransactions}</Text>
          ) : (
            paidEarnings.map((entry, i) => (
              <View key={entry.jobId} style={[styles.txRow, i > 0 && styles.txBorder]}>
                <View style={[styles.txIcon, { backgroundColor: DARK.success + "22" }]}>
                  <Feather name="check-circle" size={14} color={DARK.success} />
                </View>
                <View style={styles.txInfo}>
                  <Text style={styles.txTitle} numberOfLines={1}>{entry.serviceType}</Text>
                  <Text style={styles.txSub} numberOfLines={1}>{entry.customerName}</Text>
                  <View style={styles.txMeta}>
                    <Text style={styles.txTime}>{timeAgo(entry.completedAt, t.notifications)}</Text>
                    {entry.paymentMethod && (
                      <View style={styles.methodBadge}>
                        <Feather name={entry.paymentMethod === "cash" ? "dollar-sign" : "credit-card"} size={10} color={DARK.success} />
                        <Text style={[styles.methodBadgeText, { color: DARK.success }]}>
                          {entry.paymentMethod === "cash" ? "Cash" : "Online"}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>
                <Text style={[styles.txAmount, { color: DARK.success }]}>
                  +{entry.currency} {entry.amount.toFixed(2)}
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
  txSub: { fontSize: 11, fontFamily: "Inter_400Regular", color: DARK.muted },
  txTime: { fontSize: 11, fontFamily: "Inter_400Regular", color: DARK.muted },
  txAmount: { fontSize: 14, fontFamily: "Inter_700Bold" },
  txMeta: { flexDirection: "row", alignItems: "center", gap: 6 },
  methodBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: DARK.bg,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  methodBadgeText: { fontSize: 10, fontFamily: "Inter_500Medium", color: DARK.muted },
});
