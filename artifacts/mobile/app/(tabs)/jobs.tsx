import React, { useState, useEffect, useCallback } from "react";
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
import { useAuth } from "@/context/AuthContext";
import { buildApiClient } from "@/lib/api";
import Colors from "@/constants/colors";
import type { MockJob, JobStatus } from "@/types";

type Tab = "Active" | "Scheduled" | "Completed" | "Cancelled";
const TABS: Tab[] = ["Active", "Scheduled", "Completed", "Cancelled"];

const API_TO_MOCK_STATUS: Record<string, JobStatus> = {
  pending: "accepted",
  waiting: "accepted",
  on_the_way: "in_progress",
  arrived: "in_progress",
  in_progress: "in_progress",
  completed: "completed",
  cancelled: "cancelled",
};

const STATUS_MAP: Record<Tab, JobStatus[]> = {
  Active: ["accepted", "in_progress"],
  Scheduled: ["scheduled"],
  Completed: ["completed"],
  Cancelled: ["cancelled"],
};

const EMPTY_TAB_MESSAGES: Record<Tab, string> = {
  Active: "No active jobs",
  Scheduled: "No scheduled jobs",
  Completed: "No completed jobs yet",
  Cancelled: "No cancelled jobs",
};

const EMPTY_TAB_SUB: Record<Tab, string> = {
  Active: "Accepted offers will appear here once a provider is on the way.",
  Scheduled: "Jobs booked for a future time will appear here.",
  Completed: "Jobs you have finished will show up here.",
  Cancelled: "Any cancelled bookings will appear here.",
};

interface ApiJob {
  id: string;
  requestId: string;
  offerId: string;
  businessId: string;
  customerId: string;
  businessName: string;
  customerName: string;
  title: string;
  category: string;
  price: number;
  currency: string;
  status: string;
  isPaid: boolean;
  createdAt: string;
  updatedAt: string;
}

