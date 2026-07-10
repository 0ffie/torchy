import React, { useState } from "react";
import {
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useTorchy } from "@/context/TorchyContext";
import { JobCard } from "@/components/cards/JobCard";
import { MOCK_JOBS } from "@/data/jobs";
import Colors from "@/constants/colors";
import type { MockJob, JobStatus } from "@/types";

type Tab = "Active" | "Scheduled" | "Completed" | "Cancelled";
const TABS: Tab[] = ["Active", "Scheduled", "Completed", "Cancelled"];

const STATUS_MAP: Record<Tab, JobStatus[]> = {
  Active: ["in_progress", "accepted", "receiving_offers", "broadcasting", "analyzing"],
  Scheduled: ["scheduled"],
  Completed: ["completed"],
  Cancelled: ["cancelled"],
};

export default function JobsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { requests } = useTorchy();
  const [activeTab, setActiveTab] = useState<Tab>("Active");

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const realJobs: MockJob[] = requests.map((r) => ({
    id: r.id,
    serviceType: r.serviceType as any,
    provider: {
      id: r.acceptedOfferId ?? "unknown",
      name: r.offers.find((o) => o.id === r.acceptedOfferId)?.businessName ?? "Searching…",
      initials: "T",
      rating: r.offers.find((o) => o.id === r.acceptedOfferId)?.rating ?? 0,
      reviewCount: r.offers.find((o) => o.id === r.acceptedOfferId)?.reviewCount ?? 0,
      isVerified: true,
      distance: "—",
      category: r.serviceType as any,
    },
    status: r.status as any,
    price: r.offers.find((o) => o.id === r.acceptedOfferId)?.price ?? 0,
    currency: "QAR",
    date: new Date(r.createdAt).toLocaleDateString(),
    time: new Date(r.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    summary: r.summary || r.userMessage,
  }));

  const allJobs = [...realJobs, ...MOCK_JOBS];
  const statuses = STATUS_MAP[activeTab];
  const filtered = allJobs.filter((j) => statuses.includes(j.status));

  const handleJobPress = (job: MockJob) => {
    if (job.status === "in_progress" || job.status === "accepted") {
      router.push({ pathname: "/tracking", params: { requestId: job.id, offerId: job.offerId ?? "" } });
    }
  };

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>My Jobs</Text>
        <Text style={styles.subtitle}>{allJobs.length} total</Text>
      </View>

      {/* Tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsScroll} contentContainerStyle={styles.tabs}>
        {TABS.map((tab) => {
          const count = allJobs.filter((j) => STATUS_MAP[tab].includes(j.status)).length;
          const isActive = tab === activeTab;
          return (
            <Pressable
              key={tab}
              onPress={() => setActiveTab(tab)}
              style={[styles.tabBtn, isActive && { borderBottomColor: Colors.light.primary, borderBottomWidth: 2 }]}
            >
              <Text style={[styles.tabLabel, { color: isActive ? Colors.light.primary : Colors.light.mutedForeground }]}>
                {tab}
              </Text>
              {count > 0 && (
                <View style={[styles.tabBadge, { backgroundColor: isActive ? Colors.light.primary : Colors.light.border }]}>
                  <Text style={[styles.tabBadgeText, { color: isActive ? "#fff" : Colors.light.mutedForeground }]}>
                    {count}
                  </Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </ScrollView>

      {/* List */}
      {filtered.length === 0 ? (
        <View style={styles.empty}>
          <View style={[styles.emptyIcon, { backgroundColor: Colors.light.input }]}>
            <Feather name="briefcase" size={28} color={Colors.light.mutedForeground} />
          </View>
          <Text style={styles.emptyTitle}>No {activeTab.toLowerCase()} jobs</Text>
          <Text style={styles.emptyText}>
            {activeTab === "Active" ? "Submit a request to get started" : `Your ${activeTab.toLowerCase()} jobs will appear here`}
          </Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <JobCard job={item} onPress={() => handleJobPress(item)} />}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 100 }]}
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    paddingTop: 16,
    gap: 2,
  },
  title: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  subtitle: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  tabsScroll: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
    maxHeight: 48,
  },
  tabs: {
    paddingHorizontal: 16,
    gap: 4,
  },
  tabBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  tabLabel: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  tabBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 100,
  },
  tabBadgeText: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
  },
  list: {
    padding: 16,
  },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 40,
  },
  emptyIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: 17,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.navy,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    textAlign: "center",
    lineHeight: 22,
  },
});
