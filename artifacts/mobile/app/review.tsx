import React, { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import Animated, { FadeIn } from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { useTorchy } from "@/context/TorchyContext";
import { RatingStars } from "@/components/feedback/RatingStars";
import Colors from "@/constants/colors";

const RATING_CATEGORIES = [
  { key: "quality", label: "Quality of work" },
  { key: "communication", label: "Communication" },
  { key: "punctuality", label: "Punctuality" },
  { key: "professionalism", label: "Professionalism" },
];

export default function ReviewScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { requestId } = useLocalSearchParams<{ requestId: string }>();
  const { requests } = useTorchy();

  const [ratings, setRatings] = useState<Record<string, number>>({
    quality: 0,
    communication: 0,
    punctuality: 0,
    professionalism: 0,
  });
  const [comment, setComment] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async () => {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setSubmitted(true);
  };

  const allRated = Object.values(ratings).every((r) => r > 0);

  if (submitted) {
    return (
      <View style={[styles.successContainer, { paddingTop: insets.top, paddingBottom: insets.bottom + 24 }]}>
        <Animated.View entering={FadeIn.springify()} style={styles.successContent}>
          <View style={styles.successCircle}>
            <View style={styles.successRing} />
            <View style={styles.successDot}>
              <Feather name="check" size={32} color="#fff" />
            </View>
          </View>
          <Text style={styles.successTitle}>Job Completed!</Text>
          <Text style={styles.successSub}>
            Thank you! Your review helps improve the Torchy community.
          </Text>
          <Pressable
            onPress={() => router.replace("/(tabs)")}
            style={({ pressed }) => [styles.doneBtn, { opacity: pressed ? 0.88 : 1 }]}
          >
            <Text style={styles.doneBtnText}>Back to Home</Text>
          </Pressable>
        </Animated.View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="arrow-left" size={22} color={Colors.light.navy} />
        </Pressable>
        <Text style={styles.headerTitle}>Rate your experience</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 120 }]}
      >
        {/* Top */}
        <View style={styles.topSection}>
          <View style={[styles.avatar, { backgroundColor: Colors.light.primary + "18" }]}>
            <Text style={[styles.avatarText, { color: Colors.light.primary }]}>F</Text>
          </View>
          <Text style={styles.providerName}>FixIt Plumbing</Text>
          <Text style={styles.topSub}>How was your experience?</Text>
        </View>

        {/* Rating categories */}
        <View style={styles.ratingsCard}>
          {RATING_CATEGORIES.map((cat) => (
            <View key={cat.key} style={styles.ratingRow}>
              <Text style={styles.ratingLabel}>{cat.label}</Text>
              <RatingStars
                value={ratings[cat.key]}
                onChange={(v) => setRatings((prev) => ({ ...prev, [cat.key]: v }))}
                size={26}
              />
            </View>
          ))}
        </View>

        {/* Comment */}
        <View style={styles.commentSection}>
          <Text style={styles.sectionTitle}>Share your experience</Text>
          <TextInput
            style={styles.commentInput}
            value={comment}
            onChangeText={setComment}
            placeholder="Share your experience…"
            placeholderTextColor={Colors.light.mutedForeground}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
          />
        </View>
      </ScrollView>

      {/* Submit */}
      <View style={[styles.bottomBar, { paddingBottom: insets.bottom > 0 ? insets.bottom : 20 }]}>
        <Pressable
          onPress={handleSubmit}
          disabled={!allRated}
          style={({ pressed }) => [
            styles.submitBtn,
            { backgroundColor: allRated ? Colors.light.primary : Colors.light.border, opacity: pressed ? 0.88 : 1 },
          ]}
        >
          <Text style={styles.submitBtnText}>Submit Review</Text>
        </Pressable>
      </View>
    </View>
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
    paddingTop: 12,
    gap: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.light.card,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  headerTitle: {
    fontSize: 17,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  scroll: {
    padding: 20,
    gap: 20,
  },
  topSection: {
    alignItems: "center",
    gap: 8,
    paddingBottom: 8,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  avatarText: {
    fontSize: 26,
    fontFamily: "Inter_700Bold",
  },
  providerName: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  topSub: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  ratingsCard: {
    backgroundColor: Colors.light.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 16,
  },
  ratingRow: {
    gap: 10,
  },
  ratingLabel: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: Colors.light.navy,
  },
  commentSection: {
    gap: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  commentInput: {
    backgroundColor: Colors.light.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.light.border,
    padding: 14,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.navy,
    minHeight: 100,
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
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
  },
  submitBtnText: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  successContainer: {
    flex: 1,
    backgroundColor: Colors.light.background,
    alignItems: "center",
    justifyContent: "center",
    padding: 32,
  },
  successContent: {
    alignItems: "center",
    gap: 16,
  },
  successCircle: {
    width: 120,
    height: 120,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  successRing: {
    position: "absolute",
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 2,
    borderColor: Colors.light.success + "30",
  },
  successDot: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.light.success,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: Colors.light.success,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  successTitle: {
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  successSub: {
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    textAlign: "center",
    lineHeight: 24,
    maxWidth: 280,
  },
  doneBtn: {
    backgroundColor: Colors.light.primary,
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 40,
    marginTop: 8,
  },
  doneBtnText: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
});
