/**
 * Terms of Use acceptance screen.
 *
 * Apple Guideline 1.2 requires that users explicitly agree to Terms before
 * accessing user-generated-content features. This screen is shown once per
 * terms version. When TERMS_VERSION changes, users see it again.
 *
 * On acceptance:
 *  1. POSTs to /api/terms/accept for a durable, user-bound audit record.
 *  2. Updates the in-memory gate only after the server confirms acceptance.
 */
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import Colors from "@/constants/colors";
import Logo from "@/components/common/Logo";
import { useTermsAcceptance } from "@/context/TermsContext";

export default function TermsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { acceptTerms } = useTermsAcceptance();
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const C = Colors.dark;

  const handleContinue = async () => {
    if (!agreed) return;
    setLoading(true);
    setSaveError(null);
    try {
      await acceptTerms();
      router.replace("/" as any);
    } catch (err) {
      console.error("TERMS_ACCEPT_FAILED", err);
      setSaveError(
        "We couldn't save your agreement. Check your connection and try again.",
      );
      Alert.alert(
        "Couldn't save your agreement",
        "Check your connection and try again. You won't be moved forward until your agreement is saved.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: C.background, paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 32 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.logoRow}>
          <Logo size={36} />
          <Text style={[styles.brand, { color: C.text }]}>Torchy</Text>
        </View>

        <Text style={[styles.heading, { color: C.text }]}>Terms of Use</Text>

        {/* Zero-tolerance summary */}
        <View style={[styles.summaryBox, { backgroundColor: C.card, borderColor: C.border }]}>
          <Text style={[styles.summaryText, { color: C.text }]}>
            By using Torchy, you agree not to post, send, upload, or share abusive,
            threatening, hateful, sexually explicit, illegal, fraudulent, harassing, or
            otherwise objectionable content. Torchy has zero tolerance for abusive users
            or objectionable content. Accounts and content that violate these rules may
            be removed or suspended.
          </Text>
        </View>

        {/* What our guidelines cover */}
        <Text style={[styles.sectionTitle, { color: C.text }]}>Community Standards</Text>
        <View style={[styles.card, { backgroundColor: C.card, borderColor: C.border }]}>
          {[
            "No harassment, bullying, or targeted abuse",
            "No threats or incitement to violence",
            "No hate speech or discriminatory content",
            "No sexually explicit or pornographic material",
            "No scams, fraud, or deceptive practices",
            "No illegal activity or solicitation",
            "No impersonation of others",
            "No spam or unsolicited promotions",
            "No sharing of others' private information",
          ].map((item, i) => (
            <View key={i} style={[styles.bulletRow, i > 0 && { borderTopWidth: 1, borderTopColor: C.border }]}>
              <Feather name="check" size={14} color={C.primary} style={{ marginTop: 1 }} />
              <Text style={[styles.bulletText, { color: C.mutedForeground }]}>{item}</Text>
            </View>
          ))}
        </View>

        {/* Legal links */}
        <View style={styles.linksRow}>
          <Pressable onPress={() => Linking.openURL("https://torchy.app/terms")}>
            <Text style={[styles.linkText, { color: C.primary }]}>Terms of Use</Text>
          </Pressable>
          <Text style={[styles.linkSep, { color: C.mutedForeground }]}>·</Text>
          <Pressable onPress={() => Linking.openURL("https://torchy.app/privacy")}>
            <Text style={[styles.linkText, { color: C.primary }]}>Privacy Policy</Text>
          </Pressable>
          <Text style={[styles.linkSep, { color: C.mutedForeground }]}>·</Text>
          <Pressable onPress={() => router.push("/community-guidelines" as any)}>
            <Text style={[styles.linkText, { color: C.primary }]}>Community Guidelines</Text>
          </Pressable>
        </View>

        {/* Checkbox */}
        <Pressable style={styles.checkRow} onPress={() => setAgreed((v) => !v)}>
          <View style={[
            styles.checkbox,
            { borderColor: agreed ? C.primary : C.border, backgroundColor: agreed ? C.primary : "transparent" },
          ]}>
            {agreed && <Feather name="check" size={12} color="#fff" />}
          </View>
          <Text style={[styles.checkLabel, { color: C.text }]}>
            I agree to the Terms of Use and Community Guidelines.
          </Text>
        </Pressable>

        {/* Continue button */}
        <Pressable
          style={[
            styles.continueBtn,
            { backgroundColor: agreed ? C.primary : C.border, opacity: loading ? 0.7 : 1 },
          ]}
          onPress={handleContinue}
          disabled={!agreed || loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.continueBtnText}>Continue</Text>
          )}
        </Pressable>
        {saveError ? (
          <Text accessibilityRole="alert" style={styles.errorText}>
            {saveError}
          </Text>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 24, gap: 16 },
  logoRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 32, marginBottom: 8 },
  brand: { fontSize: 20, fontFamily: "Inter_700Bold" },
  heading: { fontSize: 28, fontFamily: "Inter_700Bold" },
  summaryBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
  },
  summaryText: { fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 22 },
  sectionTitle: { fontSize: 15, fontFamily: "Inter_600SemiBold", marginBottom: -8 },
  card: { borderRadius: 14, borderWidth: 1, overflow: "hidden" },
  bulletRow: { flexDirection: "row", gap: 10, paddingHorizontal: 16, paddingVertical: 12 },
  bulletText: { flex: 1, fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 20 },
  linksRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    justifyContent: "center",
  },
  linkText: { fontSize: 13, fontFamily: "Inter_500Medium" },
  linkSep: { fontSize: 13 },
  checkRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  checkLabel: { flex: 1, fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 22 },
  continueBtn: {
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
    marginTop: 4,
    marginBottom: 8,
  },
  continueBtnText: { color: "#fff", fontSize: 16, fontFamily: "Inter_600SemiBold" },
  errorText: {
    color: "#FCA5A5",
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    lineHeight: 19,
    textAlign: "center",
  },
});
