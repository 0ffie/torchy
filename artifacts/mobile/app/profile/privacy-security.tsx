import React, { useState } from "react";
import { Alert, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useProfile } from "@/context/ProfileContext";
import { useTorchy } from "@/context/TorchyContext";
import Colors from "@/constants/colors";

export default function PrivacySecurityScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { clearProfile } = useProfile();
  const { clearMessages } = useTorchy();
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const handleDeleteAccount = async () => {
    setShowDeleteModal(false);
    await clearProfile();
    await clearMessages();
    router.replace("/onboarding" as any);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={22} color={Colors.light.navy} />
        </Pressable>
        <Text style={styles.headerTitle}>Privacy & Security</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 }]}
      >
        <View style={styles.sectionGroup}>
          <Text style={styles.sectionLabel}>SAFETY</Text>
          <View style={styles.card}>
            <Pressable
              onPress={() => router.push("/profile/blocked-users" as any)}
              style={({ pressed }) => [styles.row, { opacity: pressed ? 0.8 : 1 }]}
            >
              <View style={[styles.iconWrap, { backgroundColor: Colors.light.primary + "15" }]}>
                <Feather name="user-x" size={18} color={Colors.light.primary} />
              </View>
              <Text style={styles.rowLabel}>Blocked Users</Text>
              <Feather name="chevron-right" size={16} color={Colors.light.mutedForeground} />
            </Pressable>
          </View>
        </View>

        <View style={styles.sectionGroup}>
          <Text style={styles.sectionLabel}>PERMISSIONS</Text>
          <View style={styles.card}>
            <Pressable
              onPress={() => Linking.openSettings()}
              style={({ pressed }) => [styles.row, { opacity: pressed ? 0.8 : 1 }]}
            >
              <View style={[styles.iconWrap, { backgroundColor: Colors.light.primary + "15" }]}>
                <Feather name="sliders" size={18} color={Colors.light.primary} />
              </View>
              <Text style={styles.rowLabel}>Manage app permissions</Text>
              <Feather name="chevron-right" size={16} color={Colors.light.mutedForeground} />
            </Pressable>
          </View>
        </View>

        <View style={styles.sectionGroup}>
          <Text style={styles.sectionLabel}>LEGAL</Text>
          <View style={styles.card}>
            <Pressable
              onPress={() => Linking.openURL("https://torchy.app/privacy")}
              style={({ pressed }) => [styles.row, { opacity: pressed ? 0.8 : 1 }]}
            >
              <View style={[styles.iconWrap, { backgroundColor: Colors.light.input }]}>
                <Feather name="file-text" size={18} color={Colors.light.mutedForeground} />
              </View>
              <Text style={styles.rowLabel}>Privacy policy</Text>
              <Feather name="chevron-right" size={16} color={Colors.light.mutedForeground} />
            </Pressable>
            <View style={styles.borderTop}>
              <Pressable
                onPress={() => Linking.openURL("https://torchy.app/terms")}
                style={({ pressed }) => [styles.row, { opacity: pressed ? 0.8 : 1 }]}
              >
                <View style={[styles.iconWrap, { backgroundColor: Colors.light.input }]}>
                  <Feather name="shield" size={18} color={Colors.light.mutedForeground} />
                </View>
                <Text style={styles.rowLabel}>Terms and conditions</Text>
                <Feather name="chevron-right" size={16} color={Colors.light.mutedForeground} />
              </Pressable>
            </View>
          </View>
        </View>

        <View style={styles.sectionGroup}>
          <Text style={styles.sectionLabel}>DANGER ZONE</Text>
          <View style={styles.card}>
            <Pressable
              onPress={() => setShowDeleteModal(true)}
              style={({ pressed }) => [styles.row, { opacity: pressed ? 0.8 : 1 }]}
            >
              <View style={[styles.iconWrap, { backgroundColor: "#EF444415" }]}>
                <Feather name="trash-2" size={18} color="#EF4444" />
              </View>
              <Text style={[styles.rowLabel, { color: "#EF4444" }]}>Delete account</Text>
              <Feather name="chevron-right" size={16} color="#EF4444" />
            </Pressable>
          </View>
          <Text style={styles.note}>
            Deleting your account removes all local data from this device. This action cannot be undone.
          </Text>
        </View>
      </ScrollView>

      <Modal visible={showDeleteModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowDeleteModal(false)} />
          <View style={[styles.modalSheet, { paddingBottom: insets.bottom + 20 }]}>
            <View style={styles.modalHandle} />
            <View style={styles.modalIconWrap}>
              <Feather name="alert-triangle" size={28} color="#EF4444" />
            </View>
            <Text style={styles.modalTitle}>Delete account?</Text>
            <Text style={styles.modalBody}>
              This will permanently remove your profile, addresses, requests, conversations, and all settings from this device. This action cannot be undone.
            </Text>
            <Pressable
              onPress={handleDeleteAccount}
              style={({ pressed }) => [styles.deleteBtn, { opacity: pressed ? 0.85 : 1 }]}
            >
              <Text style={styles.deleteBtnText}>Delete my account</Text>
            </Pressable>
            <Pressable
              onPress={() => setShowDeleteModal(false)}
              style={({ pressed }) => [styles.cancelBtn, { opacity: pressed ? 0.8 : 1 }]}
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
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
  headerTitle: { fontSize: 17, fontFamily: "Inter_700Bold", color: Colors.light.navy },
  scroll: { padding: 20, gap: 8 },
  sectionGroup: { gap: 8, marginBottom: 8 },
  sectionLabel: {
    fontSize: 11, fontFamily: "Inter_600SemiBold",
    color: Colors.light.mutedForeground, letterSpacing: 1, paddingLeft: 4,
  },
  card: {
    backgroundColor: Colors.light.card, borderRadius: 16,
    borderWidth: 1, borderColor: Colors.light.border, overflow: "hidden",
  },
  iconWrap: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  row: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 16, paddingVertical: 14, gap: 12,
  },
  borderTop: { borderTopWidth: 1, borderTopColor: Colors.light.border },
  rowLabel: { flex: 1, fontSize: 15, fontFamily: "Inter_500Medium", color: Colors.light.navy },
  note: {
    fontSize: 12, fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground, paddingHorizontal: 4, lineHeight: 18,
  },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalSheet: {
    backgroundColor: Colors.light.card, borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: 24, alignItems: "center", gap: 12,
  },
  modalHandle: {
    width: 40, height: 4, borderRadius: 2,
    backgroundColor: Colors.light.border, marginBottom: 8,
  },
  modalIconWrap: {
    width: 64, height: 64, borderRadius: 32,
    backgroundColor: "#EF444415", alignItems: "center", justifyContent: "center",
  },
  modalTitle: { fontSize: 20, fontFamily: "Inter_700Bold", color: Colors.light.navy },
  modalBody: {
    fontSize: 14, fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground, textAlign: "center", lineHeight: 22,
  },
  deleteBtn: {
    width: "100%", backgroundColor: "#EF4444",
    borderRadius: 14, paddingVertical: 15, alignItems: "center", marginTop: 8,
  },
  deleteBtnText: { color: "#fff", fontSize: 16, fontFamily: "Inter_600SemiBold" },
  cancelBtn: {
    width: "100%", backgroundColor: Colors.light.input,
    borderRadius: 14, paddingVertical: 15, alignItems: "center",
  },
  cancelBtnText: { fontSize: 16, fontFamily: "Inter_500Medium", color: Colors.light.navy },
});
