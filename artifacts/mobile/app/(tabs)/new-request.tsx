import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { useTorchy } from "@/context/TorchyContext";
import { SERVICES, SUGGESTION_CHIPS } from "@/data/services";
import Colors from "@/constants/colors";

export default function NewRequestScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { sendRequest, isAnalyzing } = useTorchy();
  const [inputText, setInputText] = useState("");

  const handleSubmit = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isAnalyzing) return;
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const rid = await sendRequest(trimmed);
    setInputText("");
    router.push({ pathname: "/analysis", params: { requestId: rid ?? "" } });
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { paddingTop: insets.top }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={[styles.logoIcon, { backgroundColor: Colors.light.primary }]}>
          <Feather name="zap" size={16} color="#fff" />
        </View>
        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>New Request</Text>
          <Text style={styles.headerSub}>Describe your problem below</Text>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 120 }]}
      >
        {/* Big input */}
        <View style={styles.inputCard}>
          <Text style={styles.inputLabel}>What's the problem?</Text>
          <TextInput
            style={styles.bigInput}
            value={inputText}
            onChangeText={setInputText}
            placeholder="Describe what happened in your own words…"
            placeholderTextColor={Colors.light.mutedForeground}
            multiline
            autoFocus
            maxLength={500}
          />
          <View style={styles.inputFooter}>
            <View style={styles.attachRow}>
              <Pressable style={styles.attachBtn}>
                <Feather name="camera" size={18} color={Colors.light.mutedForeground} />
              </Pressable>
              <Pressable style={styles.attachBtn}>
                <Feather name="mic" size={18} color={Colors.light.mutedForeground} />
              </Pressable>
            </View>
            <Text style={[styles.charCount, { color: inputText.length > 450 ? Colors.light.primary : Colors.light.mutedForeground }]}>
              {inputText.length}/500
            </Text>
          </View>
        </View>

        {/* Quick chips */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Quick suggestions</Text>
          <View style={styles.chipsGrid}>
            {SUGGESTION_CHIPS.map((chip) => (
              <Pressable
                key={chip.text}
                onPress={() => setInputText(chip.text)}
                style={({ pressed }) => [styles.chip, { opacity: pressed ? 0.8 : 1, borderColor: inputText === chip.text ? Colors.light.primary : Colors.light.border, backgroundColor: inputText === chip.text ? Colors.light.primary + "10" : Colors.light.card }]}
              >
                <Text style={styles.chipEmoji}>{chip.emoji}</Text>
                <Text style={[styles.chipText, { color: inputText === chip.text ? Colors.light.primary : Colors.light.navy }]}>
                  {chip.text}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Services */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Browse by service</Text>
          <View style={styles.serviceGrid}>
            {SERVICES.map((svc) => (
              <Pressable
                key={svc.id}
                onPress={() => setInputText(`I need a ${svc.name.toLowerCase()} service`)}
                style={({ pressed }) => [styles.serviceCard, { backgroundColor: svc.bgColor, opacity: pressed ? 0.85 : 1 }]}
              >
                <View style={[styles.serviceIcon, { backgroundColor: svc.color + "20" }]}>
                  <Feather name={svc.icon as any} size={18} color={svc.color} />
                </View>
                <Text style={[styles.serviceName, { color: svc.color }]}>{svc.name}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>

      {/* Submit */}
      <View style={[styles.bottomBar, { paddingBottom: insets.bottom > 0 ? insets.bottom : 20 }]}>
        <Pressable
          onPress={() => handleSubmit(inputText)}
          disabled={!inputText.trim() || isAnalyzing}
          style={({ pressed }) => [
            styles.submitBtn,
            { backgroundColor: inputText.trim() && !isAnalyzing ? Colors.light.primary : Colors.light.border, opacity: pressed ? 0.88 : 1 },
          ]}
        >
          {isAnalyzing ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <>
              <Text style={styles.submitText}>Find Providers</Text>
              <Feather name="arrow-right" size={18} color="#fff" />
            </>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: 14,
    paddingTop: 16,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  logoIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  headerText: {
    gap: 2,
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  headerSub: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  scroll: {
    padding: 16,
    gap: 24,
  },
  inputCard: {
    backgroundColor: Colors.light.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1.5,
    borderColor: Colors.light.border,
    gap: 12,
  },
  inputLabel: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.mutedForeground,
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  bigInput: {
    fontSize: 16,
    fontFamily: "Inter_400Regular",
    color: Colors.light.navy,
    minHeight: 100,
    lineHeight: 24,
  },
  inputFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  attachRow: {
    flexDirection: "row",
    gap: 6,
  },
  attachBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: Colors.light.input,
    alignItems: "center",
    justifyContent: "center",
  },
  charCount: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  section: {
    gap: 12,
  },
  sectionLabel: {
    fontSize: 15,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  chipsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 100,
    borderWidth: 1.5,
  },
  chipEmoji: {
    fontSize: 14,
  },
  chipText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  serviceGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  serviceCard: {
    width: "30%",
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
    gap: 8,
  },
  serviceIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  serviceName: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    textAlign: "center",
  },
  bottomBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.light.card,
    borderTopWidth: 1,
    borderTopColor: Colors.light.border,
    paddingTop: 14,
    paddingHorizontal: 20,
  },
  submitBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 14,
    paddingVertical: 16,
  },
  submitText: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
});
