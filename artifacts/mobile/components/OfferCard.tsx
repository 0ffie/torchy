import React, { useRef } from "react";
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useColors } from "@/hooks/useColors";
import type { BusinessOffer } from "@/context/TorchyContext";

interface OfferCardProps {
  offer: BusinessOffer;
  isAccepted?: boolean;
  isBestMatch?: boolean;
  onAccept?: (offerId: string) => void;
  onViewDetails?: (offerId: string) => void;
  accepting?: boolean;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export default function OfferCard({
  offer,
  isAccepted,
  isBestMatch,
  onViewDetails,
}: OfferCardProps) {
  const colors = useColors();
  const scale = useRef(new Animated.Value(1)).current;

  const handleViewOffer = async () => {
    scale.stopAnimation();
    Animated.sequence([
      Animated.spring(scale, {
        toValue: 0.98,
        stiffness: 100,
        damping: 10,
        mass: 1,
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        stiffness: 100,
        damping: 10,
        mass: 1,
        useNativeDriver: true,
      }),
    ]).start();
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onViewDetails?.(offer.id);
  };

  const currency = offer.currency ?? "QAR";
  const hasReviews = offer.reviewCount > 0;

  return (
    <AnimatedPressable
      onPress={handleViewOffer}
      style={[
        { transform: [{ scale }] },
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: isBestMatch ? colors.primary + "35" : colors.border,
        },
      ]}
    >
      {isBestMatch && !isAccepted && (
        <View style={[styles.bestBadge, { backgroundColor: colors.primary }]}>
          <Text style={styles.bestText}>Best Match</Text>
        </View>
      )}

      <View style={styles.row}>
        {/* Avatar */}
        <View style={[styles.avatar, { backgroundColor: "#246BFD18" }]}>
          <Text style={[styles.avatarText, { color: "#246BFD" }]}>
            {offer.businessName.slice(0, 2).toUpperCase()}
          </Text>
        </View>

        {/* Main info */}
        <View style={styles.info}>
          {/* Name + Price row */}
          <View style={styles.namePrice}>
            <View style={styles.nameWrap}>
              <Text style={[styles.businessName, { color: colors.foreground }]} numberOfLines={1}>
                {offer.businessName}
              </Text>
              {offer.isVerified && (
                <Feather name="check-circle" size={14} color="#246BFD" />
              )}
            </View>
            <Text style={[styles.price, { color: colors.foreground }]}>
              {currency} {offer.price}
            </Text>
          </View>

          {/* Rating row */}
          <View style={styles.ratingRow}>
            {hasReviews ? (
              <>
                {[1, 2, 3, 4, 5].map((s) => (
                  <Feather
                    key={s}
                    name="star"
                    size={11}
                    color={s <= Math.round(offer.rating) ? "#FFB020" : colors.border}
                  />
                ))}
                <Text style={[styles.ratingText, { color: colors.mutedForeground }]}>
                  {" "}{offer.rating.toFixed(1)} ({offer.reviewCount})
                </Text>
              </>
            ) : (
              <Text style={[styles.ratingText, { color: colors.mutedForeground, fontFamily: "Inter_500Medium" }]}>
                New business
              </Text>
            )}
          </View>

          {/* ETA + View Offer button */}
          <View style={styles.etaAction}>
            <Text style={[styles.eta, { color: colors.mutedForeground }]}>
              {offer.etaMinutes > 0
                ? `Can arrive in ${offer.etaMinutes} min`
                : "Arrival time not provided"}
            </Text>
            {!isAccepted ? (
              <Pressable
                onPress={handleViewOffer}
                style={[styles.viewBtn, { borderColor: colors.primary }]}
              >
                <Text style={[styles.viewBtnText, { color: colors.primary }]}>
                  View Offer
                </Text>
              </Pressable>
            ) : (
              <View style={[styles.acceptedBadge, { backgroundColor: colors.success + "18" }]}>
                <Text style={[styles.acceptedText, { color: colors.success }]}>Accepted</Text>
              </View>
            )}
          </View>
        </View>
      </View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    overflow: "hidden",
  },
  bestBadge: {
    position: "absolute",
    top: 0,
    right: 0,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderBottomLeftRadius: 10,
  },
  bestText: {
    color: "#fff",
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  avatarText: {
    fontSize: 14,
    fontFamily: "Inter_700Bold",
  },
  info: {
    flex: 1,
    gap: 5,
  },
  namePrice: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  nameWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flex: 1,
    marginRight: 8,
  },
  businessName: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    flexShrink: 1,
  },
  price: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
  },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  ratingText: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  etaAction: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  eta: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    flex: 1,
    marginRight: 8,
  },
  viewBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: "center",
    minWidth: 80,
  },
  viewBtnText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  acceptedBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  acceptedText: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
});
