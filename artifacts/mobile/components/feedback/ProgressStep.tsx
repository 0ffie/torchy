import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import Animated, { FadeInDown } from "react-native-reanimated";
import Colors from "@/constants/colors";

interface ProgressStepProps {
  label: string;
  done: boolean;
  active: boolean;
  index: number;
}

export function ProgressStep({ label, done, active, index }: ProgressStepProps) {
  return (
    <Animated.View entering={FadeInDown.delay(index * 300).springify()} style={styles.row}>
      <View style={[styles.dot, done && styles.dotDone, active && styles.dotActive]}>
        {done ? (
          <Feather name="check" size={12} color="#fff" />
        ) : active ? (
          <View style={styles.activeDot} />
        ) : null}
      </View>
      <Text style={[styles.label, done && styles.labelDone, active && styles.labelActive]}>
        {label}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
  },
  dot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#E8EAED",
    alignItems: "center",
    justifyContent: "center",
  },
  dotDone: {
    backgroundColor: Colors.light.success,
  },
  dotActive: {
    backgroundColor: Colors.light.primary,
  },
  activeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#fff",
  },
  label: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  labelDone: {
    color: Colors.light.success,
    fontFamily: "Inter_500Medium",
  },
  labelActive: {
    color: Colors.light.primary,
    fontFamily: "Inter_600SemiBold",
  },
});
