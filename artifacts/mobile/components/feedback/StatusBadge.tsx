import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useI18n } from "@/context/I18nContext";
import { customerStatusLabel, customerStatusStyle } from "@/constants/customerStatus";

interface StatusBadgeProps {
  status: string;
  size?: "sm" | "md";
}

export function StatusBadge({ status, size = "md" }: StatusBadgeProps) {
  const { t } = useI18n();
  const style = customerStatusStyle(status);
  const cfg = { label: customerStatusLabel(t, status), color: style.color, bg: style.bg };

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
