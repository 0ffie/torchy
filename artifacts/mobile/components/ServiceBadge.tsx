import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useColors } from "@/hooks/useColors";
import type { Urgency } from "@/context/TorchyContext";

interface ServiceBadgeProps {
  serviceType: string;
  urgency?: Urgency;
  size?: "sm" | "md";
}

const SERVICE_ICONS: Record<string, keyof typeof Feather.glyphMap> = {
  plumbing: "droplet",
  electrical: "zap",
  cleaning: "wind",
  "car repair": "tool",
  towing: "truck",
  moving: "package",
  "pest control": "alert-triangle",
  locksmith: "lock",
  hvac: "thermometer",
  handyman: "tool",
  doctor: "heart",
  dentist: "smile",
  lawyer: "briefcase",
  tutor: "book",
  photography: "camera",
  catering: "coffee",
  landscaping: "sun",
  "it support": "monitor",
  roofing: "home",
  "appliance repair": "settings",
  "pet services": "heart",
  beauty: "scissors",
  delivery: "package",
  "home renovation": "home",
};

const URGENCY_COLORS: Record<Urgency, string> = {
  low: "#22C55E",
  medium: "#F59E0B",
  high: "#F97316",
  emergency: "#EF4444",
};

export default function ServiceBadge({ serviceType, urgency, size = "md" }: ServiceBadgeProps) {
  const colors = useColors();
  const lowerType = serviceType.toLowerCase();
  const iconName = SERVICE_ICONS[lowerType] ?? "tool";
  const isSmall = size === "sm";

  return (
    <View style={[styles.badge, { backgroundColor: colors.secondary }, isSmall && styles.badgeSm]}>
      <Feather name={iconName} size={isSmall ? 10 : 12} color={colors.primary} />
      <Text style={[styles.text, { color: colors.foreground }, isSmall && styles.textSm]}>
        {serviceType}
      </Text>
      {urgency && urgency !== "low" && (
        <View style={[styles.urgencyDot, { backgroundColor: URGENCY_COLORS[urgency] }]} />
      )}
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
    paddingVertical: 3,
    gap: 4,
  },
  text: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
  },
  textSm: {
    fontSize: 11,
  },
  urgencyDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
