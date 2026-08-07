/**
 * Community Guidelines screen.
 *
 * Apple Guideline 1.2 requires that zero-tolerance language and content rules
 * be clearly stated. This screen is linked from the Terms screen and from
 * Help & Safety in the profile tab.
 */
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import Colors from "@/constants/colors";

const SECTIONS: { title: string; icon: string; body: string }[] = [
  {
    title: "Harassment & Bullying",
    icon: "user-x",
    body:
      "Do not send abusive, threatening, or degrading messages. Do not repeatedly contact someone who has asked you to stop. Targeting, intimidating, or humiliating other users is strictly prohibited.",
  },
  {
    title: "Threats & Violence",
    icon: "alert-triangle",
    body:
      "Do not make threats of physical harm, incite violence, or encourage others to harm themselves or others. Any credible threat will be reported to law enforcement.",
  },
  {
    title: "Hate Speech & Discrimination",
    icon: "slash",
    body:
      "Do not post content that promotes hatred, violence, or discrimination against any person or group based on race, ethnicity, religion, gender, sexual orientation, disability, nationality, or any other protected characteristic.",
  },
  {
    title: "Sexual & Explicit Content",
    icon: "eye-off",
    body:
      "Do not share, request, or solicit sexually explicit images, videos, or text. Torchy is not a platform for adult content of any kind.",
  },
  {
    title: "Scams & Fraud",
    icon: "shield-off",
    body:
      "Do not attempt to deceive users for financial gain. This includes fake offers, phishing, impersonating businesses, or requesting payment outside the Torchy platform.",
  },
  {
    title: "Illegal Activity",
    icon: "x-circle",
    body:
      "Do not use Torchy to facilitate, promote, or discuss illegal activities including drug sales, weapons trafficking, or any other unlawful conduct.",
  },
  {
    title: "Impersonation",
    icon: "copy",
    body:
      "Do not create accounts or post content that misrepresents your identity or affiliation with a business, public figure, or other user.",
  },
  {
    title: "Spam",
    icon: "mail",
    body:
      "Do not send unsolicited bulk messages, flood conversations with repetitive content, or use automated tools to game the platform.",
  },
  {
    title: "Private Information",
    icon: "lock",
    body:
      "Do not share another person's private information — including their home address, phone number, financial details, or identification documents — without their explicit consent.",
  },
];

export default function CommunityGuidelinesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const C = Colors.dark;

  return (
    <View style={[styles.root, { backgroundColor: C.background, paddingTop: insets.top }]}>
      <View style={[styles.header, { borderBottomColor: C.border }]}>
        <Pressable onPress={() => router.back()} style={[styles.backBtn, { backgroundColor: C.card, borderColor: C.border }]}>
          <Feather name="arrow-left" size={20} color={C.text} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: C.text }]}>Community Guidelines</Text>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.heroBanner, { backgroundColor: C.primary + "18", borderColor: C.primary + "40" }]}>
          <Feather name="shield" size={24} color={C.primary} />
          <Text style={[styles.heroText, { color: C.text }]}>
            Torchy has <Text style={{ fontFamily: "Inter_700Bold" }}>zero tolerance</Text> for abusive users or objectionable content. Violations may result in content removal, account suspension, or permanent ban.
          </Text>
        </View>

        {SECTIONS.map((s, i) => (
          <View key={i} style={[styles.section, { backgroundColor: C.card, borderColor: C.border }]}>
            <View style={styles.sectionHeader}>
              <View style={[styles.iconBox, { backgroundColor: C.primary + "18" }]}>
                <Feather name={s.icon as any} size={16} color={C.primary} />
              </View>
              <Text style={[styles.sectionTitle, { color: C.text }]}>{s.title}</Text>
            </View>
            <Text style={[styles.sectionBody, { color: C.mutedForeground }]}>{s.body}</Text>
          </View>
        ))}

        <View style={[styles.footer, { borderColor: C.border }]}>
          <Text style={[styles.footerText, { color: C.mutedForeground }]}>
            If you encounter content that violates these guidelines, use the{" "}
            <Text style={{ fontFamily: "Inter_600SemiBold" }}>Report</Text> feature in the chat or contact{" "}
            <Text style={{ fontFamily: "Inter_600SemiBold" }}>support@torchy.app</Text>.
          </Text>
          <Text style={[styles.footerText, { color: C.mutedForeground, marginTop: 8 }]}>
            Torchy reserves the right to remove content and suspend or permanently ban users who violate these guidelines, at our sole discretion and without prior notice.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 14,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  headerTitle: { fontSize: 17, fontFamily: "Inter_700Bold" },
  scroll: { padding: 20, gap: 12 },
  heroBanner: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    flexDirection: "row",
    gap: 12,
    alignItems: "flex-start",
  },
  heroText: { flex: 1, fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 22 },
  section: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 8,
  },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  iconBox: { width: 32, height: 32, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  sectionTitle: { fontSize: 15, fontFamily: "Inter_600SemiBold", flex: 1 },
  sectionBody: { fontSize: 14, fontFamily: "Inter_400Regular", lineHeight: 22 },
  footer: { borderTopWidth: 1, paddingTop: 20, marginTop: 4 },
  footerText: { fontSize: 13, fontFamily: "Inter_400Regular", lineHeight: 20 },
});
