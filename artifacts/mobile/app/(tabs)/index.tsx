import React, { useCallback, useRef, useState } from "react";
import {
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useColors } from "@/hooks/useColors";
import { useTorchy } from "@/context/TorchyContext";
import MessageBubble from "@/components/MessageBubble";
import type { ChatMessage } from "@/context/TorchyContext";

const SUGGESTIONS = [
  "My kitchen sink is leaking badly",
  "My car won't start this morning",
  "I need my apartment cleaned tomorrow",
  "Power outlet stopped working",
];

export default function HomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { messages, isAnalyzing, sendRequest } = useTorchy();
  const [inputText, setInputText] = useState("");
  const flatListRef = useRef<FlatList>(null);

  const handleSend = useCallback(async () => {
    const text = inputText.trim();
    if (!text || isAnalyzing) return;
    setInputText("");
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    sendRequest(text);
  }, [inputText, isAnalyzing, sendRequest]);

  const handleSuggestion = useCallback(
    async (text: string) => {
      if (isAnalyzing) return;
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      sendRequest(text);
    },
    [isAnalyzing, sendRequest]
  );

  const renderMessage = useCallback(
    ({ item }: { item: ChatMessage }) => (
      <MessageBubble message={item} />
    ),
    []
  );

  const isEmpty = messages.length === 0;

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior="padding"
      keyboardVerticalOffset={0}
    >
      <View style={[styles.header, { paddingTop: topPad + 12, borderBottomColor: colors.border }]}>
        <View style={styles.logoRow}>
          <View style={[styles.logoIcon, { backgroundColor: colors.primary }]}>
            <Feather name="zap" size={16} color="#fff" />
          </View>
          <Text style={[styles.logoText, { color: colors.foreground }]}>Torchy</Text>
        </View>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          Describe what you need
        </Text>
      </View>

      {isEmpty ? (
        <View style={styles.emptyState}>
          <View style={[styles.emptyIconWrap, { backgroundColor: colors.primary + "18" }]}>
            <Feather name="zap" size={32} color={colors.primary} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.foreground }]}>
            What do you need help with?
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.mutedForeground }]}>
            Describe your problem and nearby businesses will compete for your job
          </Text>
          <View style={styles.suggestionsGrid}>
            {SUGGESTIONS.map((s) => (
              <Pressable
                key={s}
                onPress={() => handleSuggestion(s)}
                style={[styles.suggestion, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <Text style={[styles.suggestionText, { color: colors.foreground }]} numberOfLines={2}>
                  {s}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : (
        <FlatList
          ref={flatListRef}
          data={[...messages].reverse()}
          keyExtractor={(item) => item.id}
          renderItem={renderMessage}
          inverted
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            isAnalyzing ? (
              <View style={[styles.typingRow, { paddingHorizontal: 16 }]}>
                <View style={[styles.torchyAvatar, { backgroundColor: colors.primary }]}>
                  <Feather name="zap" size={14} color="#fff" />
                </View>
                <View style={[styles.typingBubble, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={[styles.typingText, { color: colors.mutedForeground }]}>
                    Analyzing your request...
                  </Text>
                </View>
              </View>
            ) : null
          }
        />
      )}

      <View style={[styles.inputBar, { backgroundColor: colors.background, paddingBottom: bottomPad + 8, borderTopColor: colors.border }]}>
        <View style={[styles.inputWrap, { backgroundColor: colors.input, borderColor: colors.border }]}>
          <TextInput
            style={[styles.input, { color: colors.foreground }]}
            placeholder="Describe your problem..."
            placeholderTextColor={colors.mutedForeground}
            value={inputText}
            onChangeText={setInputText}
            multiline
            maxLength={500}
            onSubmitEditing={handleSend}
            returnKeyType="send"
          />
          <Pressable
            onPress={handleSend}
            disabled={!inputText.trim() || isAnalyzing}
            style={[
              styles.sendBtn,
              { backgroundColor: inputText.trim() && !isAnalyzing ? colors.primary : colors.secondary },
            ]}
          >
            {isAnalyzing ? (
              <ActivityIndicator size="small" color={colors.mutedForeground} />
            ) : (
              <Feather
                name="arrow-up"
                size={18}
                color={inputText.trim() ? "#fff" : colors.mutedForeground}
              />
            )}
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    gap: 2,
  },
  logoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  logoIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  logoText: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
  },
  subtitle: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  emptyState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    gap: 16,
  },
  emptyIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontSize: 20,
    fontFamily: "Inter_600SemiBold",
    textAlign: "center",
  },
  emptySubtitle: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 22,
    maxWidth: 280,
  },
  suggestionsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "center",
    marginTop: 8,
  },
  suggestion: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    maxWidth: 180,
  },
  suggestionText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    lineHeight: 18,
  },
  listContent: {
    paddingTop: 16,
    paddingBottom: 8,
  },
  typingRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginBottom: 10,
  },
  torchyAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  typingBubble: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  typingText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  inputBar: {
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "flex-end",
    borderRadius: 24,
    borderWidth: 1,
    paddingLeft: 16,
    paddingRight: 6,
    paddingVertical: 6,
    gap: 8,
  },
  input: {
    flex: 1,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    maxHeight: 100,
    paddingTop: 4,
    paddingBottom: 4,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
});
