import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/hooks/useColors";
import ServiceBadge from "./ServiceBadge";
import type { ServiceRequest } from "@/context/TorchyContext";
import { useI18n } from "@/context/I18nContext";
import { customerStatusLabel, customerStatusStyle } from "@/constants/customerStatus";

interface RequestCardProps {
  request: ServiceRequest;
  onPress?: () => void;
}

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: keyof typeof Feather.glyphMap }> = {
  analyzing: { label: "Analyzing", color: "#8A8A8A", icon: "cpu" },
  broadcasting: { label: "Broadcasting", color: "#F59E0B", icon: "radio" },
  receiving_offers: { label: "Offers Received", color: "#22C55E", icon: "inbox" },
  accepted: { label: "Accepted", color: "#FF5A1F", icon: "check-circle" },
  in_progress: { label: "In Progress", color: "#246BFD", icon: "clock" },
  scheduled: { label: "Scheduled", color: "#8B5CF6", icon: "calendar" },
  completed: { label: "Completed", color: "#22C55E", icon: "check-circle" },
  cancelled: { label: "Cancelled", color: "#8A8A8A", icon: "x-circle" },
  expired: { label: "Expired", color: "#8A8A8A", icon: "clock" },
};

function formatTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export default function RequestCard({ request, onPress }: RequestCardProps) {
  const colors = useColors();
  const { t } = useI18n();
  const config = request.displayStatus
    ? {
        label: customerStatusLabel(t, request.displayStatus),
        color: customerStatusStyle(request.displayStatus).color,
        icon: customerStatusStyle(request.displayStatus).icon,
      }
    : STATUS_CONFIG[request.status] ?? STATUS_CONFIG.cancelled;
  const timestamp =
    request.status === "cancelled" && request.cancelledAt
      ? `Cancelled ${formatTime(request.cancelledAt)}`
      : formatTime(request.createdAt);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.border },
        pressed && { opacity: 0.8 },
      ]}
    >
      <View style={styles.topRow}>
        <ServiceBadge serviceType={request.serviceType} urgency={request.urgency} size="sm" />
        <Text style={[styles.time, { color: colors.mutedForeground }]}>
          {timestamp}
        </Text>
      </View>

      <Text style={[styles.summary, { color: colors.foreground }]} numberOfLines={2}>
        {request.summary}
      </Text>

      <View style={styles.bottomRow}>
        <View style={styles.statusRow}>
          <Feather name={config.icon} size={12} color={config.color} />
          <Text style={[styles.status, { color: config.color }]}>{config.label}</Text>
        </View>
        {request.offers.length > 0 && (
          <View style={[styles.offerCount, { backgroundColor: colors.primary + "18" }]}>
            <Text style={[styles.offerCountText, { color: colors.primary }]}>
              {request.offers.length} offers
            </Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    gap: 10,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  time: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
  summary: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    lineHeight: 20,
  },
  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  status: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
  },
  offerCount: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 100,
  },
  offerCountText: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
  },
});
