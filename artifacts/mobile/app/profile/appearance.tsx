import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useProfile } from "@/context/ProfileContext";
import Colors from "@/constants/colors";

type ThemePreference = "system" | "light" | "dark";

const OPTIONS: { value: ThemePreference; label: string; description: string; icon: string }[] = [
  { value: "system", label: "System default", description: "Follows your device's appearance setting", icon: "smartphone" },
  { value: "light", label: "Light", description: "Always use the light theme", icon: "sun" },
  { value: "dark", label: "Dark", description: "Always use the dark theme", icon: "moon" },
];

export default function AppearanceScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { settings, updateSettings } = useProfile();

  const select = (value: ThemePreference) => {
    updateSettings({ themePreference: value });
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={22} color={Colors.light.navy} />
        </Pressable>
        <Text style={styles.headerTitle}>Appearance</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 }]}
      >
        <View style={styles.card}>
          {OPTIONS.map((opt, i) => {
            const isSelected = settings.themePreference === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => select(opt.value)}
                style={({ pressed }) => [
                  styles.row,
                  i < OPTIONS.length - 1 && styles.rowBorder,
                  { opacity: pressed ? 0.8 : 1 },
                ]}
              >
                <View style={[styles.iconWrap, { backgroundColor: isSelected ? Colors.light.primary + "15" : Colors.light.input }]}>
                  <Feather name={opt.icon as any} size={18} color={isSelected ? Colors.light.primary : Colors.light.mutedForeground} />
                </View>
                <View style={styles.optContent}>
                  <Text style={styles.optLabel}>{opt.label}</Text>
                  <Text style={styles.optDesc}>{opt.description}</Text>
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

        <Text style={styles.note}>
          Full dark mode support will be available in a future update.
        </Text>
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
  scroll: { padding: 20, gap: 16 },
  card: {
    backgroundColor: Colors.light.card, borderRadius: 16,
    borderWidth: 1, borderColor: Colors.light.border, overflow: "hidden",
  },
  row: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 16, paddingVertical: 14, gap: 12,
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: Colors.light.border },
  iconWrap: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  optContent: { flex: 1, gap: 2 },
  optLabel: { fontSize: 15, fontFamily: "Inter_500Medium", color: Colors.light.navy },
  optDesc: { fontSize: 12, fontFamily: "Inter_400Regular", color: Colors.light.mutedForeground },
  checkCircle: {
    width: 24, height: 24, borderRadius: 12,
    backgroundColor: Colors.light.primary, alignItems: "center", justifyContent: "center",
  },
  note: {
    fontSize: 12, fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground, textAlign: "center",
  },
});
