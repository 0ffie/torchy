import React, { useState } from "react";
import {
  Modal,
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
import { MOCK_OFFERS, OFFER_WHY_CHOOSE } from "@/data/offers";
import Colors from "@/constants/colors";

export default function OfferDetailsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { offerId, requestId } = useLocalSearchParams<{ offerId: string; requestId: string }>();
  const { requests, acceptOffer, findOrCreateConversation } = useTorchy();
  const [showModal, setShowModal] = useState(false);

  const mockOffer = MOCK_OFFERS.find((o) => o.id === offerId) ?? MOCK_OFFERS[0];
  const liveRequest = requests.find((r) => r.id === requestId);
  const liveOffer = liveRequest?.offers.find((o) => o.id === offerId);

  const displayOffer = {
    businessName: liveOffer?.businessName ?? mockOffer.provider.name,
    rating: liveOffer?.rating ?? mockOffer.provider.rating,
    reviewCount: liveOffer?.reviewCount ?? mockOffer.provider.reviewCount,
    price: liveOffer?.price ?? mockOffer.price,
    currency: mockOffer.currency,
    etaMinutes: liveOffer?.etaMinutes ?? mockOffer.etaMinutes,
    isVerified: liveOffer?.isVerified ?? mockOffer.provider.isVerified,
    distance: mockOffer.provider.distance,
    message: liveOffer?.message ?? mockOffer.message,
    included: mockOffer.included,
  };

  const handleAccept = async () => {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setShowModal(false);
    if (liveRequest && offerId) {
      acceptOffer(liveRequest.id, offerId);
      findOrCreateConversation({
        requestId: liveRequest.id,
        offerId,
        providerName: displayOffer.businessName,
        serviceType: liveRequest.serviceType,
        isVerified: displayOffer.isVerified,
      });
    }
    router.push({ pathname: "/tracking", params: { requestId: requestId ?? "demo", offerId: offerId ?? mockOffer.id } });
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={22} color={Colors.light.navy} />
        </Pressable>
        <Text style={styles.headerTitle}>Offer Details</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {/* Provider top */}
        <View style={styles.providerCard}>
          <View style={[styles.avatar, { backgroundColor: Colors.light.primary + "18" }]}>
            <Text style={[styles.avatarText, { color: Colors.light.primary }]}>
              {displayOffer.businessName.charAt(0)}
            </Text>
          </View>
          <View style={styles.providerInfo}>
            <View style={styles.nameRow}>
              <Text style={styles.providerName}>{displayOffer.businessName}</Text>
              {displayOffer.isVerified && (
                <Feather name="check-circle" size={16} color={Colors.light.primary} />
              )}
            </View>
            <View style={styles.metaRow}>
              <Feather name="star" size={13} color="#FFB020" />
              <Text style={styles.metaText}>
                {" "}{displayOffer.rating.toFixed(1)} · {displayOffer.reviewCount} reviews · {displayOffer.distance}
              </Text>
            </View>
          </View>
        </View>

        {/* Price / ETA */}
        <View style={styles.priceCard}>
          <View style={styles.priceBlock}>
            <Text style={styles.priceCurrency}>{displayOffer.currency}</Text>
            <Text style={styles.priceValue}>{displayOffer.price}</Text>
          </View>
          <View style={styles.etaBlock}>
            <Feather name="clock" size={18} color={Colors.light.primary} />
            <Text style={styles.etaValue}>{displayOffer.etaMinutes} minutes</Text>
            <Text style={styles.etaLabel}>estimated arrival</Text>
          </View>
        </View>

        {/* Provider message */}
        <View style={styles.messageCard}>
          <View style={styles.messageAvatar}>
            <Text style={styles.messageAvatarText}>{displayOffer.businessName.charAt(0)}</Text>
          </View>
          <View style={styles.messageBubble}>
            <Text style={styles.messageText}>{displayOffer.message}</Text>
          </View>
        </View>

        {/* What's included */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>What's included</Text>
          <View style={styles.sectionCard}>
            {displayOffer.included.map((item, i) => (
              <View key={i} style={[styles.includedRow, i < displayOffer.included.length - 1 && styles.includedBorder]}>
                <View style={styles.checkCircle}>
                  <Feather name="check" size={12} color={Colors.light.success} />
                </View>
                <Text style={styles.includedText}>{item}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Why choose */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Why choose this provider</Text>
          <View style={styles.whyGrid}>
            {OFFER_WHY_CHOOSE.map((item, i) => (
              <View key={i} style={styles.whyCard}>
                <Feather name={item.icon as any} size={18} color={Colors.light.primary} />
                <Text style={styles.whyText}>{item.label}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={{ height: 140 }} />
      </ScrollView>

      {/* Bottom actions */}
      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 12 }]}>
        <Pressable
          onPress={() => setShowModal(true)}
          style={({ pressed }) => [styles.acceptBtn, { opacity: pressed ? 0.88 : 1 }]}
        >
          <Text style={styles.acceptBtnText}>Accept Offer</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            if (liveRequest && offerId) {
              findOrCreateConversation({
                requestId: liveRequest.id,
                offerId,
                providerName: displayOffer.businessName,
                serviceType: liveRequest.serviceType,
                isVerified: displayOffer.isVerified,
              });
            }
            router.push({ pathname: "/tracking", params: { requestId, offerId, chatMode: "true" } });
          }}
          style={({ pressed }) => [styles.chatBtn, { opacity: pressed ? 0.88 : 1 }]}
        >
          <Feather name="message-circle" size={18} color={Colors.light.navy} />
          <Text style={styles.chatBtnText}>Chat First</Text>
        </Pressable>
      </View>

      {/* Confirm modal */}
      <Modal visible={showModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowModal(false)} />
          <View style={[styles.modalSheet, { paddingBottom: insets.bottom + 20 }]}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Confirm Booking</Text>

            <View style={styles.modalRow}>
              <Text style={styles.modalLabel}>Provider</Text>
              <Text style={styles.modalValue}>{displayOffer.businessName}</Text>
            </View>
            <View style={styles.modalRow}>
              <Text style={styles.modalLabel}>Total Price</Text>
              <Text style={[styles.modalValue, { color: Colors.light.primary, fontFamily: "Inter_700Bold" }]}>
                {displayOffer.currency} {displayOffer.price}
              </Text>
            </View>
            <View style={styles.modalRow}>
              <Text style={styles.modalLabel}>Est. Arrival</Text>
              <Text style={styles.modalValue}>{displayOffer.etaMinutes} minutes</Text>
            </View>
            <View style={styles.modalRow}>
              <Text style={styles.modalLabel}>Payment</Text>
              <Text style={styles.modalValue}>Cash on completion</Text>
            </View>

            <Pressable
              onPress={handleAccept}
              style={({ pressed }) => [styles.confirmBtn, { opacity: pressed ? 0.88 : 1 }]}
            >
              <Text style={styles.confirmBtnText}>Confirm Booking</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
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
    gap: 14,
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
  headerTitle: {
    fontSize: 17,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  scroll: {
    padding: 20,
  },
  providerCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: Colors.light.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.light.border,
    marginBottom: 14,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 22,
    fontFamily: "Inter_700Bold",
  },
  providerInfo: {
    flex: 1,
    gap: 5,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  providerName: {
    fontSize: 17,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  metaText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  priceCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.light.card,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.light.border,
    marginBottom: 14,
  },
  priceBlock: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 4,
  },
  priceCurrency: {
    fontSize: 16,
    fontFamily: "Inter_500Medium",
    color: Colors.light.mutedForeground,
  },
  priceValue: {
    fontSize: 40,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  etaBlock: {
    alignItems: "flex-end",
    gap: 2,
  },
  etaValue: {
    fontSize: 17,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  etaLabel: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  messageCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginBottom: 24,
  },
  messageAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.light.primary + "18",
    alignItems: "center",
    justifyContent: "center",
  },
  messageAvatarText: {
    fontSize: 14,
    fontFamily: "Inter_700Bold",
    color: Colors.light.primary,
  },
  messageBubble: {
    flex: 1,
    backgroundColor: Colors.light.card,
    borderRadius: 16,
    borderTopLeftRadius: 4,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  messageText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.navy,
    lineHeight: 22,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 16,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
    marginBottom: 12,
  },
  sectionCard: {
    backgroundColor: Colors.light.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.light.border,
    overflow: "hidden",
  },
  includedRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  includedBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.light.success + "18",
    alignItems: "center",
    justifyContent: "center",
  },
  includedText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.navy,
  },
  whyGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  whyCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: Colors.light.card,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  whyText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: Colors.light.navy,
  },
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.light.card,
    borderTopWidth: 1,
    borderTopColor: Colors.light.border,
    paddingTop: 14,
    paddingHorizontal: 20,
    gap: 10,
  },
  acceptBtn: {
    backgroundColor: Colors.light.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
  },
  acceptBtnText: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  chatBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 14,
    paddingVertical: 14,
    borderWidth: 1.5,
    borderColor: Colors.light.border,
  },
  chatBtnText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.navy,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: Colors.light.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.light.border,
    alignSelf: "center",
    marginBottom: 24,
  },
  modalTitle: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
    marginBottom: 20,
  },
  modalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  modalLabel: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  modalValue: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: Colors.light.navy,
  },
  confirmBtn: {
    backgroundColor: Colors.light.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
    marginTop: 20,
  },
  confirmBtnText: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
});
