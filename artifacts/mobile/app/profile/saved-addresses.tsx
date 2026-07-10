import React, { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useProfile } from "@/context/ProfileContext";
import type { SavedAddress } from "@/context/ProfileContext";
import Colors from "@/constants/colors";

const LABELS = ["Home", "Work", "Other"];

const EMPTY_FORM = { label: "Home", addressLine1: "", city: "", country: "Qatar", isDefault: false };

export default function SavedAddressesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { addresses, addAddress, updateAddress, deleteAddress, setDefaultAddress } = useProfile();

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowModal(true);
  };

  const openEdit = (addr: SavedAddress) => {
    setEditingId(addr.id);
    setForm({ label: addr.label, addressLine1: addr.addressLine1, city: addr.city, country: addr.country, isDefault: addr.isDefault });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.addressLine1.trim()) {
      Alert.alert("Required", "Please enter an address.");
      return;
    }
    if (editingId) {
      await updateAddress(editingId, form);
    } else {
      await addAddress(form);
    }
    setShowModal(false);
  };

  const handleDelete = (id: string) => {
    Alert.alert("Delete address", "Remove this saved address?", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => deleteAddress(id) },
    ]);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={22} color={Colors.light.navy} />
        </Pressable>
        <Text style={styles.headerTitle}>Saved Addresses</Text>
        <Pressable onPress={openAdd} style={styles.addBtn}>
          <Feather name="plus" size={20} color={Colors.light.primary} />
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 }]}
      >
        {addresses.length === 0 ? (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Feather name="map-pin" size={28} color={Colors.light.primary} />
            </View>
            <Text style={styles.emptyTitle}>No saved addresses</Text>
            <Text style={styles.emptyText}>Save your home and work locations for faster requests.</Text>
            <Pressable
              onPress={openAdd}
              style={({ pressed }) => [styles.addFirstBtn, { opacity: pressed ? 0.85 : 1 }]}
            >
              <Feather name="plus" size={16} color="#fff" />
              <Text style={styles.addFirstBtnText}>Add address</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.card}>
            {addresses.map((addr, i) => (
              <View key={addr.id} style={[styles.addrRow, i < addresses.length - 1 && styles.addrBorder]}>
                <View style={[styles.addrIcon, { backgroundColor: Colors.light.primary + "15" }]}>
                  <Feather name="map-pin" size={16} color={Colors.light.primary} />
                </View>
                <Pressable style={styles.addrContent} onPress={() => openEdit(addr)}>
                  <View style={styles.addrTopRow}>
                    <Text style={styles.addrLabel}>{addr.label}</Text>
                    {addr.isDefault && (
                      <View style={styles.defaultBadge}>
                        <Text style={styles.defaultBadgeText}>Default</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.addrLine}>{addr.addressLine1}</Text>
                  <Text style={styles.addrCity}>{addr.city}, {addr.country}</Text>
                </Pressable>
                <View style={styles.addrActions}>
                  {!addr.isDefault && (
                    <Pressable onPress={() => setDefaultAddress(addr.id)} style={styles.iconBtn}>
                      <Feather name="star" size={16} color={Colors.light.mutedForeground} />
                    </Pressable>
                  )}
                  <Pressable onPress={() => handleDelete(addr.id)} style={styles.iconBtn}>
                    <Feather name="trash-2" size={16} color="#EF4444" />
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      <Modal visible={showModal} transparent animationType="slide">
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View style={styles.modalOverlay}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowModal(false)} />
            <View style={[styles.modalSheet, { paddingBottom: insets.bottom + 20 }]}>
              <View style={styles.modalHandle} />
              <Text style={styles.modalTitle}>{editingId ? "Edit address" : "Add address"}</Text>

              <Text style={styles.modalSectionLabel}>LABEL</Text>
              <View style={styles.labelRow}>
                {LABELS.map((l) => (
                  <Pressable
                    key={l}
                    onPress={() => setForm((f) => ({ ...f, label: l }))}
                    style={[styles.labelChip, form.label === l && styles.labelChipActive]}
                  >
                    <Text style={[styles.labelChipText, form.label === l && styles.labelChipTextActive]}>{l}</Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.modalSectionLabel}>ADDRESS</Text>
              <TextInput
                style={styles.modalInput}
                value={form.addressLine1}
                onChangeText={(v) => setForm((f) => ({ ...f, addressLine1: v }))}
                placeholder="Street address"
                placeholderTextColor={Colors.light.mutedForeground}
              />
              <TextInput
                style={styles.modalInput}
                value={form.city}
                onChangeText={(v) => setForm((f) => ({ ...f, city: v }))}
                placeholder="City"
                placeholderTextColor={Colors.light.mutedForeground}
              />
              <TextInput
                style={styles.modalInput}
                value={form.country}
                onChangeText={(v) => setForm((f) => ({ ...f, country: v }))}
                placeholder="Country"
                placeholderTextColor={Colors.light.mutedForeground}
              />

              <Pressable
                onPress={() => setForm((f) => ({ ...f, isDefault: !f.isDefault }))}
                style={styles.defaultToggle}
              >
                <View style={[styles.checkbox, form.isDefault && styles.checkboxChecked]}>
                  {form.isDefault && <Feather name="check" size={12} color="#fff" />}
                </View>
                <Text style={styles.defaultToggleText}>Set as default address</Text>
              </Pressable>

              <Pressable
                onPress={handleSave}
                style={({ pressed }) => [styles.saveBtn, { opacity: pressed ? 0.85 : 1 }]}
              >
                <Text style={styles.saveBtnText}>Save address</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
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
  scroll: { padding: 20 },
  card: {
    backgroundColor: Colors.light.card, borderRadius: 16,
    borderWidth: 1, borderColor: Colors.light.border, overflow: "hidden",
  },
  addrRow: { flexDirection: "row", alignItems: "center", padding: 14, gap: 12 },
  addrBorder: { borderBottomWidth: 1, borderBottomColor: Colors.light.border },
  addrIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  addrContent: { flex: 1, gap: 2 },
  addrTopRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  addrLabel: { fontSize: 14, fontFamily: "Inter_600SemiBold", color: Colors.light.navy },
  defaultBadge: {
    backgroundColor: Colors.light.primary + "18", borderRadius: 100,
    paddingHorizontal: 8, paddingVertical: 2,
  },
  defaultBadgeText: { fontSize: 10, fontFamily: "Inter_600SemiBold", color: Colors.light.primary },
  addrLine: { fontSize: 13, fontFamily: "Inter_400Regular", color: Colors.light.navy },
  addrCity: { fontSize: 12, fontFamily: "Inter_400Regular", color: Colors.light.mutedForeground },
  addrActions: { flexDirection: "row", gap: 4 },
  iconBtn: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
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
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalSheet: {
    backgroundColor: Colors.light.card, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: 24, gap: 10,
  },
  modalHandle: {
    width: 40, height: 4, borderRadius: 2,
    backgroundColor: Colors.light.border, alignSelf: "center", marginBottom: 8,
  },
  modalTitle: { fontSize: 18, fontFamily: "Inter_700Bold", color: Colors.light.navy, marginBottom: 4 },
  modalSectionLabel: {
    fontSize: 11, fontFamily: "Inter_600SemiBold",
    color: Colors.light.mutedForeground, letterSpacing: 1, marginTop: 8,
  },
  labelRow: { flexDirection: "row", gap: 8 },
  labelChip: {
    paddingHorizontal: 16, paddingVertical: 8, borderRadius: 100,
    backgroundColor: Colors.light.input, borderWidth: 1, borderColor: Colors.light.border,
  },
  labelChipActive: { backgroundColor: Colors.light.primary + "15", borderColor: Colors.light.primary },
  labelChipText: { fontSize: 13, fontFamily: "Inter_500Medium", color: Colors.light.mutedForeground },
  labelChipTextActive: { color: Colors.light.primary },
  modalInput: {
    backgroundColor: Colors.light.input, borderRadius: 10, borderWidth: 1,
    borderColor: Colors.light.border, paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 15, fontFamily: "Inter_400Regular", color: Colors.light.navy,
  },
  defaultToggle: { flexDirection: "row", alignItems: "center", gap: 10 },
  checkbox: {
    width: 22, height: 22, borderRadius: 6, borderWidth: 1.5,
    borderColor: Colors.light.border, alignItems: "center", justifyContent: "center",
  },
  checkboxChecked: { backgroundColor: Colors.light.primary, borderColor: Colors.light.primary },
  defaultToggleText: { fontSize: 14, fontFamily: "Inter_400Regular", color: Colors.light.navy },
  saveBtn: {
    backgroundColor: Colors.light.primary, borderRadius: 14,
    paddingVertical: 15, alignItems: "center", marginTop: 8,
  },
  saveBtnText: { color: "#fff", fontSize: 16, fontFamily: "Inter_600SemiBold" },
});
