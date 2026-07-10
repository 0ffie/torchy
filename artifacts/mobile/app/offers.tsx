import React, { useState } from "react";
import {
  FlatList,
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
import { FilterChip } from "@/components/feedback/FilterChip";
import { MapPlaceholder } from "@/components/maps/MapPlaceholder";
import { MOCK_OFFERS } from "@/data/offers";
import Colors from "@/constants/colors";
import type { BusinessOffer } from "@/context/TorchyContext";

type Filter = "Best Match" | "Lowest Price" | "Fastest Arrival" | "Highest Rated";
const FILTERS: Filter[] = ["Best Match", "Lowest Price", "Fastest Arrival", "Highest Rated"];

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
    if (filter === "Lowest Price") return a.price - b.price;
    if (filter === "Fastest Arrival") return a.etaMinutes - b.etaMinutes;
    if (filter === "Highest Rated") return b.rating - a.rating;
    return 0;
  });

  const handleAccept = async (offerId: string) => {
    if (acceptingId) return;
    setAcceptingId(offerId);
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (liveRequest) acceptOffer(liveRequest.id, offerId);
    setTimeout(() => {
      setAcceptingId(null);
      router.push({ pathname: "/tracking", params: { requestId: requestId ?? "demo", offerId } });
    }, 600);
  };

  const handleViewDetails = (offerId: string) => {
    router.push({ pathname: "/offer-details", params: { offerId, requestId: requestId ?? "demo" } });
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
      </View>

      <ScrollView showsVerticalScrollIndicator={false} stickyHeaderIndices={[1]}>
        {/* Map */}
        <View style={styles.mapWrap}>
          <MapPlaceholder height={180} label="Near you · Doha, Qatar" />
        </View>

        {/* Filters */}
        <View style={styles.filtersWrap}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
            {FILTERS.map((f) => (
              <FilterChip key={f} label={f} active={filter === f} onPress={() => setFilter(f)} />
            ))}
          </ScrollView>
        </View>

        {/* Offers */}
        <View style={styles.offersList}>
          <Text style={styles.offerCount}>{sortedOffers.length} offers available</Text>
          {sortedOffers.map((offer, i) => (
            <OfferCard
              key={offer.id}
              offer={offer}
              isBestMatch={i === 0 && filter === "Best Match"}
              isAccepted={liveRequest?.acceptedOfferId === offer.id}
              onAccept={!liveRequest?.acceptedOfferId ? handleAccept : undefined}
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
    paddingHorizontal: 20,
    paddingBottom: 14,
    paddingTop: 12,
    gap: 12,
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
    fontSize: 17,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  headerSub: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    marginTop: 1,
  },
  mapWrap: {
    marginHorizontal: 16,
    marginTop: 16,
  },
  filtersWrap: {
    backgroundColor: Colors.light.background,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  filters: {
    paddingHorizontal: 16,
  },
  offersList: {
    padding: 16,
  },
  offerCount: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: Colors.light.mutedForeground,
    marginBottom: 14,
  },
});
