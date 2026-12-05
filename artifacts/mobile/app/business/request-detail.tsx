import React, { useMemo, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useBusiness } from "@/context/BusinessContext";
import { useI18n } from "@/context/I18nContext";
import type { Translations } from "@/i18n/en";

const DARK = {
  bg: "#0B132B",
  card: "#13213D",
  border: "#1E3055",
  text: "#FFFFFF",
  muted: "#8A94A6",
  primary: "#FF5A1F",
  amber: "#FFB020",
  success: "#22C55E",
  blue: "#246BFD",
  danger: "#EF4444",
  inputBg: "#0F1C34",
};

const URGENCY_COLORS: Record<string, string> = {
  emergency: "#EF4444",
  high: "#FFB020",
  medium: "#246BFD",
  low: "#22C55E",
};

function timeAgo(iso: string, nt: Translations["notifications"]): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return nt.timeJustNow;
  if (m < 60) return nt.timeAgoMin(m);
  const h = Math.floor(m / 60);
  if (h < 24) return nt.timeAgoHour(h);
  return nt.timeAgoDay(Math.floor(h / 24));
}

function SendOfferModal({
  visible,
  currency,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  currency: string;
  onClose: () => void;
  onSubmit: (data: { price: number; arrivalMinutes: number; message: string; services: string[] }) => void;
}) {
  const { t } = useI18n();
  const [price, setPrice] = useState("");
  const [arrival, setArrival] = useState("");
  const [message, setMessage] = useState("");
  const [services, setServices] = useState("");
  const [sending, setSending] = useState(false);

  // Accept a comma as the decimal separator, as some locales' numeric keyboards type one.
  const priceValue = Number(price.trim().replace(",", "."));
  // The API stores arrival time as whole minutes.
  const arrivalValue = Math.round(Number(arrival.trim().replace(",", ".")));
  const canSubmit =
    Number.isFinite(priceValue) && priceValue > 0 && Number.isFinite(arrivalValue) && arrivalValue > 0;

  const handleSend = async () => {
    if (!canSubmit || sending) return;
    setSending(true);
    try {
      await onSubmit({
        price: priceValue,
        arrivalMinutes: arrivalValue,
        message: message.trim(),
        services: services
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setPrice("");
      setArrival("");
      setMessage("");
      setServices("");
      onClose();
    } catch (err) {
      // Keep the modal open with what was typed, so the business can fix it and retry.
      Alert.alert(t.common.error, err instanceof Error && err.message ? err.message : t.common.retry);
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent statusBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <View style={offerModal.overlay}>
          <View style={offerModal.sheet}>
            <View style={offerModal.handle} />
            <View style={offerModal.header}>
              <Text style={offerModal.title}>{t.business.sendOfferModal}</Text>
              <Pressable onPress={onClose}>
                <Feather name="x" size={20} color={DARK.muted} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <View style={offerModal.content}>
                <Field label={`${t.business.priceLabel} (${currency})`} required>
                  <TextInput
                    style={offerModal.input}
                    value={price}
                    onChangeText={setPrice}
                    placeholder={t.business.pricePlaceholder}
                    placeholderTextColor={DARK.muted}
                    keyboardType="numeric"
                  />
                </Field>

                <Field label={t.business.arrivalTime} required>
                  <TextInput
                    style={offerModal.input}
                    value={arrival}
                    onChangeText={setArrival}
                    placeholder={t.business.arrivalPlaceholder}
                    placeholderTextColor={DARK.muted}
                    keyboardType="numeric"
                  />
                </Field>

                <Field label={t.business.messageLabel}>
                  <TextInput
                    style={[offerModal.input, offerModal.textarea]}
                    value={message}
                    onChangeText={setMessage}
                    placeholder={t.business.messageModalPlaceholder}
                    placeholderTextColor={DARK.muted}
                    multiline
                    numberOfLines={3}
                    textAlignVertical="top"
                    maxLength={300}
                  />
                </Field>

                <Field label={t.business.includedServicesLabel}>
                  <TextInput
                    style={offerModal.input}
                    value={services}
                    onChangeText={setServices}
                    placeholder={t.business.servicesPlaceholder}
                    placeholderTextColor={DARK.muted}
                  />
                </Field>
              </View>
            </ScrollView>

            <Pressable
              style={[offerModal.sendBtn, (!canSubmit || sending) && offerModal.sendBtnDisabled]}
              onPress={handleSend}
              disabled={!canSubmit || sending}
            >
              <Feather name="send" size={16} color="#fff" />
              <Text style={offerModal.sendBtnText}>{sending ? t.business.sending : t.business.sendOffer}</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <View style={offerModal.field}>
      <Text style={offerModal.fieldLabel}>
        {label}
        {required && <Text style={{ color: DARK.primary }}> *</Text>}
      </Text>
      {children}
    </View>
  );
}

const offerModal = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: DARK.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 36,
    maxHeight: "90%",
    gap: 16,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: DARK.border,
    alignSelf: "center",
    marginBottom: 4,
  },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontSize: 18, fontFamily: "Inter_700Bold", color: DARK.text },
  content: { gap: 16 },
  field: { gap: 6 },
  fieldLabel: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: DARK.text },
  input: {
    backgroundColor: DARK.inputBg,
    borderWidth: 1,
    borderColor: DARK.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: DARK.text,
  },
  textarea: { height: 80, paddingTop: 11 },
  sendBtn: {
    backgroundColor: DARK.primary,
    borderRadius: 14,
    paddingVertical: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 4,
  },
  sendBtnDisabled: { opacity: 0.4 },
  sendBtnText: { fontSize: 16, fontFamily: "Inter_700Bold", color: "#fff" },
});

