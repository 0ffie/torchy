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
import Colors from "@/constants/colors";
import type { MockJob, JobStatus } from "@/types";

type Tab = "Active" | "Scheduled" | "Completed" | "Cancelled";
const TABS: Tab[] = ["Active", "Scheduled", "Completed", "Cancelled"];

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

export default function JobsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { requests } = useTorchy();
  const [activeTab, setActiveTab] = useState<Tab>("Active");

  const topPad = Platform.OS === "web" ? 67 : insets.top;

  const bookedJobs: MockJob[] = requests
    .filter((r) => r.acceptedOfferId != null)
    .map((r) => {
      const offer = r.offers.find((o) => o.id === r.acceptedOfferId);
      const createdDate = new Date(r.createdAt);
      return {
        id: r.id,
        serviceType: r.serviceType as any,
        provider: {
          id: offer?.id ?? "unknown",
          name: offer?.businessName ?? "Provider",
          initials: (offer?.businessName ?? "P")[0].toUpperCase(),
          rating: offer?.rating ?? 0,
          reviewCount: offer?.reviewCount ?? 0,
          isVerified: offer?.isVerified ?? false,
          distance: "—",
          category: r.serviceType as any,
        },
        status: r.status as JobStatus,
        price: offer?.price ?? 0,
        currency: offer?.currency ?? "QAR",
        date: createdDate.toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
        time: createdDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        summary: r.summary || r.userMessage,
        requestId: r.id,
        offerId: r.acceptedOfferId,
      };
    });

  const statuses = STATUS_MAP[activeTab];
  const filtered = bookedJobs.filter((j) => statuses.includes(j.status));

  const handleJobPress = (job: MockJob) => {
    if (job.status === "in_progress" || job.status === "accepted") {
      router.push({
        pathname: "/tracking",
        params: { requestId: job.requestId ?? job.id, offerId: job.offerId ?? "" },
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
          const count = bookedJobs.filter((j) => STATUS_MAP[tab].includes(j.status)).length;
          const isActive = tab === activeTab;
          return (
            <Pressable
              key={tab}
              onPress={() => setActiveTab(tab)}
              style={[
                styles.tabBtn,
                isActive && { borderBottomColor: Colors.light.primary, borderBottomWidth: 2 },
              ]}
            >
              <Text
                style={[
                  styles.tabLabel,
                  { color: isActive ? Colors.light.primary : Colors.light.mutedForeground },
                ]}
              >
                {tab}
              </Text>
              {count > 0 && (
                <View
                  style={[
                    styles.tabBadge,
                    { backgroundColor: isActive ? Colors.light.primary : Colors.light.border },
                  ]}
                >
                  <Text
                    style={[
                      styles.tabBadgeText,
                      { color: isActive ? "#fff" : Colors.light.mutedForeground },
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
