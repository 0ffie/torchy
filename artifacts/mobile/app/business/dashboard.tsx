import React from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import Svg, { Path } from "react-native-svg";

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
};

const CHART_DATA = [40, 65, 45, 80, 60, 90, 75];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const ACTIVE_DAY = 5; // Saturday

const STAT_TABS = [
  { icon: "inbox", label: "New Requests", badge: 8, color: DARK.primary },
  { icon: "briefcase", label: "Jobs", badge: 0, color: DARK.blue },
  { icon: "message-circle", label: "Messages", badge: 2, color: DARK.amber },
  { icon: "more-horizontal", label: "More", badge: 0, color: DARK.muted },
];

const RECENT_REQUESTS = [
  { id: "1", title: "Kitchen sink leaking", type: "Plumbing", time: "2 min ago", distance: "1.2 km", icon: "droplet", color: DARK.blue },
  { id: "2", title: "AC not cooling", type: "AC Repair", time: "5 min ago", distance: "2.4 km", icon: "wind", color: DARK.primary },
  { id: "3", title: "Electrical issue", type: "Electrical", time: "10 min ago", distance: "3.1 km", icon: "zap", color: DARK.amber },
];

const BUSINESS_TABS = [
  { icon: "grid", label: "Dashboard" },
  { icon: "briefcase", label: "Jobs" },
  { icon: "dollar-sign", label: "Earnings" },
  { icon: "user", label: "Profile" },
];

