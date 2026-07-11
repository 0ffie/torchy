import React, { useEffect, useState } from "react";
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
import { useRouter } from "expo-router";
import { useProfile } from "@/context/ProfileContext";
import { useAuth } from "@/context/AuthContext";
import { buildApiClient } from "@/lib/api";
import type { PaymentMethod } from "@/context/ProfileContext";
import Colors from "@/constants/colors";

const ICONS: Record<PaymentMethod["type"], string> = {
  card: "credit-card",
  apple_pay: "smartphone",
  google_pay: "smartphone",
  cash: "dollar-sign",
};

const TYPE_LABELS: Record<PaymentMethod["type"], string> = {
  card: "Card",
  apple_pay: "Apple Pay",
  google_pay: "Google Pay",
  cash: "Cash on completion",
};

interface PaymentRecord {
  id: string;
  jobId: string;
  amount: number;
  currency: string;
  status: "pending" | "paid" | "failed" | "refunded";
  createdAt: string;
}

const STATUS_COLORS: Record<PaymentRecord["status"], string> = {
  pending: "#FFB020",
  paid: "#22C55E",
  failed: "#EF4444",
  refunded: "#8A94A6",
};

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default function PaymentMethodsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { paymentMethods, addPaymentMethod, removePaymentMethod, setDefaultPaymentMethod } = useProfile();
  const { accessToken } = useAuth();
  const [showAddModal, setShowAddModal] = useState(false);
  const [paymentHistory, setPaymentHistory] = useState<PaymentRecord[]>([]);

  useEffect(() => {
    if (!accessToken) return;
    const api = buildApiClient(accessToken);
    api.get<PaymentRecord[]>("/payments").then(setPaymentHistory).catch(() => {});
  }, [accessToken]);

  const hasCash = paymentMethods.some((p) => p.type === "cash");

  const handleAddCash = async () => {
    await addPaymentMethod({ type: "cash", isDefault: paymentMethods.length === 0 });
    setShowAddModal(false);
  };

  const handleRemove = (id: string) => {
    Alert.alert("Remove payment method", "Remove this payment method?", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => removePaymentMethod(id) },
    ]);
  };

  const displayName = (pm: PaymentMethod) => {
    if (pm.type === "card" && pm.last4) return `${pm.brand ?? "Card"} ···· ${pm.last4}`;
    return TYPE_LABELS[pm.type];
  };

  const displaySub = (pm: PaymentMethod) => {
    if (pm.type === "card" && pm.expiryMonth && pm.expiryYear)
      return `Expires ${pm.expiryMonth}/${pm.expiryYear}`;
    if (pm.type === "cash") return "Pay directly to the provider";
    return "";
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={22} color={Colors.light.navy} />
        </Pressable>
        <Text style={styles.headerTitle}>Payment Methods</Text>
        <Pressable onPress={() => setShowAddModal(true)} style={styles.addBtn}>
          <Feather name="plus" size={20} color={Colors.light.primary} />
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 }]}
      >
        {paymentMethods.length === 0 ? (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Feather name="credit-card" size={28} color={Colors.light.primary} />
            </View>
            <Text style={styles.emptyTitle}>No payment methods</Text>
            <Text style={styles.emptyText}>Add a payment method to speed up checkout.</Text>
            <Pressable
              onPress={() => setShowAddModal(true)}
              style={({ pressed }) => [styles.addFirstBtn, { opacity: pressed ? 0.85 : 1 }]}
            >
              <Feather name="plus" size={16} color="#fff" />
              <Text style={styles.addFirstBtnText}>Add payment method</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.card}>
            {paymentMethods.map((pm, i) => (
              <View key={pm.id} style={[styles.pmRow, i < paymentMethods.length - 1 && styles.pmBorder]}>
                <View style={[styles.pmIcon, { backgroundColor: Colors.light.primary + "15" }]}>
                  <Feather name={ICONS[pm.type] as any} size={18} color={Colors.light.primary} />
                </View>
                <Pressable
                  style={styles.pmContent}
                  onPress={() => !pm.isDefault && setDefaultPaymentMethod(pm.id)}
                >
                  <View style={styles.pmTopRow}>
                    <Text style={styles.pmName}>{displayName(pm)}</Text>
                    {pm.isDefault && (
                      <View style={styles.defaultBadge}>
                        <Text style={styles.defaultBadgeText}>Default</Text>
                      </View>
                    )}
                  </View>
                  {displaySub(pm) ? <Text style={styles.pmSub}>{displaySub(pm)}</Text> : null}
                  {!pm.isDefault && (
                    <Text style={styles.setDefaultHint}>Tap to set as default</Text>
                  )}
                </Pressable>
                <Pressable onPress={() => handleRemove(pm.id)} style={styles.removeBtn}>
                  <Feather name="trash-2" size={16} color="#EF4444" />
                </Pressable>
              </View>
            ))}
          </View>
        )}

        <View style={styles.noteCard}>
          <Feather name="lock" size={14} color={Colors.light.mutedForeground} />
          <Text style={styles.noteText}>
            Full card numbers are never stored. Card payments will be enabled in a future update.
          </Text>
        </View>

        {/* Payment History */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Payment History</Text>
        </View>

        <View style={styles.card}>
          {paymentHistory.length === 0 ? (
            <View style={styles.historyEmpty}>
              <Feather name="clock" size={22} color={Colors.light.mutedForeground} />
              <Text style={styles.historyEmptyText}>No payment history yet</Text>
            </View>
          ) : (
            paymentHistory.map((p, i) => (
              <View key={p.id} style={[styles.historyRow, i > 0 && styles.historyBorder]}>
                <View style={[styles.historyIcon, { backgroundColor: STATUS_COLORS[p.status] + "18" }]}>
                  <Feather
                    name={p.status === "paid" ? "check-circle" : p.status === "failed" ? "x-circle" : "clock"}
                    size={16}
                    color={STATUS_COLORS[p.status]}
                  />
                </View>
                <View style={styles.historyInfo}>
                  <Text style={styles.historyTitle}>Job #{p.jobId}</Text>
                  <Text style={styles.historyTime}>{timeAgo(p.createdAt)}</Text>
                </View>
                <View style={styles.historyRight}>
                  <Text style={styles.historyAmount}>
                    {p.currency} {p.amount.toFixed(2)}
                  </Text>
                  <View style={[styles.statusBadge, { backgroundColor: STATUS_COLORS[p.status] + "18" }]}>
                    <Text style={[styles.statusText, { color: STATUS_COLORS[p.status] }]}>
                      {p.status.charAt(0).toUpperCase() + p.status.slice(1)}
                    </Text>
                  </View>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      <Modal visible={showAddModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowAddModal(false)} />
          <View style={[styles.modalSheet, { paddingBottom: insets.bottom + 20 }]}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Add payment method</Text>

            {!hasCash && (
              <Pressable
                onPress={handleAddCash}
                style={({ pressed }) => [styles.optionRow, { opacity: pressed ? 0.8 : 1 }]}
              >
                <View style={[styles.optionIcon, { backgroundColor: Colors.light.primary + "15" }]}>
                  <Feather name="dollar-sign" size={20} color={Colors.light.primary} />
                </View>
                <View style={styles.optionContent}>
                  <Text style={styles.optionLabel}>Cash on completion</Text>
                  <Text style={styles.optionSub}>Pay directly to the provider</Text>
                </View>
                <Feather name="chevron-right" size={16} color={Colors.light.mutedForeground} />
              </Pressable>
            )}

            <Pressable style={[styles.optionRow, styles.optionDisabled]}>
              <View style={[styles.optionIcon, { backgroundColor: Colors.light.input }]}>
                <Feather name="credit-card" size={20} color={Colors.light.mutedForeground} />
              </View>
              <View style={styles.optionContent}>
                <Text style={[styles.optionLabel, { color: Colors.light.mutedForeground }]}>Credit or debit card</Text>
                <Text style={styles.optionSub}>Coming soon</Text>
              </View>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.light.background },
  header: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 20, paddingBottom: 14, paddingTop: 12, gap: 14,
    borderBottomWidth: 1, borderBottomColor: Colors.light.border,
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: Colors.light.card, alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderColor: Colors.light.border,
  },
  headerTitle: { flex: 1, fontSize: 17, fontFamily: "Inter_700Bold", color: Colors.light.navy },
  addBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  scroll: { padding: 20, gap: 16 },
  card: {
    backgroundColor: Colors.light.card, borderRadius: 16,
    borderWidth: 1, borderColor: Colors.light.border, overflow: "hidden",
  },
  pmRow: { flexDirection: "row", alignItems: "center", padding: 14, gap: 12 },
  pmBorder: { borderBottomWidth: 1, borderBottomColor: Colors.light.border },
  pmIcon: { width: 40, height: 40, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  pmContent: { flex: 1, gap: 2 },
  pmTopRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  pmName: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: Colors.light.navy },
  defaultBadge: {
    backgroundColor: Colors.light.primary + "18", borderRadius: 100,
    paddingHorizontal: 8, paddingVertical: 2,
  },
  defaultBadgeText: { fontSize: 10, fontFamily: "Inter_600SemiBold", color: Colors.light.primary },
  pmSub: { fontSize: 12, fontFamily: "Inter_400Regular", color: Colors.light.mutedForeground },
  setDefaultHint: { fontSize: 11, fontFamily: "Inter_400Regular", color: Colors.light.primary },
  removeBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  empty: { alignItems: "center", paddingTop: 60, gap: 14 },
  emptyIcon: {
    width: 64, height: 64, borderRadius: 32,
    backgroundColor: Colors.light.primary + "15", alignItems: "center", justifyContent: "center",
  },
  emptyTitle: { fontSize: 18, fontFamily: "Inter_700Bold", color: Colors.light.navy },
  emptyText: {
    fontSize: 14, fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground, textAlign: "center", lineHeight: 22,
  },
  addFirstBtn: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: Colors.light.primary, borderRadius: 14,
    paddingHorizontal: 24, paddingVertical: 13, marginTop: 8,
  },
  addFirstBtnText: { color: "#fff", fontSize: 15, fontFamily: "Inter_600SemiBold" },
  noteCard: {
    flexDirection: "row", alignItems: "flex-start", gap: 8,
    backgroundColor: Colors.light.card, borderRadius: 12,
    padding: 14, borderWidth: 1, borderColor: Colors.light.border,
  },
  noteText: { flex: 1, fontSize: 12, fontFamily: "Inter_400Regular", color: Colors.light.mutedForeground, lineHeight: 18 },
  sectionHeader: { paddingTop: 4 },
  sectionTitle: { fontSize: 16, fontFamily: "Inter_700Bold", color: Colors.light.navy },
  historyEmpty: { alignItems: "center", paddingVertical: 28, gap: 8 },
  historyEmptyText: { fontSize: 14, fontFamily: "Inter_400Regular", color: Colors.light.mutedForeground },
  historyRow: { flexDirection: "row", alignItems: "center", padding: 14, gap: 12 },
  historyBorder: { borderTopWidth: 1, borderTopColor: Colors.light.border },
  historyIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  historyInfo: { flex: 1, gap: 3 },
  historyTitle: { fontSize: 13, fontFamily: "Inter_600SemiBold", color: Colors.light.navy },
  historyTime: { fontSize: 11, fontFamily: "Inter_400Regular", color: Colors.light.mutedForeground },
  historyRight: { alignItems: "flex-end", gap: 4 },
  historyAmount: { fontSize: 14, fontFamily: "Inter_700Bold", color: Colors.light.navy },
  statusBadge: { borderRadius: 100, paddingHorizontal: 8, paddingVertical: 2 },
  statusText: { fontSize: 10, fontFamily: "Inter_600SemiBold" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalSheet: {
    backgroundColor: Colors.light.card, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: 24, gap: 12,
  },
  modalHandle: {
    width: 40, height: 4, borderRadius: 2,
    backgroundColor: Colors.light.border, alignSelf: "center", marginBottom: 8,
  },
  modalTitle: { fontSize: 18, fontFamily: "Inter_700Bold", color: Colors.light.navy, marginBottom: 4 },
  optionRow: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: Colors.light.input, borderRadius: 14,
    padding: 14, gap: 12, borderWidth: 1, borderColor: Colors.light.border,
  },
  optionDisabled: { opacity: 0.5 },
  optionIcon: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  optionContent: { flex: 1, gap: 2 },
  optionLabel: { fontSize: 15, fontFamily: "Inter_600SemiBold", color: Colors.light.navy },
  optionSub: { fontSize: 12, fontFamily: "Inter_400Regular", color: Colors.light.mutedForeground },
});
