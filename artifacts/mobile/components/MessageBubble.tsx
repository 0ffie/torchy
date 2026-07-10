import React from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import Animated, { FadeInUp } from "react-native-reanimated";
import { useColors } from "@/hooks/useColors";
import ServiceBadge from "./ServiceBadge";
import type { ChatMessage } from "@/context/TorchyContext";
import type { Urgency } from "@/context/TorchyContext";

const LOGO = require("@/assets/branding/torchy-logo.jpeg");

interface MessageBubbleProps {
  message: ChatMessage;
  offerCount?: number;
}

const URGENCY_LABELS: Record<Urgency, string> = {
  low: "Standard",
  medium: "Moderate",
  high: "Urgent",
  emergency: "Emergency",
};

const URGENCY_COLORS: Record<Urgency, string> = {
  low: "#22C55E",
  medium: "#F59E0B",
  high: "#F97316",
  emergency: "#EF4444",
};

export default function MessageBubble({ message, offerCount }: MessageBubbleProps) {
  const colors = useColors();
  const isUser = message.role === "user";

  if (isUser) {
    return (
      <Animated.View entering={FadeInUp.duration(200)} style={[styles.userRow]}>
        <View style={[styles.userBubble, { backgroundColor: colors.primary }]}>
          <Text style={styles.userText}>{message.content}</Text>
        </View>
      </Animated.View>
    );
  }

  if (message.type === "analysis") {
    let parsed: { serviceType: string; urgency: Urgency; summary: string; followUpQuestion?: string | null } | null = null;
    try {
      parsed = JSON.parse(message.content);
    } catch (_) {}

    if (!parsed) {
      return <AssistantText message={message} colors={colors} />;
    }

    return (
      <Animated.View entering={FadeInUp.duration(250)} style={styles.assistantRow}>
        <View style={styles.torchyAvatar}>
          <Image source={LOGO} style={styles.avatarLogo} resizeMode="contain" />
        </View>
        <View style={[styles.analysisCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.analysisHeader}>
            <ServiceBadge serviceType={parsed.serviceType} urgency={parsed.urgency} />
            <View style={[styles.urgencyTag, { backgroundColor: URGENCY_COLORS[parsed.urgency] + "20" }]}>
              <Feather name="alert-circle" size={10} color={URGENCY_COLORS[parsed.urgency]} />
              <Text style={[styles.urgencyLabel, { color: URGENCY_COLORS[parsed.urgency] }]}>
                {URGENCY_LABELS[parsed.urgency]}
              </Text>
            </View>
          </View>
          <Text style={[styles.analysisText, { color: colors.mutedForeground }]}>
            {parsed.summary}
          </Text>
          <View style={[styles.broadcastRow, { borderTopColor: colors.border }]}>
            <View style={[styles.broadcastDot, { backgroundColor: colors.primary }]} />
            <Text style={[styles.broadcastText, { color: colors.foreground }]}>
              Broadcasting to nearby businesses...
            </Text>
          </View>
          {parsed.followUpQuestion && (
            <View style={[styles.followUp, { backgroundColor: colors.secondary }]}>
              <Feather name="help-circle" size={13} color={colors.primary} />
              <Text style={[styles.followUpText, { color: colors.foreground }]}>
                {parsed.followUpQuestion}
              </Text>
            </View>
          )}
        </View>
      </Animated.View>
    );
  }

  if (message.type === "offer_update") {
    return (
      <Animated.View entering={FadeInUp.duration(250)} style={styles.assistantRow}>
        <View style={styles.torchyAvatar}>
          <Image source={LOGO} style={styles.avatarLogo} resizeMode="contain" />
        </View>
        <View style={[styles.offerUpdateCard, { backgroundColor: colors.primary + "15", borderColor: colors.primary + "30" }]}>
          <Feather name="inbox" size={16} color={colors.primary} />
          <Text style={[styles.offerUpdateText, { color: colors.foreground }]}>
            {message.content}
          </Text>
          <Feather name="chevron-right" size={14} color={colors.primary} />
        </View>
      </Animated.View>
    );
  }

  return <AssistantText message={message} colors={colors} />;
}

function AssistantText({ message, colors }: { message: ChatMessage; colors: ReturnType<typeof useColors> }) {
  return (
    <Animated.View entering={FadeInUp.duration(200)} style={styles.assistantRow}>
      <View style={styles.torchyAvatar}>
        <Image source={LOGO} style={styles.avatarLogo} resizeMode="contain" />
      </View>
      <View style={[styles.assistantBubble, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.assistantText, { color: colors.foreground }]}>{message.content}</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  userRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginBottom: 10,
    paddingHorizontal: 16,
  },
  userBubble: {
    maxWidth: "80%",
    borderRadius: 18,
    borderBottomRightRadius: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  userText: {
    color: "#fff",
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    lineHeight: 22,
  },
  assistantRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginBottom: 10,
    paddingHorizontal: 16,
  },
  torchyAvatar: {
    width: 28,
    height: 28,
    borderRadius: 6,
    overflow: "hidden",
    marginTop: 2,
    flexShrink: 0,
  },
  avatarLogo: {
    width: 28,
    height: 28,
  },
  assistantBubble: {
    flex: 1,
    borderRadius: 18,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  assistantText: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    lineHeight: 22,
  },
  analysisCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  analysisHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  urgencyTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 100,
  },
  urgencyLabel: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
  },
  analysisText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    lineHeight: 20,
  },
  broadcastRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderTopWidth: 1,
    paddingTop: 10,
  },
  broadcastDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  broadcastText: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
  },
  followUp: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderRadius: 10,
    padding: 10,
  },
  followUpText: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    lineHeight: 20,
  },
  offerUpdateCard: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  offerUpdateText: {
    flex: 1,
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
});
