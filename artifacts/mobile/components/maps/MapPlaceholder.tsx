import React from "react";
import { Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import Colors from "@/constants/colors";

interface MapPlaceholderProps {
  height?: number;
  showRoute?: boolean;
  label?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
}

function openInMaps(label: string, lat?: number, lng?: number, address?: string) {
  const fallback = address ?? label;
  if (lat && lng) {
    const query = encodeURIComponent(label);
    if (Platform.OS === "ios") {
      void Linking.openURL(`maps://?q=${query}&ll=${lat},${lng}`);
    } else {
      void Linking.openURL(`geo:${lat},${lng}?q=${query}`);
    }
  } else if (fallback) {
    const q = encodeURIComponent(fallback);
    if (Platform.OS === "ios") {
      void Linking.openURL(`maps://?q=${q}`);
    } else {
      void Linking.openURL(`https://maps.google.com/?q=${q}`);
    }
  }
}

export function MapPlaceholder({ height = 180, label, address, latitude, longitude }: MapPlaceholderProps) {
  const displayLabel = label ?? address ?? "Location";
  const canOpen = Boolean(latitude && longitude) || Boolean(address);

  return (
    <View style={[styles.container, { minHeight: Math.min(height, 90) }]}>
      <View style={styles.iconWrap}>
        <Feather name="map-pin" size={22} color={Colors.light.primary} />
      </View>
      <View style={styles.textWrap}>
        <Text style={styles.label} numberOfLines={2}>{displayLabel}</Text>
        {address && address !== displayLabel ? (
          <Text style={styles.sub} numberOfLines={1}>{address}</Text>
        ) : null}
      </View>
      {canOpen && (
        <Pressable
          style={styles.mapsBtn}
          onPress={() => openInMaps(displayLabel, latitude, longitude, address)}
          hitSlop={8}
        >
          <Feather name="navigation" size={13} color={Colors.light.primary} />
          <Text style={styles.mapsBtnText}>Maps</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    backgroundColor: Colors.light.card,
    borderWidth: 1,
    borderColor: Colors.light.border,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.light.primary + "18",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  textWrap: {
    flex: 1,
    gap: 3,
  },
  label: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.navy,
  },
  sub: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  mapsBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.light.primary + "18",
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    flexShrink: 0,
  },
  mapsBtnText: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: Colors.light.primary,
  },
});