export default function JobsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { accessToken } = useAuth();
  const [activeTab, setActiveTab] = useState<Tab>("Active");
  const [apiJobs, setApiJobs] = useState<ApiJob[]>([]);

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const fetchJobs = useCallback(async () => {
    if (!accessToken) return;
    const api = buildApiClient(accessToken);
    try {
      const data = await api.get<ApiJob[]>("/jobs");
      setApiJobs(data);
    } catch (_) {}
  }, [accessToken]);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  const bookedJobs: MockJob[] = apiJobs.map((job) => {
    const createdDate = new Date(job.createdAt);
    const mockStatus = API_TO_MOCK_STATUS[job.status] ?? "accepted";
    return {
      id: job.id,
      serviceType: job.category as any,
      provider: {
        id: job.businessId,
        name: job.businessName,
        initials: (job.businessName || "B")[0].toUpperCase(),
        rating: 0,
        reviewCount: 0,
        isVerified: false,
        distance: "—",
        category: job.category as any,
      },
      status: mockStatus,
      price: job.price,
      currency: job.currency,
      date: createdDate.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
      }),
      time: createdDate.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
      summary: job.title,
      requestId: job.requestId,
      offerId: job.offerId,
      jobId: job.id,
    };
  });

  const statuses = STATUS_MAP[activeTab];
  const filtered = bookedJobs.filter((j) => statuses.includes(j.status));

  const handleJobPress = (job: MockJob) => {
    if (job.status === "in_progress" || job.status === "accepted") {
      router.push({
        pathname: "/tracking",
        params: {
          requestId: job.requestId ?? job.id,
          offerId: job.offerId ?? "",
          jobId: (job as any).jobId ?? job.id,
        },
      });
    }
  };

  if (bookedJobs.length === 0) {
    return (
      <View style={[styles.container, { paddingTop: topPad }]}>
        <View style={styles.header}>
          <Text style={styles.title}>My Jobs</Text>
          <Text style={styles.subtitle}>0 total</Text>
        </View>
        <View style={styles.globalEmpty}>
          <View style={styles.globalEmptyIcon}>
            <Feather name="briefcase" size={32} color={Colors.light.primary} />
          </View>
          <Text style={styles.globalEmptyTitle}>No jobs yet</Text>
          <Text style={styles.globalEmptyText}>
            Once you accept an offer, your booked services will appear here.
          </Text>
          <Pressable
            onPress={() => router.push("/" as any)}
            style={({ pressed }) => [styles.createBtn, { opacity: pressed ? 0.85 : 1 }]}
          >
            <Feather name="plus" size={16} color="#fff" />
            <Text style={styles.createBtnText}>Create a Request</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      <View style={styles.header}>
        <Text style={styles.title}>My Jobs</Text>
        <Text style={styles.subtitle}>{bookedJobs.length} total</Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabsScroll}
        contentContainerStyle={styles.tabs}
      >
        {TABS.map((tab) => {
          const count = bookedJobs.filter((j) =>
            STATUS_MAP[tab].includes(j.status)
          ).length;
          const isActive = tab === activeTab;
          return (
            <Pressable
              key={tab}
              onPress={() => setActiveTab(tab)}
              style={[
                styles.tabBtn,
                isActive && {
                  borderBottomColor: Colors.light.primary,
                  borderBottomWidth: 2,
                },
              ]}
            >
              <Text
                style={[
                  styles.tabLabel,
                  {
                    color: isActive
                      ? Colors.light.primary
                      : Colors.light.mutedForeground,
                  },
                ]}
              >
                {tab}
              </Text>
              {count > 0 && (
                <View
                  style={[
                    styles.tabBadge,
                    {
                      backgroundColor: isActive
                        ? Colors.light.primary
                        : Colors.light.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.tabBadgeText,
                      {
                        color: isActive ? "#fff" : Colors.light.mutedForeground,
                      },
                    ]}
                  >
                    {count}
                  </Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </ScrollView>

      {filtered.length === 0 ? (
        <View style={styles.empty}>
          <View style={[styles.emptyIcon, { backgroundColor: Colors.light.input }]}>
            <Feather name="briefcase" size={26} color={Colors.light.mutedForeground} />
          </View>
          <Text style={styles.emptyTitle}>{EMPTY_TAB_MESSAGES[activeTab]}</Text>
          <Text style={styles.emptyText}>{EMPTY_TAB_SUB[activeTab]}</Text>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <JobCard job={item} onPress={() => handleJobPress(item)} />
          )}
          contentContainerStyle={[
            styles.list,
            { paddingBottom: insets.bottom + 100 },
          ]}
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
}

function JobCard({ job, onPress }: { job: MockJob; onPress: () => void }) {
  const STATUS_LABELS: Record<JobStatus, string> = {
    analyzing: "Analyzing",
    broadcasting: "Broadcasting",
    receiving_offers: "Offers In",
    accepted: "Accepted",
    in_progress: "In Progress",
    completed: "Completed",
    cancelled: "Cancelled",
    scheduled: "Scheduled",
  };

  const STATUS_COLORS: Record<JobStatus, { color: string; bg: string }> = {
    analyzing: { color: "#8A94A6", bg: "#F0F2F5" },
    broadcasting: { color: "#246BFD", bg: "#EEF4FF" },
    receiving_offers: { color: "#FFB020", bg: "#FFF8EC" },
    accepted: { color: "#FF5A1F", bg: "#FFF0EB" },
    in_progress: { color: "#246BFD", bg: "#EEF4FF" },
    completed: { color: "#22C55E", bg: "#F0FDF4" },
    cancelled: { color: "#EF4444", bg: "#FEF2F2" },
    scheduled: { color: "#8B5CF6", bg: "#F5F3FF" },
  };

  const statusConfig = STATUS_COLORS[job.status] ?? STATUS_COLORS.completed;
  const statusLabel = STATUS_LABELS[job.status] ?? job.status;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        jobCardStyles.card,
        { opacity: pressed ? 0.9 : 1 },
      ]}
    >
      <View style={jobCardStyles.row}>
        <View style={jobCardStyles.iconWrap}>
          <Feather name="briefcase" size={20} color={Colors.light.primary} />
        </View>
        <View style={jobCardStyles.info}>
          <Text style={jobCardStyles.title} numberOfLines={1}>
            {job.summary}
          </Text>
          <Text style={jobCardStyles.provider}>{job.provider.name}</Text>
        </View>
        <View
          style={[
            jobCardStyles.badge,
            { backgroundColor: statusConfig.bg },
          ]}
        >
          <Text style={[jobCardStyles.badgeText, { color: statusConfig.color }]}>
            {statusLabel}
          </Text>
        </View>
      </View>
      <View style={jobCardStyles.footer}>
        <Text style={jobCardStyles.price}>
          {job.currency} {job.price.toFixed(2)}
        </Text>
        <Text style={jobCardStyles.date}>
          {job.date} {job.time}
        </Text>
      </View>
    </Pressable>
  );
}

const jobCardStyles = StyleSheet.create({
  card: {
    backgroundColor: Colors.light.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.light.border,
    marginBottom: 12,
    gap: 12,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: Colors.light.primary + "15",
    alignItems: "center",
    justifyContent: "center",
  },
  info: { flex: 1 },
  title: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.navy,
  },
  provider: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    marginTop: 2,
  },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100 },
  badgeText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  price: {
    fontSize: 15,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  date: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.light.background },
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
  tabs: { paddingHorizontal: 16, gap: 4 },
  tabBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  tabLabel: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  tabBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 100,
  },
  tabBadgeText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  list: { padding: 16 },
  globalEmpty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
    paddingHorizontal: 40,
  },
  globalEmptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.light.primary + "15",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  globalEmptyTitle: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
    textAlign: "center",
  },
  globalEmptyText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    textAlign: "center",
    lineHeight: 22,
  },
  createBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: Colors.light.primary,
    borderRadius: 14,
    paddingHorizontal: 22,
    paddingVertical: 13,
    marginTop: 8,
    shadowColor: Colors.light.primary,
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  createBtnText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 40,
  },
  emptyIcon: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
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
