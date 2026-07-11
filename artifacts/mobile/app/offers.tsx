import React, { useMemo, useState, useCallback, useEffect, useRef } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { useTorchy } from "@/context/TorchyContext";
import OfferCard from "@/components/OfferCard";
import { TorchyMap } from "@/components/maps/TorchyMap";
import Colors from "@/constants/colors";
import { useAuth } from "@/context/AuthContext";
import { buildApiClient } from "@/lib/api";
import type { BusinessOffer } from "@/context/TorchyContext";

type Filter = "Best Match" | "Price" | "Arrival Time" | "Highest Rated" | "Verified Only";
const FILTERS: Filter[] = ["Best Match", "Price", "Arrival Time", "Highest Rated", "Verified Only"];

function computeScore(offer: BusinessOffer): number {
  const ratingScore = offer.reviewCount > 0 ? (offer.rating / 5) * 30 : 0;
  const etaScore = offer.etaMinutes > 0
    ? Math.max(0, (120 - offer.etaMinutes) / 120) * 35
    : 0;
  const priceScore = offer.price > 0
    ? Math.max(0, (1000 - offer.price) / 1000) * 25
    : 0;
  const verifiedBonus = offer.isVerified ? 10 : 0;
  return ratingScore + etaScore + priceScore + verifiedBonus;
}

