import React, { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { type Language, LANGUAGE_LABELS } from "@/i18n";
import { useI18n } from "@/context/I18nContext";

export const LANG_SELECTED_KEY = "torchy_lang_selected";

const DARK = {
  bg: "#0B132B",
  card: "#13213D",
  border: "#1E3055",
  text: "#FFFFFF",
  muted: "#8A94A6",
  primary: "#FF5A1F",
  inputBg: "#0F1C34",
};

const ALL_LANGUAGES = Object.entries(LANGUAGE_LABELS) as [Language, { native: string; flag: string }][];

export default function LanguageSelectScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { language, setLanguage } = useI18n();
  const [selected, setSelected] = useState<Language>(language);

  async function handleContinue() {
    await setLanguage(selected);
    await AsyncStorage.setItem(LANG_SELECTED_KEY, "true");
    router.replace("/onboarding" as any);
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom + 16 }]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.logo}>🔥 Torchy</Text>
        <Text style={styles.title}>Choose your language</Text>
        <Text style={styles.subtitle}>اختر لغتك · 选择你的语言 · अपनी भाषा चुनें</Text>
      </View>

      {/* Language list */}
      <ScrollView
        style={styles.list}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      >
        {ALL_LANGUAGES.map(([code, { native, flag }]) => {
          const isSelected = selected === code;
          return (
            <Pressable
              key={code}
              style={[styles.item, isSelected && styles.itemSelected]}
              onPress={() => setSelected(code)}
            >
              <Text style={styles.itemFlag}>{flag}</Text>
              <Text style={[styles.itemLabel, isSelected && styles.itemLabelSelected]}>
                {native}
              </Text>
              {isSelected && (
                <View style={styles.checkCircle}>
                  <Text style={styles.checkMark}>✓</Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Continue button */}
      <Pressable style={styles.continueBtn} onPress={handleContinue}>
        <Text style={styles.continueBtnText}>Continue →</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: DARK.bg,
  },
  header: {
    alignItems: "center",
    paddingTop: 32,
    paddingBottom: 24,
    paddingHorizontal: 24,
    gap: 8,
  },
  logo: {
    fontSize: 28,
    marginBottom: 4,
  },
  title: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    color: DARK.text,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: DARK.muted,
    textAlign: "center",
    lineHeight: 20,
  },
  list: {
    flex: 1,
    paddingHorizontal: 20,
  },
  listContent: {
    gap: 10,
    paddingBottom: 16,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: DARK.card,
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderWidth: 1.5,
    borderColor: DARK.border,
    gap: 14,
  },
  itemSelected: {
    borderColor: DARK.primary,
    backgroundColor: DARK.primary + "14",
  },
  itemFlag: {
    fontSize: 24,
  },
  itemLabel: {
    flex: 1,
    fontSize: 17,
    fontFamily: "Inter_500Medium",
    color: DARK.text,
  },
  itemLabelSelected: {
    color: DARK.primary,
    fontFamily: "Inter_600SemiBold",
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: DARK.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  checkMark: {
    color: "#fff",
    fontSize: 13,
    fontFamily: "Inter_700Bold",
  },
  continueBtn: {
    marginHorizontal: 20,
    backgroundColor: DARK.primary,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
    marginTop: 8,
  },
  continueBtnText: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: "#fff",
  },
});
