import React, { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { useTorchy } from "@/context/TorchyContext";
import OfferCard from "@/components/OfferCard";
import { MapPlaceholder } from "@/components/maps/MapPlaceholder";
import { MOCK_OFFERS } from "@/data/offers";
import Colors from "@/constants/colors";
import type { BusinessOffer } from "@/context/TorchyContext";

type Filter = "Best Match" | "Price" | "Arrival Time";
const FILTERS: Filter[] = ["Best Match", "Price", "Arrival Time"];

export default function OffersScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { requestId } = useLocalSearchParams<{ requestId: string }>();
  const { requests, acceptOffer } = useTorchy();
  const [filter, setFilter] = useState<Filter>("Best Match");
  const [acceptingId, setAcceptingId] = useState<string | null>(null);

  const liveRequest = requests.find((r) => r.id === requestId);

  const rawOffers: BusinessOffer[] = liveRequest?.offers.length
    ? liveRequest.offers
    : MOCK_OFFERS.map((o) => ({
        id: o.id,
        businessName: o.provider.name,
        price: o.price,
        etaMinutes: o.etaMinutes,
        rating: o.provider.rating,
        reviewCount: o.provider.reviewCount,
        message: o.message,
        isVerified: o.provider.isVerified,
      }));

  const sortedOffers = [...rawOffers].sort((a, b) => {
    if (filter === "Price") return a.price - b.price;
    if (filter === "Arrival Time") return a.etaMinutes - b.etaMinutes;
    return 0;
  });

  const handleViewDetails = (offerId: string) => {
    router.push({
      pathname: "/offer-details",
      params: { offerId, requestId: requestId ?? "demo" },
    });
  };

  const requestLabel = liveRequest?.summary ?? "Kitchen sink leaking";

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={22} color={Colors.light.navy} />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>Offers for your request</Text>
          <Text style={styles.headerSub} numberOfLines={1}>{requestLabel}</Text>
        </View>
        <Pressable style={styles.searchBtn}>
          <Feather name="search" size={18} color={Colors.light.navy} />
        </Pressable>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} stickyHeaderIndices={[1]}>
        {/* Map */}
        <View style={styles.mapWrap}>
          <MapPlaceholder height={190} label="Near you · Doha, Qatar" />
        </View>

        {/* Filters — sticky */}
        <View style={styles.filtersRow}>
          {FILTERS.map((f) => (
            <Pressable
              key={f}
              onPress={() => setFilter(f)}
              style={[
                styles.filterPill,
                filter === f
                  ? { backgroundColor: Colors.light.navy }
                  : { backgroundColor: Colors.light.card, borderColor: Colors.light.border },
              ]}
            >
              <Text
                style={[
                  styles.filterPillText,
                  { color: filter === f ? "#fff" : Colors.light.mutedForeground },
                ]}
              >
                {f}
              </Text>
            </Pressable>
          ))}
          <Pressable style={[styles.filterPill, styles.filterIconPill, { backgroundColor: Colors.light.card, borderColor: Colors.light.border }]}>
            <Feather name="sliders" size={15} color={Colors.light.mutedForeground} />
          </Pressable>
        </View>

        {/* Offers */}
        <View style={styles.offersList}>
          {sortedOffers.map((offer, i) => (
            <OfferCard
              key={offer.id}
              offer={offer}
              isBestMatch={i === 0 && filter === "Best Match"}
              isAccepted={liveRequest?.acceptedOfferId === offer.id}
              onViewDetails={handleViewDetails}
              accepting={acceptingId === offer.id}
            />
          ))}
          <View style={{ height: insets.bottom + 100 }} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 12,
    paddingTop: 10,
    gap: 10,
    backgroundColor: Colors.light.background,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.light.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  headerText: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  headerSub: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    marginTop: 1,
  },
  searchBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.light.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  mapWrap: {
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 4,
  },
  filtersRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: Colors.light.background,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 100,
    borderWidth: 1,
    borderColor: "transparent",
  },
  filterPillText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  filterIconPill: {
    paddingHorizontal: 10,
    marginLeft: "auto" as any,
  },
  offersList: {
    padding: 16,
  },
});
