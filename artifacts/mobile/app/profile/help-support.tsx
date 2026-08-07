import React, { useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import Colors from "@/constants/colors";

const SUPPORT_EMAIL = "support@torchy.app";

const FAQ: { q: string; a: string }[] = [
  {
    q: "How does Torchy work?",
    a: "Describe your problem in plain language. Torchy's AI analyses it and broadcasts it to nearby providers who send real competitive offers in seconds.",
  },
  {
    q: "How are providers verified?",
    a: "Verified providers have passed identity and insurance checks. Look for the green verified badge on any offer card.",
  },
  {
    q: "What if I'm not happy with the service?",
    a: "You can rate the provider after the job. For serious issues, contact support and we'll investigate within 24 hours.",
  },
  {
    q: "Can I cancel a request?",
    a: "Yes. Open My Jobs, select the active job, and tap Cancel. Cancelling after a provider has started may incur a fee.",
  },
  {
    q: "How do I pay?",
    a: "Payment is processed directly with the provider on completion. Cash is always accepted; card support coming soon.",
  },
];

function FAQItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Pressable onPress={() => setOpen(!open)} style={styles.faqItem}>
      <View style={styles.faqTop}>
        <Text style={styles.faqQ}>{q}</Text>
        <Feather name={open ? "chevron-up" : "chevron-down"} size={16} color={Colors.light.mutedForeground} />
      </View>
      {open && <Text style={styles.faqA}>{a}</Text>}
    </Pressable>
  );
}

export default function HelpSupportScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const openEmail = (subject = "Torchy Support Request") =>
    Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`);

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={22} color={Colors.light.navy} />
        </Pressable>
        <Text style={styles.headerTitle}>Help & Safety</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 }]}
      >
        {/* ── Contact ──────────────────────────────────────────────────────── */}
        <View style={styles.sectionGroup}>
          <Text style={styles.sectionLabel}>CONTACT</Text>
          <View style={styles.card}>
            <Pressable
              onPress={() => openEmail()}
              style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.8 : 1 }]}
            >
              <View style={[styles.actionIcon, { backgroundColor: Colors.light.primary + "15" }]}>
                <Feather name="mail" size={18} color={Colors.light.primary} />
              </View>
              <View style={styles.actionContent}>
                <Text style={styles.actionLabel}>Contact Support</Text>
                <Text style={styles.actionSub}>{SUPPORT_EMAIL}</Text>
              </View>
              <Feather name="chevron-right" size={16} color={Colors.light.mutedForeground} />
            </Pressable>
          </View>
        </View>

        {/* ── Safety ───────────────────────────────────────────────────────── */}
        <View style={styles.sectionGroup}>
          <Text style={styles.sectionLabel}>SAFETY</Text>
          <View style={styles.card}>
            <Pressable
              onPress={() => router.push("/community-guidelines" as any)}
              style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.8 : 1 }]}
            >
              <View style={[styles.actionIcon, { backgroundColor: Colors.light.primary + "15" }]}>
                <Feather name="shield" size={18} color={Colors.light.primary} />
              </View>
              <Text style={styles.actionLabel}>Community Guidelines</Text>
              <Feather name="chevron-right" size={16} color={Colors.light.mutedForeground} />
            </Pressable>

            <View style={styles.rowBorderTop}>
              <Pressable
                onPress={() => openEmail("Report a Safety Issue")}
                style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.8 : 1 }]}
              >
                <View style={[styles.actionIcon, { backgroundColor: "#EF444415" }]}>
                  <Feather name="alert-triangle" size={18} color="#EF4444" />
                </View>
                <View style={styles.actionContent}>
                  <Text style={styles.actionLabel}>Report a Safety Issue</Text>
                  <Text style={styles.actionSub}>Contact our safety team</Text>
                </View>
                <Feather name="chevron-right" size={16} color={Colors.light.mutedForeground} />
              </Pressable>
            </View>
          </View>
        </View>

        {/* ── FAQ ──────────────────────────────────────────────────────────── */}
        <View style={styles.sectionGroup}>
          <Text style={styles.sectionLabel}>FREQUENTLY ASKED QUESTIONS</Text>
          <View style={styles.card}>
            {FAQ.map((item, i) => (
              <View key={i} style={i < FAQ.length - 1 ? styles.faqBorder : undefined}>
                <FAQItem q={item.q} a={item.a} />
              </View>
            ))}
          </View>
        </View>

        {/* ── Legal ────────────────────────────────────────────────────────── */}
        <View style={styles.sectionGroup}>
          <Text style={styles.sectionLabel}>LEGAL</Text>
          <View style={styles.card}>
            <Pressable
              onPress={() => Linking.openURL("https://torchy.app/terms")}
              style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.8 : 1 }]}
            >
              <View style={[styles.actionIcon, { backgroundColor: Colors.light.input }]}>
                <Feather name="file-text" size={18} color={Colors.light.mutedForeground} />
              </View>
              <Text style={styles.actionLabel}>Terms of Use</Text>
              <Feather name="chevron-right" size={16} color={Colors.light.mutedForeground} />
            </Pressable>
            <View style={styles.rowBorderTop}>
              <Pressable
                onPress={() => Linking.openURL("https://torchy.app/privacy")}
                style={({ pressed }) => [styles.actionRow, { opacity: pressed ? 0.8 : 1 }]}
              >
                <View style={[styles.actionIcon, { backgroundColor: Colors.light.input }]}>
                  <Feather name="shield" size={18} color={Colors.light.mutedForeground} />
                </View>
                <Text style={styles.actionLabel}>Privacy Policy</Text>
                <Feather name="chevron-right" size={16} color={Colors.light.mutedForeground} />
              </Pressable>
            </View>
          </View>
        </View>
      </ScrollView>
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
  actionRow: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 16, paddingVertical: 14, gap: 12,
  },
  rowBorderTop: { borderTopWidth: 1, borderTopColor: Colors.light.border },
  actionIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  actionContent: { flex: 1, gap: 2 },
  actionLabel: { fontSize: 15, fontFamily: "Inter_500Medium", color: Colors.light.navy },
  actionSub: { fontSize: 12, fontFamily: "Inter_400Regular", color: Colors.light.mutedForeground },
  faqItem: { paddingHorizontal: 16, paddingVertical: 14, gap: 8 },
  faqBorder: { borderBottomWidth: 1, borderBottomColor: Colors.light.border },
  faqTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  faqQ: { flex: 1, fontSize: 14, fontFamily: "Inter_500Medium", color: Colors.light.navy },
  faqA: { fontSize: 13, fontFamily: "Inter_400Regular", color: Colors.light.mutedForeground, lineHeight: 20 },
});
