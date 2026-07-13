import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";

type PaymentStatus = "pending" | "paid" | "refunded" | "failed";

interface Props {
  status: PaymentStatus;
  size?: "sm" | "md";
}

const CONFIG: Record<PaymentStatus, { label: string; icon: string; bg: string; color: string }> = {
  pending: { label: "Payment Pending", icon: "clock", bg: "#F3F4F6", color: "#6B7280" },
  paid: { label: "Paid", icon: "check-circle", bg: "#DCFCE7", color: "#16A34A" },
  refunded: { label: "Refunded", icon: "refresh-ccw", bg: "#FEF3C7", color: "#D97706" },
  failed: { label: "Payment Failed", icon: "x-circle", bg: "#FEE2E2", color: "#DC2626" },
};

export function PaymentStatusBadge({ status, size = "md" }: Props) {
  const cfg = CONFIG[status] ?? CONFIG.pending;
  const isSmall = size === "sm";

  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: cfg.bg },
        isSmall && styles.badgeSm,
      ]}
    >
      <Feather name={cfg.icon as any} size={isSmall ? 11 : 13} color={cfg.color} />
      <Text style={[styles.label, { color: cfg.color }, isSmall && styles.labelSm]}>
        {cfg.label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 100,
    alignSelf: "flex-start",
  },
  badgeSm: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  label: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  labelSm: {
    fontSize: 11,
  },
});
