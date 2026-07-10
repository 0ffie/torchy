import React from "react";
import { StyleSheet, Text, View } from "react-native";
import type { JobStatus } from "@/types";

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
  analyzing: { label: "Analyzing", color: "#8A94A6", bg: "#F0F2F5" },
  broadcasting: { label: "Broadcasting", color: "#246BFD", bg: "#EEF4FF" },
  receiving_offers: { label: "Offers In", color: "#FFB020", bg: "#FFF8EC" },
  accepted: { label: "Accepted", color: "#FF5A1F", bg: "#FFF0EB" },
  in_progress: { label: "In Progress", color: "#246BFD", bg: "#EEF4FF" },
  completed: { label: "Completed", color: "#22C55E", bg: "#F0FDF4" },
  cancelled: { label: "Cancelled", color: "#EF4444", bg: "#FEF2F2" },
  scheduled: { label: "Scheduled", color: "#8B5CF6", bg: "#F5F3FF" },
};

interface StatusBadgeProps {
  status: string;
  size?: "sm" | "md";
}

export function StatusBadge({ status, size = "md" }: StatusBadgeProps) {
  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG.completed;

  return (
    <View style={[styles.badge, { backgroundColor: cfg.bg }, size === "sm" && styles.sm]}>
      <Text style={[styles.text, { color: cfg.color }, size === "sm" && styles.smText]}>
        {cfg.label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 100,
    alignSelf: "flex-start",
  },
  sm: {
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  text: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  smText: {
    fontSize: 11,
  },
});
