import React, { useMemo, useState } from "react";
import {
  Alert,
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
import { PaymentStatusBadge } from "@/components/common/PaymentStatusBadge";
import Colors from "@/constants/colors";

function timeAgo(iso: string): string {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export default function OfferDetailsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { offerId, requestId } = useLocalSearchParams<{
    offerId: string;
    requestId: string;
  }>();
  const { requests, acceptOffer, findOrCreateConversation } = useTorchy();
  const [showModal, setShowModal] = useState(false);
  const [acceptedJobId, setAcceptedJobId] = useState<string | null>(null);

  const liveRequest = requests.find((r) => r.id === requestId);
  const liveOffer = liveRequest?.offers.find((o) => o.id === offerId);
  const isAccepted = liveRequest?.acceptedOfferId === offerId;
  const isUnavailable =
    liveRequest?.status === "cancelled" ||
    liveRequest?.status === "expired" ||
    (liveOffer?.status !== undefined && liveOffer.status !== "pending" && !isAccepted);

  const whyChoose = useMemo(() => {
    if (!liveOffer) return [];
    const items: { icon: string; label: string }[] = [];
    if (liveOffer.isVerified) items.push({ icon: "shield", label: "Verified business" });
    if (liveOffer.etaMinutes > 0 && liveOffer.etaMinutes <= 30)
      items.push({ icon: "zap", label: "Fast response" });
    if (liveOffer.reviewCount > 0 && liveOffer.rating >= 4.5)
      items.push({ icon: "star", label: "Highly rated" });
    items.push({ icon: "dollar-sign", label: "Transparent pricing" });
    return items;
  }, [liveOffer]);

  const handleAccept = async () => {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setShowModal(false);
    let jobId = "";
    if (liveRequest && offerId && liveOffer) {
      try {
        const result = await acceptOffer(liveRequest.id, offerId);
        jobId = result?.jobId ?? "";
        if (jobId) setAcceptedJobId(jobId);
      } catch (error) {
        Alert.alert(
          "Offer unavailable",
          error instanceof Error ? error.message : "This request or offer is no longer active.",
        );
        return;
      }
      findOrCreateConversation({
        requestId: liveRequest.id,
        offerId,
        providerName: liveOffer.businessName,
        serviceType: liveRequest.serviceType,
        isVerified: liveOffer.isVerified,
      });
    }
    router.push({
      pathname: "/tracking",
      params: { requestId: requestId ?? "", offerId: offerId ?? "", jobId },
    });
  };

  const handleChat = () => {
    router.push({
      pathname: "/chat",
      params: { offerId, otherPartyName: liveOffer?.businessName ?? "Provider" },
    } as any);
  };

  // ── Error state: offer not found ──────────────────────────────────────────
  if (!liveOffer) {
    return (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Feather name="arrow-left" size={22} color={Colors.light.navy} />
          </Pressable>
          <Text style={styles.headerTitle}>Offer Details</Text>
        </View>
        <View style={styles.errorWrap}>
          <View style={styles.errorIcon}>
            <Feather name="alert-circle" size={32} color={Colors.light.mutedForeground} />
          </View>
          <Text style={styles.errorTitle}>Offer not found</Text>
          <Text style={styles.errorBody}>
            This offer may have expired or been withdrawn. Go back to see available offers.
          </Text>
          <Pressable style={styles.errorBtn} onPress={() => router.back()}>
            <Text style={styles.errorBtnText}>Back to offers</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const currency = liveOffer.currency ?? "QAR";
  const hasReviews = liveOffer.reviewCount > 0;
  const initials = liveOffer.businessName.slice(0, 2).toUpperCase();
  const includedServices = liveOffer.services ?? [];

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={22} color={Colors.light.navy} />
        </Pressable>
        <Text style={styles.headerTitle}>Offer Details</Text>
        {liveOffer.createdAt && (
          <Text style={styles.headerMeta}>{timeAgo(liveOffer.createdAt)}</Text>
        )}
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        {/* Provider card */}
        <View style={styles.providerCard}>
          <View style={[styles.avatar, { backgroundColor: Colors.light.primary + "18" }]}>
            <Text style={[styles.avatarText, { color: Colors.light.primary }]}>
              {initials}
            </Text>
          </View>
          <View style={styles.providerInfo}>
            <View style={styles.nameRow}>
              <Text style={styles.providerName}>{liveOffer.businessName}</Text>
              {liveOffer.isVerified && (
                <Feather name="check-circle" size={16} color={Colors.light.primary} />
              )}
            </View>
            <View style={styles.metaRow}>
              {hasReviews ? (
                <>
                  <Feather name="star" size={13} color="#FFB020" />
                  <Text style={styles.metaText}>
                    {" "}
                    {liveOffer.rating.toFixed(1)} · {liveOffer.reviewCount} review
                    {liveOffer.reviewCount !== 1 ? "s" : ""}
                  </Text>
                </>
              ) : (
                <Text style={[styles.metaText, { fontFamily: "Inter_500Medium" }]}>
                  New business
                </Text>
              )}
            </View>
          </View>
        </View>

        {/* Price / ETA card */}
        <View style={styles.priceCard}>
          <View style={styles.priceBlock}>
            <Text style={styles.priceCurrency}>{currency}</Text>
            <Text style={styles.priceValue}>{liveOffer.price}</Text>
          </View>
          <View style={styles.etaBlock}>
            <Feather name="clock" size={18} color={Colors.light.primary} />
            {liveOffer.etaMinutes > 0 ? (
              <>
                <Text style={styles.etaValue}>{liveOffer.etaMinutes} min</Text>
                <Text style={styles.etaLabel}>estimated arrival</Text>
              </>
            ) : (
              <Text style={styles.etaLabel}>Arrival time not provided</Text>
            )}
          </View>
        </View>

        {/* Provider message */}
        {liveOffer.message ? (
          <View style={styles.messageCard}>
            <View style={styles.messageAvatar}>
              <Text style={styles.messageAvatarText}>{initials.charAt(0)}</Text>
            </View>
            <View style={styles.messageBubble}>
              <Text style={styles.messageText}>{liveOffer.message}</Text>
            </View>
          </View>
        ) : null}

        {/* What's included */}
        {includedServices.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>What's included</Text>
            <View style={styles.sectionCard}>
              {includedServices.map((item, i) => (
                <View
                  key={i}
                  style={[
                    styles.includedRow,
                    i < includedServices.length - 1 && styles.includedBorder,
                  ]}
                >
                  <View style={styles.checkCircle}>
                    <Feather name="check" size={12} color={Colors.light.success} />
                  </View>
                  <Text style={styles.includedText}>{item}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Why choose */}
        {whyChoose.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Why choose this provider</Text>
            <View style={styles.whyGrid}>
              {whyChoose.map((item, i) => (
                <View key={i} style={styles.whyCard}>
                  <Feather name={item.icon as any} size={18} color={Colors.light.primary} />
                  <Text style={styles.whyText}>{item.label}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Accepted state */}
        {isAccepted && (
          <View style={styles.acceptedBanner}>
            <View style={styles.acceptedTopRow}>
              <Feather name="check-circle" size={18} color={Colors.light.success} />
              <Text style={styles.acceptedText}>You accepted this offer</Text>
            </View>
            <PaymentStatusBadge status="pending" size="sm" />
            {acceptedJobId && (
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: "/payment" as any,
                    params: { jobId: acceptedJobId },
                  })
                }
                style={({ pressed }) => [styles.payNowLink, { opacity: pressed ? 0.7 : 1 }]}
              >
                <Feather name="credit-card" size={13} color={Colors.light.primary} />
                <Text style={styles.payNowLinkText}>Choose payment method</Text>
              </Pressable>
            )}
          </View>
        )}

        {isUnavailable && !isAccepted && (
          <View style={styles.unavailableBanner}>
            <Feather name="alert-circle" size={18} color={Colors.light.mutedForeground} />
            <Text style={styles.unavailableText}>
              This offer is kept for your history, but it can no longer be accepted.
            </Text>
          </View>
        )}

        <View style={{ height: 140 }} />
      </ScrollView>

      {/* Bottom actions */}
      {!isAccepted && !isUnavailable && (
        <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 12 }]}>
          <Pressable
            onPress={() => setShowModal(true)}
            style={({ pressed }) => [styles.acceptBtn, { opacity: pressed ? 0.88 : 1 }]}
          >
            <Text style={styles.acceptBtnText}>Accept Offer</Text>
          </Pressable>
          <Pressable
            onPress={handleChat}
            style={({ pressed }) => [styles.chatBtn, { opacity: pressed ? 0.88 : 1 }]}
          >
            <Feather name="message-circle" size={18} color={Colors.light.navy} />
            <Text style={styles.chatBtnText}>Chat First</Text>
          </Pressable>
        </View>
      )}

      {/* Confirm modal */}
      <Modal visible={showModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowModal(false)} />
          <View style={[styles.modalSheet, { paddingBottom: insets.bottom + 20 }]}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Confirm Booking</Text>

            <View style={styles.modalRow}>
              <Text style={styles.modalLabel}>Provider</Text>
              <Text style={styles.modalValue}>{liveOffer.businessName}</Text>
            </View>
            <View style={styles.modalRow}>
              <Text style={styles.modalLabel}>Total Price</Text>
              <Text style={[styles.modalValue, { color: Colors.light.primary, fontFamily: "Inter_700Bold" }]}>
                {currency} {liveOffer.price}
              </Text>
            </View>
            {liveOffer.etaMinutes > 0 && (
              <View style={styles.modalRow}>
                <Text style={styles.modalLabel}>Est. Arrival</Text>
                <Text style={styles.modalValue}>{liveOffer.etaMinutes} minutes</Text>
              </View>
            )}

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
    flex: 1,
    fontSize: 17,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  headerMeta: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  scroll: {
    padding: 20,
  },
  errorWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
  },
  errorIcon: {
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
  errorTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
    marginBottom: 8,
  },
  errorBody: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    textAlign: "center",
    lineHeight: 21,
    marginBottom: 24,
  },
  errorBtn: {
    backgroundColor: Colors.light.primary,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 28,
  },
  errorBtnText: {
    color: "#fff",
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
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
    fontSize: 20,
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
    flexShrink: 1,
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
  acceptedBanner: {
    backgroundColor: Colors.light.success + "12",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.light.success + "30",
    marginBottom: 16,
    gap: 10,
  },
  unavailableBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: Colors.light.input,
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  unavailableText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    fontFamily: "Inter_500Medium",
    color: Colors.light.mutedForeground,
  },
  acceptedTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  acceptedText: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.success,
  },
  payNowLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 2,
  },
  payNowLinkText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.primary,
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