export default function RequestDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { business, sendOffer, declineRequest, matchingRequests } = useBusiness();
  const { t, isRTL } = useI18n();
  const [showOfferModal, setShowOfferModal] = useState(false);

  const req = useMemo(() => matchingRequests.find((r) => r.id === id), [matchingRequests, id]);

  if (!req) {
    return (
      <View style={[styles.container, { paddingTop: insets.top, alignItems: "center", justifyContent: "center" }]}>
        <Text style={{ color: DARK.muted, fontFamily: "Inter_400Regular" }}>{t.business.requestNotFound}</Text>
        <Pressable onPress={() => router.back()} style={{ marginTop: 16 }}>
          <Text style={{ color: DARK.primary, fontFamily: "Inter_500Medium" }}>{t.business.goBack}</Text>
        </Pressable>
      </View>
    );
  }

  const urgencyColor = URGENCY_COLORS[req.urgency] ?? DARK.muted;

  const handleDecline = () => {
    Alert.alert(
      t.business.declineTitle,
      t.business.declineBody,
      [
        { text: t.common.cancel, style: "cancel" },
        {
          text: t.business.declineBtn,
          style: "destructive",
          onPress: async () => {
            await declineRequest(req.id);
            router.back();
          },
        },
      ]
    );
  };

  const handleSendOffer = async (data: {
    price: number;
    arrivalMinutes: number;
    message: string;
    services: string[];
  }) => {
    await sendOffer(req.id, data, req.summary || req.userMessage);
    Alert.alert(t.business.offerSentTitle, t.business.offerSentBody);
    router.back();
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable style={styles.backBtn} onPress={() => router.back()}>
          <Feather name={isRTL ? "arrow-right" : "arrow-left"} size={20} color={DARK.text} />
        </Pressable>
        <Text style={styles.headerTitle}>{t.business.requestDetailTitle}</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        {/* Urgency + type badges */}
        <View style={styles.badgeRow}>
          <View style={[styles.pill, { backgroundColor: urgencyColor + "22" }]}>
            <Text style={[styles.pillText, { color: urgencyColor }]}>
              {req.urgency.charAt(0).toUpperCase() + req.urgency.slice(1)}
            </Text>
          </View>
          <View style={[styles.pill, { backgroundColor: DARK.primary + "22" }]}>
            <Text style={[styles.pillText, { color: DARK.primary }]}>{req.serviceType}</Text>
          </View>
          <Text style={styles.timeText}>{timeAgo(req.createdAt, t.notifications)}</Text>
        </View>

        {/* Description */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t.business.customerDescription}</Text>
          <Text style={styles.description}>{req.userMessage}</Text>
          {req.summary && req.summary !== req.userMessage && (
            <>
              <Text style={[styles.cardTitle, { marginTop: 8 }]}>{t.business.aiSummary}</Text>
              <Text style={styles.description}>{req.summary}</Text>
            </>
          )}
        </View>

        {/* Details grid */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t.business.detailsSection}</Text>
          <View style={styles.detailGrid}>
            <DetailItem icon="tag" label={t.business.categoryLabel} value={req.serviceType} />
            <DetailItem icon="alert-triangle" label={t.business.urgencyLabel} value={req.urgency} valueColor={urgencyColor} />
            <DetailItem icon="map-pin" label={t.business.locationLabel} value={t.business.approximateLocation} />
            <DetailItem icon="clock" label={t.business.postedLabel} value={timeAgo(req.createdAt, t.notifications)} />
            <DetailItem icon="tag" label={t.business.offersReceived} value={String(req.offers.length)} />
          </View>
        </View>

        {/* Action buttons */}
        <Pressable
          style={styles.primaryBtn}
          onPress={() => setShowOfferModal(true)}
        >
          <Feather name="send" size={18} color="#fff" />
          <Text style={styles.primaryBtnText}>{t.business.sendOffer}</Text>
        </Pressable>

        <Pressable style={styles.declineBtn} onPress={handleDecline}>
          <Feather name="x-circle" size={18} color={DARK.danger} />
          <Text style={styles.declineBtnText}>{t.business.declineTitle}</Text>
        </Pressable>

        <View style={{ height: 40 }} />
      </ScrollView>

      <SendOfferModal
        visible={showOfferModal}
        currency={business?.currency ?? "QAR"}
        onClose={() => setShowOfferModal(false)}
        onSubmit={handleSendOffer}
      />
    </View>
  );
}

