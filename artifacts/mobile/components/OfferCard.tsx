import React from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from "react-native-reanimated";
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
  onAccept,
  onViewDetails,
  accepting,
}: OfferCardProps) {
  const colors = useColors();
  const scale = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handleAccept = async () => {
    if (!onAccept || accepting) return;
    scale.value = withSpring(0.97, {}, () => { scale.value = withSpring(1); });
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onAccept(offer.id);
  };

  const formatEta = (minutes: number) => {
    if (minutes < 60) return `${minutes} min`;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  };

  return (
    <AnimatedPressable
      onPress={() => onViewDetails?.(offer.id)}
      style={[
        animStyle,
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: isAccepted ? colors.primary : isBestMatch ? colors.primary + "40" : colors.border,
        },
      ]}
    >
      {isBestMatch && !isAccepted && (
        <View style={[styles.bestBadge, { backgroundColor: colors.primary }]}>
          <Text style={styles.bestText}>Best Match</Text>
        </View>
      )}
      <View style={styles.top}>
        <View style={[styles.avatar, { backgroundColor: colors.primary + "18" }]}>
          <Text style={[styles.avatarText, { color: colors.primary }]}>
            {offer.businessName.charAt(0)}
          </Text>
        </View>
        <View style={styles.nameBlock}>
          <View style={styles.nameRow}>
            <Text style={[styles.businessName, { color: colors.foreground }]} numberOfLines={1}>
              {offer.businessName}
            </Text>
            {offer.isVerified && (
              <Feather name="check-circle" size={14} color={colors.primary} />
            )}
          </View>
          <View style={styles.ratingRow}>
            <Feather name="star" size={11} color="#FFB020" />
            <Text style={[styles.ratingText, { color: colors.mutedForeground }]}>
              {" "}{offer.rating.toFixed(1)} · {offer.reviewCount} reviews
            </Text>
          </View>
        </View>
        {isAccepted && (
          <View style={[styles.acceptedBadge, { backgroundColor: colors.primary + "18" }]}>
            <Text style={[styles.acceptedText, { color: colors.primary }]}>Accepted</Text>
          </View>
        )}
      </View>

      <Text style={[styles.message, { color: colors.mutedForeground }]} numberOfLines={2}>
        {offer.message}
      </Text>

      <View style={[styles.divider, { backgroundColor: colors.border }]} />

      <View style={styles.footer}>
        <View>
          <Text style={[styles.price, { color: colors.foreground }]}>
            QAR {offer.price}
          </Text>
          <View style={styles.etaRow}>
            <Feather name="clock" size={11} color={colors.mutedForeground} />
            <Text style={[styles.eta, { color: colors.mutedForeground }]}>
              {" "}{formatEta(offer.etaMinutes)}
            </Text>
          </View>
        </View>
        {!isAccepted && onAccept && (
          <Pressable
            onPress={handleAccept}
            disabled={accepting}
            style={[styles.acceptBtn, { backgroundColor: colors.primary }]}
          >
            {accepting ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Text style={styles.acceptBtnText}>Accept</Text>
            )}
          </Pressable>
        )}
        {!isAccepted && onViewDetails && !onAccept && (
          <Pressable
            onPress={() => onViewDetails(offer.id)}
            style={[styles.viewBtn, { borderColor: colors.primary }]}
          >
            <Text style={[styles.viewBtnText, { color: colors.primary }]}>View Offer</Text>
          </Pressable>
        )}
      </View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1.5,
    gap: 12,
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
  top: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
  },
  nameBlock: {
    flex: 1,
    gap: 3,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  businessName: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    flex: 1,
  },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  ratingText: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  acceptedBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 100,
  },
  acceptedText: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
  },
  message: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    lineHeight: 20,
  },
  divider: {
    height: 1,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  price: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
  },
  etaRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 2,
  },
  eta: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  acceptBtn: {
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 100,
    alignItems: "center",
    minWidth: 88,
  },
  acceptBtnText: {
    color: "#fff",
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  viewBtn: {
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 100,
    borderWidth: 1.5,
    alignItems: "center",
  },
  viewBtnText: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
});
