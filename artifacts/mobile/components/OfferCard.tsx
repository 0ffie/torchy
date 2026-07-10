import React from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  ActivityIndicator,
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
  onAccept?: (offerId: string) => void;
  accepting?: boolean;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export default function OfferCard({ offer, isAccepted, onAccept, accepting }: OfferCardProps) {
  const colors = useColors();
  const scale = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handleAccept = async () => {
    if (!onAccept || accepting) return;
    scale.value = withSpring(0.97, {}, () => {
      scale.value = withSpring(1);
    });
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onAccept(offer.id);
  };

  const formatEta = (minutes: number) => {
    if (minutes < 60) return `${minutes} min`;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  };

  const stars = Math.round(offer.rating * 2) / 2;

  return (
    <AnimatedPressable style={[animStyle, styles.card, { backgroundColor: colors.card, borderColor: isAccepted ? colors.primary : colors.border }]}>
      <View style={styles.header}>
        <View style={styles.businessInfo}>
          <View style={[styles.avatar, { backgroundColor: colors.primary + "20" }]}>
            <Text style={[styles.avatarText, { color: colors.primary }]}>
              {offer.businessName.charAt(0).toUpperCase()}
            </Text>
          </View>
          <View style={styles.nameBlock}>
            <View style={styles.nameRow}>
              <Text style={[styles.businessName, { color: colors.foreground }]} numberOfLines={1}>
                {offer.businessName}
              </Text>
              {offer.isVerified && (
                <Feather name="check-circle" size={14} color={colors.primary} style={styles.verifiedIcon} />
              )}
            </View>
            <View style={styles.ratingRow}>
              <Feather name="star" size={12} color="#F59E0B" />
              <Text style={[styles.ratingText, { color: colors.mutedForeground }]}>
                {" "}{offer.rating.toFixed(1)} · {offer.reviewCount} reviews
              </Text>
            </View>
          </View>
        </View>
        {isAccepted && (
          <View style={[styles.acceptedBadge, { backgroundColor: colors.primary + "20" }]}>
            <Text style={[styles.acceptedText, { color: colors.primary }]}>Accepted</Text>
          </View>
        )}
      </View>

      <Text style={[styles.offerMessage, { color: colors.mutedForeground }]}>
        {offer.message}
      </Text>

      <View style={[styles.divider, { backgroundColor: colors.border }]} />

      <View style={styles.footer}>
        <View style={styles.priceBlock}>
          <Text style={[styles.price, { color: colors.foreground }]}>
            ${offer.price.toFixed(0)}
          </Text>
          <View style={styles.etaChip}>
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
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  businessInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
  },
  nameBlock: {
    flex: 1,
    gap: 2,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  businessName: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    flex: 1,
  },
  verifiedIcon: {},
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
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  offerMessage: {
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
  priceBlock: {
    gap: 4,
  },
  price: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
  },
  etaChip: {
    flexDirection: "row",
    alignItems: "center",
  },
  eta: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  acceptBtn: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 100,
    minWidth: 88,
    alignItems: "center",
  },
  acceptBtnText: {
    color: "#fff",
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
});
