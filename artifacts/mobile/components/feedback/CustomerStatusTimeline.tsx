import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import Colors from "@/constants/colors";
import { customerStatusLabel, customerStatusStyle } from "@/constants/customerStatus";
import { useI18n } from "@/context/I18nContext";
import type { CustomerStatus } from "@/types";

// The happy path a request moves along; Cancelled and Rejected end it early.
const PROGRESS_STEPS: CustomerStatus[] = ["pending", "accepted", "scheduled", "in_progress", "completed"];

interface CustomerStatusTimelineProps {
  status: CustomerStatus | undefined;
  /** Furthest progress step reached before a Cancelled/Rejected ending. */
  reached?: CustomerStatus;
  /** Whether a date and time were ever confirmed; otherwise Scheduled is shown as skipped once passed. */
  wasScheduled?: boolean;
}

export function CustomerStatusTimeline({ status, reached, wasScheduled }: CustomerStatusTimelineProps) {
  const { t } = useI18n();
  if (!status) return null;

  const terminal = status === "cancelled" || status === "rejected";
  const progressStatus = terminal ? (reached ?? "pending") : status;
  const currentIndex = PROGRESS_STEPS.indexOf(progressStatus);
  // A terminal ending replaces every step after the furthest one reached.
  const steps = terminal ? PROGRESS_STEPS.slice(0, currentIndex + 1) : PROGRESS_STEPS;
  const rows: { status: CustomerStatus; state: "done" | "active" | "upcoming" | "skipped" | "ended" }[] = steps.map(
    (step, i) => {
      if (step === "scheduled" && !wasScheduled && i < currentIndex) return { status: step, state: "skipped" };
      if (i < currentIndex || (terminal && i === currentIndex)) return { status: step, state: "done" };
      if (i === currentIndex) return { status: step, state: step === "completed" ? "done" : "active" };
      return { status: step, state: "upcoming" };
    },
  );
  if (terminal) rows.push({ status, state: "ended" });

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{t.jobFlow.statusTitle}</Text>
      {rows.map((row, i) => {
        const endColor = customerStatusStyle(row.status).color;
        const dotColor =
          row.state === "done"
            ? Colors.light.success
            : row.state === "active"
              ? Colors.light.primary
              : row.state === "ended"
                ? endColor
                : Colors.light.border;
        const next = rows[i + 1];
        return (
          <View key={row.status} style={styles.row}>
            <View style={styles.left}>
              <View style={[styles.dot, { backgroundColor: dotColor }]}>
                {row.state === "done" && <Feather name="check" size={10} color="#fff" />}
                {row.state === "ended" && <Feather name="x" size={10} color="#fff" />}
              </View>
              {next && (
                <View
                  style={[
                    styles.line,
                    { backgroundColor: next.state === "upcoming" ? Colors.light.border : Colors.light.success },
                  ]}
                />
              )}
            </View>
            <Text
              style={[
                styles.label,
                row.state === "done" && { color: Colors.light.success },
                row.state === "active" && styles.labelActive,
                row.state === "skipped" && styles.labelSkipped,
                row.state === "ended" && [styles.labelActive, { color: endColor }],
              ]}
            >
              {customerStatusLabel(t, row.status)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.light.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  title: {
    fontSize: 15,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
    marginBottom: 12,
  },
  row: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  left: { alignItems: "center", width: 16 },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    marginTop: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  line: { width: 2, height: 22, marginVertical: 2 },
  label: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    paddingTop: 1,
    paddingBottom: 16,
  },
  labelActive: { color: Colors.light.primary, fontFamily: "Inter_600SemiBold" },
  labelSkipped: { textDecorationLine: "line-through" },
});