function timeAgo(iso: string): string {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export default function OffersScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { requestId } = useLocalSearchParams<{ requestId: string }>();
  const { requests, updateRequestOffers } = useTorchy();
  const { accessToken } = useAuth();
  const [filter, setFilter] = useState<Filter>("Best Match");
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const liveRequest = requests.find((r) => r.id === requestId);

  const fetchOffers = useCallback(async () => {
    if (!requestId || !accessToken) return;
    const api = buildApiClient(accessToken);
    try {
      const offers = await api.get<BusinessOffer[]>(`/requests/${requestId}/offers`);
      updateRequestOffers(requestId, offers);
    } catch (_) {}
  }, [requestId, accessToken, updateRequestOffers]);

  useEffect(() => {
    fetchOffers();
    if (liveRequest && (liveRequest.status === "receiving_offers" || liveRequest.status === "broadcasting")) {
      intervalRef.current = setInterval(fetchOffers, 5000);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [requestId, accessToken, liveRequest?.status]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchOffers();
    setRefreshing(false);
  }, [fetchOffers]);

  const scores = useMemo(() => {
    const map = new Map<string, number>();
    (liveRequest?.offers ?? []).forEach((o) => map.set(o.id, computeScore(o)));
    return map;
  }, [liveRequest?.offers]);

  const sortedOffers = useMemo(() => {
    let list = [...(liveRequest?.offers ?? [])];

    if (filter === "Verified Only") {
      list = list.filter((o) => o.isVerified);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (o) =>
          o.businessName.toLowerCase().includes(q) ||
          o.message?.toLowerCase().includes(q) ||
          o.services?.some((s) => s.toLowerCase().includes(q))
      );
    }

    list.sort((a, b) => {
      switch (filter) {
        case "Price":
          return a.price - b.price;
        case "Arrival Time":
          return a.etaMinutes - b.etaMinutes;
        case "Highest Rated":
          if (a.reviewCount === 0 && b.reviewCount === 0) return 0;
          if (a.reviewCount === 0) return 1;
          if (b.reviewCount === 0) return -1;
          return b.rating - a.rating;
        case "Best Match":
        default:
          return (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0);
      }
    });

    return list;
  }, [liveRequest?.offers, filter, searchQuery, scores]);

  const bestMatchId = useMemo(() => {
    if (filter !== "Best Match" || sortedOffers.length === 0) return null;
    const top = sortedOffers[0];
    if ((scores.get(top!.id) ?? 0) === 0) return null;
    return top!.id;
  }, [sortedOffers, filter, scores]);

  const mapLabel = useMemo(() => {
    if (!liveRequest) return undefined;
    return liveRequest.serviceType || undefined;
  }, [liveRequest]);

  const requestedAt = liveRequest?.createdAt
    ? timeAgo(liveRequest.createdAt)
    : null;

  const hasOffers = sortedOffers.length > 0;
  const isWaiting =
    liveRequest &&
    (liveRequest.status === "broadcasting" || liveRequest.status === "receiving_offers") &&
    (liveRequest.offers ?? []).length === 0;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={22} color={Colors.light.navy} />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>Offers for your request</Text>
          {liveRequest?.summary ? (
            <Text style={styles.headerSub} numberOfLines={1}>
              {liveRequest.summary}
            </Text>
          ) : null}
        </View>
        <Pressable
          style={styles.searchBtn}
          onPress={() => {
            setShowSearch((v) => !v);
            if (showSearch) setSearchQuery("");
          }}
        >
          <Feather
            name={showSearch ? "x" : "search"}
            size={18}
            color={Colors.light.navy}
          />
        </Pressable>
      </View>

      {/* Search bar */}
      {showSearch && (
        <View style={styles.searchBar}>
          <Feather name="search" size={16} color={Colors.light.mutedForeground} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search offers…"
            placeholderTextColor={Colors.light.mutedForeground}
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoFocus
          />
        </View>
      )}

      <ScrollView
        showsVerticalScrollIndicator={false}
        stickyHeaderIndices={[1]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.light.primary}
          />
        }
      >
        {/* Map */}
        <View style={styles.mapWrap}>
          <TorchyMap height={190} label={mapLabel} />
        </View>

        {/* Filters — sticky */}
        <View style={styles.filtersRow}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtersScroll}>
            {FILTERS.map((f) => (
              <Pressable
                key={f}
                onPress={async () => {
                  await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setFilter(f);
                }}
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
          </ScrollView>
        </View>

        {/* Content */}
        <View style={styles.offersList}>
          {!liveRequest ? (
            <EmptyState
              icon="alert-circle"
              title="Request not found"
              body="We couldn't locate this request. It may have been cancelled."
              action={{ label: "Go back", onPress: () => router.back() }}
            />
          ) : isWaiting ? (
            <WaitingState
              requestedAt={requestedAt}
              onRefresh={onRefresh}
              onCancel={() => router.back()}
            />
          ) : !hasOffers ? (
            searchQuery.trim() ? (
              <EmptyState
                icon="search"
                title="No matching offers"
                body={`No offers match "${searchQuery}". Try a different search.`}
                action={{ label: "Clear search", onPress: () => setSearchQuery("") }}
              />
            ) : filter === "Verified Only" ? (
              <EmptyState
                icon="shield"
                title="No verified offers yet"
                body="No verified businesses have responded yet. Check back soon or view all offers."
                action={{ label: "Show all offers", onPress: () => setFilter("Best Match") }}
              />
            ) : (
              <EmptyState
                icon="inbox"
                title="Waiting for offers"
                body="Your request is live. Offers from matching businesses will appear here."
                action={{ label: "Refresh", onPress: onRefresh }}
              />
            )
          ) : (
            <>
              {requestedAt && (
                <Text style={styles.lastUpdated}>
                  {liveRequest.offers.length} offer{liveRequest.offers.length !== 1 ? "s" : ""} · sent {requestedAt}
                </Text>
              )}
              {sortedOffers.map((offer) => (
                <OfferCard
                  key={offer.id}
                  offer={offer}
                  isBestMatch={offer.id === bestMatchId}
                  isAccepted={liveRequest?.acceptedOfferId === offer.id}
                  onViewDetails={(offerId) =>
                    router.push({
                      pathname: "/offer-details",
                      params: { offerId, requestId: requestId ?? "" },
                    })
                  }
                />
              ))}
            </>
          )}
          <View style={{ height: insets.bottom + 100 }} />
        </View>
      </ScrollView>
    </View>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: string;
  title: string;
  body: string;
  action?: { label: string; onPress: () => void };
}) {
  return (
    <View style={emptyStyles.wrap}>
      <View style={emptyStyles.iconCircle}>
        <Feather name={icon as any} size={28} color={Colors.light.mutedForeground} />
      </View>
      <Text style={emptyStyles.title}>{title}</Text>
      <Text style={emptyStyles.body}>{body}</Text>
      {action && (
        <Pressable style={emptyStyles.btn} onPress={action.onPress}>
          <Text style={emptyStyles.btnText}>{action.label}</Text>
        </Pressable>
      )}
    </View>
  );
}

function WaitingState({
  requestedAt,
  onRefresh,
  onCancel,
}: {
  requestedAt: string | null;
  onRefresh: () => void;
  onCancel: () => void;
}) {
  return (
    <View style={emptyStyles.wrap}>
      <View style={emptyStyles.iconCircle}>
        <Feather name="clock" size={28} color={Colors.light.primary} />
      </View>
      <Text style={emptyStyles.title}>Waiting for offers</Text>
      <Text style={emptyStyles.body}>
        Your request has been sent to matching businesses nearby. Offers will appear here when businesses respond.
      </Text>
      {requestedAt && (
        <Text style={emptyStyles.meta}>Sent {requestedAt}</Text>
      )}
      <ActivityIndicator color={Colors.light.primary} style={{ marginBottom: 12 }} />
      <Pressable style={emptyStyles.btn} onPress={onRefresh}>
        <Text style={emptyStyles.btnText}>Refresh</Text>
      </Pressable>
      <Pressable style={emptyStyles.cancelBtn} onPress={onCancel}>
        <Text style={emptyStyles.cancelText}>Cancel request</Text>
      </Pressable>
    </View>
  );
}

const emptyStyles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    paddingVertical: 40,
    paddingHorizontal: 24,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: Colors.light.card,
    borderWidth: 1,
    borderColor: Colors.light.border,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  title: {
    fontSize: 17,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
    textAlign: "center",
    marginBottom: 8,
  },
  body: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    textAlign: "center",
    lineHeight: 21,
    marginBottom: 20,
  },
  meta: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    marginBottom: 16,
  },
  btn: {
    backgroundColor: Colors.light.primary,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 28,
    marginBottom: 10,
  },
  btnText: {
    color: "#fff",
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  cancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 20,
  },
  cancelText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
});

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
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
    backgroundColor: Colors.light.background,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: Colors.light.navy,
  },
  mapWrap: {
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 4,
  },
  filtersRow: {
    backgroundColor: Colors.light.background,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  filtersScroll: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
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
  offersList: {
    padding: 16,
    gap: 12,
  },
  lastUpdated: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    textAlign: "center",
    marginBottom: 4,
  },
});
