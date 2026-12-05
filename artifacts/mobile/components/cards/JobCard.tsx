import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import Colors from "@/constants/colors";
import type { MockJob } from "@/types";
import { useI18n } from "@/context/I18nContext";
import { customerStatusLabel, customerStatusStyle } from "@/constants/customerStatus";

interface JobCardProps {
  job: MockJob;
  onPress?: () => void;
}

const SERVICE_ICONS: Record<string, string> = {
  Plumbing: "droplets",
  Electrical: "zap",
  Cleaning: "wind",
  "Car Repair": "tool",
  "AC Repair": "thermometer",
  Moving: "package",
  General: "briefcase",
};

export function JobCard({ job, onPress }: JobCardProps) {
  const { t } = useI18n();
  const status = { ...customerStatusStyle(job.status), label: customerStatusLabel(t, job.status) };
  const iconName = SERVICE_ICONS[job.serviceType] ?? "briefcase";

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, { opacity: pressed ? 0.9 : 1 }]}
    >
      <View style={[styles.iconWrap, { backgroundColor: Colors.light.background }]}>
        <Feather name={iconName as any} size={20} color={Colors.light.primary} />
      </View>
      <View style={styles.info}>
        <Text style={styles.summary} numberOfLines={1}>{job.summary}</Text>
        <Text style={styles.provider}>{job.provider.name}</Text>
        <Text style={styles.meta}>{job.date} · {job.time}</Text>
      </View>
      <View style={styles.right}>
        <Text style={styles.price}>{job.currency} {job.price}</Text>
        <View style={[styles.badge, { backgroundColor: status.bg }]}>
          <Text style={[styles.badgeText, { color: status.color }]}>{status.label}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.light.card,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    gap: 12,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  info: {
    flex: 1,
    gap: 3,
  },
  summary: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.navy,
  },
  provider: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  meta: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  right: {
    alignItems: "flex-end",
    gap: 6,
  },
  price: {
    fontSize: 14,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 100,
  },
  badgeText: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
  },
});