function LineChart() {
  const W = 280;
  const H = 70;
  const pad = 6;
  const max = Math.max(...CHART_DATA);
  const min = Math.min(...CHART_DATA);
  const range = max - min || 1;

  const pts: [number, number][] = CHART_DATA.map((v, i) => [
    pad + (i / (CHART_DATA.length - 1)) * (W - pad * 2),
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
        {DAYS.map((d, i) => (
          <Text
            key={i}
            style={[
              chartStyles.label,
              { color: i === ACTIVE_DAY ? DARK.primary : DARK.muted },
            ]}
          >
            {d}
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
});

export default function BusinessDashboard() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Dashboard</Text>
        <Pressable style={styles.bellBtn}>
          <Feather name="bell" size={20} color={DARK.text} />
          <View style={styles.bellBadge} />
        </Pressable>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {/* Earnings card with line chart */}
        <View style={styles.earningsCard}>
          <View style={styles.earningsHeader}>
            <View>
              <Text style={styles.earningsLabel}>Earnings (This Week)</Text>
              <View style={styles.earningsValueRow}>
                <Text style={styles.earningsValue}>$1,250</Text>
                <View style={[styles.growthBadge, { backgroundColor: DARK.success + "22" }]}>
                  <Feather name="trending-up" size={12} color={DARK.success} />
                  <Text style={[styles.growthText, { color: DARK.success }]}>+18%</Text>
                </View>
              </View>
            </View>
            <Pressable>
              <Feather name="more-horizontal" size={18} color={DARK.muted} />
            </Pressable>
          </View>
          <LineChart />
        </View>

        {/* Stat tabs */}
        <View style={styles.statsRow}>
          {STAT_TABS.map((tab) => (
            <Pressable key={tab.label} style={styles.statTab}>
              <View style={styles.statIconWrap}>
                <View style={[styles.statIcon, { backgroundColor: tab.color + "22" }]}>
                  <Feather name={tab.icon as any} size={20} color={tab.color} />
                </View>
                {tab.badge > 0 && (
                  <View style={[styles.badge, { backgroundColor: DARK.primary }]}>
                    <Text style={styles.badgeText}>{tab.badge}</Text>
                  </View>
                )}
              </View>
              <Text style={styles.statLabel}>{tab.label}</Text>
            </Pressable>
          ))}
        </View>

        {/* Recent requests */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Recent Requests</Text>
          {RECENT_REQUESTS.map((req, i) => (
            <View
              key={req.id}
              style={[styles.requestCard, i < RECENT_REQUESTS.length - 1 && styles.requestBorder]}
            >
              <View style={[styles.reqIcon, { backgroundColor: req.color + "22" }]}>
                <Feather name={req.icon as any} size={16} color={req.color} />
              </View>
              <View style={styles.reqInfo}>
                <Text style={styles.reqTitle}>{req.title}</Text>
                <Text style={styles.reqMeta}>{req.type}</Text>
              </View>
              <View style={styles.reqRight}>
                <Text style={styles.reqTime}>{req.time}</Text>
                <View style={styles.reqDistRow}>
                  <Feather name="map-pin" size={10} color={DARK.muted} />
                  <Text style={styles.reqDist}>{req.distance}</Text>
                </View>
              </View>
            </View>
          ))}
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Bottom nav */}
      <View style={[styles.bottomNav, { paddingBottom: insets.bottom > 0 ? insets.bottom : 12 }]}>
        <View style={styles.topLine} />
        <View style={styles.navRow}>
          {BUSINESS_TABS.map((tab, i) => (
            <Pressable
              key={tab.label}
              style={styles.navTab}
              onPress={i === 0 ? undefined : undefined}
            >
              <Feather name={tab.icon as any} size={22} color={i === 0 ? DARK.primary : DARK.muted} />
              <Text style={[styles.navLabel, { color: i === 0 ? DARK.primary : DARK.muted }]}>
                {tab.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* Tap anywhere outside to go back — invisible back button */}
      <Pressable
        onPress={() => router.back()}
        style={[styles.exitHitbox, { top: insets.top + 8 }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: DARK.bg,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 14,
    paddingTop: 10,
  },
  headerTitle: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
    color: DARK.text,
  },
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
  scroll: {
    padding: 16,
    gap: 14,
  },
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
  earningsLabel: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: DARK.muted,
    marginBottom: 6,
  },
  earningsValueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  earningsValue: {
    fontSize: 30,
    fontFamily: "Inter_700Bold",
    color: DARK.text,
  },
  growthBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 100,
  },
  growthText: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  statsRow: {
    flexDirection: "row",
    backgroundColor: DARK.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: DARK.border,
    paddingVertical: 16,
  },
  statTab: {
    flex: 1,
    alignItems: "center",
    gap: 6,
  },
  statIconWrap: {
    position: "relative",
  },
  statIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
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
  badgeText: {
    fontSize: 10,
    fontFamily: "Inter_700Bold",
    color: "#fff",
  },
  statLabel: {
    fontSize: 10,
    fontFamily: "Inter_500Medium",
    color: DARK.muted,
    textAlign: "center",
  },
  section: {
    backgroundColor: DARK.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: DARK.border,
    overflow: "hidden",
  },
  sectionTitle: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
    color: DARK.text,
    padding: 16,
    paddingBottom: 10,
  },
  requestCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  requestBorder: {
    borderTopWidth: 1,
    borderTopColor: DARK.border,
  },
  reqIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  reqInfo: {
    flex: 1,
    gap: 3,
  },
  reqTitle: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: DARK.text,
  },
  reqMeta: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: DARK.muted,
  },
  reqRight: {
    alignItems: "flex-end",
    gap: 3,
  },
  reqTime: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: DARK.muted,
  },
  reqDistRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  reqDist: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: DARK.muted,
  },
  bottomNav: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: DARK.card,
  },
  topLine: {
    height: 1,
    backgroundColor: DARK.border,
  },
  navRow: {
    flexDirection: "row",
    paddingTop: 10,
  },
  navTab: {
    flex: 1,
    alignItems: "center",
    gap: 3,
    paddingVertical: 4,
  },
  navLabel: {
    fontSize: 10,
    fontFamily: "Inter_500Medium",
  },
  exitHitbox: {
    position: "absolute",
    left: 0,
    width: 40,
    height: 40,
  },
});
