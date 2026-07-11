import React, { useMemo } from "react";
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
import { useRouter } from "expo-router";
import Svg, { Path, Line } from "react-native-svg";
import { useBusiness } from "@/context/BusinessContext";
import { useNotifications } from "@/context/NotificationContext";
import { useAccountMode } from "@/context/AccountModeContext";
import BusinessBottomNav from "@/components/business/BusinessBottomNav";
import { useI18n } from "@/context/I18nContext";
import { LOCALE_CODES } from "@/i18n";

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

function EarningsChart({ data, currency, days }: { data: number[]; currency: string; days: string[] }) {
  const W = 280;
  const H = 70;
  const pad = 6;
  const hasData = data.some((v) => v > 0);

  if (!hasData) {
    return null;
  }

  const max = Math.max(...data);
  const min = 0;
  const range = max - min || 1;
  const today = (new Date().getDay() + 6) % 7; // 0=Mon

  const pts: [number, number][] = data.map((v, i) => [
    pad + (i / (data.length - 1)) * (W - pad * 2),
    pad + (1 - (v - min) / range) * (H - pad * 2),
  ]);

  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const cpX = (x0 + x1) / 2;
    d += ` C ${cpX} ${y0} ${cpX} ${y1} ${x1} ${y1}`;
  }

  return (
    <View style={chartStyles.container}>
      <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`}>
        <Path
          d={d}
          stroke={DARK.primary}
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
      <View style={chartStyles.labels}>
        {days.map((label, i) => (
          <Text
            key={i}
            style={[chartStyles.label, { color: i === today ? DARK.primary : DARK.muted }]}
          >
            {label}
          </Text>
        ))}
      </View>
    </View>
  );
}

const chartStyles = StyleSheet.create({
  container: { gap: 6 },
  labels: { flexDirection: "row", justifyContent: "space-between" },
  label: { fontSize: 11, fontFamily: "Inter_500Medium" },
  empty: { height: 70, alignItems: "center", justifyContent: "center" },
  emptyText: { fontSize: 13, fontFamily: "Inter_400Regular", color: DARK.muted },
});

function NoBusiness({ router }: { router: ReturnType<typeof useRouter> }) {
  const { setAccountMode } = useAccountMode();
  const { t } = useI18n();

  const handleSwitchToCustomer = async () => {
    await setAccountMode("customer");
    router.replace("/" as any);
  };

  return (
    <View style={noStyles.container}>
      <View style={noStyles.iconWrap}>
        <Feather name="briefcase" size={48} color={DARK.primary} />
      </View>
      <Text style={noStyles.title}>{t.business.noBusinessTitle}</Text>
      <Text style={noStyles.body}>{t.business.createProfileBody}</Text>
      <Pressable
        style={noStyles.primaryBtn}
        onPress={() => router.push("/business/create-business")}
      >
        <Feather name="plus-circle" size={18} color="#fff" />
        <Text style={noStyles.primaryBtnText}>{t.business.createBusinessBtn}</Text>
      </Pressable>
      <Pressable style={noStyles.secondaryBtn} onPress={handleSwitchToCustomer}>
        <Text style={noStyles.secondaryBtnText}>{t.business.returnToCustomer}</Text>
      </Pressable>
    </View>
  );
}

const noStyles = StyleSheet.create({
  container: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32, gap: 16 },
  iconWrap: {
    width: 96,
    height: 96,
    borderRadius: 24,
    backgroundColor: DARK.primary + "22",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  title: { fontSize: 22, fontFamily: "Inter_700Bold", color: DARK.text, textAlign: "center" },
  body: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: DARK.muted,
    textAlign: "center",
    lineHeight: 22,
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: DARK.primary,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 28,
    marginTop: 8,
    width: "100%",
    justifyContent: "center",
  },
  primaryBtnText: { fontSize: 16, fontFamily: "Inter_700Bold", color: "#fff" },
  secondaryBtn: { padding: 8 },
  secondaryBtnText: { fontSize: 14, fontFamily: "Inter_500Medium", color: DARK.muted },
});

export default function BusinessDashboard() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t, language } = useI18n();
  const {
    business,
    isLoading,
    jobs,
    getWeeklyEarnings,
    getWeeklyChange,
    getMatchingRequests,
    dashboardStats,
  } = useBusiness();
  const { unreadCount: unreadNotificationCount } = useNotifications();
  const { setAccountMode } = useAccountMode();
  const weeklyData = useMemo(() => getWeeklyEarnings(), [jobs]);
  const weeklyChange = useMemo(() => getWeeklyChange(), [jobs]);
  const matchingRequests = useMemo(() => getMatchingRequests([]), [getMatchingRequests]);

  const days = useMemo(() => {
    const monday = new Date(2024, 0, 1);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(d.getDate() + i);
      return d.toLocaleDateString(LOCALE_CODES[language], { weekday: "short" });
    });
  }, [language]);

  const pendingJobs = jobs.filter((j) => !["completed", "cancelled"].includes(j.status));

  const activeJobCount = dashboardStats?.activeJobs ?? pendingJobs.length;
  const pendingRequestCount = dashboardStats?.pendingRequests ?? matchingRequests.length;
  const totalEarnings = dashboardStats?.totalEarnings ?? 0;
  const earningsCurrency = dashboardStats?.currency ?? business?.currency ?? "USD";

  const changeIsPositive =
    weeklyChange !== t.business.noPreviousData &&
    weeklyChange !== "0%" &&
    weeklyChange.startsWith("+");
  const changeIsZero = weeklyChange === "0%";
  const changeColor = changeIsPositive ? DARK.success : changeIsZero ? DARK.muted : DARK.danger;
  const changeIcon = changeIsPositive ? "trending-up" : changeIsZero ? "minus" : "trending-down";

  if (isLoading) {
    return (
      <View style={[styles.container, { alignItems: "center", justifyContent: "center" }]}>
        <ActivityIndicator color={DARK.primary} size="large" />
      </View>
    );
  }

  if (!business) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>{t.business.title}</Text>
          <Pressable style={styles.bellBtn} onPress={() => router.back()}>
            <Feather name="x" size={18} color={DARK.text} />
          </Pressable>
        </View>
        <NoBusiness router={router} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>{t.business.dashboard}</Text>
          <Text style={styles.headerSub}>{business.name}</Text>
        </View>
        <View style={styles.headerRight}>
          <Pressable
            style={styles.bellBtn}
            onPress={async () => {
              await setAccountMode("customer");
              router.replace("/" as any);
            }}
          >
            <Feather name="user" size={18} color={DARK.muted} />
          </Pressable>
          <Pressable
            style={styles.bellBtn}
            onPress={() => router.push("/business/notifications")}
          >
            <Feather name="bell" size={20} color={DARK.text} />
            {unreadNotificationCount > 0 && <View style={styles.bellBadge} />}
          </Pressable>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {/* Earnings card */}
        <View style={styles.earningsCard}>
          <View style={styles.earningsHeader}>
            <View>
              <Text style={styles.earningsLabel}>{t.business.earningsThisWeek}</Text>
              <View style={styles.earningsValueRow}>
                <Text style={styles.earningsValue}>
                  {weeklyData.currency} {weeklyData.total.toFixed(2)}
                </Text>
                {changeIsPositive || changeIsZero ? (
                  <View style={[styles.growthBadge, { backgroundColor: changeColor + "22" }]}>
                    <Feather name={changeIcon as any} size={12} color={changeColor} />
                    <Text style={[styles.growthText, { color: changeColor }]}>{weeklyChange}</Text>
                  </View>
                ) : (
                  <Text style={styles.noPrevText}>{t.business.noPreviousData}</Text>
                )}
              </View>
            </View>
            <Pressable onPress={() => router.push("/business/earnings")}>
              <Feather name="bar-chart-2" size={18} color={DARK.muted} />
            </Pressable>
          </View>
          {!weeklyData.byDay.some((v) => v > 0) && (
            <Text style={{ color: DARK.muted, fontSize: 13, fontFamily: "Inter_400Regular" }}>
              {t.business.noEarningsThisWeek}
            </Text>
          )}
          <EarningsChart data={weeklyData.byDay} currency={weeklyData.currency} days={days} />
        </View>

        {/* Stat tabs */}
        <View style={styles.statsRow}>
          <StatTab
            icon="inbox"
            label={t.business.newRequests}
            badge={pendingRequestCount}
            color={DARK.primary}
            onPress={() => router.push("/business/requests")}
          />
          <StatTab
            icon="briefcase"
            label={t.business.jobs}
            badge={activeJobCount}
            color={DARK.blue}
            onPress={() => router.push("/business/jobs")}
          />
          <StatTab
            icon="dollar-sign"
            label={t.business.earnings}
            badge={0}
            color={DARK.success}
            onPress={() => router.push("/business/earnings")}
          />
          <StatTab
            icon="user"
            label={t.business.profile}
            badge={0}
            color={DARK.muted}
            onPress={() => router.push("/business/business-profile")}
          />
        </View>

        {/* Recent Requests */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{t.business.newRequests}</Text>
            {matchingRequests.length > 0 && (
              <Pressable onPress={() => router.push("/business/requests")}>
                <Text style={styles.seeAll}>{t.business.seeAll}</Text>
              </Pressable>
            )}
          </View>

          {matchingRequests.length === 0 ? (
            <View style={styles.emptySection}>
              <Feather name="inbox" size={28} color={DARK.muted} />
              <Text style={styles.emptyTitle}>{t.business.noMatchingRequests}</Text>
              <Text style={styles.emptyBody}>{t.business.noMatchingRequestsSub}</Text>
            </View>
          ) : (
            matchingRequests.slice(0, 3).map((req, i) => (
              <Pressable
                key={req.id}
                style={[styles.requestCard, i > 0 && styles.requestBorder]}
                onPress={() =>
                  router.push({ pathname: "/business/request-detail", params: { id: req.id } })
                }
              >
                <View style={[styles.reqIcon, { backgroundColor: DARK.primary + "22" }]}>
                  <Feather name="inbox" size={16} color={DARK.primary} />
                </View>
                <View style={styles.reqInfo}>
                  <Text style={styles.reqTitle} numberOfLines={1}>
                    {req.summary || req.userMessage}
                  </Text>
                  <Text style={styles.reqMeta}>{req.serviceType}</Text>
                </View>
                <View style={styles.reqRight}>
                  <UrgencyBadge urgency={req.urgency} />
                  <Text style={styles.reqTime}>{timeAgo(req.createdAt, t.notifications)}</Text>
                </View>
              </Pressable>
            ))
          )}
        </View>

        {/* Active Jobs */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{t.business.activeJobs}</Text>
            {pendingJobs.length > 0 && (
              <Pressable onPress={() => router.push("/business/jobs")}>
                <Text style={styles.seeAll}>{t.business.seeAll}</Text>
              </Pressable>
            )}
          </View>

          {pendingJobs.length === 0 ? (
            <View style={styles.emptySection}>
              <Feather name="briefcase" size={28} color={DARK.muted} />
              <Text style={styles.emptyTitle}>{t.business.noJobs}</Text>
              <Text style={styles.emptyBody}>{t.business.noJobsSub}</Text>
            </View>
          ) : (
            pendingJobs.slice(0, 3).map((job, i) => (
              <Pressable
                key={job.id}
                style={[styles.requestCard, i > 0 && styles.requestBorder]}
                onPress={() => router.push("/business/jobs")}
              >
                <View style={[styles.reqIcon, { backgroundColor: DARK.blue + "22" }]}>
                  <Feather name="briefcase" size={16} color={DARK.blue} />
                </View>
                <View style={styles.reqInfo}>
                  <Text style={styles.reqTitle} numberOfLines={1}>{job.title}</Text>
                  <Text style={styles.reqMeta}>{job.category}</Text>
                </View>
                <View style={styles.reqRight}>
                  <Text style={[styles.statusBadge, { color: DARK.amber }]}>
                    {job.status.replace("_", " ")}
                  </Text>
                  <Text style={styles.reqTime}>
                    {job.currency} {job.price.toFixed(0)}
                  </Text>
                </View>
              </Pressable>
            ))
          )}
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      <BusinessBottomNav />
    </View>
  );
}

function StatTab({
  icon,
  label,
  badge,
  color,
  onPress,
}: {
  icon: any;
  label: string;
  badge: number;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable style={styles.statTab} onPress={onPress}>
      <View style={styles.statIconWrap}>
        <View style={[styles.statIcon, { backgroundColor: color + "22" }]}>
          <Feather name={icon} size={20} color={color} />
        </View>
        {badge > 0 && (
          <View style={[styles.badge, { backgroundColor: DARK.primary }]}>
            <Text style={styles.badgeText}>{badge > 99 ? "99+" : badge}</Text>
          </View>
        )}
      </View>
      <Text style={styles.statLabel}>{label}</Text>
    </Pressable>
  );
}

function UrgencyBadge({ urgency }: { urgency: string }) {
  const colors: Record<string, string> = {
    emergency: "#EF4444",
    high: "#FFB020",
    medium: "#246BFD",
    low: "#22C55E",
  };
  return (
    <Text style={[styles.urgencyText, { color: colors[urgency] ?? DARK.muted }]}>
      {urgency.charAt(0).toUpperCase() + urgency.slice(1)}
    </Text>
  );
}

import type { Translations } from "@/i18n/en";

function timeAgo(iso: string, nt: Translations["notifications"]): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return nt.timeJustNow;
  if (m < 60) return nt.timeAgoMin(m);
  const h = Math.floor(m / 60);
  if (h < 24) return nt.timeAgoHour(h);
  return nt.timeAgoDay(Math.floor(h / 24));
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
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerTitle: { fontSize: 22, fontFamily: "Inter_700Bold", color: DARK.text },
  headerSub: { fontSize: 12, fontFamily: "Inter_400Regular", color: DARK.muted, marginTop: 2 },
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
  bellBadge: {
    position: "absolute",
    top: 9,
    right: 9,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: DARK.primary,
  },
  scroll: { padding: 16, gap: 14 },
  earningsCard: {
    backgroundColor: DARK.card,
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: DARK.border,
    gap: 16,
  },
  earningsHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  earningsLabel: { fontSize: 12, fontFamily: "Inter_400Regular", color: DARK.muted, marginBottom: 6 },
  earningsValueRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  earningsValue: { fontSize: 28, fontFamily: "Inter_700Bold", color: DARK.text },
  growthBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 100,
  },
  growthText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  noPrevText: { fontSize: 11, fontFamily: "Inter_400Regular", color: DARK.muted },
  statsRow: {
    flexDirection: "row",
    backgroundColor: DARK.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: DARK.border,
    paddingVertical: 16,
  },
  statTab: { flex: 1, alignItems: "center", gap: 6 },
  statIconWrap: { position: "relative" },
  statIcon: { width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  badge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  badgeText: { fontSize: 10, fontFamily: "Inter_700Bold", color: "#fff" },
  statLabel: { fontSize: 10, fontFamily: "Inter_500Medium", color: DARK.muted, textAlign: "center" },
  section: {
    backgroundColor: DARK.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: DARK.border,
    overflow: "hidden",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    paddingBottom: 10,
  },
  sectionTitle: { fontSize: 16, fontFamily: "Inter_700Bold", color: DARK.text },
  seeAll: { fontSize: 13, fontFamily: "Inter_500Medium", color: DARK.primary },
  emptySection: { alignItems: "center", padding: 24, gap: 8 },
  emptyTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: DARK.muted },
  emptyBody: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: DARK.muted,
    textAlign: "center",
    lineHeight: 18,
  },
  requestCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  requestBorder: { borderTopWidth: 1, borderTopColor: DARK.border },
  reqIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  reqInfo: { flex: 1, gap: 3 },
  reqTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: DARK.text },
  reqMeta: { fontSize: 12, fontFamily: "Inter_400Regular", color: DARK.muted },
  reqRight: { alignItems: "flex-end", gap: 3 },
  reqTime: { fontSize: 11, fontFamily: "Inter_400Regular", color: DARK.muted },
  urgencyText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  statusBadge: { fontSize: 11, fontFamily: "Inter_600SemiBold", textTransform: "capitalize" },
});
