import React, { useCallback, useRef } from "react";
import { Pressable, StyleSheet, Text, View, ActivityIndicator } from "react-native";
import MapView, { Marker, Region, PROVIDER_DEFAULT } from "react-native-maps";
import { Feather } from "@expo/vector-icons";
import { Linking } from "react-native";
import { useLocation } from "@/context/LocationContext";
import Colors from "@/constants/colors";

interface TorchyMapProps {
  height?: number;
  label?: string;
}

export function TorchyMap({ height = 190, label }: TorchyMapProps) {
  const { location, permissionStatus, isLoading, error, locationLabel, requestPermission, refreshLocation } =
    useLocation();
  const mapRef = useRef<MapView>(null);

  const handleRecenter = useCallback(() => {
    if (!location || !mapRef.current) return;
    const region: Region = {
      latitude: location.latitude,
      longitude: location.longitude,
      latitudeDelta: 0.02,
      longitudeDelta: 0.02,
    };
    mapRef.current.animateToRegion(region, 500);
  }, [location]);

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
          <Pressable onPress={() => Linking.openSettings()} style={styles.actionBtn}>
            <Text style={styles.actionBtnText}>Open Settings</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (!location) {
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

  const region: Region = {
    latitude: location.latitude,
    longitude: location.longitude,
    latitudeDelta: 0.02,
    longitudeDelta: 0.02,
  };

  const displayLabel = label ?? locationLabel ?? "Current location";

  return (
    <View style={[styles.mapContainer, { height }]}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFillObject}
        provider={PROVIDER_DEFAULT}
        initialRegion={region}
        showsUserLocation={false}
        showsMyLocationButton={false}
        showsCompass={false}
        showsScale={false}
        pitchEnabled={false}
        rotateEnabled={false}
      >
        <Marker coordinate={{ latitude: location.latitude, longitude: location.longitude }}>
          <View style={styles.marker}>
            <Feather name="map-pin" size={20} color={Colors.light.primary} />
          </View>
        </Marker>
      </MapView>

      {/* Location label overlay */}
      <View style={styles.labelOverlay}>
        <Feather name="map-pin" size={12} color={Colors.light.primary} />
        <Text style={styles.labelText} numberOfLines={1}>
          {displayLabel}
        </Text>
      </View>

      {/* Recenter button */}
      <Pressable
        onPress={handleRecenter}
        style={({ pressed }) => [styles.recenterBtn, { opacity: pressed ? 0.7 : 1 }]}
      >
        <Feather name="crosshair" size={16} color={Colors.light.navy} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  mapContainer: {
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: Colors.light.border,
    position: "relative",
  },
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
  loadingText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    marginLeft: 10,
  },
  actionBtn: {
    marginTop: 8,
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
  labelOverlay: {
    position: "absolute",
    bottom: 10,
    left: 12,
    right: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(255,255,255,0.9)",
    borderRadius: 10,
    paddingVertical: 5,
    paddingHorizontal: 10,
  },
  labelText: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: Colors.light.navy,
    flex: 1,
  },
  recenterBtn: {
    position: "absolute",
    bottom: 10,
    right: 12,
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.95)",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 3,
  },
  marker: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.light.primary + "20",
    alignItems: "center",
    justifyContent: "center",
  },
});
