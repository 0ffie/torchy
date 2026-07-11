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
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";
import { useI18n } from "@/context/I18nContext";

const RATING_KEYS = ["quality", "communication", "punctuality", "professionalism"] as const;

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
  const { requestId } = useLocalSearchParams<{ requestId: string }>();
  const { t } = useI18n();

  const ratingCategories = [
    { key: "quality", label: t.review.quality },
    { key: "communication", label: t.review.communication },
    { key: "punctuality", label: t.review.punctuality },
    { key: "professionalism", label: t.review.professionalism },
  ];

  const [ratings, setRatings] = useState<Record<string, number>>({
    quality: 0,
    communication: 0,
    punctuality: 0,
    professionalism: 0,
  });
  const [comment, setComment] = useState("");

  const handleSubmit = async () => {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.replace("/(tabs)");
  };

  const allRated = Object.values(ratings).every((r) => r > 0);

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

        {/* Rating card */}
        <View style={styles.ratingCard}>
          {ratingCategories.map((cat, i) => (
            <View
              key={cat.key}
              style={[
                styles.ratingRow,
                i < ratingCategories.length - 1 && styles.ratingBorder,
              ]}
            >
              <Text style={styles.ratingLabel}>{cat.label}</Text>
              <StarRow
                value={ratings[cat.key]}
                onChange={(v) => setRatings((prev) => ({ ...prev, [cat.key]: v }))}
              />
            </View>
          ))}
        </View>

        {/* Comment */}
        <View style={styles.commentWrap}>
          <TextInput
            style={styles.commentInput}
            value={comment}
            onChangeText={setComment}
            placeholder={t.review.commentPlaceholder}
            placeholderTextColor={Colors.light.mutedForeground}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
          />
        </View>
      </ScrollView>

      {/* Submit button */}
      <View style={[styles.bottomBar, { paddingBottom: insets.bottom > 0 ? insets.bottom : 20 }]}>
        <Pressable
          onPress={handleSubmit}
          disabled={!allRated}
          style={({ pressed }) => [
            styles.submitBtn,
            {
              backgroundColor: allRated ? Colors.light.navy : Colors.light.border,
              opacity: pressed ? 0.88 : 1,
            },
          ]}
        >
          <Text style={styles.submitBtnText}>{t.review.submit}</Text>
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
    overflow: "hidden",
  },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  ratingBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  ratingLabel: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: Colors.light.navy,
  },
  commentWrap: {
    marginHorizontal: 16,
    marginTop: 14,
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
