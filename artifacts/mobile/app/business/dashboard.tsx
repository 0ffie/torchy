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

const SUMMARY_CARDS = [
  { label: "New Requests", value: "12", icon: "inbox", color: DARK.primary, bg: "#FF5A1F20" },
  { label: "Active Jobs", value: "4", icon: "briefcase", color: DARK.blue, bg: "#246BFD20" },
  { label: "Messages", value: "7", icon: "message-circle", color: DARK.amber, bg: "#FFB02020" },
  { label: "Earnings", value: "QAR 1,250", icon: "dollar-sign", color: DARK.success, bg: "#22C55E20" },
];

const RECENT_REQUESTS = [
  { id: "1", title: "Kitchen sink leaking", type: "Plumbing", time: "2 min ago", distance: "1.2 km" },
  { id: "2", title: "AC not cooling", type: "AC Repair", time: "5 min ago", distance: "2.4 km" },
  { id: "3", title: "Electrical issue", type: "Electrical", time: "10 min ago", distance: "3.1 km" },
];

const BUSINESS_TABS = [
  { icon: "grid", label: "Dashboard" },
  { icon: "inbox", label: "Requests" },
  { icon: "briefcase", label: "Jobs" },
  { icon: "dollar-sign", label: "Earnings" },
  { icon: "user", label: "Profile" },
];

export default function BusinessDashboard() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerLabel}>Business Dashboard</Text>
          <Text style={styles.headerSub}>Welcome back, FixIt Plumbing</Text>
        </View>
        <Pressable style={styles.bellBtn}>
          <Feather name="bell" size={20} color={DARK.text} />
          <View style={styles.bellBadge} />
        </Pressable>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {/* Earnings card */}
        <View style={styles.earningsCard}>
          <View style={styles.earningsHeader}>
            <View>
              <Text style={styles.earningsLabel}>Earnings this week</Text>
              <Text style={styles.earningsValue}>QAR 1,250</Text>
            </View>
            <View style={[styles.growthBadge, { backgroundColor: DARK.success + "22" }]}>
              <Feather name="trending-up" size={14} color={DARK.success} />
              <Text style={[styles.growthText, { color: DARK.success }]}>+18%</Text>
            </View>
          </View>
          {/* Mini bar chart */}
          <View style={styles.barChart}>
            {[40, 65, 45, 80, 60, 90, 75].map((h, i) => (
              <View key={i} style={[styles.bar, { height: h, backgroundColor: i === 5 ? DARK.primary : DARK.primary + "40" }]} />
            ))}
          </View>
          <View style={styles.barLabels}>
            {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
              <Text key={i} style={[styles.barLabel, { color: i === 5 ? DARK.primary : DARK.muted }]}>{d}</Text>
            ))}
          </View>
        </View>

        {/* Summary cards */}
        <View style={styles.summaryGrid}>
          {SUMMARY_CARDS.map((card) => (
            <View key={card.label} style={styles.summaryCard}>
              <View style={[styles.summaryIcon, { backgroundColor: card.bg }]}>
                <Feather name={card.icon as any} size={18} color={card.color} />
              </View>
              <Text style={styles.summaryValue}>{card.value}</Text>
              <Text style={styles.summaryLabel}>{card.label}</Text>
            </View>
          ))}
        </View>

        {/* Recent requests */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Recent Requests</Text>
          {RECENT_REQUESTS.map((req, i) => (
            <View key={req.id} style={[styles.requestCard, i < RECENT_REQUESTS.length - 1 && styles.requestBorder]}>
              <View style={styles.requestInfo}>
                <Text style={styles.requestTitle}>{req.title}</Text>
                <Text style={styles.requestMeta}>{req.type} · {req.time} · {req.distance}</Text>
              </View>
              <View style={styles.requestActions}>
                <Pressable style={[styles.actionBtn, { backgroundColor: DARK.primary }]}>
                  <Text style={styles.actionBtnText}>Send Offer</Text>
                </Pressable>
                <Pressable style={[styles.actionBtn, { backgroundColor: DARK.border }]}>
                  <Text style={[styles.actionBtnText, { color: DARK.muted }]}>Decline</Text>
                </Pressable>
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
            <Pressable key={tab.label} style={styles.navTab}>
              <Feather name={tab.icon as any} size={20} color={i === 0 ? DARK.primary : DARK.muted} />
              <Text style={[styles.navLabel, { color: i === 0 ? DARK.primary : DARK.muted }]}>{tab.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* Exit button */}
      <Pressable
        onPress={() => router.back()}
        style={[styles.exitBtn, { top: insets.top + 12 }]}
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
    paddingTop: 12,
    borderBottomWidth: 1,
    borderBottomColor: DARK.border,
  },
  headerLabel: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    color: DARK.text,
  },
  headerSub: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: DARK.muted,
    marginTop: 2,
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
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: DARK.primary,
  },
  scroll: {
    padding: 16,
    gap: 16,
  },
  earningsCard: {
    backgroundColor: DARK.card,
    borderRadius: 18,
    padding: 20,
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
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: DARK.muted,
    marginBottom: 4,
  },
  earningsValue: {
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    color: DARK.text,
  },
  growthBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 100,
  },
  growthText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  barChart: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 6,
    height: 80,
  },
  bar: {
    flex: 1,
    borderRadius: 4,
  },
  barLabels: {
    flexDirection: "row",
    gap: 6,
  },
  barLabel: {
    flex: 1,
    textAlign: "center",
    fontSize: 11,
    fontFamily: "Inter_500Medium",
  },
  summaryGrid: {
    flexDirection: "row",
    gap: 10,
    flexWrap: "wrap",
  },
  summaryCard: {
    flex: 1,
    minWidth: "44%",
    backgroundColor: DARK.card,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: DARK.border,
    gap: 6,
  },
  summaryIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryValue: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: DARK.text,
  },
  summaryLabel: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: DARK.muted,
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
    paddingBottom: 8,
  },
  requestCard: {
    padding: 16,
    gap: 10,
  },
  requestBorder: {
    borderBottomWidth: 1,
    borderBottomColor: DARK.border,
  },
  requestInfo: {
    gap: 3,
  },
  requestTitle: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: DARK.text,
  },
  requestMeta: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: DARK.muted,
  },
  requestActions: {
    flexDirection: "row",
    gap: 8,
  },
  actionBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
  },
  actionBtnText: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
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
  exitBtn: {
    position: "absolute",
    right: 20,
    width: 40,
    height: 40,
  },
});
