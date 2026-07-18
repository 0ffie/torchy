import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useProfile } from "@/context/ProfileContext";
import { useI18n } from "@/context/I18nContext";
import Colors from "@/constants/colors";
import type { Language } from "@/i18n";

const LANGUAGES: { code: Language; label: string; native: string; flag: string }[] = [
  { code: "en", label: "English",  native: "English",  flag: "🇬🇧" },
  { code: "ar", label: "Arabic",   native: "العربية",  flag: "🇸🇦" },
  { code: "es", label: "Spanish",  native: "Español",  flag: "🇪🇸" },
  { code: "fr", label: "French",   native: "Français", flag: "🇫🇷" },
  { code: "ur", label: "Urdu",     native: "اردو",     flag: "🇵🇰" },
  { code: "zh", label: "Chinese",  native: "中文",      flag: "🇨🇳" },
  { code: "hi", label: "Hindi",    native: "हिन्दी",   flag: "🇮🇳" },
];

export default function LanguageSettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { settings, updateSettings } = useProfile();
  const { setLanguage, t } = useI18n();

  const select = async (code: Language) => {
    await Promise.all([
      updateSettings({ language: code }),
      setLanguage(code),
    ]);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={22} color={Colors.light.navy} />
        </Pressable>
        <Text style={styles.headerTitle}>{t.profile.language_screen.title}</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 }]}
      >
        <Text style={styles.subtitle}>{t.profile.language_screen.subtitle}</Text>

        <View style={styles.card}>
          {LANGUAGES.map((lang, i) => {
            const isSelected = settings.language === lang.code;
            return (
              <Pressable
                key={lang.code}
                onPress={() => select(lang.code)}
                style={({ pressed }) => [
                  styles.row,
                  i < LANGUAGES.length - 1 && styles.rowBorder,
                  { opacity: pressed ? 0.8 : 1 },
                ]}
              >
                <Text style={styles.flag}>{lang.flag}</Text>
                <View style={styles.langContent}>
                  <Text style={styles.langLabel}>{lang.native}</Text>
                  <Text style={styles.langNative}>{lang.label}</Text>
                </View>
                {isSelected && (
                  <View style={styles.checkCircle}>
                    <Feather name="check" size={14} color="#fff" />
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.light.background },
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
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: Colors.light.card, alignItems: "center", justifyContent: "center",
    borderWidth: 1, borderColor: Colors.light.border,
  },
  headerTitle: { fontSize: 17, fontFamily: "Inter_700Bold", color: Colors.light.navy },
  subtitle: {
    fontSize: 13, fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground, marginBottom: 8,
  },
  scroll: { padding: 20, gap: 16 },
  card: {
    backgroundColor: Colors.light.card, borderRadius: 16,
    borderWidth: 1, borderColor: Colors.light.border, overflow: "hidden",
  },
  row: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 16, paddingVertical: 16, gap: 14,
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: Colors.light.border },
  flag: { fontSize: 28 },
  langContent: { flex: 1, gap: 2 },
  langLabel: { fontSize: 15, fontFamily: "Inter_500Medium", color: Colors.light.navy },
  langNative: { fontSize: 13, fontFamily: "Inter_400Regular", color: Colors.light.mutedForeground },
  checkCircle: {
    width: 24, height: 24, borderRadius: 12,
    backgroundColor: Colors.light.primary, alignItems: "center", justifyContent: "center",
  },
});
