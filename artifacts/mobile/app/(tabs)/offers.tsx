import React, { useState } from "react";
import {
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useColors } from "@/hooks/useColors";
import { useTorchy } from "@/context/TorchyContext";
import OfferCard from "@/components/OfferCard";
import ServiceBadge from "@/components/ServiceBadge";
import type { BusinessOffer } from "@/context/TorchyContext";

type SortMode = "price" | "eta";

export default function OffersScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { requests, activeRequestId, acceptOffer } = useTorchy();
  const [sortMode, setSortMode] = useState<SortMode>("price");
  const [acceptingId, setAcceptingId] = useState<string | null>(null);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  const activeRequest = requests.find((r) => r.id === activeRequestId) ?? null;
  const otherRequests = requests.filter((r) => r.offers.length > 0 && r.id !== activeRequestId);

  const sortedOffers = activeRequest
    ? [...activeRequest.offers].sort((a, b) =>
        sortMode === "price" ? a.price - b.price : a.etaMinutes - b.etaMinutes
      )
    : [];

  const handleAccept = async (offerId: string) => {
    if (!activeRequest || acceptingId) return;
    setAcceptingId(offerId);
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setTimeout(() => {
      acceptOffer(activeRequest.id, offerId);
      setAcceptingId(null);
    }, 600);
  };

  const renderOffer = ({ item }: { item: BusinessOffer }) => (
    <OfferCard
      offer={item}
      isAccepted={activeRequest?.acceptedOfferId === item.id}
      onAccept={activeRequest?.status === "receiving_offers" ? handleAccept : undefined}
      accepting={acceptingId === item.id}
    />
  );

  if (!activeRequest || activeRequest.offers.length === 0) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { paddingTop: topPad + 12, borderBottomColor: colors.border }]}>
          <Text style={[styles.title, { color: colors.foreground }]}>Offers</Text>
          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
            Business responses
          </Text>
        </View>
        <View style={styles.emptyState}>
          <View style={[styles.emptyIcon, { backgroundColor: colors.secondary }]}>
            <Feather name="inbox" size={28} color={colors.mutedForeground} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>No offers yet</Text>
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            Describe your problem on the Home tab and businesses will send you offers
          </Text>
        </View>
      </View>
    );
  }

  const isAccepted = activeRequest.status === "accepted";

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: topPad + 12, borderBottomColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.foreground }]}>Offers</Text>
        {activeRequest && (
          <ServiceBadge serviceType={activeRequest.serviceType} urgency={activeRequest.urgency} size="sm" />
        )}
      </View>

      <View style={[styles.requestSummary, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.summaryText, { color: colors.mutedForeground }]} numberOfLines={2}>
          {activeRequest.summary}
        </Text>
        <View style={styles.statsRow}>
          <View style={styles.stat}>
            <Text style={[styles.statValue, { color: colors.foreground }]}>
              {activeRequest.offers.length}
            </Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Offers</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
          <View style={styles.stat}>
            <Text style={[styles.statValue, { color: colors.foreground }]}>
              ${Math.min(...activeRequest.offers.map((o) => o.price)).toFixed(0)}
            </Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Best price</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
          <View style={styles.stat}>
            <Text style={[styles.statValue, { color: colors.foreground }]}>
              {Math.min(...activeRequest.offers.map((o) => o.etaMinutes))} min
            </Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Fastest ETA</Text>
          </View>
        </View>
      </View>

      {!isAccepted && (
        <View style={[styles.sortBar, { borderBottomColor: colors.border }]}>
          <Text style={[styles.sortLabel, { color: colors.mutedForeground }]}>Sort by</Text>
          <View style={styles.sortButtons}>
            {(["price", "eta"] as SortMode[]).map((mode) => (
              <Pressable
                key={mode}
                onPress={() => setSortMode(mode)}
                style={[
                  styles.sortBtn,
                  {
                    backgroundColor: sortMode === mode ? colors.primary : colors.secondary,
                  },
                ]}
              >
                <Text style={[styles.sortBtnText, { color: sortMode === mode ? "#fff" : colors.mutedForeground }]}>
                  {mode === "price" ? "Price" : "ETA"}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      <FlatList
        data={isAccepted ? activeRequest.offers : sortedOffers}
        keyExtractor={(item) => item.id}
        renderItem={renderOffer}
        contentContainerStyle={[styles.list, { paddingBottom: bottomPad + 16 }]}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    gap: 6,
  },
  title: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
  },
  subtitle: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingHorizontal: 40,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: 17,
    fontFamily: "Inter_600SemiBold",
  },
  emptyText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 21,
  },
  requestSummary: {
    margin: 16,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    gap: 12,
  },
  summaryText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    lineHeight: 20,
  },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  stat: {
    flex: 1,
    alignItems: "center",
    gap: 2,
  },
  statValue: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
  },
  statLabel: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
  statDivider: {
    width: 1,
    height: 28,
  },
  sortBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  sortLabel: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  sortButtons: {
    flexDirection: "row",
    gap: 6,
  },
  sortBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 100,
  },
  sortBtnText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  list: {
    padding: 16,
  },
});