function DetailItem({
  icon,
  label,
  value,
  valueColor,
}: {
  icon: any;
  label: string;
  value: string;
  valueColor?: string;
}) {
  return (
    <View style={styles.detailItem}>
      <View style={styles.detailIconWrap}>
        <Feather name={icon} size={14} color={DARK.muted} />
      </View>
      <View>
        <Text style={styles.detailLabel}>{label}</Text>
        <Text style={[styles.detailValue, valueColor ? { color: valueColor } : {}]}>{value}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: DARK.bg },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 14,
    paddingTop: 8,
  },
  backBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: DARK.text,
  },
  scroll: { padding: 16, gap: 14 },
  badgeRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  pill: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  timeText: { fontSize: 12, fontFamily: "Inter_400Regular", color: DARK.muted, marginLeft: "auto" },
  card: {
    backgroundColor: DARK.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: DARK.border,
    padding: 16,
    gap: 10,
  },
  cardTitle: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: DARK.muted },
  description: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: DARK.text,
    lineHeight: 24,
  },
  detailGrid: { gap: 12 },
  detailItem: { flexDirection: "row", alignItems: "center", gap: 12 },
  detailIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: DARK.bg,
    alignItems: "center",
    justifyContent: "center",
  },
  detailLabel: { fontSize: 11, fontFamily: "Inter_400Regular", color: DARK.muted },
  detailValue: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: DARK.text },
  primaryBtn: {
    backgroundColor: DARK.primary,
    borderRadius: 14,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryBtnText: { fontSize: 16, fontFamily: "Inter_700Bold", color: "#fff" },
  declineBtn: {
    borderWidth: 1,
    borderColor: DARK.danger + "44",
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  declineBtnText: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: DARK.danger },
});
