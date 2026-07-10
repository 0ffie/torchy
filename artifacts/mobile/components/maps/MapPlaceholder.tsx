import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import Colors from "@/constants/colors";

interface MapPlaceholderProps {
  height?: number;
  showRoute?: boolean;
  label?: string;
}

export function MapPlaceholder({ height = 180, label }: MapPlaceholderProps) {
  return (
    <View style={[styles.container, { height }]}>
      <View style={styles.iconWrap}>
        <Feather name="map-pin" size={28} color={Colors.light.primary} />
      </View>
      <View style={styles.textWrap}>
        {label ? (
          <Text style={styles.label}>{label}</Text>
        ) : (
          <Text style={styles.label}>Location</Text>
        )}
        <Text style={styles.sub}>Map view not available</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: Colors.light.card,
    borderWidth: 1,
    borderColor: Colors.light.border,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    gap: 16,
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.light.primary + "12",
    alignItems: "center",
    justifyContent: "center",
  },
  textWrap: {
    flex: 1,
    gap: 3,
  },
  label: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.navy,
  },
  sub: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
});
