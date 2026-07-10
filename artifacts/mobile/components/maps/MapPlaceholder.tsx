import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import Colors from "@/constants/colors";

interface MapPlaceholderProps {
  height?: number;
  showRoute?: boolean;
  label?: string;
}

export function MapPlaceholder({ height = 180, showRoute = false, label }: MapPlaceholderProps) {
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (showRoute) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1.15, duration: 800, useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 1, duration: 800, useNativeDriver: true }),
        ])
      ).start();
    }
  }, [showRoute]);

  return (
    <View style={[styles.container, { height }]}>
      <View style={styles.mapBg}>
        {/* Road lines */}
        <View style={[styles.road, styles.roadH, { top: "30%" }]} />
        <View style={[styles.road, styles.roadH, { top: "60%" }]} />
        <View style={[styles.road, styles.roadV, { left: "25%" }]} />
        <View style={[styles.road, styles.roadV, { left: "70%" }]} />
        {/* Route line */}
        {showRoute && (
          <View style={styles.routeLine} />
        )}
        {/* Provider marker */}
        <View style={[styles.marker, { top: "25%", left: "20%", backgroundColor: Colors.light.primary }]}>
          <Feather name="truck" size={10} color="#fff" />
        </View>
        {/* Customer marker */}
        <Animated.View style={[styles.markerHome, { transform: [{ scale: pulse }] }]}>
          <View style={styles.markerHomeDot}>
            <Feather name="home" size={10} color="#fff" />
          </View>
          <View style={[styles.markerRing, { borderColor: Colors.light.primary }]} />
        </Animated.View>
      </View>
      {label && (
        <View style={styles.labelBar}>
          <Feather name="map-pin" size={12} color={Colors.light.mutedForeground} />
          <Text style={styles.labelText}>{label}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#E8F0E8",
  },
  mapBg: {
    flex: 1,
    backgroundColor: "#EEF2EE",
    position: "relative",
  },
  road: {
    position: "absolute",
    backgroundColor: "#FFFFFF",
    opacity: 0.8,
  },
  roadH: {
    left: 0,
    right: 0,
    height: 8,
  },
  roadV: {
    top: 0,
    bottom: 0,
    width: 8,
  },
  routeLine: {
    position: "absolute",
    top: "28%",
    left: "22%",
    right: "20%",
    height: 3,
    backgroundColor: Colors.light.primary,
    opacity: 0.7,
    borderRadius: 2,
  },
  marker: {
    position: "absolute",
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  markerHome: {
    position: "absolute",
    bottom: "25%",
    right: "20%",
    alignItems: "center",
    justifyContent: "center",
    width: 40,
    height: 40,
  },
  markerHomeDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.light.navy,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  markerRing: {
    position: "absolute",
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    opacity: 0.4,
  },
  labelBar: {
    position: "absolute",
    bottom: 8,
    left: 8,
    right: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(255,255,255,0.9)",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  labelText: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    color: Colors.light.mutedForeground,
  },
});
