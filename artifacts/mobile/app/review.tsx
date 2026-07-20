import React, { useState } from "react";
import {
  Alert,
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
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { useI18n } from "@/context/I18nContext";
import { useAuth } from "@/context/AuthContext";
import { buildApiClient } from "@/lib/api";

const STAR_LABELS = ["Poor", "Fair", "Good", "Very Good", "Excellent"];

function StarRow({
  value,
  onChange,
}: {
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <View style={starStyles.row}>
      {[1, 2, 3, 4, 5].map((s) => (
        <Pressable key={s} onPress={() => onChange(s)} hitSlop={4}>
          <Feather
            name="star"
            size={28}
            color={s <= value ? "#FFB020" : Colors.light.border}
          />
        </Pressable>
      ))}
    </View>
  );
}

const starStyles = StyleSheet.create({
  row: { flexDirection: "row", gap: 6 },
});

export default function ReviewScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { requestId, offerId, jobId } = useLocalSearchParams<{
    requestId: string;
    offerId: string;
    jobId: string;
  }>();
  const { t } = useI18n();
  const { accessToken } = useAuth();

  const [overallRating, setOverallRating] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (overallRating === 0) return;

    if (jobId && accessToken) {
      setSubmitting(true);
      try {
        const api = buildApiClient(accessToken);
        await api.post(`/jobs/${jobId}/rating`, {
          score: overallRating,
          review: comment.trim() || undefined,
        });
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        router.replace("/(tabs)" as any);
      } catch (err: any) {
        const isDuplicate = err?.message?.toLowerCase().includes("already rated");
        if (isDuplicate) {
          await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          router.replace("/(tabs)" as any);
        } else {
          Alert.alert("Could not submit review", "Please try again.");
        }
      } finally {
        setSubmitting(false);
      }
    } else {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace("/(tabs)" as any);
    }
  };

  const starLabel = overallRating > 0 ? STAR_LABELS[overallRating - 1] : null;

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}
      >
        {/* Green header section */}
        <View style={styles.greenHeader}>
          <View style={styles.checkCircle}>
            <Feather name="check" size={36} color="#fff" />
          </View>
          <Text style={styles.completedTitle}>{t.review.title}</Text>
          <Text style={styles.completedSub}>{t.review.subtitle}</Text>
        </View>

        {/* Overall rating */}
        <View style={styles.ratingCard}>
          <Text style={styles.ratingQuestion}>How was your overall service?</Text>
          <StarRow value={overallRating} onChange={setOverallRating} />
          {starLabel && (
            <Text style={styles.starLabel}>{starLabel}</Text>
          )}
        </View>

        {/* Comment */}
        <View style={styles.commentWrap}>
          <TextInput
            style={styles.commentInput}
            value={comment}
            onChangeText={(t) => t.length <= 500 && setComment(t)}
            placeholder={t.review.commentPlaceholder}
            placeholderTextColor={Colors.light.mutedForeground}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
          />
          <Text style={styles.charCount}>{comment.length}/500</Text>
        </View>

        <Pressable
          style={({ pressed }) => [styles.notNowBtn, { opacity: pressed ? 0.7 : 1 }]}
          onPress={() => router.replace("/(tabs)" as any)}
        >
          <Text style={styles.notNowText}>Not Now</Text>
        </Pressable>
      </ScrollView>

      {/* Submit button */}
      <View style={[styles.bottomBar, { paddingBottom: insets.bottom > 0 ? insets.bottom : 20 }]}>
        <Pressable
          onPress={handleSubmit}
          disabled={overallRating === 0 || submitting}
          style={({ pressed }) => [
            styles.submitBtn,
            {
              backgroundColor: overallRating > 0 ? Colors.light.navy : Colors.light.border,
              opacity: pressed || submitting ? 0.88 : 1,
            },
          ]}
        >
          <Text style={styles.submitBtnText}>
            {submitting ? "Submitting…" : t.review.submit}
          </Text>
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
  greenHeader: {
    backgroundColor: "#D1FAE5",
    alignItems: "center",
    paddingTop: 40,
    paddingBottom: 36,
    gap: 14,
  },
  checkCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#22C55E",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#22C55E",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8,
  },
  completedTitle: {
    fontSize: 26,
    fontFamily: "Inter_700Bold",
    color: Colors.light.navy,
  },
  completedSub: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
  },
  ratingCard: {
    marginHorizontal: 16,
    marginTop: 20,
    backgroundColor: Colors.light.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.light.border,
    padding: 20,
    alignItems: "center",
    gap: 14,
  },
  ratingQuestion: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: Colors.light.navy,
    textAlign: "center",
  },
  starLabel: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: "#FFB020",
  },
  commentWrap: {
    marginHorizontal: 16,
    marginTop: 14,
    gap: 6,
  },
  commentInput: {
    backgroundColor: Colors.light.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.light.border,
    padding: 16,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.navy,
    minHeight: 110,
    lineHeight: 22,
  },
  charCount: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
    textAlign: "right",
  },
  notNowBtn: {
    alignItems: "center",
    paddingVertical: 14,
    marginTop: 4,
  },
  notNowText: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: Colors.light.mutedForeground,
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
});
