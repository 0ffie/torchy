import React from "react";
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useLocation } from "@/context/LocationContext";
import Colors from "@/constants/colors";

interface TorchyMapProps {
  height?: number;
  label?: string;
}

export function TorchyMap({ height = 190, label }: TorchyMapProps) {
  const { location, permissionStatus, isLoading, error, locationLabel, requestPermission } =
    useLocation();

  if (isLoading) {
    return (
      <View style={[styles.card, { height }]}>
        <ActivityIndicator size="small" color={Colors.light.primary} />
        <Text style={styles.loadingText}>Finding your location…</Text>
      </View>
    );
  }

  if (error || permissionStatus === "denied") {
    return (
      <View style={[styles.card, { height }]}>
        <View style={styles.iconWrap}>
          <Feather name="map-pin" size={24} color={Colors.light.mutedForeground} />
        </View>
        <View style={styles.textBlock}>
          <Text style={styles.cardTitle}>Add your location</Text>
          <Text style={styles.cardSub}>
            Choose a location so Torchy can find businesses that serve your area.
          </Text>
          <View style={styles.actionRow}>
            <Pressable
              onPress={() => Linking.openSettings()}
              style={styles.actionBtn}
            >
              <Text style={styles.actionBtnText}>Enable Location</Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  }

  if (!location && permissionStatus === "undetermined") {
    return (
      <View style={[styles.card, { height }]}>
        <View style={styles.iconWrap}>
          <Feather name="map-pin" size={24} color={Colors.light.primary} />
        </View>
        <View style={styles.textBlock}>
          <Text style={styles.cardTitle}>Allow location access</Text>
          <Text style={styles.cardSub}>
            Torchy uses your location to find nearby businesses and show services in your area.
          </Text>
          <Pressable onPress={requestPermission} style={[styles.actionBtn, styles.primaryBtn]}>
            <Text style={[styles.actionBtnText, { color: "#fff" }]}>Allow Location</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const displayLabel = label ?? locationLabel ?? "Current location";

  return (
    <View style={[styles.card, { height }]}>
      <View style={styles.iconWrap}>
        <Feather name="map-pin" size={24} color={Colors.light.primary} />
      </View>
      <View style={styles.textBlock}>
        <Text style={styles.cardTitle}>{displayLabel}</Text>
        {location && (
          <Text style={styles.cardSub}>
            {locationLabel ?? "Current location"}
          </Text>
        )}
        <Text style={styles.mapNote}>Map view available on the mobile app</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: Colors.light.card,
    borderWidth: 1,
    borderColor: Colors.light.border,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    gap: 14,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.light.primary + "12",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  textBlock: { flex: 1, gap: 4 },
  cardTitle: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.navy,
  },
  cardSub: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    lineHeight: 17,
  },
  mapNote: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    marginTop: 2,
    fontStyle: "italic",
  },
  loadingText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    marginLeft: 10,
  },
  actionRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  actionBtn: {
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 14,
    backgroundColor: Colors.light.input,
    alignSelf: "flex-start",
  },
  primaryBtn: { backgroundColor: Colors.light.primary },
  actionBtnText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: Colors.light.navy,
  },
});
