import React, { useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useBusiness } from "@/context/BusinessContext";
import { useTorchy } from "@/context/TorchyContext";
import { useI18n } from "@/context/I18nContext";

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

const URGENCY_COLORS: Record<string, string> = {
  emergency: "#EF4444",
  high: "#FFB020",
  medium: "#246BFD",
  low: "#22C55E",
};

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

export default function RequestsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { getMatchingRequests, business } = useBusiness();
  const { requests } = useTorchy();
  const { t, isRTL } = useI18n();

  const matching = useMemo(() => getMatchingRequests(requests), [requests, getMatchingRequests]);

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
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Feather name={isRTL ? "arrow-right" : "arrow-left"} size={20} color={DARK.text} />
        </Pressable>
        <View>
          <Text style={styles.headerTitle}>{t.business.requestsTitle}</Text>
          <Text style={styles.headerSub}>{t.business.matchingRequests(matching.length)}</Text>
        </View>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {matching.length === 0 ? (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Feather name="inbox" size={36} color={DARK.muted} />
            </View>
            <Text style={styles.emptyTitle}>{t.business.requestsEmpty}</Text>
            <Text style={styles.emptyBody}>{t.business.requestsEmptySub}</Text>
          </View>
        ) : (
          matching.map((req) => (
            <Pressable
              key={req.id}
              style={styles.reqCard}
              onPress={() => router.push({ pathname: "/business/request-detail", params: { id: req.id } })}
            >
              <View style={styles.reqTop}>
                <View style={[styles.reqIcon, { backgroundColor: URGENCY_COLORS[req.urgency] + "22" }]}>
                  <Feather name="inbox" size={18} color={URGENCY_COLORS[req.urgency]} />
                </View>
                <View style={styles.reqInfo}>
                  <Text style={styles.reqTitle} numberOfLines={2}>
                    {req.summary || req.userMessage}
                  </Text>
                  <View style={styles.reqMeta}>
                    <Text style={styles.reqType}>{req.serviceType}</Text>
                    <View style={styles.dot} />
                    <Text style={styles.reqTime}>{timeAgo(req.createdAt, t.notifications)}</Text>
                  </View>
                </View>
              </View>
              <View style={styles.reqBottom}>
                <View style={[styles.urgencyPill, { backgroundColor: URGENCY_COLORS[req.urgency] + "22" }]}>
                  <Text style={[styles.urgencyText, { color: URGENCY_COLORS[req.urgency] }]}>
                    {req.urgency.charAt(0).toUpperCase() + req.urgency.slice(1)}
                  </Text>
                </View>
                <View style={styles.offers}>
                  <Feather name="tag" size={12} color={DARK.muted} />
                  <Text style={styles.offersText}>{t.business.offersSent(req.offers.length)}</Text>
                </View>
                <View style={styles.sendBtn}>
                  <Text style={styles.sendBtnText}>{t.business.sendOffer}</Text>
                  <Feather name={isRTL ? "arrow-left" : "arrow-right"} size={12} color={DARK.primary} />
                </View>
              </View>
            </Pressable>
          ))
        )}
        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: DARK.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 14,
    paddingTop: 8,
    gap: 8,
  },
  backBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  headerTitle: { fontSize: 18, fontFamily: "Inter_700Bold", color: DARK.text },
  headerSub: { fontSize: 12, fontFamily: "Inter_400Regular", color: DARK.muted },
  scroll: { padding: 16, gap: 12 },
  empty: { alignItems: "center", paddingTop: 80, gap: 12, paddingHorizontal: 32 },
  emptyIcon: {
    width: 80,
    height: 80,
    borderRadius: 20,
    backgroundColor: DARK.card,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 18, fontFamily: "Inter_700Bold", color: DARK.muted },
  emptyBody: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: DARK.muted,
    textAlign: "center",
    lineHeight: 20,
  },
  reqCard: {
    backgroundColor: DARK.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: DARK.border,
    padding: 14,
    gap: 12,
  },
  reqTop: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  reqIcon: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  reqInfo: { flex: 1, gap: 4 },
  reqTitle: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: DARK.text, lineHeight: 20 },
  reqMeta: { flexDirection: "row", alignItems: "center", gap: 6 },
  reqType: { fontSize: 12, fontFamily: "Inter_400Regular", color: DARK.muted },
  dot: { width: 3, height: 3, borderRadius: 1.5, backgroundColor: DARK.muted },
  reqTime: { fontSize: 12, fontFamily: "Inter_400Regular", color: DARK.muted },
  reqBottom: { flexDirection: "row", alignItems: "center", gap: 10 },
  urgencyPill: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  urgencyText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  offers: { flex: 1, flexDirection: "row", alignItems: "center", gap: 4 },
  offersText: { fontSize: 12, fontFamily: "Inter_400Regular", color: DARK.muted },
  sendBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  sendBtnText: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: DARK.primary },
});
