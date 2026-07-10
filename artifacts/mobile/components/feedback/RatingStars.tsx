import React, { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Feather } from "@expo/vector-icons";

interface RatingStarsProps {
  value: number;
  onChange?: (rating: number) => void;
  size?: number;
  color?: string;
  readonly?: boolean;
}

export function RatingStars({
  value,
  onChange,
  size = 24,
  color = "#FFB020",
  readonly = false,
}: RatingStarsProps) {
  const [hovered, setHovered] = useState(0);
  const display = hovered || value;

  return (
    <View style={styles.row}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Pressable
          key={star}
          onPress={() => !readonly && onChange?.(star)}
          onPressIn={() => !readonly && setHovered(star)}
          onPressOut={() => setHovered(0)}
          disabled={readonly}
          style={{ padding: 2 }}
        >
          <Feather
            name={display >= star ? "star" : "star"}
            size={size}
            color={display >= star ? color : "#E8EAED"}
          />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: 4,
  },
});
